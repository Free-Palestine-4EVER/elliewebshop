"use client";

import { CART_KEY } from "./constants";

/* The cart. Still localStorage under the same `ae_cart` key and the same item shape as the Python
 * shop, deliberately: a customer who had things in their basket before this rebuild still has them
 * afterwards. A server-side cart would need an identity we do not ask for, on a shop whose entire
 * checkout is a name and a phone number.
 */

export interface CartItem {
  productId: string;
  variantId: string;
  qty: number;
}

const EVENT = "ae:cart";

export function cartGet(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function cartSet(items: CartItem[]) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  // The header count, the drawer count and the cart page are three separate React trees. A custom
  // event is what keeps them in step without hoisting the cart into a context that every page
  // would have to be a client component to read.
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function cartAdd(productId: string, variantId = "", qty = 1) {
  const c = cartGet();
  const hit = c.find((i) => i.productId === productId && (i.variantId || "") === (variantId || ""));
  if (hit) hit.qty += qty;
  else c.push({ productId, variantId: variantId || "", qty });
  cartSet(c);
}

export function cartRemove(productId: string, variantId = "") {
  cartSet(cartGet().filter((i) => !(i.productId === productId && (i.variantId || "") === variantId)));
}

export function cartSetQty(productId: string, variantId: string, qty: number) {
  if (qty <= 0) return cartRemove(productId, variantId);
  const c = cartGet();
  const hit = c.find((i) => i.productId === productId && (i.variantId || "") === (variantId || ""));
  if (hit) hit.qty = qty;
  cartSet(c);
}

export function cartClear() {
  cartSet([]);
}

export function cartCount(items = cartGet()): number {
  return items.reduce((s, i) => s + i.qty, 0);
}

export function onCartChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  // `storage` fires only in OTHER tabs, which is exactly the case the custom event cannot cover:
  // two tabs of the shop open, something added in one of them.
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

export const CART_EVENT = EVENT;
