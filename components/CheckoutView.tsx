"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Pic from "./Pic";
import OrderSummary, { type SummaryLabels } from "./OrderSummary";
import { money } from "@/lib/format";
import { SIZES } from "@/lib/img";
import { deliveryFor, useCartLines } from "@/lib/use-cart-lines";
import type { Lang } from "@/lib/types";

/* The checkout.
 *
 * Three numbered sections, one decision each, in the order a customer actually thinks about them:
 * who we call, where it goes, how they pay. The receipt sits beside it on desktop and collapses to
 * a tappable bar at the top on a phone — the same solution every good checkout has converged on,
 * because a total that is always one tap away removes the reason to abandon and go back to the
 * cart to check.
 *
 * Validation is inline and per-field, on blur and on submit, with messages that say what to do
 * rather than what went wrong. The server validates the same three things again: this is a
 * courtesy, not a control.
 */

export interface CheckoutLabels extends SummaryLabels {
  s1: string;
  s1_hint: string;
  s2: string;
  s2_hint: string;
  s3: string;
  s3_hint: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  note: string;
  cod_t: string;
  cod_d: string;
  cliq_t: string;
  cliq_d: string;
  place: string;
  placing: string;
  co_note: string;
  mob_summary: string;
  err_name: string;
  err_phone: string;
  err_address: string;
  cart_empty: string;
  go_shop: string;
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

export default function CheckoutView({
  lang,
  isAr,
  labels,
  fee,
  freeOver,
  payments,
  orderedArt,
}: {
  lang: Lang;
  isAr: boolean;
  labels: CheckoutLabels;
  fee: number;
  freeOver: number;
  payments: { cod: boolean; cliq: boolean };
  orderedArt: string;
}) {
  const cart = useCartLines();
  const [payment, setPayment] = useState<"cod" | "cliq">(payments.cod ? "cod" : "cliq");
  const [form, setForm] = useState<Record<Field, string>>({
    name: "",
    phone: "",
    city: "",
    address: "",
    note: "",
  });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [err, setErr] = useState("");
  const [placing, setPlacing] = useState(false);
  const [done, setDone] = useState<Confirmed | null>(null);
  const [openSummary, setOpenSummary] = useState(false);

  // Typed details survive a reload and a trip back to the cart, which matters most on a phone
  // where retyping an address is the moment people give up. sessionStorage, not localStorage: it
  // is this visit's delivery address, not a stored profile.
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

  const problems: Partial<Record<Field, string>> = {};
  if (form.name.trim().length < 2) problems.name = labels.err_name;
  if (form.phone.replace(/\D/g, "").length < 8) problems.phone = labels.err_phone;
  if (form.address.trim().length < 4) problems.address = labels.err_address;

  const show = (k: Field) => (touched[k] ? problems[k] : undefined);

  const d = deliveryFor(cart.subtotal, fee, freeOver);

  // ── the confirmation ───────────────────────────────────────────────────────────────────────
  if (done) {
    return (
      <main id="main" className="co" style={{ gridTemplateColumns: "1fr", maxWidth: 640 }}>
        <div className="confirm">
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
              {labels.cliq_pay.replace("{total}", String(done.total)).replace("{alias}", done.cliqAlias)}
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
      </main>
    );
  }

  if (cart.loading) return <main id="main" className="co" />;

  if (!cart.lines.length) {
    return (
      <main id="main" className="co" style={{ gridTemplateColumns: "1fr", maxWidth: 560, textAlign: "center" }}>
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 28, marginBottom: 14 }}>
            {labels.cart_empty}
          </h2>
          <Link className="btn big" href="/shop">
            {labels.go_shop}
          </Link>
        </div>
      </main>
    );
  }

  const place = async () => {
    setTouched({ name: true, phone: true, address: true });
    if (Object.keys(problems).length) {
      // Take them to the first thing that needs fixing rather than making them hunt for it.
      const first = (["name", "phone", "address"] as Field[]).find((k) => problems[k]);
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    setErr("");
    setPlacing(true);
    try {
      const r = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer: form, payment, items: cart.lines.map((l) => l.item) }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Error");
      cart.clear();
      for (const k of FIELDS) sessionStorage.removeItem("ae_f_" + k);
      setDone(data);
      window.scrollTo(0, 0);
    } catch (e) {
      setErr((e as Error).message);
      setPlacing(false);
      document.getElementById("co-err")?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  };

  const summary = (
    <OrderSummary
      lines={cart.lines}
      lang={lang}
      isAr={isAr}
      labels={labels}
      fee={fee}
      freeOver={freeOver}
    />
  );

  return (
    <main id="main" className="co" tabIndex={-1}>
      <div className="co-form">
        {/* Phone: the receipt as a collapsible bar, so the total is always one tap away without
            pushing the first field below the fold. */}
        <div className="co-mob" data-open={openSummary}>
          <button className="co-mob-bar" onClick={() => setOpenSummary((v) => !v)} aria-expanded={openSummary}>
            <span className="t">
              <svg className="chev" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 8l5 5 5-5" />
              </svg>
              {labels.mob_summary}
            </span>
            <span className="amt" dir="ltr">
              {money(d.total, lang)}
            </span>
          </button>
          {openSummary ? <div className="co-mob-body">{summary}</div> : null}
        </div>

        {err ? (
          <div className="co-err" id="co-err" role="alert">
            {err}
          </div>
        ) : null}

        <section className="co-sec">
          <header>
            <span className="n">1</span>
            <h2>{labels.s1}</h2>
          </header>
          <p className="hint">{labels.s1_hint}</p>
          <div className="fields two">
            <div className={`f${show("name") ? " bad" : ""}`}>
              <label htmlFor="f-name">{labels.name}</label>
              <input
                id="f-name"
                autoComplete="name"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              />
              {show("name") ? <span className="err">{show("name")}</span> : null}
            </div>
            <div className={`f${show("phone") ? " bad" : ""}`}>
              <label htmlFor="f-phone">{labels.phone}</label>
              <input
                id="f-phone"
                autoComplete="tel"
                inputMode="tel"
                dir="ltr"
                placeholder="07X XXX XXXX"
                value={form.phone}
                onChange={(e) => setField("phone", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
              />
              {show("phone") ? <span className="err">{show("phone")}</span> : null}
            </div>
          </div>
        </section>

        <section className="co-sec">
          <header>
            <span className="n">2</span>
            <h2>{labels.s2}</h2>
          </header>
          <p className="hint">{labels.s2_hint}</p>
          <div className="fields">
            <div className="f">
              <label htmlFor="f-city">{labels.city}</label>
              <input id="f-city" autoComplete="address-level2" value={form.city} onChange={(e) => setField("city", e.target.value)} />
            </div>
            <div className={`f${show("address") ? " bad" : ""}`}>
              <label htmlFor="f-address">{labels.address}</label>
              <textarea
                id="f-address"
                autoComplete="street-address"
                rows={3}
                value={form.address}
                onChange={(e) => setField("address", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, address: true }))}
              />
              {show("address") ? <span className="err">{show("address")}</span> : null}
            </div>
            <div className="f">
              <label htmlFor="f-note">{labels.note}</label>
              <input id="f-note" value={form.note} onChange={(e) => setField("note", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="co-sec">
          <header>
            <span className="n">3</span>
            <h2>{labels.s3}</h2>
          </header>
          <p className="hint">{labels.s3_hint}</p>
          <div className="pays">
            {payments.cod ? (
              <button type="button" className={`pay${payment === "cod" ? " on" : ""}`} onClick={() => setPayment("cod")}>
                <span className="dot" />
                <span>
                  <b>{labels.cod_t}</b>
                  <span>{labels.cod_d}</span>
                </span>
              </button>
            ) : null}
            {payments.cliq ? (
              <button type="button" className={`pay${payment === "cliq" ? " on" : ""}`} onClick={() => setPayment("cliq")}>
                <span className="dot" />
                <span>
                  <b>{labels.cliq_t}</b>
                  <span>{labels.cliq_d}</span>
                </span>
              </button>
            ) : null}
          </div>
        </section>

        <div className="co-place">
          <button className="btn big wide" disabled={placing} onClick={place}>
            {placing ? labels.placing : `${labels.place} · ${money(d.total, lang)}`}
          </button>
          <p className="co-note">{labels.co_note}</p>
        </div>
      </div>

      <aside className="co-side">{summary}</aside>
    </main>
  );
}
