"use client";

import { useState } from "react";
import Pic from "./Pic";
import { toast } from "./Toast";
import { cartAdd } from "@/lib/cart";
import { money, priceOf } from "@/lib/format";
import { SIZES } from "@/lib/img";
import type { Lang, Product, Variant } from "@/lib/types";

/* The buying half of the product page: gallery, variant matrix, quantity, add to cart.
 *
 * This is the one genuinely interactive block on the storefront, so it is the one place that has
 * to be a client component. Everything around it — the breadcrumb, the description, the related
 * grid, the structured data — is rendered on the server.
 */

interface Attr {
  name: string;
  values: string[];
}

export interface DetailLabels {
  choose: string;
  in_stock: string;
  out_stock: string;
  low_stock: string;
  add_to_cart: string;
  added: string;
  qty_dec: string;
  qty_inc: string;
  qty_label: string;
  sku: string;
}

export default function ProductDetail({
  p,
  lang,
  brandLine,
  name,
  desc,
  labels,
}: {
  p: Product;
  lang: Lang;
  brandLine: string;
  name: string;
  desc: string;
  labels: DetailLabels;
}) {
  const [selImg, setSelImg] = useState(0);
  const [selOpts, setSelOpts] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);

  const variants: Variant[] = p.variants || [];
  const attrs: Attr[] = ((p as unknown as { attributes?: Attr[] }).attributes || []).filter(
    (a) => a?.name && (a.values || []).length,
  );
  const isVar = p.type === "variable" && attrs.length > 0 && variants.length > 0;

  const opts = (v: Variant) => (v.options || {}) as Record<string, string>;

  const currentVariant = (): Variant | null => {
    if (!isVar) return null;
    if (Object.keys(selOpts).length !== attrs.length) return null;
    return variants.find((v) => attrs.every((a) => opts(v)[a.name] === selOpts[a.name])) || null;
  };

  /** Available if some variant carrying this value — together with everything else currently
   *  selected — actually has stock. Greying out the impossible combinations is what stops a
   *  customer picking "Large / Red" only to be told at the end that it does not exist. */
  const optionAvailable = (attrName: string, value: string) =>
    variants.some((v) => {
      if (opts(v)[attrName] !== value) return false;
      for (const a of attrs) {
        if (a.name === attrName) continue;
        if (selOpts[a.name] && opts(v)[a.name] !== selOpts[a.name]) return false;
      }
      return (v.stock || 0) > 0;
    });

  const cv = currentVariant();
  const pr = priceOf(p, cv);
  const stock = isVar ? (cv ? cv.stock ?? 0 : null) : p.stock ?? 0;

  const imgs = (() => {
    const list = (p.images || []).slice();
    if (cv?.image && !list.includes(cv.image)) list.unshift(cv.image);
    return list.length ? list : [""];
  })();
  const idx = selImg >= imgs.length ? 0 : selImg;

  const canAdd = isVar ? !!(cv && (cv.stock || 0) > 0) : (p.stock || 0) > 0;
  const sku = cv?.sku || p.sku || "";

  return (
    <section className="pd" id="pd">
      <div className="gallery">
        <div className="main">
          {imgs[idx] ? (
            <Pic src={imgs[idx]} sizes={SIZES.product} max={1080} alt={name} priority />
          ) : null}
        </div>
        {imgs.length > 1 ? (
          <div className="thumbs">
            {imgs.map((u, i) => (
              <button key={u || i} className={i === idx ? "on" : ""} onClick={() => setSelImg(i)}>
                {u ? <Pic src={u} sizes={SIZES.thumb} max={128} alt="" /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div>
        {brandLine ? <div className="brand">{brandLine}</div> : null}
        <h1>{name}</h1>
        <div className="price">
          {pr.sale != null ? <s dir="ltr">{money(pr.base, lang)}</s> : null}
          <span dir="ltr">{money(pr.now, lang)}</span>
        </div>

        {stock === null ? (
          <div className="stockline">{labels.choose} ↓</div>
        ) : stock <= 0 ? (
          <div className="stockline out">✗ {labels.out_stock}</div>
        ) : stock <= 5 ? (
          <div className="stockline low">⚠ {labels.low_stock.replace("{n}", String(stock))}</div>
        ) : (
          <div className="stockline ok">✓ {labels.in_stock}</div>
        )}

        {attrs.map((a) => (
          <div className="optgroup" key={a.name}>
            <div className="lbl">{a.name}</div>
            <div className="optrow">
              {a.values.map((v) => {
                const on = selOpts[a.name] === v;
                return (
                  <button
                    key={v}
                    className={`opt ${on ? "on" : ""}`}
                    disabled={!optionAvailable(a.name, v)}
                    onClick={() =>
                      setSelOpts((prev) => {
                        const next = { ...prev };
                        // Tapping the selected value again clears it, which is how a customer
                        // backs out of a choice without reloading the page.
                        if (next[a.name] === v) delete next[a.name];
                        else next[a.name] = v;
                        return next;
                      })
                    }
                  >
                    {v}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div className="qtyrow">
          <div className="qty">
            <button type="button" aria-label={labels.qty_dec} onClick={() => setQty((q) => Math.max(1, q - 1))}>
              −
            </button>
            <input
              value={qty}
              inputMode="numeric"
              aria-label={labels.qty_label}
              onChange={(e) => setQty(Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)))}
            />
            <button type="button" aria-label={labels.qty_inc} onClick={() => setQty((q) => Math.min(50, q + 1))}>
              +
            </button>
          </div>
          <button
            className="btn big"
            disabled={!canAdd}
            onClick={() => {
              if (isVar) {
                const v = currentVariant();
                if (!v) {
                  toast(labels.choose + " ↑");
                  return;
                }
                cartAdd(p.id, v.id, qty);
              } else {
                cartAdd(p.id, "", qty);
              }
              toast("✓ " + labels.added);
            }}
          >
            🛒 {labels.add_to_cart}
          </button>
        </div>

        {desc ? <div className="desc">{desc}</div> : null}
        {sku ? (
          <div className="meta-line">
            {labels.sku}: {sku}
          </div>
        ) : null}
      </div>
    </section>
  );
}
