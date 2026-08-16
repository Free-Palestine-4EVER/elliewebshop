"use client";

import { useEffect, useRef, useState } from "react";
import { makeT } from "@/lib/i18n";
import type { Lang, Settings } from "@/lib/types";

/* The floating WhatsApp button.
 *
 * Ellie's version of the ubiquitous green circle. The green circle is a stranger's button on every
 * site it appears on; this one is made of the same felted wool as the rest of the shop, so it
 * reads as part of the room, with the WhatsApp glyph kept recognisable inside it because the point
 * is that a customer knows instantly what it does.
 *
 * Rendered only when a number is actually configured.
 */
export default function WhatsFloat({ settings, lang }: { settings: Settings; lang: Lang }) {
  const { t } = makeT(lang, settings.copy);
  const wa = (settings.whatsapp || "").replace(/\D/g, "");
  const ref = useRef<HTMLAnchorElement>(null);
  const [greet, setGreet] = useState(false);
  const [collide, setCollide] = useState(false);

  useEffect(() => {
    if (!wa) return;
    // Greet once per tab. sessionStorage, not localStorage: a returning customer tomorrow gets the
    // greeting again, but moving between five pages today does not re-trigger it.
    if (!sessionStorage.getItem("ae_wa_greeted")) {
      sessionStorage.setItem("ae_wa_greeted", "1");
      const on = setTimeout(() => {
        setGreet(true);
        setTimeout(() => setGreet(false), 5200);
      }, 2200);
      return () => clearTimeout(on);
    }
  }, [wa]);

  useEffect(() => {
    if (!wa) return;
    // Collision guard. A viewport-fixed button lives in the same corner no matter what has
    // scrolled underneath it, and on a short page that corner is wherever the layout happens to
    // end — a product page's <h1> over a tall hero photo, a form field mid-checkout. So: on every
    // scroll, measure, and step aside when the button's own box overlaps a heading or a control.
    //
    // Deliberately not h3+ — product-card titles repeat dozens of times per grid and would keep
    // the button flickering. h1/h2 are the page and section titles, which is what "heading" means
    // for a button that must stay reachable rather than permanently hidden.
    const GUARD_SEL = "h1,h2,label,input,textarea,select";
    let ticking = false;

    const check = () => {
      ticking = false;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const vh = window.innerHeight;
      let hit = false;
      document.querySelectorAll(GUARD_SEL).forEach((node) => {
        if (hit) return;
        const er = node.getBoundingClientRect();
        if (er.bottom < 0 || er.top > vh || !er.width) return;
        if (er.left < r.right && er.right > r.left && er.top < r.bottom && er.bottom > r.top) hit = true;
      });
      setCollide(hit);
    };

    const queue = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(check);
    };

    // Stand the button down while a field is being filled. Same corner problem, applied to any
    // text field on any page — the checkout form on the cart page is the case that matters,
    // because it is the buying flow. Capture phase, because focus/blur do not bubble.
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (el?.matches?.("input, textarea, select")) document.body.classList.add("field-focus");
    };
    const onFocusOut = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (el?.matches?.("input, textarea, select")) document.body.classList.remove("field-focus");
    };

    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    queue();
    return () => {
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.body.classList.remove("field-focus");
    };
  }, [wa]);

  if (!wa) return null;

  return (
    <a
      id="wa-float"
      ref={ref}
      className={`${greet ? "greet " : ""}${collide ? "wa-collide" : ""}`.trim()}
      href={`https://wa.me/${wa}`}
      target="_blank"
      rel="noopener"
      aria-label={t("wa_float")}
    >
      <span className="wa-bubble" role="status">
        {t("wa_bubble")}
      </span>
      <span className="wa-pad">
        <svg className="wa-ring" viewBox="0 0 76 76" aria-hidden="true" focusable="false">
          <circle cx="38" cy="38" r="35.5" />
        </svg>
        <svg className="wa-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <path d="M16 3.2A12.7 12.7 0 0 0 5 22.4L3.4 28.6l6.4-1.7A12.7 12.7 0 1 0 16 3.2zm0 2.4a10.3 10.3 0 1 1-5.3 19.2l-.4-.2-3.8 1 1-3.7-.3-.4A10.3 10.3 0 0 1 16 5.6zm-4.7 5c-.2 0-.6.1-.9.5-.3.4-1.2 1.2-1.2 2.8s1.3 3.2 1.4 3.5c.2.2 2.4 3.9 6 5.3 3 1.2 3.6 1 4.2.9.7 0 2.1-.9 2.4-1.7.3-.8.3-1.5.2-1.7l-.8-.4s-1.9-1-2.2-1.1c-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.3-.7.1a8.4 8.4 0 0 1-2.5-1.5 9.4 9.4 0 0 1-1.7-2.2c-.2-.3 0-.5.1-.7l.5-.6.4-.6v-.6l-1-2.4c-.2-.6-.5-.5-.7-.5z" />
        </svg>
        <span className="wa-label">{t("wa_float")}</span>
      </span>
    </a>
  );
}
