import type { Category, Lang, Product, Variant } from "./types";

/* Money, names and stock — ported from store.js unchanged in behaviour.
 *
 * One caution that did not exist in the browser build: these run on the SERVER and again during
 * hydration, so they must be deterministic. `toLocaleString` with an explicit locale is (Node
 * ships full ICU); `toLocaleString()` with no locale is not, because it would follow the host's
 * locale on the server and the visitor's in the browser, and React would report a hydration
 * mismatch on every price on the page.
 */

export function money(n: number, lang: Lang): string {
  const rounded = Math.round(n * 100) / 100;
  return rounded.toLocaleString(lang === "ar" ? "ar-JO" : "en-US") + " JD";
}

export interface Price {
  now: number;
  base: number;
  /** null when nothing is discounted. `0` and `""` both count as "no sale", as in the Python shop. */
  sale: number | null;
}

export function priceOf(p: Product, v?: Variant | null): Price {
  const base = v ? (v.price ?? p.price) : p.price;
  let sale = v ? v.salePrice : p.salePrice;
  if (sale === 0 || sale === "" || sale == null) sale = null;
  return { now: sale != null ? (sale as number) : base, base, sale: (sale as number | null) };
}

export const nameOf = (x: Product, isAr: boolean) => (isAr && x.name_ar ? x.name_ar : x.name_en);
export const catName = (c: Category, isAr: boolean) => (isAr && c.name_ar ? c.name_ar : c.name_en);
export const variantName = (v: Variant, isAr: boolean) =>
  (isAr && v.name_ar ? v.name_ar : v.name_en) || "";

export function stockOf(p: Product): number {
  if (p.type === "variable") return (p.variants || []).reduce((s, v) => s + (v.stock || 0), 0);
  return p.stock || 0;
}

export function descOf(p: Product, isAr: boolean): string {
  return (isAr && p.desc_ar ? p.desc_ar : p.desc_en) || "";
}
