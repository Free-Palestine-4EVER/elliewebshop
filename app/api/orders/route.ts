import { NextResponse } from "next/server";
import { gateBlocked } from "@/lib/gate";
import { getDb, loadStore, nextOrderNumber } from "@/lib/firestore";
import { priceOf } from "@/lib/format";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import type { Order, OrderItem, Product, Variant } from "@/lib/types";

/* Checkout.
 *
 * Every price and every stock number is read from the catalog HERE, on the server. The browser
 * sends only product ids, variant ids and quantities — exactly as the old shop did, and for the
 * same reason: a cart that posts its own prices is a cart a customer can edit.
 *
 * What changed is the stock decrement. The Python shop read products.json, subtracted, and wrote
 * the whole file back under a process-local lock — which holds for one process and not for two. It
 * is a Firestore transaction now, so two customers buying the last bag of food at the same moment
 * cannot both succeed.
 */

export const dynamic = "force-dynamic";

const MAX_LINES = 40;

interface Incoming {
  customer?: Partial<Record<"name" | "phone" | "city" | "address" | "note", string>>;
  payment?: string;
  items?: { productId?: string; variantId?: string; qty?: number }[];
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

const findVariant = (p: Product, id: string): Variant | undefined =>
  (p.variants || []).find((v) => v.id === id);

export async function POST(req: Request) {
  const blocked = await gateBlocked();
  if (blocked) return blocked;

  if (rateLimited("order:" + clientIp(req), 10, 600)) {
    return NextResponse.json(
      { error: "Too many orders from this connection. Please wait a few minutes, or contact us directly." },
      { status: 429, headers: { "Retry-After": "600" } },
    );
  }

  let body: Incoming;
  try {
    body = await req.json();
  } catch {
    return bad("Bad request.");
  }

  const cust = body.customer || {};
  const name = String(cust.name || "").trim();
  const phone = String(cust.phone || "").trim();
  const city = String(cust.city || "").trim();
  const address = String(cust.address || "").trim();
  const note = String(cust.note || "").trim().slice(0, 500);
  const payment = body.payment === "cliq" ? "cliq" : body.payment === "cod" ? "cod" : null;
  const itemsIn = (body.items || []).slice(0, MAX_LINES);

  const store = await loadStore();
  const s = store.settings;

  if (!payment) return bad("bad payment method");
  if (s.payments && s.payments[payment] === false) return bad("payment method not available");
  if (name.length < 2 || phone.replace(/\D/g, "").length < 8) {
    return bad("Please enter your name and a valid phone number.");
  }
  if (address.length < 4) return bad("Please enter a delivery address.");
  if (!itemsIn.length) return bad("Cart is empty.");

  const byId = new Map(store.products.map((p) => [p.id, p]));

  // Resolve the lines and price them from the catalog before touching stock, so a cart with a
  // deleted product fails without having written anything.
  const items: OrderItem[] = [];
  const decrements: { sku: string; variantId: string; qty: number }[] = [];
  let subtotal = 0;

  for (const it of itemsIn) {
    const p = byId.get(String(it.productId || ""));
    if (!p || (p as { status?: string }).status === "hidden") {
      return bad("A product in your cart is no longer available.");
    }
    const qty = Math.max(1, Math.min(50, Number(it.qty) || 1));

    let variant: Variant | undefined;
    if (p.type === "variable") {
      variant = findVariant(p, String(it.variantId || ""));
      if (!variant) return bad(`Please choose options for ${p.name_en}.`);
    }

    const price = priceOf(p, variant).now;
    const label = variant
      ? Object.entries((variant.options || {}) as Record<string, string>)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" / ")
      : "";

    items.push({
      productId: p.id,
      variantId: variant?.id || "",
      name: p.name_en,
      name_ar: p.name_ar || "",
      variantLabel: label,
      qty,
      price,
      image: variant?.image || (p.images || [])[0] || "",
    });
    decrements.push({ sku: p.sku || p.id, variantId: variant?.id || "", qty });
    subtotal += price * qty;
  }

  const fee = Number(s.deliveryFee ?? 2);
  const freeOver = Number(s.freeDeliveryOver ?? 25);
  const delivery = subtotal >= freeOver ? 0 : fee;
  const total = Math.round((subtotal + delivery) * 100) / 100;

  const db = await getDb();
  if (!db) {
    // No credentials means no durable order. Saying so is the only honest answer: the alternative
    // is a customer holding an order number for an order that does not exist anywhere.
    return bad("We could not place the order right now. Please call or WhatsApp us and we will take it directly.", 502);
  }

  const items_ = db.collection("catalog").doc("products").collection("items");
  const now = new Date().toISOString();

  let number: string;
  try {
    number = await nextOrderNumber();
    await db.runTransaction(async (tx) => {
      // Firestore requires every read in a transaction to happen before every write.
      const snaps = await Promise.all(decrements.map((d) => tx.get(items_.doc(d.sku))));

      const writes: { ref: FirebaseFirestore.DocumentReference; data: Record<string, unknown> }[] = [];
      snaps.forEach((snap, i) => {
        const d = decrements[i];
        if (!snap.exists) throw new Error("A product in your cart is no longer available.");
        const doc = snap.data() as Record<string, unknown>;
        const label = String(doc.nameEN || d.sku);

        if (d.variantId) {
          const variants = ((doc.variants || []) as Record<string, unknown>[]).slice();
          const vi = variants.findIndex((v) => "v-" + String(v.sku || "").toLowerCase() === d.variantId);
          if (vi < 0) throw new Error(`Please choose options for ${label}.`);
          const have = Number(variants[vi].stock) || 0;
          if (have < d.qty) throw new Error(`Not enough stock for ${label} (${have} left).`);
          variants[vi] = { ...variants[vi], stock: have - d.qty };
          writes.push({ ref: snap.ref, data: { variants } });
        } else {
          const have = Number(doc.stock) || 0;
          if (have < d.qty) throw new Error(`Not enough stock for ${label} (${have} left).`);
          writes.push({ ref: snap.ref, data: { stock: have - d.qty } });
        }
      });

      for (const w of writes) tx.set(w.ref, w.data, { merge: true });

      const order: Order = {
        id: `o-${number}`,
        number,
        customer: { name, phone, city, address, note },
        items,
        subtotal: Math.round(subtotal * 100) / 100,
        deliveryFee: Math.round(delivery * 100) / 100,
        total,
        payment,
        status: "new",
        createdAt: now,
        history: [{ status: "new", at: now }],
      };
      // The order is written INSIDE the transaction with the stock. Either both land or neither
      // does; the old build could decrement stock and then fail to record the order.
      tx.set(db.collection("orders").doc(number), order);
    });
  } catch (e) {
    const msg = (e as Error).message || "Could not place the order.";
    return bad(msg, /stock|available|options/i.test(msg) ? 400 : 502);
  }

  return NextResponse.json({
    number,
    total,
    payment,
    cliqAlias: payment === "cliq" ? s.cliqAlias || "" : "",
  });
}
