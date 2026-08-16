"use client";

import Link from "next/link";
import Pic from "./Pic";
import EmptyState from "./EmptyState";
import OrderSummary, { type SummaryLabels } from "./OrderSummary";
import { money } from "@/lib/format";
import { SIZES } from "@/lib/img";
import { useCartLines } from "@/lib/use-cart-lines";
import type { Lang } from "@/lib/types";

/* /cart — review the basket. One job.
 *
 * The old version put the whole checkout form in a sidebar next to this list, so the page asked a
 * customer to review AND fill in five fields AND choose a payment method, all at once, with the
 * form squeezed into the narrowest column. Deciding and paying are now separate pages; everything
 * here exists to answer "is this what I want?" and then get out of the way.
 */

export interface CartLabels extends SummaryLabels {
  title: string;
  count_one: string;
  count_many: string;
  cart_empty: string;
  cart_empty_d: string;
  go_shop: string;
  checkout: string;
  keep_shopping: string;
  remove: string;
  qty_dec: string;
  qty_inc: string;
  qty_label: string;
  trust_cod: string;
  trust_call: string;
  trust_amman: string;
}

export default function CartView({
  lang,
  isAr,
  labels,
  fee,
  freeOver,
  emptyArt,
}: {
  lang: Lang;
  isAr: boolean;
  labels: CartLabels;
  fee: number;
  freeOver: number;
  emptyArt: string;
}) {
  const cart = useCartLines();

  // Still resolving: render nothing rather than flashing "your cart is empty" at somebody who has
  // six things in it.
  if (cart.loading) return <div className="cart2" />;

  if (!cart.lines.length) {
    return (
      <div className="cart2" style={{ gridTemplateColumns: "1fr" }}>
        <EmptyState
          art={emptyArt}
          emoji="🛒"
          title={labels.cart_empty}
          sub={labels.cart_empty_d}
          ctaText={labels.go_shop}
          ctaHref="/shop"
        />
      </div>
    );
  }

  return (
    <div className="cart2">
      <div>
        <div className="lines">
          {cart.lines.map((l) => (
            <div className="line" key={`${l.item.productId}:${l.item.variantId}`}>
              <Link className="line-img" href={`/product/${encodeURIComponent(l.product.id)}`}>
                {l.image ? <Pic src={l.image} sizes={SIZES.line} max={256} alt="" /> : null}
              </Link>

              <div className="line-b">
                <h4>{isAr && l.product.name_ar ? l.product.name_ar : l.product.name_en}</h4>
                {l.variantLabel ? <div className="v">{l.variantLabel}</div> : null}
                <div className="unit" dir="ltr">
                  {money(l.price, lang)}
                </div>
              </div>

              <div className="line-r">
                <div className="qstep">
                  <button
                    type="button"
                    aria-label={labels.qty_dec}
                    disabled={l.item.qty <= 1}
                    onClick={() => cart.setQty(l.index, l.item.qty - 1)}
                  >
                    −
                  </button>
                  <input
                    value={l.item.qty}
                    inputMode="numeric"
                    aria-label={labels.qty_label}
                    onChange={(e) => cart.setQty(l.index, parseInt(e.target.value, 10) || 1)}
                  />
                  <button
                    type="button"
                    aria-label={labels.qty_inc}
                    // Stopping at real stock is the difference between a cart that lets you order
                    // eight of something and a checkout that then refuses the whole order.
                    disabled={l.item.qty >= l.max}
                    onClick={() => cart.setQty(l.index, l.item.qty + 1)}
                  >
                    +
                  </button>
                </div>
                <span className="line-sum" dir="ltr">
                  {money(l.price * l.item.qty, lang)}
                </span>
                <button className="rm2" onClick={() => cart.remove(l.index)}>
                  {labels.remove}
                </button>
              </div>
            </div>
          ))}
        </div>

        <Link className="keep" href="/shop">
          ← {labels.keep_shopping}
        </Link>
      </div>

      <aside className="cart2-side">
        <OrderSummary
          lines={cart.lines}
          lang={lang}
          isAr={isAr}
          labels={labels}
          fee={fee}
          freeOver={freeOver}
          showItems={false}
        />

        <Link className="btn big wide" href="/checkout">
          {labels.checkout}
        </Link>

        <div className="cart2-trust">
          <div>
            <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="2.5" y="5" width="15" height="10" rx="1.5" />
              <circle cx="10" cy="10" r="2.2" />
            </svg>
            {labels.trust_cod}
          </div>
          <div>
            <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M6.4 3.4 8 6.6 6.4 8.2a9.4 9.4 0 0 0 5.4 5.4l1.6-1.6 3.2 1.6v2.6c0 .6-.5 1-1.1 1C8.7 16.8 3.2 11.3 3.2 4.5c0-.6.4-1.1 1-1.1z" />
            </svg>
            {labels.trust_call}
          </div>
          <div>
            <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h9v6H3zM12 9h3l2.5 2.5V13H12z" />
              <circle cx="6" cy="14.5" r="1.2" />
              <circle cx="14.5" cy="14.5" r="1.2" />
            </svg>
            {labels.trust_amman}
          </div>
        </div>
      </aside>
    </div>
  );
}
