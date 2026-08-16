"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Pic from "./Pic";
import { money } from "@/lib/format";
import { SIZES } from "@/lib/img";
import type { Lang } from "@/lib/types";

export interface TrackLabels {
  track_t: string;
  track_d: string;
  order_no: string;
  phone: string;
  track_btn: string;
  not_found: string;
  st_new: string;
  st_preparing: string;
  st_delivered: string;
  st_cancelled: string;
  st_new_d: string;
  st_preparing_d: string;
  st_delivered_d: string;
}

interface Tracked {
  number: string;
  status: string;
  total: number;
  history: { status: string; at: string }[];
  items: { name: string; name_ar: string; qty: number }[];
}

const STEPS = ["new", "preparing", "delivered"] as const;

export default function TrackView({
  lang,
  isAr,
  labels,
  artUrl,
}: {
  lang: Lang;
  isAr: boolean;
  labels: TrackLabels;
  artUrl: string;
}) {
  const params = useSearchParams();
  const [number, setNumber] = useState(params.get("number") || "");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [order, setOrder] = useState<Tracked | null>(null);
  const [busy, setBusy] = useState(false);

  const look = async () => {
    setErr("");
    setOrder(null);
    setBusy(true);
    try {
      const r = await fetch(
        `/api/track?number=${encodeURIComponent(number.trim())}&phone=${encodeURIComponent(phone.trim())}`,
      );
      if (!r.ok) throw new Error(labels.not_found);
      setOrder(await r.json());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const when = (st: string) => {
    const h = (order?.history || []).filter((x) => x.status === st).pop();
    return h ? h.at.replace("T", " · ") : "";
  };
  const doneIdx = order?.status === "cancelled" ? -1 : STEPS.indexOf(order?.status as never);

  return (
    <>
      <div className="confirm" style={{ marginTop: 34 }}>
        {/* The delivery-box photograph rather than a 📦 in a circle, since that is literally the
            moment the person on this page is waiting for. The emoji badge stays as the fallback
            the image error handler restores. */}
        <Pic className="track-art" src={artUrl} sizes={SIZES.empty} max={512} alt="" priority />
        <div className="badge" id="t-badge" hidden>
          📦
        </div>
        <h1 id="t-title">{labels.track_t}</h1>
        <p id="t-desc" style={{ marginTop: 8 }}>
          {labels.track_d}
        </p>
        <div
          className="err"
          id="err"
          style={{ textAlign: "start", marginTop: 16, display: err ? "block" : "none" }}
        >
          {err}
        </div>
        <div style={{ textAlign: "start", marginTop: 18 }}>
          <div className="field">
            <label htmlFor="f-num">{labels.order_no}</label>
            <input id="f-num" placeholder="AE-1001" value={number} onChange={(e) => setNumber(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="f-phone">{labels.phone}</label>
            <input
              id="f-phone"
              inputMode="tel"
              placeholder="07X XXX XXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && look()}
            />
          </div>
          <button className="btn big wide" id="go" disabled={busy} onClick={look}>
            {labels.track_btn}
          </button>
        </div>
      </div>

      <div className="timeline" id="timeline">
        {order ? (
          <>
            <h3 style={{ fontWeight: 800, fontSize: 17, marginBottom: 6 }}>
              {order.number} · {money(order.total, lang)}
            </h3>
            <p style={{ color: "var(--mut)", fontSize: 13, marginBottom: 14 }}>
              {order.items.map((i) => `${isAr && i.name_ar ? i.name_ar : i.name} ×${i.qty}`).join(" · ")}
            </p>
            {order.status === "cancelled" ? (
              <div className="tstep done">
                <div>
                  <div className="tt">✕ {labels.st_cancelled}</div>
                  <div className="td">{when("cancelled")}</div>
                </div>
              </div>
            ) : (
              STEPS.map((st, i) => {
                const done = i <= doneIdx;
                return (
                  <div className={`tstep ${done ? "done" : ""}`} key={st}>
                    <div>
                      <div className="tt">
                        {done ? "✓ " : ""}
                        {labels[`st_${st}` as keyof TrackLabels]}
                      </div>
                      <div className="td">
                        {done ? when(st) : labels[`st_${st}_d` as keyof TrackLabels]}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </>
        ) : null}
      </div>
    </>
  );
}
