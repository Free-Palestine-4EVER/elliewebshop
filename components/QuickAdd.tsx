"use client";

import { useRouter } from "next/navigation";
import { cartAdd } from "@/lib/cart";
import { toast } from "./Toast";

/* The "+" on a product card.
 *
 * A variable product cannot be added from a grid — there is no way to know which size or colour
 * was meant — so it navigates to the product page instead of guessing. Same behaviour as the old
 * `bindQuickAdd`, which is the one piece of cart logic a customer touches most.
 */
export default function QuickAdd({
  productId,
  variable,
  disabled,
  label,
  added,
}: {
  productId: string;
  variable: boolean;
  disabled: boolean;
  label: string;
  added: string;
}) {
  const router = useRouter();
  return (
    <button
      className="add"
      disabled={disabled}
      aria-label={label}
      onClick={(e) => {
        // The card is a link and this button sits inside it. Both are needed: preventDefault stops
        // the link, stopPropagation stops React's synthetic handler on the way up.
        e.preventDefault();
        e.stopPropagation();
        if (variable) {
          router.push(`/product/${encodeURIComponent(productId)}`);
          return;
        }
        cartAdd(productId, "", 1);
        toast("✓ " + added);
      }}
    >
      +
    </button>
  );
}
