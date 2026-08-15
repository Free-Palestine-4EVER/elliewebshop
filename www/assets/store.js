/* Ellie storefront - shared runtime: i18n, header/footer, cart, api */
(function () {
  "use strict";

  // ---------- i18n ----------
  // The catalogue lives in copy.js; `COPY_OVERRIDE` is the sparse map of strings the shop owner
  // has edited in admin, layered on top per key and per language.
  const L = window.ELLIE_COPY || { en: {}, ar: {} };
  let COPY_OVERRIDE = {};
  function setCopyOverrides(map) { COPY_OVERRIDE = map && typeof map === "object" ? map : {}; }

  let lang = localStorage.getItem("ae_lang") || "en";
  // Resolution order per key: the owner's override for this language, then the built-in string
  // for this language, then English, then the key itself. An override is only honoured when it
  // is a non-empty string, so clearing a field in admin restores the shipped wording instead of
  // blanking the label.
  const t = (k, vars) => {
    const ov = COPY_OVERRIDE[k];
    let s = (ov && typeof ov[lang] === "string" && ov[lang].trim()) ||
            (L[lang] && L[lang][k]) || L.en[k] || k;
    if (vars) for (const v in vars) s = s.replace("{" + v + "}", vars[v]);
    return s;
  };
  const isAr = () => lang === "ar";
  function applyDir() {
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr() ? "rtl" : "ltr";
  }
  applyDir();

  // ---------- api ----------
  let STORE = null;
  async function fetchStore() {
    if (STORE) return STORE;
    const r = await fetch("/api/store");
    STORE = await r.json();
    return STORE;
  }

  // ---------- cart ----------
  function cartGet() {
    try { return JSON.parse(localStorage.getItem("ae_cart") || "[]"); } catch { return []; }
  }
  function cartSet(c) {
    localStorage.setItem("ae_cart", JSON.stringify(c));
    renderCartCount();
  }
  function cartAdd(productId, variantId, qty) {
    const c = cartGet();
    const hit = c.find((i) => i.productId === productId && (i.variantId || "") === (variantId || ""));
    if (hit) hit.qty += qty; else c.push({ productId, variantId: variantId || "", qty });
    cartSet(c);
    toast("✓ " + t("added"));
  }
  function cartCount() { return cartGet().reduce((s, i) => s + i.qty, 0); }
  function renderCartCount() {
    const el = document.querySelector(".chip.cart .n");
    if (el) el.textContent = cartCount();
  }

  // ---------- helpers ----------
  const money = (n) => (Math.round(n * 100) / 100).toLocaleString(isAr() ? "ar-JO" : "en-US") + " JD";
  function priceOf(p, v) {
    const base = v ? (v.price ?? p.price) : p.price;
    let sale = v ? v.salePrice : p.salePrice;
    if (sale === 0 || sale === "" || sale == null) sale = null;
    return { now: sale != null ? sale : base, base, sale };
  }
  const nameOf = (x) => (isAr() && x.name_ar ? x.name_ar : x.name_en);
  const catName = (c) => (isAr() && c.name_ar ? c.name_ar : c.name_en);
  function stockOf(p) {
    if (p.type === "variable") return (p.variants || []).reduce((s, v) => s + (v.stock || 0), 0);
    return p.stock || 0;
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function toast(msg) {
    let el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; document.body.appendChild(el); }
    el.innerHTML = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // ---------- chrome (header/footer) ----------
  // 16px line icons, one stroke weight, currentColor. Deliberately tiny and boring: they are
  // wayfinding, not decoration, and the photography is what carries the character here.
  const ICON = {
    cart: '<path d="M2.5 3h2l1.9 8.6a1.4 1.4 0 0 0 1.4 1.1h6.1a1.4 1.4 0 0 0 1.4-1.1L17 6.2H5.4"/><circle cx="8" cy="16.4" r="1.1"/><circle cx="14.4" cy="16.4" r="1.1"/>',
    box: '<path d="M3.2 6.2 10 2.8l6.8 3.4v7.6L10 17.2l-6.8-3.4z"/><path d="M3.2 6.2 10 9.6l6.8-3.4M10 9.6v7.6"/>',
    chat: '<path d="M17 9.4c0 3.3-3.1 6-7 6-.9 0-1.7-.1-2.5-.4L3.2 16.4l1.2-3.4A5.7 5.7 0 0 1 3 9.4c0-3.3 3.1-6 7-6s7 2.7 7 6z"/>',
    spark: '<path d="M10 2.6c.4 2.7 1.3 4.2 3.4 5.1-2.1.9-3 2.4-3.4 5.1-.4-2.7-1.3-4.2-3.4-5.1 2.1-.9 3-2.4 3.4-5.1z"/><path d="M15.4 12.2c.2 1.4.7 2.1 1.8 2.6-1.1.5-1.6 1.2-1.8 2.6-.2-1.4-.7-2.1-1.8-2.6 1.1-.5 1.6-1.2 1.8-2.6z"/>',
    phone: '<path d="M6.4 3.4 8 6.6 6.4 8.2a9.4 9.4 0 0 0 5.4 5.4l1.6-1.6 3.2 1.6v2.6c0 .6-.5 1-1.1 1C8.7 16.8 3.2 11.3 3.2 4.5c0-.6.4-1.1 1-1.1z"/>',
  };
  function icon(name, size) {
    return `<svg class="ic" viewBox="0 0 20 20" width="${size || 17}" height="${size || 17}" aria-hidden="true" ` +
           `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;
  }

  function pawSvg(size, color) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}"><ellipse cx="12" cy="15" rx="6" ry="5"/><circle cx="5" cy="9" r="2.4"/><circle cx="10" cy="6" r="2.4"/><circle cx="14.5" cy="6" r="2.4"/><circle cx="19" cy="9" r="2.4"/></svg>`;
  }

  async function renderChrome(active) {
    const store = await fetchStore();
    // Must run before a single string or picture is rendered on any page.
    setCopyOverrides((store.settings || {}).copy);
    setMediaOverrides((store.settings || {}).media);
    const s = store.settings || {};
    const ann = isAr() && s.announcement_ar ? s.announcement_ar : (s.announcement || "");
    // Same `_ar` twin pattern as every other setting: the shop name is a word a customer
    // reads, so it is written in each language rather than transliterated once.
    const storeName = isAr() ? (s.storeName_ar || s.storeName || "إيلي")
                             : (s.storeName || "Ellie");
    const header = document.getElementById("site-header");
    if (header) {
      header.innerHTML = `
      ${ann ? `<div class="announce">${ann}</div>` : ""}
      <div class="nav">
        <button class="burger" id="burger" type="button" aria-label="${esc(t("menu"))}"
                aria-expanded="false" aria-controls="drawer"><span></span><span></span><span></span></button>
        <a class="logo" href="/"><img class="brandmark" src="/assets/brand/ellie-mark.png" alt="">${esc(storeName)}</a>
        <form class="search" id="nav-search" action="/shop.html">
          <input name="q" placeholder="${t("search_ph")}" value="${esc(new URLSearchParams(location.search).get("q") || "")}">
          <button type="submit">${t("search")}</button>
        </form>
        <div class="nav-actions">
          <button class="chip" id="lang-toggle">${t("lang")}</button>
          <a class="chip track" href="/track.html">${icon("box")}<span class="hide-sm">${t("track")}</span></a>
          <a class="chip cart" href="/cart.html">${icon("cart")}<span class="hide-sm">${t("cart")}</span> <span class="n">${cartCount()}</span></a>
        </div>
      </div>
      <nav class="catbar" id="catbar"></nav>`;
      // catbar
      const params = new URLSearchParams(location.search);
      const curCat = params.get("cat") || "";
      const curSale = params.get("sale") === "1";
      const bar = header.querySelector("#catbar");
      let html = `<a href="/shop.html?sale=1" class="hot ${curSale ? "on" : ""}">${t("deals")}</a>`;
      html += `<a href="/shop.html" class="${active === "shop" && !curCat && !curSale ? "on" : ""}">${t("all")}</a>`;
      for (const c of store.categories) {
        html += `<a href="/shop.html?cat=${c.id}" class="${curCat === c.id ? "on" : ""}" data-cat="${esc(c.id)}">${esc(catName(c))}</a>`;
      }
      bar.innerHTML = html;
      buildMegaMenu(header, store);
      buildDrawer(header, store, storeName, s);
      header.querySelector("#lang-toggle").onclick = () => {
        lang = isAr() ? "en" : "ar";
        localStorage.setItem("ae_lang", lang);
        location.reload();
      };
    }
    const footer = document.getElementById("site-footer");
    if (footer) {
      // The footer is built from live data, never from a hand-written list: the Shop column is
      // the actual categories, and every contact row is dropped unless its setting holds a
      // value. A footer link that resolves to "#" reads as an abandoned shop, which is the
      // exact opposite of what this block exists to do.
      const wa = (s.whatsapp || "").replace(/\D/g, "");
      const tel = (s.phone || "").trim();
      const year = new Date().getFullYear();
      const cats = (store.categories || []).slice(0, 6);
      const mark = "/assets/brand/ellie-mark-cream.png";
      // `ltr` is forced on the value, not the row: a phone number is a left-to-right sequence
      // even inside Arabic, and without it the leading "+" is rendered at the far END of the
      // number, which is simply a wrong phone number on screen.
      const row = (label, value, href, ext, ltr) => value ? `
        <li>
          <span class="k">${esc(label)}</span>
          ${href
            ? `<a href="${esc(href)}"${ltr ? ' dir="ltr"' : ""}${ext ? ' target="_blank" rel="noopener"' : ""}>${esc(value)}</a>`
            : `<span class="v"${ltr ? ' dir="ltr"' : ""}>${esc(value)}</span>`}
        </li>` : "";

      footer.innerHTML = `
        <span class="fveil" aria-hidden="true"></span>
        <div class="fmain">
          <div class="fbrand">
            <a class="flogo" href="/"><img src="${mark}" alt=""><span>${esc(storeName)}</span></a>
            <p class="ftag">${esc(t("f_tagline"))}</p>
            <p class="fplace">${isAr() ? "عمّان · الأردن" : "Amman · Jordan · عمّان"}</p>
          </div>

          <nav class="fcol" aria-label="${esc(t("f_shop_h"))}">
            <h3>${esc(t("f_shop_h"))}</h3>
            <ul>
              <li><a href="/shop.html">${esc(t("all"))}</a></li>
              ${cats.map((c) => `<li><a href="/shop.html?cat=${esc(c.id)}">${esc(catName(c))}</a></li>`).join("")}
            </ul>
          </nav>

          <nav class="fcol" aria-label="${esc(t("f_help_h"))}">
            <h3>${esc(t("f_help_h"))}</h3>
            <ul>
              <li><a href="/shop.html?sale=1">${esc(t("deals_h"))}</a></li>
              <li><a href="/cart.html">${esc(t("f_cart"))}</a></li>
              <li><a href="/track.html">${esc(t("track"))}</a></li>
              <li><a href="/#faq">${esc(t("f_faq"))}</a></li>
              ${wa ? `<li><a href="https://wa.me/${wa}" target="_blank" rel="noopener">${esc(t("footer_wa"))}</a></li>` : ""}
            </ul>
          </nav>

          <div class="fcard">
            <h3>${esc(t("f_reach_h"))}</h3>
            <ul class="fmeta">
              ${row(t("f_wa_l"), wa ? "+" + wa : "", wa ? "https://wa.me/" + wa : "", true, true)}
              ${row(t("f_phone_l"), tel, tel ? "tel:" + tel.replace(/\s/g, "") : "", false, true)}
              ${row(t("f_hours_l"), t("f_hours"), "")}
              ${s.instagram ? row("Instagram", "Instagram", s.instagram, true) : ""}
            </ul>
            ${wa ? `<a class="fcta" href="https://wa.me/${wa}" target="_blank" rel="noopener">${esc(t("subscribe_cta"))}</a>` : ""}
          </div>
        </div>

        <div class="fbar">
          <span>© ${year} ${esc(storeName)}. ${esc(t("f_rights"))}</span>
          <span class="fchips">
            <span class="fchip">${esc(t("f_cod"))}</span>
            <span class="fchip">${esc(t("f_amman"))}</span>
          </span>
          <span>${esc(t("f_made"))} 🐾</span>
        </div>`;
    }

    // Floating WhatsApp button. Rendered here rather than in each page so all five pages get
    // it, and only when a number is actually configured. The greeting bubble shows itself once
    // per browser session so it is a greeting rather than a nag.
    renderWhatsFloat(s);

    renderCartCount();
    return store;
  }

  // ---------- mega menu ----------
  // Hovering a category opens a panel showing that shelf's own photograph, how many products
  // are actually in it, and four real products with real prices pulled from the catalog. It is
  // built from live data for the same reason the footer is: an invented "Popular in Dogs" list
  // would be wrong the first time Maryam changes her stock.
  //
  // Desktop opens on hover with a short close delay so a diagonal mouse path to the panel does
  // not dismiss it. Touch has no hover, so there the first tap opens and a second tap on the
  // same category follows the link, which keeps the category page reachable.
  // ---------- phone drawer ----------
  // The phone header carries a logo, a search field, a cart and a scrolling category bar, and
  // that is already the whole width of a phone — the language toggle and "Track order" had to
  // come out of it. They live here instead, in a drawer that is only reachable (and only
  // rendered as a control) under 760px, together with the full shelf list. Everything in it is
  // live data, exactly like the footer: the categories are the real categories with their own
  // photographs and product counts, and a contact row that has no number simply is not there.
  //
  // The mega menu stays what it is on desktop; this is the touch counterpart, so the two never
  // fight: opening the drawer closes the mega panel and stands the WhatsApp button down.
  function buildDrawer(header, store, storeName, s) {
    const burger = header.querySelector("#burger");
    if (!burger) return;

    const byCat = {};
    for (const p of store.products) (byCat[p.categoryId] = byCat[p.categoryId] || []).push(p);
    const wa = (s.whatsapp || "").replace(/\D/g, "");
    const tel = (s.phone || "").trim();
    // "1 products" is the kind of small wrongness that makes a shop look unattended. Arabic
    // uses the same word for both, which is why this is a key lookup and not an English "s".
    const count = (n) => esc(String(n)) + " " + esc(t(n === 1 ? "result_one" : "results"));

    const wrap = document.createElement("div");
    wrap.className = "drawer-wrap";
    wrap.innerHTML = `
      <div class="drawer-scrim" id="drawer-scrim"></div>
      <aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="${esc(t("menu"))}">
        <div class="dr-top">
          <a class="logo" href="/"><img class="brandmark" src="/assets/brand/ellie-mark.png" alt="">${esc(storeName)}</a>
          <button class="dr-x" id="drawer-close" type="button" aria-label="${esc(t("menu_close"))}">✕</button>
        </div>

        <div class="dr-body">
          <a class="dr-deals" href="/shop.html?sale=1">
            <b>${icon("spark", 18)}${esc(t("deals"))}</b><span>${esc(t("see_all"))}</span>
          </a>

          <h3>${esc(t("f_shop_h"))}</h3>
          <div class="dr-cats">
            <a class="dr-cat all" href="/shop.html">
              <span class="dc-art"><span class="em">🐾</span></span>
              <span class="dc-t"><b>${esc(t("all"))}</b>
                <span>${count(store.products.length)}</span></span>
            </a>
            ${store.categories.map((c) => `
              <a class="dr-cat" href="/shop.html?cat=${esc(c.id)}">
                <span class="dc-art">${c.image
                  ? `<img src="${esc(c.image)}" alt="" loading="lazy">`
                  : `<span class="em">${esc(c.emoji || "🐾")}</span>`}</span>
                <span class="dc-t"><b>${esc(catName(c))}</b>
                  <span>${count((byCat[c.id] || []).length)}</span></span>
              </a>`).join("")}
          </div>

          <h3>${esc(t("f_help_h"))}</h3>
          <nav class="dr-links">
            <a href="/track.html">${icon("box")}${esc(t("track"))}</a>
            <a href="/cart.html">${icon("cart")}${esc(t("f_cart"))} <span class="dr-n">${cartCount()}</span></a>
            <a href="/#faq">${icon("chat")}${esc(t("f_faq"))}</a>
          </nav>

          <h3>${esc(t("menu_lang_h"))}</h3>
          <button class="dr-lang" id="drawer-lang" type="button">${esc(t("lang"))}</button>

          ${wa || tel ? `<h3>${esc(t("f_reach_h"))}</h3>` : ""}
          ${wa ? `<a class="dr-wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">${esc(t("subscribe_cta"))}</a>` : ""}
          ${tel ? `<a class="dr-tel" href="tel:${esc(tel.replace(/\s/g, ""))}" dir="ltr">${esc(tel)}</a>` : ""}
        </div>
      </aside>`;
    header.appendChild(wrap);

    const drawer = wrap.querySelector("#drawer");
    const scrim = wrap.querySelector("#drawer-scrim");

    function setOpen(on) {
      document.body.classList.toggle("drawer-open", on);
      burger.setAttribute("aria-expanded", String(on));
      drawer.classList.toggle("on", on);
      scrim.classList.toggle("on", on);
      // The drawer is a modal sheet: leaving the page scrollable behind it is the single thing
      // that makes a phone menu feel broken.
      document.body.style.overflow = on ? "hidden" : "";
      if (on) drawer.querySelector("a, button").focus();
      else burger.focus();
    }

    burger.addEventListener("click", () => setOpen(!drawer.classList.contains("on")));
    scrim.addEventListener("click", () => setOpen(false));
    wrap.querySelector("#drawer-close").addEventListener("click", () => setOpen(false));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("on")) setOpen(false);
    });
    wrap.querySelector("#drawer-lang").addEventListener("click", () => {
      lang = isAr() ? "en" : "ar";
      localStorage.setItem("ae_lang", lang);
      location.reload();
    });
    // Rotating the phone into landscape can cross the 760px line with the drawer still open,
    // where it has no styles and the body is left unscrollable.
    window.addEventListener("resize", () => {
      if (window.innerWidth > 760 && drawer.classList.contains("on")) setOpen(false);
    });
  }

  function buildMegaMenu(header, store) {
    const bar = header.querySelector("#catbar");
    if (!bar) return;

    const panel = document.createElement("div");
    panel.className = "mega";
    panel.id = "mega";
    panel.hidden = true;
    header.appendChild(panel);

    const byCat = {};
    for (const p of store.products) (byCat[p.categoryId] = byCat[p.categoryId] || []).push(p);

    let openId = null, closeTimer = null;
    const fine = window.matchMedia("(hover:hover) and (pointer:fine)").matches;

    function render(cat) {
      const list = (byCat[cat.id] || []);
      // Show what a customer would want first: things actually in stock, discounted first.
      const picks = list
        .filter((p) => stockOf(p) > 0)
        .sort((a, b) => (priceOf(b).sale != null) - (priceOf(a).sale != null))
        .slice(0, 4);
      panel.innerHTML = `
        <div class="mega-in">
          <a class="mega-hero" href="/shop.html?cat=${esc(cat.id)}">
            ${cat.image ? `<img src="${esc(cat.image)}" alt="" loading="lazy">` : `<span class="em">${esc(cat.emoji || "🐾")}</span>`}
            <span class="mh-b">
              <b>${esc(catName(cat))}</b>
              <span>${esc(String(list.length))} ${esc(t("results"))} →</span>
            </span>
          </a>
          <div class="mega-picks">
            ${picks.map((p) => {
              const pr = priceOf(p);
              return `<a class="mp" href="/product.html?id=${encodeURIComponent(p.id)}">
                <span class="mp-img">${p.images && p.images[0]
                  ? `<img src="${esc(p.images[0])}" alt="" loading="lazy">`
                  : `<span class="em">${esc(cat.emoji || "🐾")}</span>`}</span>
                <span class="mp-n">${esc(nameOf(p))}</span>
                <span class="mp-p">${money(pr.now)}</span>
              </a>`;
            }).join("")}
          </div>
          <div class="mega-side">
            <a class="ms" href="/shop.html?cat=${esc(cat.id)}">${esc(t("see_all"))}</a>
            <a class="ms" href="/shop.html?cat=${esc(cat.id)}&sale=1">${esc(t("deals_h"))}</a>
          </div>
        </div>`;
    }

    function open(cat, link) {
      clearTimeout(closeTimer);
      if (openId !== cat.id) { render(cat); openId = cat.id; }
      panel.hidden = false;
      // On a phone the panel is a bottom sheet and the floating WhatsApp button sits in exactly
      // the same corner, so it is stood down while the sheet is up.
      document.body.classList.add("mega-open");
      requestAnimationFrame(() => panel.classList.add("on"));
      bar.querySelectorAll("a[data-cat]").forEach((a) => a.setAttribute("aria-expanded", String(a === link)));
    }
    function close() {
      panel.classList.remove("on");
      document.body.classList.remove("mega-open");
      openId = null;
      bar.querySelectorAll("a[data-cat]").forEach((a) => a.setAttribute("aria-expanded", "false"));
      closeTimer = setTimeout(() => { panel.hidden = true; }, 180);
    }
    const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(close, 220); };

    bar.querySelectorAll("a[data-cat]").forEach((link) => {
      const cat = store.categories.find((c) => c.id === link.dataset.cat);
      if (!cat) return;
      link.setAttribute("aria-haspopup", "true");
      link.setAttribute("aria-expanded", "false");
      if (fine) {
        link.addEventListener("mouseenter", () => open(cat, link));
        link.addEventListener("mouseleave", closeSoon);
        link.addEventListener("focus", () => open(cat, link));
      } else {
        link.addEventListener("click", (e) => {
          if (openId !== cat.id) { e.preventDefault(); open(cat, link); }
        });
      }
    });
    panel.addEventListener("mouseenter", () => clearTimeout(closeTimer));
    panel.addEventListener("mouseleave", closeSoon);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !panel.contains(e.target) && !e.target.closest("a[data-cat]")) close();
    });
  }

  // ---------- empty-state artwork ----------
  // An empty cart, a search that found nothing and the tracking form used to be a lone emoji on
  // white, which is exactly where a shop looks abandoned. These are the same felted-wool
  // photographs as the rest of the site. Kept in store.js rather than home-defaults.js because
  // every page loads store.js and only the homepage loads the defaults file.
  const ART_DEFAULTS = {
    emptyCart: "/assets/brand/wool/empty-cart-v2.avif",
    noResults: "/assets/brand/wool/no-results-v2.avif",
    track:     "/assets/brand/wool/step-3-v2.avif",
    ordered:   "/assets/brand/wool/ordered-v2.avif",
  };
  // Same rule as the copy: an override only counts when it holds a value, so emptying the field
  // in admin falls back to the shipped picture rather than leaving a hole.
  const ART = Object.assign({}, ART_DEFAULTS);
  function setMediaOverrides(media) {
    for (const k of Object.keys(ART_DEFAULTS)) {
      ART[k] = (media && typeof media[k] === "string" && media[k].trim()) || ART_DEFAULTS[k];
    }
    // The footer and strip artwork are CSS backgrounds, and CSS cannot read settings. They are
    // declared as var(--art-*, <shipped url>) so setting the property overrides them and NOT
    // setting it leaves the shipped picture in place, including when the stylesheet loads first.
    const cssVar = (name, url) => {
      if (url && String(url).trim()) {
        document.documentElement.style.setProperty(name, `url("${String(url).replace(/"/g, "%22")}")`);
      } else {
        document.documentElement.style.removeProperty(name);
      }
    };
    cssVar("--art-footer-wide", media && media.footerWide);
    cssVar("--art-footer-tall", media && media.footerTall);
    cssVar("--art-strip", media && media.strip);
  }

  // Builds the standard empty state. `emoji` stays as the fallback: if the photograph is ever
  // missing the error handler below removes it and this still reads as a finished component.
  function emptyState({ art, emoji, title, sub, ctaText, ctaHref }) {
    return `<div class="empty">
      ${art ? `<img class="art" src="${art}" alt="" loading="lazy">` : ""}
      <div class="e"${art ? ' hidden' : ""}>${esc(emoji || "🐾")}</div>
      <p>${esc(title || "")}${sub ? `<br><span class="sub">${esc(sub)}</span>` : ""}</p>
      ${ctaText ? `<a class="btn big" href="${esc(ctaHref || "/shop.html")}">${esc(ctaText)}</a>` : ""}
    </div>`;
  }

  // ---------- floating WhatsApp: stand down while a field is being filled ----------
  // Same corner problem the mega menu already solves (body.mega-open), applied to any text
  // field on any page. Fixed-position buttons live in the same viewport corner regardless of
  // scroll position, so a form whose fields happen to scroll near that corner (the checkout
  // form on cart.html is the case that matters: it is the buying flow) would otherwise sit
  // under the button rather than reachable. Capture phase because focus/blur do not bubble.
  document.addEventListener("focusin", (e) => {
    if (e.target && e.target.matches && e.target.matches("input, textarea, select")) {
      document.body.classList.add("field-focus");
    }
  }, true);
  document.addEventListener("focusout", (e) => {
    if (e.target && e.target.matches && e.target.matches("input, textarea, select")) {
      document.body.classList.remove("field-focus");
    }
  }, true);

  // ---------- broken decorative images ----------
  // Every photograph on this page is client-editable, which means every one of them can end up
  // pointing at a file that was renamed or deleted. A broken-image icon in the middle of a
  // shop reads as neglect, so decorative photos remove themselves on error and the layout
  // falls back to the emoji or plain card it was designed to work as. Capture phase, because
  // `error` on an <img> does not bubble.
  document.addEventListener("error", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement)) return;
    const step = el.closest(".step.has-img");
    if (step) { step.classList.remove("has-img"); el.remove(); return; }
    if (el.classList.contains("av")) { el.remove(); return; }        // review pet portrait
    const emptyBox = el.closest(".empty");
    if (emptyBox) { const e = emptyBox.querySelector(".e"); if (e) e.hidden = false; el.remove(); return; }
    if (el.closest(".bundle") || el.closest(".mini") || el.closest(".cat") || el.classList.contains("ic")) {
      const holder = el.closest(".cat");
      if (holder) holder.classList.remove("has-img");
      el.remove();
    }
  }, true);

  // ---------- floating WhatsApp ----------
  // Ellie's version of the ubiquitous green circle. The green circle is a stranger's button on
  // every site it appears on; this one is made of the same felted wool as the rest of the shop,
  // so it reads as part of the room. The WhatsApp glyph stays recognisable inside it, because
  // the point is that a customer knows instantly what it does.
  function renderWhatsFloat(s) {
    const wa = (s.whatsapp || "").replace(/\D/g, "");
    if (!wa || document.getElementById("wa-float")) return;

    const a = document.createElement("a");
    a.id = "wa-float";
    a.href = "https://wa.me/" + wa;
    a.target = "_blank";
    a.rel = "noopener";
    a.setAttribute("aria-label", t("wa_float"));
    a.innerHTML = `
      <span class="wa-bubble" role="status">${esc(t("wa_bubble"))}</span>
      <span class="wa-pad">
        <svg class="wa-ring" viewBox="0 0 76 76" aria-hidden="true" focusable="false">
          <circle cx="38" cy="38" r="35.5"/>
        </svg>
        <svg class="wa-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <path d="M16 3.2A12.7 12.7 0 0 0 5 22.4L3.4 28.6l6.4-1.7A12.7 12.7 0 1 0 16 3.2zm0 2.4a10.3 10.3 0 1 1-5.3 19.2l-.4-.2-3.8 1 1-3.7-.3-.4A10.3 10.3 0 0 1 16 5.6zm-4.7 5c-.2 0-.6.1-.9.5-.3.4-1.2 1.2-1.2 2.8s1.3 3.2 1.4 3.5c.2.2 2.4 3.9 6 5.3 3 1.2 3.6 1 4.2.9.7 0 2.1-.9 2.4-1.7.3-.8.3-1.5.2-1.7l-.8-.4s-1.9-1-2.2-1.1c-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.3-.7.1a8.4 8.4 0 0 1-2.5-1.5 9.4 9.4 0 0 1-1.7-2.2c-.2-.3 0-.5.1-.7l.5-.6.4-.6v-.6l-1-2.4c-.2-.6-.5-.5-.7-.5z"/>
        </svg>
        <span class="wa-label">${esc(t("wa_float"))}</span>
      </span>`;
    document.body.appendChild(a);

    // Greet once per tab. sessionStorage, not localStorage: a returning customer tomorrow gets
    // the greeting again, but scrolling between five pages today does not re-trigger it.
    if (!sessionStorage.getItem("ae_wa_greeted")) {
      sessionStorage.setItem("ae_wa_greeted", "1");
      setTimeout(() => {
        a.classList.add("greet");
        setTimeout(() => a.classList.remove("greet"), 5200);
      }, 2200);
    }

    // Collision guard. A viewport-fixed button lives in the same corner no matter what has
    // scrolled underneath it, and on a short page that corner is wherever the layout happens
    // to end — a product page's <h1> on a tall hero photo, a form field mid-checkout. The
    // field-focus rule above handles the moment someone is actively typing; this handles the
    // rest by actually measuring: on every scroll/resize, check whether the button's own box
    // overlaps a heading or a form control anywhere in the viewport, and step aside if it does.
    // Deliberately not h3+ (product-card titles repeat dozens of times per grid and would keep
    // the button flickering) — h1/h2 are the page and section titles, which is what "heading"
    // means for a button that must stay reachable rather than permanently hidden.
    const GUARD_SEL = "h1,h2,label,input,textarea,select";
    let guardTick = false;
    function checkCollision() {
      guardTick = false;
      const r = a.getBoundingClientRect();
      if (!r.width) return;
      let hit = false;
      const vh = window.innerHeight;
      document.querySelectorAll(GUARD_SEL).forEach((el) => {
        if (hit) return;
        const er = el.getBoundingClientRect();
        if (er.bottom < 0 || er.top > vh || !er.width) return;
        if (er.left < r.right && er.right > r.left && er.top < r.bottom && er.bottom > r.top) hit = true;
      });
      a.classList.toggle("wa-collide", hit);
    }
    function queueCheck() {
      if (guardTick) return;
      guardTick = true;
      requestAnimationFrame(checkCollision);
    }
    window.addEventListener("scroll", queueCheck, { passive: true });
    window.addEventListener("resize", queueCheck);
    queueCheck();
  }

  // ---------- product card ----------
  function badgeFor(p) {
    const pr = priceOf(p);
    if (stockOf(p) <= 0) return `<span class="b out">${t("out")}</span>`;
    if (pr.sale != null) {
      const pct = Math.round((1 - pr.now / pr.base) * 100);
      // dir="ltr" for the same reason the prices and the phone numbers carry it: the minus is a
      // bidi-neutral character, so in an Arabic paragraph "−17%" reorders to "17%−" and the sign
      // lands on the wrong end of the number. Same class of bug, same fix.
      return `<span class="b sale" dir="ltr">−${pct}%</span>`;
    }
    if ((p.badge || "").toLowerCase() === "bestseller") return `<span class="b best">${t("bestseller")}</span>`;
    if ((p.badge || "").toLowerCase() === "new") return `<span class="b new">${t("new_b")}</span>`;
    if (p.badge) return `<span class="b">${esc(p.badge)}</span>`;
    return "";
  }


  // ── Drawn fallback art ──────────────────────────────────────────────────────────────────
  //
  // A product with no photograph used to render an empty box. With 240 products on the shelf and
  // the photography still being shot, that is most of the catalog, and a grid of blank rectangles
  // reads as broken rather than as "photos coming". This draws something intentional instead,
  // seeded from the product's own category and paletteIndex so a given product always looks the
  // same, and tinted inside Ellie's lavender/cream family rather than a generic grey.
  //
  // Mirrors the same idea in the iOS app (AnaEllie/Components/ProductArt.swift).

  // Retuned to lavender and oatmeal on 2026-08-09 with the rest of the palette. This matters
  // more than it looks: 126 of 240 products have no photograph yet, so on a busy category page
  // these drawn tiles sit directly beside real packshots shot on #E4E3F4. Keeping the gradients
  // inside that same lavender-to-oatmeal range is what makes a half-photographed shelf read as
  // one deliberate set rather than two.
  const ART_BANDS = [
    ["#EFEDF8", "#D9D4EA"], ["#F2F0F9", "#DFDAEE"], ["#EDEBF6", "#D2CCE4"],
    ["#F4F0E9", "#E2D8C3"], ["#EFEDF5", "#D6D0E6"], ["#F2EEE6", "#DFD5C4"],
    ["#EEECF7", "#D5CFE8"], ["#F1EFF8", "#DCD6EC"],
  ];

  const ART_GLYPH = {
    food: "M20 34h24a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6zm2-6c0-6 4-10 10-10s10 4 10 10z",
    treats: "M22 26c0-4 3-7 7-7h6c4 0 7 3 7 7v12c0 4-3 7-7 7h-6c-4 0-7-3-7-7z",
    toys: "M32 18a14 14 0 1 0 0 28 14 14 0 0 0 0-28zm0 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12z",
    accessories: "M32 18a14 14 0 1 0 0 28 14 14 0 0 0 0-28zm0 5a9 9 0 1 1 0 18 9 9 0 0 1 0-18z",
    grooming: "M24 20l16 24M40 20L24 44",
    health: "M28 20h8v8h8v8h-8v8h-8v-8h-8v-8h8z",
    litter: "M20 28h24v16a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4z",
    birdSupplies: "M26 24c8 0 14 5 14 12 0 4-3 8-8 8s-10-4-10-10c0-5 2-10 4-10z",
    apparel: "M24 22l8-4 8 4 4 6-5 3v15H25V31l-5-3z",
    drinkware: "M24 22h14v18a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6zm14 4h4a4 4 0 0 1 0 8h-4",
    bags: "M22 26h20v18a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4zm6 0v-4a4 4 0 0 1 8 0v4",
    digitalGoods: "M22 20h20v24H22zM26 26h12M26 32h12M26 38h8",
  };

  const ART_FALLBACK = "M26 30a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm12 0a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM22 42a10 10 0 0 1 20 0z";

  function fallbackArt(p) {
    const band = ART_BANDS[(p.paletteIndex || 0) % ART_BANDS.length];
    const path = ART_GLYPH[p.category] || ART_FALLBACK;
    const stroke = /M\d+ \d+l/.test(path) || p.category === "grooming";
    return (
      '<svg class="art" viewBox="0 0 64 64" role="img" aria-hidden="true">' +
        '<defs><linearGradient id="g' + (p.paletteIndex || 0) + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="' + band[0] + '"/><stop offset="100%" stop-color="' + band[1] + '"/>' +
        '</linearGradient></defs>' +
        '<rect width="64" height="64" fill="url(#g' + (p.paletteIndex || 0) + ')"/>' +
        '<path d="' + path + '" fill="' + (stroke ? "none" : "#4A3F5C") + '" ' +
          'stroke="' + (stroke ? "#4A3F5C" : "none") + '" stroke-width="3" stroke-linecap="round" ' +
          'opacity="0.34"/>' +
      '</svg>'
    );
  }

  function productCard(p, store) {
    const pr = priceOf(p);
    const img = (p.images && p.images[0]) || "";
    const cat = (store.categories || []).find((c) => c.id === p.categoryId);
    const soldOut = stockOf(p) <= 0;
    const meta = [p.brand, cat ? catName(cat) : ""].filter(Boolean).join(" · ");
    // Same reasoning as the footer's phone numbers: a price ("38 JD", or a struck "38 JD"
    // next to a sale "32 JD") is a left-to-right sequence even inside Arabic. Without an
    // explicit dir the bidi algorithm can reorder/merge the two adjacent numbers, which read
    // as a garbled range rather than two prices.
    return `
    <a class="card" href="/product.html?id=${p.id}">
      <div class="img">${badgeFor(p)}${img ? `<img loading="lazy" src="${esc(img)}" alt="${esc(nameOf(p))}">` : fallbackArt(p)}</div>
      <div class="bd">
        <h3>${esc(nameOf(p))}</h3>
        <div class="m">${esc(meta)}</div>
        <div class="prow">
          <span class="price">${pr.sale != null ? `<s dir="ltr">${money(pr.base)}</s>` : ""}<span dir="ltr">${money(pr.now)}</span></span>
          <button class="add" data-add="${p.id}" ${soldOut ? "disabled" : ""} aria-label="${t("add")}">+</button>
        </div>
      </div>
    </a>`;
  }

  function bindQuickAdd(container, store) {
    container.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-add]");
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      const p = store.products.find((x) => x.id === btn.dataset.add);
      if (!p) return;
      if (p.type === "variable") { location.href = "/product.html?id=" + p.id; return; }
      cartAdd(p.id, "", 1);
    });
  }

  // expose
  window.AE = { t, isAr, money, priceOf, nameOf, catName, stockOf, esc, toast,
    fetchStore, renderChrome, productCard, bindQuickAdd,
    cartGet, cartSet, cartAdd, cartCount, renderCartCount, pawSvg, ART, emptyState,
    setCopyOverrides, setMediaOverrides };
})();
