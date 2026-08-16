import { NextResponse } from "next/server";
import { gateBlocked } from "@/lib/gate";
import { loadOrder } from "@/lib/firestore";
import { clientIp, rateLimited } from "@/lib/rate-limit";

/* Order tracking.
 *
 * The order number alone is not enough to see an order: numbers are sequential (AE-1001, AE-1002),
 * so anybody could walk the whole list and read every customer's name, address and phone. The
 * phone number the order was placed with has to match, compared on digits only so that
 * "+962 79 …", "0079…" and "079…" are the same phone to a customer typing it from memory.
 *
 * Rate limited for the same reason: without it the phone check is only as strong as the patience
 * required to guess one.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const blocked = await gateBlocked();
  if (blocked) return blocked;

  if (rateLimited("track:" + clientIp(req), 30, 600)) {
    return NextResponse.json({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 });
  }

  const url = new URL(req.url);
  const number = (url.searchParams.get("number") || "").trim().toUpperCase();
  const phone = (url.searchParams.get("phone") || "").replace(/\D/g, "");

  if (!number || phone.length < 8) return NextResponse.json({ error: "not found" }, { status: 404 });

  const order = await loadOrder(number);
  if (!order) return NextResponse.json({ error: "not found" }, { status: 404 });

  const stored = String(order.customer?.phone || "").replace(/\D/g, "");
  // Compare the last 8 digits: a customer who typed a country code when ordering and left it off
  // when tracking (or the reverse) is the same person, and telling them "not found" for that is a
  // support call the shop does not need.
  if (!stored || stored.slice(-8) !== phone.slice(-8)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  // Deliberately NOT the whole order document: the address and the note are not needed to draw a
  // progress timeline, and an endpoint guarded by a phone number should hand back the least it can.
  return NextResponse.json({
    number: order.number,
    status: order.status,
    total: order.total,
    createdAt: order.createdAt,
    history: order.history || [],
    items: (order.items || []).map((i) => ({ name: i.name, name_ar: i.name_ar, qty: i.qty })),
  });
}
