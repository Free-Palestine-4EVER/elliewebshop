import { NextResponse } from "next/server";
import { gateBlocked } from "@/lib/gate";
import { loadStore } from "@/lib/firestore";

/* Resolve a handful of product ids.
 *
 * The cart lives in localStorage, so only the browser knows what is in it. Rather than ship the
 * whole 240-product catalog to every page so the cart page can look three of them up — which is
 * what the old build did — the cart asks for exactly the ids it holds and gets back only those,
 * with prices and stock read from the catalog rather than remembered from whenever they were added.
 */

export const dynamic = "force-dynamic";

const MAX_IDS = 40;

export async function GET(req: Request) {
  const blocked = await gateBlocked();
  if (blocked) return blocked;

  const url = new URL(req.url);
  const ids = (url.searchParams.get("ids") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_IDS);

  if (!ids.length) return NextResponse.json({ products: [] });

  const store = await loadStore();
  const wanted = new Set(ids);
  const products = store.products
    .filter((p) => wanted.has(p.id))
    .map((p) => ({
      id: p.id,
      name_en: p.name_en,
      name_ar: p.name_ar || "",
      price: p.price,
      salePrice: p.salePrice ?? null,
      stock: p.stock ?? 0,
      type: p.type || "simple",
      images: (p.images || []).slice(0, 1),
      variants: (p.variants || []).map((v) => ({
        id: v.id,
        options: v.options,
        price: v.price,
        salePrice: v.salePrice ?? null,
        stock: v.stock ?? 0,
        image: v.image || "",
      })),
    }));

  return NextResponse.json({ products });
}
