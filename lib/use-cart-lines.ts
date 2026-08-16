"use client";

import { useCallback, useEffect, useState } from "react";
import { cartGet, cartSet, onCartChange, type CartItem } from "./cart";
import { priceOf } from "./format";
import type { Product, Variant } from "./types";

/* Resolving the basket into priced lines.
 *
 * Shared by /cart and /checkout so the two can never disagree about what is being bought or what
 * it costs — which is exactly the bug you get when a checkout re-implements the cart's arithmetic.
 *
 * Prices come from the API, not from whatever they were when the item was added, so a price change
 * is reflected before the customer commits rather than after. The order endpoint prices everything
 * a third time from the catalog when it is placed, so nothing here decides what anyone pays.
 */

export interface CartLine {
  index: number;
  item: CartItem;
  product: Product;
  variantLabel: string;
  price: number;
  image: string;
  /** Stock available for this exact product/variant, so the stepper can stop at it. */
  max: number;
}

export interface CartState {
  lines: CartLine[];
  /** null while the products are still being resolved — distinct from "the cart is empty", which
   *  is what makes it possible to avoid flashing the empty state at someone with six items. */
  loading: boolean;
  subtotal: number;
  count: number;
  setQty: (index: number, qty: number) => void;
  remove: (index: number) => void;
  clear: () => void;
}

export function useCartLines(): CartState {
  const [items, setItems] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Product[] | null>(null);

  const load = useCallback(() => {
    const cart = cartGet();
    setItems(cart);
    const ids = [...new Set(cart.map((i) => i.productId))];
    if (!ids.length) {
      setProducts([]);
      return;
    }
    fetch(`/api/products?ids=${encodeURIComponent(ids.join(","))}`)
      .then((r) => r.json())
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]));
  }, []);

  useEffect(() => {
    load();
    // Another tab adding something should be reflected here too.
    return onCartChange(load);
  }, [load]);

  const byId = new Map((products || []).map((p) => [p.id, p]));

  const lines: CartLine[] = items
    .map((item, index) => {
      const product = byId.get(item.productId);
      if (!product) return null;

      let variant: Variant | undefined;
      let variantLabel = "";
      if (item.variantId) {
        variant = (product.variants || []).find((v) => v.id === item.variantId);
        if (!variant) return null;
        variantLabel = Object.entries((variant.options || {}) as Record<string, string>)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" / ");
      }

      return {
        index,
        item,
        product,
        variantLabel,
        price: priceOf(product, variant).now,
        image: variant?.image || (product.images || [])[0] || "",
        max: Math.max(1, Math.min(50, (variant ? variant.stock : product.stock) ?? 50)),
      };
    })
    .filter((l): l is CartLine => l !== null);

  const write = (next: CartItem[]) => {
    setItems(next);
    cartSet(next);
  };

  return {
    lines,
    loading: products === null,
    subtotal: lines.reduce((s, l) => s + l.price * l.item.qty, 0),
    count: lines.reduce((s, l) => s + l.item.qty, 0),
    setQty: (index, qty) => {
      const next = items.slice();
      if (!next[index]) return;
      next[index] = { ...next[index], qty: Math.max(1, Math.min(50, qty || 1)) };
      write(next);
    },
    remove: (index) => write(items.filter((_, i) => i !== index)),
    clear: () => write([]),
  };
}

/** Delivery arithmetic, in one place. Both pages and the order endpoint apply the same rule: free
 *  over the threshold, otherwise the flat fee. */
export function deliveryFor(subtotal: number, fee: number, freeOver: number) {
  const delivery = subtotal >= freeOver ? 0 : fee;
  return {
    delivery,
    total: Math.round((subtotal + delivery) * 100) / 100,
    remaining: Math.max(0, Math.round((freeOver - subtotal) * 100) / 100),
    qualifies: subtotal >= freeOver,
    progress: freeOver > 0 ? Math.min(1, subtotal / freeOver) : 1,
  };
}
