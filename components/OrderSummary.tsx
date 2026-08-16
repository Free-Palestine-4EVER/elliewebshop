"use client";

import Pic from "./Pic";
import { money } from "@/lib/format";
import { SIZES } from "@/lib/img";
import { deliveryFor, type CartLine } from "@/lib/use-cart-lines";
import type { Lang } from "@/lib/types";

/* The receipt. One component, used by /cart and /checkout, so the totals a customer reads while
 * deciding are literally the same code as the totals they read while paying.
 */

export interface SummaryLabels {
  summary: string;
  subtotal: string;
  delivery: string;
  free: string;
  total: string;
  /** "Free delivery over {n} JD" — the {n} is filled from settings, never typed into the copy. */
  free_note: string;
  /** "You are {x} away from free delivery." */
  meter_away: string;
  meter_done: string;
}

export default function OrderSummary({
  lines,
  lang,
  isAr,
  labels,
  fee,
  freeOver,
  showItems = true,
  heading = true,
}: {
  lines: CartLine[];
  lang: Lang;
  isAr: boolean;
  labels: SummaryLabels;
  fee: number;
  freeOver: number;
  showItems?: boolean;
  heading?: boolean;
}) {
  const subtotal = lines.reduce((s, l) => s + l.price * l.item.qty, 0);
  const d = deliveryFor(subtotal, fee, freeOver);

  return (
    <div className="sum-card">
      {heading ? <h3>{labels.summary}</h3> : null}

      {showItems ? (
        <div className="sum-lines">
          {lines.map((l) => (
            <div className="sum-line" key={`${l.item.productId}:${l.item.variantId}`}>
              <span className="sum-thumb">
                {l.image ? <Pic src={l.image} sizes={SIZES.line} max={256} alt="" /> : null}
                <span className="sum-qty">{l.item.qty}</span>
              </span>
              <span className="sum-name">
                {isAr && l.product.name_ar ? l.product.name_ar : l.product.name_en}
                {l.variantLabel ? <span className="sum-var">{l.variantLabel}</span> : null}
              </span>
              <span className="sum-price" dir="ltr">
                {money(l.price * l.item.qty, lang)}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {showItems ? <div className="sum-rule" /> : null}

      <div className="sum-row">
        <span>{labels.subtotal}</span>
        <span dir="ltr">{money(subtotal, lang)}</span>
      </div>
      <div className={`sum-row${d.delivery === 0 ? " free" : ""}`}>
        <span>{labels.delivery}</span>
        <span dir="ltr">{d.delivery === 0 ? labels.free : money(d.delivery, lang)}</span>
      </div>

      <div className="sum-total">
        <span className="l">{labels.total}</span>
        <span className="v" dir="ltr">
          {money(d.total, lang)}
        </span>
      </div>

      {/* The meter states the real remaining amount against the real threshold from settings. It is
          the one persuasive device here and it cannot go stale, because raising the threshold in
          admin changes this sentence too. */}
      <div className={`meter${d.qualifies ? " done" : ""}`}>
        <p>
          {d.qualifies ? (
            labels.meter_done
          ) : (
            <>
              {labels.meter_away.split("{x}")[0]}
              <b dir="ltr">{money(d.remaining, lang)}</b>
              {labels.meter_away.split("{x}")[1] ?? ""}
            </>
          )}
        </p>
        <div className="track">
          <div className="fill" style={{ width: `${Math.round(d.progress * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}
