/* Saint Fetch storefront — shared runtime: i18n, header/footer, cart, api */
(function () {
  "use strict";

  // ---------- i18n ----------
  const L = {
    en: {
      search_ph: "Search food, toys, litter, treats…", search: "Search",
      saved: "♡", cart: "Cart", deals: "🔥 Deals", new_in: "New in", all: "All",
      shop: "Shop", track: "Track order", lang: "عربي",
      hero_cta: "Shop the deals", shop_by: "Shop by companion", best: "Today's best sellers",
      see_all: "See all products →", featured: "Featured picks",
      add: "Add", added: "Added to cart", out: "Out of stock",
      sale: "Sale", bestseller: "Bestseller", new_b: "New", for_humans: "For humans",
      subscribe_t: "Questions? We're one message away.", subscribe_d: "WhatsApp us anytime — real humans, fast answers.",
      subscribe_cta: "WhatsApp us",
      footer_delivery: "Delivery", footer_returns: "Returns", footer_wa: "WhatsApp", footer_ig: "Instagram",
      results: "products", no_results: "No products match — try another search.",
      sort_new: "Newest", sort_price_a: "Price: low to high", sort_price_d: "Price: high to low", sort_name: "Name",
      choose: "Choose", qty: "Quantity", add_to_cart: "Add to cart", in_stock: "In stock",
      low_stock: "Only {n} left — order soon", out_stock: "Out of stock", sku: "SKU",
      related: "You may also like", back_shop: "← Back to shop",
      cart_title: "Your cart", cart_empty: "Your cart is empty", cart_empty_d: "Good boys are waiting. Go find them something.",
      go_shop: "Go shopping", summary: "Order summary", subtotal: "Subtotal", delivery: "Delivery",
      free: "Free", total: "Total", free_note: "Free delivery over {n} JD",
      checkout: "Checkout", your_details: "Delivery details", name: "Full name", phone: "Phone",
      city: "City", address: "Address", note: "Note (optional)", payment: "Payment",
      cod: "💵 Cash on delivery", cliq: "📲 CliQ transfer", place: "Place order",
      placing: "Placing order…",
      confirm_t: "Order placed!", confirm_d: "We got it. We'll call you to confirm, then it's on its way.",
      confirm_keep: "Keep this number to track your order:",
      cliq_pay: "Please send {total} JD via CliQ to alias: {alias} — we'll confirm on WhatsApp.",
      track_t: "Track your order", track_d: "Enter your order number and the phone you ordered with.",
      order_no: "Order number", track_btn: "Track", not_found: "We couldn't find that order — check the number and phone.",
      st_new: "Order received", st_preparing: "Being prepared", st_delivered: "Delivered", st_cancelled: "Cancelled",
      st_new_d: "We've got your order and we'll call to confirm.",
      st_preparing_d: "Your goodies are being packed.",
      st_delivered_d: "Enjoy! Tail wags all around.",
      continue: "Continue shopping",
    },
    ar: {
      search_ph: "دوّر على أكل، ألعاب، رمل، مكافآت…", search: "بحث",
      saved: "♡", cart: "السلة", deals: "🔥 العروض", new_in: "وصل حديثاً", all: "الكل",
      shop: "المتجر", track: "تتبّع الطلب", lang: "English",
      hero_cta: "تسوّق العروض", shop_by: "تسوّق حسب الصديق", best: "الأكثر مبيعاً اليوم",
      see_all: "← كل المنتجات", featured: "مختاراتنا",
      add: "أضف", added: "انضاف عالسلة", out: "نفدت الكمية",
      sale: "تخفيض", bestseller: "الأكثر مبيعاً", new_b: "جديد", for_humans: "للبشر",
      subscribe_t: "عندك سؤال؟ إحنا رسالة وبس.", subscribe_d: "واتساب بأي وقت — ناس حقيقيين وردّ سريع.",
      subscribe_cta: "راسلنا واتساب",
      footer_delivery: "التوصيل", footer_returns: "الإرجاع", footer_wa: "واتساب", footer_ig: "انستغرام",
      results: "منتج", no_results: "ما في نتائج — جرّب كلمة ثانية.",
      sort_new: "الأحدث", sort_price_a: "السعر: من الأقل", sort_price_d: "السعر: من الأعلى", sort_name: "الاسم",
      choose: "اختر", qty: "الكمية", add_to_cart: "أضف إلى السلة", in_stock: "متوفر",
      low_stock: "باقي {n} فقط — اطلب بسرعة", out_stock: "نفدت الكمية", sku: "رمز المنتج",
      related: "ممكن يعجبك كمان", back_shop: "→ رجوع للمتجر",
      cart_title: "سلتك", cart_empty: "سلتك فاضية", cart_empty_d: "الأصدقاء الطيبين بستنوا شي زاكي.",
      go_shop: "روح تسوّق", summary: "ملخص الطلب", subtotal: "المجموع", delivery: "التوصيل",
      free: "مجاني", total: "الإجمالي", free_note: "توصيل مجاني فوق {n} دينار",
      checkout: "إتمام الطلب", your_details: "بيانات التوصيل", name: "الاسم الكامل", phone: "رقم الهاتف",
      city: "المدينة", address: "العنوان", note: "ملاحظة (اختياري)", payment: "الدفع",
      cod: "💵 كاش عند التوصيل", cliq: "📲 تحويل كليك", place: "أكّد الطلب",
      placing: "عم نأكد طلبك…",
      confirm_t: "تم الطلب!", confirm_d: "وصلنا طلبك. رح نتصل نأكد وبعدها بطريقه إلك.",
      confirm_keep: "احتفظ بهالرقم لتتبع طلبك:",
      cliq_pay: "حوّل {total} دينار عبر كليك على: {alias} — ونأكد عالواتساب.",
      track_t: "تتبّع طلبك", track_d: "أدخل رقم الطلب ورقم الهاتف يلي طلبت فيه.",
      order_no: "رقم الطلب", track_btn: "تتبّع", not_found: "ما لقينا الطلب — تأكد من الرقمين.",
      st_new: "استلمنا الطلب", st_preparing: "قيد التجهيز", st_delivered: "تم التوصيل", st_cancelled: "ملغي",
      st_new_d: "وصلنا طلبك ورح نتصل نأكد.",
      st_preparing_d: "عم نغلّف أغراضك.",
      st_delivered_d: "بالهنا! هزّة ذيل من قلبنا.",
      continue: "كمّل تسوق",
    },
  };

  let lang = localStorage.getItem("ae_lang") || "en";
  const t = (k, vars) => {
    let s = (L[lang] && L[lang][k]) || L.en[k] || k;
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
  function pawSvg(size, color) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}"><ellipse cx="12" cy="15" rx="6" ry="5"/><circle cx="5" cy="9" r="2.4"/><circle cx="10" cy="6" r="2.4"/><circle cx="14.5" cy="6" r="2.4"/><circle cx="19" cy="9" r="2.4"/></svg>`;
  }

  async function renderChrome(active) {
    const store = await fetchStore();
    const s = store.settings || {};
    const ann = isAr() && s.announcement_ar ? s.announcement_ar : (s.announcement || "");
    const header = document.getElementById("site-header");
    if (header) {
      header.innerHTML = `
      ${ann ? `<div class="announce">${ann}</div>` : ""}
      <div class="nav">
        <a class="logo" href="/"><img class="brandmark" src="/assets/brand/mark.png" alt="">${esc(s.storeName || "Saint Fetch")}</a>
        <form class="search" id="nav-search" action="/shop.html">
          <input name="q" placeholder="${t("search_ph")}" value="${esc(new URLSearchParams(location.search).get("q") || "")}">
          <button type="submit">${t("search")}</button>
        </form>
        <div class="nav-actions">
          <button class="chip" id="lang-toggle">${t("lang")}</button>
          <a class="chip" href="/track.html">📦 <span class="hide-sm">${t("track")}</span></a>
          <a class="chip cart" href="/cart.html">🛒 ${t("cart")} <span class="n">${cartCount()}</span></a>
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
        html += `<a href="/shop.html?cat=${c.id}" class="${curCat === c.id ? "on" : ""}">${esc(catName(c))}</a>`;
      }
      bar.innerHTML = html;
      header.querySelector("#lang-toggle").onclick = () => {
        lang = isAr() ? "en" : "ar";
        localStorage.setItem("ae_lang", lang);
        location.reload();
      };
    }
    const footer = document.getElementById("site-footer");
    if (footer) {
      const wa = (s.whatsapp || "").replace(/\D/g, "");
      footer.innerHTML = `
        <span>${esc(s.storeName || "Saint Fetch")} — ${isAr() ? "متجر الحيوانات الأليفة، عمّان" : "pet store, Amman"} 🐾</span>
        <span>
          <a href="${wa ? "https://wa.me/" + wa : "#"}" target="_blank" rel="noopener">${t("footer_wa")}</a> ·
          <a href="${esc(s.instagram || "#")}" target="_blank" rel="noopener">${t("footer_ig")}</a> ·
          <a href="/track.html">${t("track")}</a>
        </span>
        <span>${isAr() ? "عمّان · الأردن" : "Amman · Jordan · عمّان"}</span>`;
    }
    renderCartCount();
    return store;
  }

  // ---------- product card ----------
  function badgeFor(p) {
    const pr = priceOf(p);
    if (stockOf(p) <= 0) return `<span class="b out">${t("out")}</span>`;
    if (pr.sale != null) {
      const pct = Math.round((1 - pr.now / pr.base) * 100);
      return `<span class="b sale">−${pct}%</span>`;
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
  // same, and tinted inside Saint Fetch's green/sage family rather than a generic grey.
  //
  // Mirrors the same idea in the iOS app (AnaEllie/Components/ProductArt.swift).

  const ART_BANDS = [
    ["#E8F1E4", "#CFE3CC"], ["#EDF2E6", "#D7E6CE"], ["#E6EFE9", "#C9E0D4"],
    ["#F1EDE3", "#E2D8C3"], ["#EAF0EC", "#CFE0D6"], ["#F0ECE4", "#DFD5C4"],
    ["#E7EFE8", "#CBDFD0"], ["#EEF1E9", "#D9E4D0"],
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
        '<path d="' + path + '" fill="' + (stroke ? "none" : "#264132") + '" ' +
          'stroke="' + (stroke ? "#264132" : "none") + '" stroke-width="3" stroke-linecap="round" ' +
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
    return `
    <a class="card" href="/product.html?id=${p.id}">
      <div class="img">${badgeFor(p)}${img ? `<img loading="lazy" src="${esc(img)}" alt="${esc(nameOf(p))}">` : fallbackArt(p)}</div>
      <div class="bd">
        <h3>${esc(nameOf(p))}</h3>
        <div class="m">${esc(meta)}</div>
        <div class="prow">
          <span class="price">${pr.sale != null ? `<s>${money(pr.base)}</s>` : ""}${money(pr.now)}</span>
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
    cartGet, cartSet, cartAdd, cartCount, renderCartCount, pawSvg };
})();
