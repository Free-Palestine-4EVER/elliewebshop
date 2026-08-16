"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Pic from "./Pic";
import EmptyState from "./EmptyState";
import { cartGet, cartSet, type CartItem } from "@/lib/cart";
import { money, priceOf } from "@/lib/format";
import { SIZES } from "@/lib/img";
import type { Lang, Product, Variant } from "@/lib/types";

/* The cart and the checkout form.
 *
 * Client-side because the cart is localStorage. The prices shown here are the ones the API returns
 * for the ids in the basket, and the order endpoint prices everything again from the catalog when
 * it is placed — so nothing a customer could edit in this component decides what they pay.
 */

export interface CartLabels {
  cart_empty: string;
  cart_empty_d: string;
  go_shop: string;
  summary: string;
  subtotal: string;
  delivery: string;
  free: string;
  free_note: string;
  total: string;
  your_details: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  note: string;
  payment: string;
  cod: string;
  cliq: string;
  place: string;
  placing: string;
  qty_dec: string;
  qty_inc: string;
  qty_label: string;
  remove: string;
  confirm_t: string;
  confirm_d: string;
  confirm_keep: string;
  cliq_pay: string;
  track: string;
  continue: string;
}

interface Confirmed {
  number: string;
  total: number;
  payment: string;
  cliqAlias: string;
}

const FIELDS = ["name", "phone", "city", "address", "note"] as const;
type Field = (typeof FIELDS)[number];

export default function CartView({
  lang,
  labels,
  freeOver,
  deliveryFee,
  payments,
  emptyArt,
  orderedArt,
  isAr,
}: {
  lang: Lang;
  labels: CartLabels;
  freeOver: number;
  deliveryFee: number;
  payments: { cod: boolean; cliq: boolean };
  emptyArt: string;
  orderedArt: string;
  isAr: boolean;
}) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [payment, setPayment] = useState<"cod" | "cliq">(payments.cod ? "cod" : "cliq");
  const [form, setForm] = useState<Record<Field, string>>({
    name: "",
    phone: "",
    city: "",
    address: "",
    note: "",
  });
  const [err, setErr] = useState("");
  const [placing, setPlacing] = useState(false);
  const [done, setDone] = useState<Confirmed | null>(null);

  // Load the cart, then resolve only the products it references.
  useEffect(() => {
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

  // Typed details survive a reload and a trip back to the shop, which matters most on a phone
  // where a mistyped address means retyping everything. sessionStorage, not localStorage: it is
  // this visit's delivery address, not a stored profile.
  useEffect(() => {
    const saved: Partial<Record<Field, string>> = {};
    for (const k of FIELDS) {
      const v = sessionStorage.getItem("ae_f_" + k);
      if (v) saved[k] = v;
    }
    setForm((f) => ({ ...f, city: isAr ? "عمّان" : "Amman", ...saved }));
  }, [isAr]);

  const setField = (k: Field, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    sessionStorage.setItem("ae_f_" + k, v);
  };

  const update = (next: CartItem[]) => {
    setItems(next);
    cartSet(next);
  };

  if (done) {
    return (
      <div className="confirm">
        {/* The moment the customer has just ordered is the most important frame on the site, and
            it was a 🎉 emoji in a circle. The photograph is the frame; the emoji stays as the
            fallback the image error handler restores. */}
        <Pic className="track-art" src={orderedArt} sizes={SIZES.empty} max={512} alt="" priority />
        <div className="badge" id="ok-badge" hidden>
          🎉
        </div>
        <h1>{labels.confirm_t}</h1>
        <p style={{ marginTop: 8 }}>{labels.confirm_d}</p>
        <p style={{ marginTop: 14, fontWeight: 700, color: "var(--ink)" }}>{labels.confirm_keep}</p>
        <div className="num">{done.number}</div>
        {done.payment === "cliq" && done.cliqAlias ? (
          <div className="cliqbox">
            💳{" "}
            {labels.cliq_pay
              .replace("{total}", String(done.total))
              .replace("{alias}", done.cliqAlias)}
          </div>
        ) : null}
        <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 22, flexWrap: "wrap" }}>
          <Link className="btn ghost" href={`/track?number=${encodeURIComponent(done.number)}`}>
            📦 {labels.track}
          </Link>
          <Link className="btn" href="/shop">
            {labels.continue}
          </Link>
        </div>
      </div>
    );
  }

  // Products still loading: render nothing rather than flashing the empty-cart state at somebody
  // who has six things in their basket.
  if (products === null) return <div className="cartgrid" id="cartgrid" />;

  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = items
    .map((it, index) => {
      const p = byId.get(it.productId);
      if (!p) return null;
      let v: Variant | undefined;
      let label = "";
      if (it.variantId) {
        v = (p.variants || []).find((x) => x.id === it.variantId);
        if (!v) return null;
        label = Object.entries((v.options || {}) as Record<string, string>)
          .map(([k, x]) => `${k}: ${x}`)
          .join(" / ");
      }
      return {
        index,
        it,
        p,
        label,
        price: priceOf(p, v).now,
        img: v?.image || (p.images || [])[0] || "",
      };
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);

  if (!lines.length) {
    return (
      <div className="cartgrid" id="cartgrid">
        <div className="cartbox" style={{ gridColumn: "1/-1" }}>
          <EmptyState
            art={emptyArt}
            emoji="🛒"
            title={labels.cart_empty}
            sub={labels.cart_empty_d}
            ctaText={labels.go_shop}
            ctaHref="/shop"
          />
        </div>
      </div>
    );
  }

  const subtotal = lines.reduce((sum, l) => sum + l.price * l.it.qty, 0);
  const fee = subtotal >= freeOver ? 0 : deliveryFee;
  const total = subtotal + fee;

  const bump = (index: number, d: number) => {
    const next = items.slice();
    next[index] = { ...next[index], qty: Math.max(1, Math.min(50, next[index].qty + d)) };
    update(next);
  };

  const place = async () => {
    setErr("");
    setPlacing(true);
    try {
      const r = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer: form, payment, items }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Error");
      update([]);
      for (const k of FIELDS) sessionStorage.removeItem("ae_f_" + k);
      setDone(data);
      window.scrollTo(0, 0);
    } catch (e) {
      setErr((e as Error).message);
      setPlacing(false);
      document.getElementById("err")?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  };

  return (
    <div className="cartgrid" id="cartgrid">
      <div className="cartbox">
        {lines.map((l) => (
          <div className="citem" key={`${l.it.productId}:${l.it.variantId}`}>
            <Link className="im" href={`/product/${encodeURIComponent(l.p.id)}`}>
              {l.img ? <Pic src={l.img} sizes={SIZES.line} max={256} alt="" /> : null}
            </Link>
            <div>
              <h4>{isAr && l.p.name_ar ? l.p.name_ar : l.p.name_en}</h4>
              {l.label ? <div className="v">{l.label}</div> : null}
              <div className="p">{money(l.price, lang)}</div>
            </div>
            <div className="right">
              <div className="qty sm">
                <button type="button" aria-label={labels.qty_dec} onClick={() => bump(l.index, -1)}>
                  −
                </button>
                <input
                  value={l.it.qty}
                  inputMode="numeric"
                  aria-label={labels.qty_label}
                  onChange={(e) => {
                    const next = items.slice();
                    next[l.index] = {
                      ...next[l.index],
                      qty: Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)),
                    };
                    update(next);
                  }}
                />
                <button type="button" aria-label={labels.qty_inc} onClick={() => bump(l.index, 1)}>
                  +
                </button>
              </div>
              <button className="rm" onClick={() => update(items.filter((_, i) => i !== l.index))}>
                ✕ {labels.remove}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="panel">
        <h3>{labels.summary}</h3>
        <div className="sumline">
          <span>{labels.subtotal}</span>
          <span>{money(subtotal, lang)}</span>
        </div>
        <div className="sumline">
          <span>{labels.delivery}</span>
          <span>{fee === 0 ? labels.free + " 🎉" : money(fee, lang)}</span>
        </div>
        {fee > 0 ? (
          <div className="sumline" style={{ fontSize: 12, color: "var(--mut)" }}>
            <span>{labels.free_note.replace("{n}", String(freeOver))}</span>
            <span />
          </div>
        ) : null}
        <div className="sumline total">
          <span>{labels.total}</span>
          <span>{money(total, lang)}</span>
        </div>

        <h3 style={{ marginTop: 22 }}>{labels.your_details}</h3>
        <div className="err" id="err" style={{ display: err ? "block" : "none" }}>
          {err}
        </div>
        <div className="field">
          <label htmlFor="f-name">{labels.name}</label>
          <input id="f-name" autoComplete="name" value={form.name} onChange={(e) => setField("name", e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="f-phone">{labels.phone}</label>
          <input
            id="f-phone"
            autoComplete="tel"
            inputMode="tel"
            placeholder="07X XXX XXXX"
            value={form.phone}
            onChange={(e) => setField("phone", e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="f-city">{labels.city}</label>
          <input id="f-city" value={form.city} onChange={(e) => setField("city", e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="f-address">{labels.address}</label>
          <textarea id="f-address" rows={2} value={form.address} onChange={(e) => setField("address", e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="f-note">{labels.note}</label>
          <input id="f-note" value={form.note} onChange={(e) => setField("note", e.target.value)} />
        </div>
        <div className="field">
          <label>{labels.payment}</label>
          <div className="payopt">
            {payments.cod ? (
              <button className={payment === "cod" ? "on" : ""} onClick={() => setPayment("cod")}>
                {labels.cod}
              </button>
            ) : null}
            {payments.cliq ? (
              <button className={payment === "cliq" ? "on" : ""} onClick={() => setPayment("cliq")}>
                {labels.cliq}
              </button>
            ) : null}
          </div>
        </div>
        <button className="btn big wide" id="place" disabled={placing} onClick={place}>
          {placing ? labels.placing : labels.place}
        </button>
      </div>
    </div>
  );
}
