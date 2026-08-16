"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Pic from "./Pic";
import CartCount from "./CartCount";
import LangToggle from "./LangToggle";
import { Icon } from "@/lib/art";
import { SIZES } from "@/lib/img";
import type { Lang } from "@/lib/types";

/* The category bar, the desktop mega menu and the phone drawer.
 *
 * All three are one client component because they share state: opening the drawer has to close the
 * mega panel, and both of them stand the floating WhatsApp button down because they share its
 * corner.
 *
 * Everything they display is computed on the SERVER and handed down as `cats` — the product count
 * per shelf and the four picks per shelf. The old build shipped all 240 products to the browser to
 * work this out on the fly; here the client receives about 4 KB of already-merchandised data
 * instead. That is a large part of why the page is quick now.
 */

export interface NavPick {
  id: string;
  name: string;
  price: string;
  image: string;
}

export interface NavCat {
  id: string;
  name: string;
  emoji: string;
  image: string;
  count: number;
  picks: NavPick[];
}

export interface NavLabels {
  home: string;
  deals: string;
  all: string;
  search: string;
  search_ph: string;
  cart: string;
  results: string;
  result_one: string;
  see_all: string;
  deals_h: string;
  menu: string;
  menu_close: string;
  f_shop_h: string;
  f_help_h: string;
  menu_lang_h: string;
  track: string;
  f_cart: string;
  f_faq: string;
  f_reach_h: string;
  subscribe_cta: string;
  lang: string;
}

export default function Nav({
  cats,
  total,
  labels,
  storeName,
  announcement,
  whatsapp,
  phone,
  lang,
}: {
  cats: NavCat[];
  total: number;
  labels: NavLabels;
  storeName: string;
  announcement: string;
  whatsapp: string;
  phone: string;
  lang: Lang;
}) {
  const params = useSearchParams();
  const pathname = usePathname();
  const curCat = params.get("cat") || "";
  const curSale = params.get("sale") === "1";
  const onShop = pathname === "/shop";

  // ── mega menu ──────────────────────────────────────────────────────────────────────────────
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [panelOn, setPanelOn] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fine = useRef(false);

  useEffect(() => {
    fine.current = window.matchMedia("(hover:hover) and (pointer:fine)").matches;
  }, []);

  const open = useCallback((id: string) => {
    clearTimeout(closeTimer.current);
    setOpenCat(id);
    document.body.classList.add("mega-open");
    // Two frames, not one: the panel has to be in the DOM and laid out before the class that
    // transitions it in is added, or the browser has nothing to animate from.
    requestAnimationFrame(() => requestAnimationFrame(() => setPanelOn(true)));
  }, []);

  const close = useCallback(() => {
    setPanelOn(false);
    document.body.classList.remove("mega-open");
    closeTimer.current = setTimeout(() => setOpenCat(null), 180);
  }, []);

  // A short delay so a diagonal mouse path from the link to the panel does not dismiss it on the
  // way across the gap.
  const closeSoon = useCallback(() => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(close, 220);
  }, [close]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onClick = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (openCat && !el.closest(".mega") && !el.closest("a[data-cat]")) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
      clearTimeout(closeTimer.current);
    };
  }, [close, openCat]);

  // ── drawer ─────────────────────────────────────────────────────────────────────────────────
  const [drawer, setDrawer] = useState(false);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    document.body.classList.toggle("drawer-open", drawer);
    // A modal sheet with the page still scrolling behind it is the single thing that makes a
    // phone menu feel broken.
    document.body.style.overflow = drawer ? "hidden" : "";
    if (drawer) firstLinkRef.current?.focus();
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && drawer) {
        setDrawer(false);
        burgerRef.current?.focus();
      }
    };
    // Rotating a phone into landscape can cross the 760px line with the drawer still open, where
    // it has no styles and the body is left unscrollable.
    const onResize = () => {
      if (window.innerWidth > 760) setDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [drawer]);

  const wa = whatsapp.replace(/\D/g, "");
  const tel = phone.trim();
  // "1 products" is the kind of small wrongness that makes a shop look unattended. Arabic uses the
  // same word for both, which is why this is a key lookup and not an English "s".
  const count = (n: number) => `${n} ${n === 1 ? labels.result_one : labels.results}`;
  const active = cats.find((c) => c.id === openCat);

  return (
    <header className="site" id="site-header">
      {announcement ? <div className="announce">{announcement}</div> : null}

      <div className="nav">
        <button
          className="burger"
          id="burger"
          type="button"
          ref={burgerRef}
          aria-label={labels.menu}
          aria-expanded={drawer}
          aria-controls="drawer"
          onClick={() => setDrawer((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>

        <Link className="logo" href="/">
          <img className="brandmark" src="/assets/brand/ellie-mark.png" alt="" />
          {storeName}
        </Link>

        {/* A plain GET form, not a controlled input: submitting navigates to /shop?q=…, which is a
            real, shareable, back-buttonable URL, and it works before any JavaScript has run. */}
        <form className="search" id="nav-search" action="/shop">
          <input name="q" placeholder={labels.search_ph} defaultValue={params.get("q") || ""} />
          <button type="submit">{labels.search}</button>
        </form>

        <div className="nav-actions">
          <LangToggle lang={lang} label={labels.lang} />
          <Link className="chip track" href="/track">
            <Icon name="box" />
            <span className="hide-sm">{labels.track}</span>
          </Link>
          <Link className="chip cart" href="/cart">
            <Icon name="cart" />
            <span className="hide-sm">{labels.cart}</span> <CartCount />
          </Link>
        </div>
      </div>

      <nav className="catbar" id="catbar">
        <Link href="/" className={pathname === "/" ? "on" : ""}>
          {labels.home}
        </Link>
        <Link href="/shop?sale=1" className={`hot ${curSale ? "on" : ""}`}>
          {labels.deals}
        </Link>
        <Link href="/shop" className={onShop && !curCat && !curSale ? "on" : ""}>
          {labels.all}
        </Link>
        {cats.map((c) => (
          <Link
            key={c.id}
            href={`/shop?cat=${c.id}`}
            className={curCat === c.id ? "on" : ""}
            data-cat={c.id}
            aria-haspopup="true"
            aria-expanded={openCat === c.id}
            onMouseEnter={() => fine.current && open(c.id)}
            onMouseLeave={() => fine.current && closeSoon()}
            onFocus={() => fine.current && open(c.id)}
            onClick={(e) => {
              // Touch has no hover: the first tap opens the panel and a second tap on the same
              // category follows the link, so the category page stays reachable.
              if (!fine.current && openCat !== c.id) {
                e.preventDefault();
                open(c.id);
              }
            }}
          >
            {c.name}
          </Link>
        ))}
      </nav>

      {active ? (
        <div
          className={`mega${panelOn ? " on" : ""}`}
          id="mega"
          onMouseEnter={() => clearTimeout(closeTimer.current)}
          onMouseLeave={closeSoon}
        >
          <div className="mega-in">
            <Link className="mega-hero" href={`/shop?cat=${active.id}`}>
              {active.image ? (
                <Pic src={active.image} sizes={SIZES.shelf} max={640} alt="" />
              ) : (
                <span className="em">{active.emoji || "🐾"}</span>
              )}
              <span className="mh-b">
                <b>{active.name}</b>
                <span>
                  {active.count} {labels.results} →
                </span>
              </span>
            </Link>
            <div className="mega-picks">
              {active.picks.map((p) => (
                <Link className="mp" key={p.id} href={`/product/${encodeURIComponent(p.id)}`}>
                  <span className="mp-img">
                    {p.image ? (
                      <Pic src={p.image} sizes={SIZES.thumb} max={128} alt="" />
                    ) : (
                      <span className="em">{active.emoji || "🐾"}</span>
                    )}
                  </span>
                  <span className="mp-n">{p.name}</span>
                  <span className="mp-p">{p.price}</span>
                </Link>
              ))}
            </div>
            <div className="mega-side">
              <Link className="ms" href={`/shop?cat=${active.id}`}>
                {labels.see_all}
              </Link>
              <Link className="ms" href={`/shop?cat=${active.id}&sale=1`}>
                {labels.deals_h}
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <div className="drawer-wrap">
        <div
          className={`drawer-scrim${drawer ? " on" : ""}`}
          id="drawer-scrim"
          onClick={() => setDrawer(false)}
        />
        <aside
          className={`drawer${drawer ? " on" : ""}`}
          id="drawer"
          role="dialog"
          aria-modal="true"
          aria-label={labels.menu}
        >
          <div className="dr-top">
            <Link className="logo" href="/" ref={firstLinkRef} onClick={() => setDrawer(false)}>
              <img className="brandmark" src="/assets/brand/ellie-mark.png" alt="" />
              {storeName}
            </Link>
            <button
              className="dr-x"
              id="drawer-close"
              type="button"
              aria-label={labels.menu_close}
              onClick={() => setDrawer(false)}
            >
              ✕
            </button>
          </div>

          <div className="dr-body">
            <Link className="dr-deals" href="/shop?sale=1" onClick={() => setDrawer(false)}>
              <b>
                <Icon name="spark" size={18} />
                {labels.deals}
              </b>
              <span>{labels.see_all}</span>
            </Link>

            <h3>{labels.f_shop_h}</h3>
            <div className="dr-cats">
              <Link className="dr-cat all" href="/" onClick={() => setDrawer(false)}>
                <span className="dc-art">
                  <span className="em">🏠</span>
                </span>
                <span className="dc-t">
                  <b>{labels.home}</b>
                </span>
              </Link>
              <Link className="dr-cat all" href="/shop" onClick={() => setDrawer(false)}>
                <span className="dc-art">
                  <span className="em">🐾</span>
                </span>
                <span className="dc-t">
                  <b>{labels.all}</b>
                  <span>{count(total)}</span>
                </span>
              </Link>
              {cats.map((c) => (
                <Link
                  className="dr-cat"
                  key={c.id}
                  href={`/shop?cat=${c.id}`}
                  onClick={() => setDrawer(false)}
                >
                  <span className="dc-art">
                    {c.image ? (
                      <Pic src={c.image} sizes={SIZES.thumb} max={128} alt="" />
                    ) : (
                      <span className="em">{c.emoji || "🐾"}</span>
                    )}
                  </span>
                  <span className="dc-t">
                    <b>{c.name}</b>
                    <span>{count(c.count)}</span>
                  </span>
                </Link>
              ))}
            </div>

            <h3>{labels.f_help_h}</h3>
            <nav className="dr-links">
              <Link href="/track" onClick={() => setDrawer(false)}>
                <Icon name="box" />
                {labels.track}
              </Link>
              <Link href="/cart" onClick={() => setDrawer(false)}>
                <Icon name="cart" />
                {labels.f_cart} <CartCount className="dr-n" />
              </Link>
              <Link href="/#faq" onClick={() => setDrawer(false)}>
                <Icon name="chat" />
                {labels.f_faq}
              </Link>
            </nav>

            <h3>{labels.menu_lang_h}</h3>
            <LangToggle lang={lang} label={labels.lang} className="dr-lang" />

            {wa || tel ? <h3>{labels.f_reach_h}</h3> : null}
            {wa ? (
              <a className="dr-wa" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">
                {labels.subscribe_cta}
              </a>
            ) : null}
            {tel ? (
              <a className="dr-tel" href={`tel:${tel.replace(/\s/g, "")}`} dir="ltr">
                {tel}
              </a>
            ) : null}
          </div>
        </aside>
      </div>
    </header>
  );
}
