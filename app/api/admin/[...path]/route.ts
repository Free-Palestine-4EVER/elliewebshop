import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createHash } from "node:crypto";
import { ADMIN_COOKIE } from "@/lib/constants";
import { ADMIN_TTL_SECONDS, mintAdminToken, passcodeMatches, verifyAdminToken } from "@/lib/admin-auth";
import { validateCopy } from "@/lib/validate-copy";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { stockOf } from "@/lib/format";
import {
  deleteProduct,
  getDb,
  isWritable,
  loadAllProducts,
  loadCategoriesRaw,
  loadOrder,
  loadOrders,
  loadSettingsRaw,
  saveCategories,
  saveProduct,
  saveSettings,
  setOrderStatus,
} from "@/lib/firestore";
import type { Category, Order, OrderStatus, Product, Settings } from "@/lib/types";

/* The admin API.
 *
 * One catch-all rather than a dozen route files, because the surface is fixed: it is exactly the
 * set of calls `public/admin/index.html` makes, and that page is being served UNCHANGED. Keeping
 * the request and response shapes identical is the whole reason the 1,400-line admin did not have
 * to be rewritten to move the shop off Python.
 */

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
const deny = () => json({ error: "unauthorized" }, 401);

async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return verifyAdminToken(jar.get(ADMIN_COOKIE)?.value);
}

/** Every admin write invalidates the cached storefront, so an edit is visible on the shop
 *  immediately instead of up to `revalidate` seconds later. Without this the owner changes a price,
 *  reloads the shop, sees the old one, and changes it again. */
function refreshStorefront() {
  for (const p of ["/", "/shop", "/cart", "/track"]) revalidatePath(p);
  revalidatePath("/product/[id]", "page");
}

// ── GET ──────────────────────────────────────────────────────────────────────────────────────

export async function GET(_req: Request, { params }: Ctx) {
  const { path } = await params;
  const [head, id] = path;

  if (!(await isAdmin())) return deny();

  if (head === "me") {
    // The admin shows a standing banner when writes are not reaching Firestore. It was permanently
    // red on the old shop because the rules refused every write; it reports the truth here.
    const writable = await isWritable();
    return json({
      ok: true,
      sync: {
        remote: writable,
        degraded: !writable,
        message: writable
          ? "Saving to Firestore."
          : "Not connected to Firestore: this server has no service-account credentials, so changes cannot be saved.",
      },
    });
  }

  if (head === "overview") {
    const [orders, prods] = await Promise.all([loadOrders(), loadAllProducts()]);
    const today = new Date().toISOString().slice(0, 10);
    const active = orders.filter((o) => o.status !== "cancelled");
    const low = prods
      .filter((p) => (p as { status?: string }).status !== "hidden" && stockOf(p) <= 5)
      .map((p) => ({ id: p.id, name: p.name_en || "", stock: stockOf(p) }))
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 8);

    const round2 = (n: number) => Math.round(n * 100) / 100;
    return json({
      ordersToday: active.filter((o) => String(o.createdAt).startsWith(today)).length,
      revenueToday: round2(
        active.filter((o) => String(o.createdAt).startsWith(today)).reduce((s, o) => s + o.total, 0),
      ),
      ordersNew: orders.filter((o) => o.status === "new").length,
      revenueAll: round2(active.reduce((s, o) => s + o.total, 0)),
      ordersAll: active.length,
      products: prods.length,
      productsActive: prods.filter((p) => (p as { status?: string }).status !== "hidden").length,
      lowStock: low,
      recentOrders: orders.slice(0, 8),
    });
  }

  if (head === "products") return json(await loadAllProducts());

  if (head === "categories") {
    const cats = await loadCategoriesRaw();
    return json([...cats].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0)));
  }

  if (head === "settings") return json(await loadSettingsRaw());

  if (head === "orders") {
    if (id) {
      const o = await loadOrder(decodeURIComponent(id));
      return o ? json(o) : json({ error: "not found" }, 404);
    }
    return json(await loadOrders());
  }

  return json({ error: "not found" }, 404);
}

// ── POST ─────────────────────────────────────────────────────────────────────────────────────

export async function POST(req: Request, { params }: Ctx) {
  const { path } = await params;
  const [head] = path;

  // Login is the one POST that must work while signed out.
  if (head === "login") {
    // Brute-force guard: the passcode is short and human-chosen by design.
    if (rateLimited("login:" + clientIp(req), 8, 600)) {
      return json({ error: "Too many attempts. Please wait a few minutes." }, 429);
    }
    const body = (await req.json().catch(() => ({}))) as { passcode?: string };
    if (!(await passcodeMatches(String(body.passcode || "")))) {
      return json({ error: "Wrong passcode." }, 401);
    }
    const res = json({ ok: true });
    res.cookies.set(ADMIN_COOKIE, mintAdminToken(), {
      path: "/",
      maxAge: ADMIN_TTL_SECONDS,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  }

  if (head === "logout") {
    const res = json({ ok: true });
    res.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  }

  if (!(await isAdmin())) return deny();

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (head === "upload") return uploadImage(body);

  if (head === "products") {
    const p = cleanProduct(body);
    if (!p.sku) return json({ error: "A product needs an SKU." }, 400);
    p.id = "p-" + p.sku.toLowerCase().replace(/_/g, "-");
    try {
      await saveProduct(p);
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    refreshStorefront();
    return json(p);
  }

  if (head === "categories") {
    const cats = await loadCategoriesRaw();
    const c: Category = {
      id: "c-" + createHash("sha1").update(String(body.name_en || "") + Date.now()).digest("hex").slice(0, 8),
      name_en: String(body.name_en || "").trim() || "Category",
      name_ar: String(body.name_ar || "").trim(),
      emoji: String(body.emoji || "🐾").trim() || "🐾",
      order: Number(body.order) || cats.length + 1,
    };
    try {
      await saveCategories([...cats, c]);
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    refreshStorefront();
    return json(c);
  }

  return json({ error: "not found" }, 404);
}

// ── PUT ──────────────────────────────────────────────────────────────────────────────────────

export async function PUT(req: Request, { params }: Ctx) {
  const { path } = await params;
  const [head, id] = path;

  if (!(await isAdmin())) return deny();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (head === "settings") {
    // Server-side placeholder guard. The admin blocks this too, but a direct PUT would otherwise
    // store "Free delivery over JD" and quietly delete the threshold from the page.
    const err = validateCopy(body.copy as Settings["copy"]);
    if (err) return json({ error: err }, 400);

    try {
      await saveSettings(body as Settings);
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    refreshStorefront();
    return json(await loadSettingsRaw());
  }

  if (head === "products" && id) {
    const existing = (await loadAllProducts()).find((p) => p.id === decodeURIComponent(id));
    if (!existing) return json({ error: "not found" }, 404);
    const p = cleanProduct(body);
    p.id = existing.id;
    // The SKU is the Firestore document id. Letting an edit change it would write a SECOND document
    // and leave the original behind as a duplicate, so it is pinned to what is already stored.
    p.sku = existing.sku || p.sku;
    try {
      await saveProduct(p);
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    refreshStorefront();
    return json(p);
  }

  if (head === "categories" && id) {
    const cats = await loadCategoriesRaw();
    const cid = decodeURIComponent(id);
    const next = cats.map((c) => {
      if (c.id !== cid) return c;
      const updated: Category = {
        ...c,
        name_en: String(body.name_en ?? c.name_en).trim(),
        name_ar: String(body.name_ar ?? c.name_ar ?? "").trim(),
        emoji: String(body.emoji ?? c.emoji ?? "🐾").trim() || "🐾",
        order: Number(body.order ?? c.order ?? 0),
      };
      // Only touched when the caller actually sends the key, so a client that knows nothing about
      // category photographs cannot wipe one by saving a name.
      if ("image" in body) updated.image = String(body.image || "").trim();
      return updated;
    });
    if (!next.some((c) => c.id === cid)) return json({ error: "not found" }, 404);
    try {
      await saveCategories(next);
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    refreshStorefront();
    return json(next.find((c) => c.id === cid));
  }

  return json({ error: "not found" }, 404);
}

// ── PATCH (order status) ─────────────────────────────────────────────────────────────────────

export async function PATCH(req: Request, { params }: Ctx) {
  const { path } = await params;
  const [head, id] = path;

  if (!(await isAdmin())) return deny();
  if (head !== "orders" || !id) return json({ error: "not found" }, 404);

  const body = (await req.json().catch(() => ({}))) as { status?: string };
  const allowed: OrderStatus[] = ["new", "preparing", "delivered", "cancelled"];
  const status = body.status as OrderStatus;
  if (!allowed.includes(status)) return json({ error: "bad status" }, 400);

  const number = decodeURIComponent(id);
  const order = await loadOrder(number);
  if (!order) return json({ error: "not found" }, 404);

  try {
    await setOrderStatus(number, status);
    // The customer's tracking page reads this history, so the timestamp has to be recorded, not
    // just the current status.
    const db = await getDb();
    if (db) {
      const history = [...(order.history || []), { status, at: new Date().toISOString() }];
      await db.collection("orders").doc(number).update({ history });
    }
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }

  return json({ ...order, status } as Order);
}

// ── DELETE ───────────────────────────────────────────────────────────────────────────────────

export async function DELETE(_req: Request, { params }: Ctx) {
  const { path } = await params;
  const [head, id] = path;

  if (!(await isAdmin())) return deny();
  if (!id) return json({ error: "not found" }, 404);

  if (head === "products") {
    const p = (await loadAllProducts()).find((x) => x.id === decodeURIComponent(id));
    if (!p) return json({ error: "not found" }, 404);
    try {
      await deleteProduct(p.sku || p.id);
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    refreshStorefront();
    return json({ ok: true });
  }

  if (head === "categories") {
    const cats = await loadCategoriesRaw();
    const cid = decodeURIComponent(id);
    try {
      await saveCategories(cats.filter((c) => c.id !== cid));
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
    refreshStorefront();
    return json({ ok: true });
  }

  return json({ error: "not found" }, 404);
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : fallback;
}

/** Normalise whatever the admin form posted into the product shape the catalog mapper expects.
 *  Never trust the client's own `id`: it is derived from the SKU so the Firestore document id and
 *  the storefront id cannot drift apart. */
function cleanProduct(b: Record<string, any>): Product {
  const variants = Array.isArray(b.variants) ? b.variants : [];
  return {
    id: "",
    sku: String(b.sku || "").trim(),
    name_en: String(b.name_en || "").trim(),
    name_ar: String(b.name_ar || "").trim(),
    desc_en: String(b.desc_en || "").trim(),
    desc_ar: String(b.desc_ar || "").trim(),
    brand: String(b.brand || "").trim(),
    categoryId: String(b.categoryId || "").trim(),
    category: String(b.category || "").trim(),
    price: num(b.price),
    salePrice: b.salePrice === "" || b.salePrice == null ? null : num(b.salePrice),
    stock: Math.max(0, Math.round(num(b.stock))),
    images: (Array.isArray(b.images) ? b.images : []).map(String).filter(Boolean),
    status: b.status === "hidden" ? "hidden" : "active",
    featured: !!b.featured,
    badge: String(b.badge || "").trim(),
    tags: (Array.isArray(b.tags) ? b.tags : []).map(String),
    type: variants.length ? "variable" : "simple",
    attributes: Array.isArray(b.attributes) ? b.attributes : [],
    variants: variants.map((v: any) => ({
      id: "v-" + String(v.sku || "").toLowerCase(),
      sku: String(v.sku || "").trim(),
      options: v.options || {},
      price: num(v.price),
      salePrice: v.salePrice === "" || v.salePrice == null ? null : num(v.salePrice),
      stock: Math.max(0, Math.round(num(v.stock))),
      image: String(v.image || ""),
    })),
    symbolName: String(b.symbolName || ""),
    paletteIndex: Math.round(num(b.paletteIndex)),
  } as Product;
}

const EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

/** Base64 data URL in, public URL out — the same `{name, dataUrl}` → `{url}` contract the admin
 *  already speaks. It goes to Firebase Storage, never to local disk: Cloud Run's filesystem is
 *  ephemeral, so a file written there vanishes with the instance and the product loses its photo.
 *
 *  SVG is NOT accepted, though the old shop took it. An SVG can carry script, and these files are
 *  served from the site's own origin — an admin upload should not be able to become stored XSS. */
async function uploadImage(body: Record<string, unknown>) {
  const dataUrl = String(body.dataUrl || "");
  // `[\s\S]` rather than `.` with the `s` flag: the base64 payload of a large image contains
  // newlines, and the `s` flag needs an ES2018 target this project does not set.
  const m = /^data:([\w/+.-]+);base64,([\s\S]+)$/.exec(dataUrl);
  if (!m) return json({ error: "bad data url" }, 400);

  const ctype = m[1];
  const ext = EXT[ctype];
  if (!ext) return json({ error: "unsupported type" }, 400);

  const raw = Buffer.from(m[2], "base64");
  if (raw.length > 8_000_000) return json({ error: "file too large (max 8MB)" }, 400);

  const base = String(body.name || "file").replace(/[^\w.-]/g, "_").replace(/\.[^.]*$/, "").slice(0, 40) || "img";
  const name = `${base}-${createHash("sha1").update(raw).digest("hex").slice(0, 8)}${ext}`;

  const db = await getDb();
  if (!db) {
    return json(
      { error: "Cannot upload: this server has no service-account credentials for Firebase Storage." },
      502,
    );
  }

  try {
    const { getStorage } = await import("firebase-admin/storage");
    const bucket = getStorage().bucket("ellie-lubb.firebasestorage.app");
    const file = bucket.file(`products/${name}`);
    await file.save(raw, {
      contentType: ctype,
      // Uploaded images are content-addressed by their own SHA, so the bytes behind a URL never
      // change and a long cache is safe.
      metadata: { cacheControl: "public, max-age=31536000, immutable" },
      resumable: false,
    });
    await file.makePublic();
    return json({ url: `https://storage.googleapis.com/${bucket.name}/products/${name}` });
  } catch (e) {
    return json({ error: `Upload failed: ${(e as Error).message}` }, 502);
  }
}
