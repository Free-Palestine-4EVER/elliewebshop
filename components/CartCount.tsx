"use client";

import { useEffect, useState } from "react";
import { cartCount, onCartChange } from "@/lib/cart";

/* The little number on the cart chip.
 *
 * It renders 0 on the server and fills in after mount, on purpose: the cart lives in localStorage,
 * which the server cannot read, so rendering anything else would be a hydration mismatch on every
 * page load. The number is the only part of the header that behaves this way — everything around
 * it is server-rendered.
 */
export default function CartCount({ className = "n" }: { className?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const sync = () => setN(cartCount());
    sync();
    return onCartChange(sync);
  }, []);
  return <span className={className}>{n}</span>;
}
