/* Browser end-to-end test: storefront shopping flow + admin dashboard, with screenshots.
 *
 * Catalog note: this now runs against the real client catalog pulled from Firestore
 * (hundreds of products, all "simple" type — no variable/variant products exist in the
 * live data). Tests that need a variable product (size/color options, variant matrix)
 * create a disposable one through the admin API and clean it up at the end, instead of
 * assuming a specific demo product id like the old "p-collar" exists.
 */

// The admin passcode is client-editable in admin -> Settings, so hardcoding it here means the
// whole suite starts failing with "unauthorized" the first time it is changed, which is exactly
// what happened. Read the live value, and let PASSCODE override it for a remote run.
const PASSCODE = process.env.PASSCODE || (() => {
  try {
    return require("./data/settings.json").adminPasscode || "maryam";
  } catch (_) {
    return "maryam";
  }
})();

// `networkidle` is not a signal that the client-side grid has rendered, and it became actively
// unreliable once the pages started loading real photography: it can resolve while #grid is
// still empty, which failed these assertions while the feature itself worked. Wait for the
// grid to hold cards, or for the empty state to be shown, whichever happens.
async function gotoShop(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelectorAll("#grid .card").length > 0 ||
          (document.querySelector("#empty") || {}).style?.display === "block",
    null, { timeout: 20000 }
  ).catch(() => {});
  await page.waitForTimeout(300);
}

function loadPlaywrightCore() {
  // Prefer a normal resolution first (works if playwright-core is a real dependency
  // or reachable via NODE_PATH/global node_modules).
  try {
    return require("playwright-core");
  } catch (_) {}

  const fs = require("fs");
  const path = require("path");
  const os = require("os");

  const candidates = [];

  // Common npx cache location: ~/.npm/_npx/<hash>/node_modules/playwright-core
  const npxRoot = path.join(os.homedir(), ".npm", "_npx");
  try {
    for (const hash of fs.readdirSync(npxRoot)) {
      candidates.push(path.join(npxRoot, hash, "node_modules", "playwright-core"));
    }
  } catch (_) {}

  // Other plausible local install locations.
  candidates.push(
    path.join(os.homedir(), "node_modules", "playwright-core"),
    path.join(os.homedir(), ".local", "node", "lib", "node_modules", "playwright-core"),
    path.join(__dirname, "node_modules", "playwright-core")
  );

  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, "index.js"))) {
        return require(dir);
      }
    } catch (_) {}
  }

  console.error(
    "✗ Could not find playwright-core anywhere on this machine.\n" +
    "  Searched: " + candidates.join(", ") + "\n" +
    "  Install it with: npm install playwright-core   (or) npx playwright install\n" +
    "  then re-run: node test_e2e.cjs"
  );
  process.exit(1);
}

const { chromium } = loadPlaywrightCore();
const fs = require("fs");

const BASE = "http://localhost:5179";
const SHOTS = __dirname + "/shots";
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS);
let step = 0;
const fail = (m) => { console.error("✗ FAIL:", m); process.exit(1); };
const ok = (m) => console.log("  ✓", ++step + ".", m);

// ---- admin API helpers (plain fetch, no browser) used to set up/tear down
// disposable fixtures so the test doesn't depend on specific demo product ids
// that no longer exist in the real catalog. ----
let adminCookie = "";
async function api(method, path, body) {
  const r = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(adminCookie ? { Cookie: adminCookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setc = r.headers.get("set-cookie");
  if (setc) adminCookie = setc.split(";")[0];
  const text = await r.text();
  try { return { status: r.status, json: JSON.parse(text) }; } catch { return { status: r.status, json: text }; }
}

// The shop is closed to the public until the invitation code is posted (see the gate section in
// server.py), so every browser context here has to carry the invite cookie or it would only ever
// photograph the coming-soon door. Deliberately NOT routed through `api()` above: that helper
// stores whatever Set-Cookie comes back as the ADMIN cookie, and this one is a different door.
const INVITE_CODE = process.env.ELLIE_INVITE_CODE || "LOOM-2299";
let inviteCookie = null;
async function unlockGate() {
  const r = await fetch(BASE + "/api/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: INVITE_CODE }),
  });
  const m = /ae_invite=([a-f0-9]+)/.exec(r.headers.get("set-cookie") || "");
  if (!m) fail("could not open the pre-launch gate — is ELLIE_INVITE_CODE right?");
  inviteCookie = { name: "ae_invite", value: m[1], domain: "localhost", path: "/" };
}

(async () => {
  await unlockGate();

  // create a disposable variable product (3 sizes × 3 colors = 9 variants) so the
  // product-detail / variant-matrix flows have something real to exercise regardless
  // of whether the live catalog currently has any variable products.
  await api("POST", "/api/admin/login", { passcode: PASSCODE });
  const attrs = [{ name: "Size", values: ["S", "M", "L"] }, { name: "Color", values: ["Red", "Blue", "Black"] }];
  const variants = [];
  for (const s of ["S", "M", "L"]) for (const c of ["Red", "Blue", "Black"]) {
    variants.push({ sku: `TEST-COLLAR-${s}-${c.toUpperCase()}`, options: { Size: s, Color: c }, price: 15, stock: 8 });
  }
  const createRes = await api("POST", "/api/admin/products", {
    name_en: "Test Variant Collar", name_ar: "طوق اختبار متغير", sku: "TEST-COLLAR", categoryId: "c-dogs",
    price: 15, salePrice: "", stock: 0, images: [], status: "active", featured: false,
    attributes: attrs, variants,
  });
  if (createRes.status !== 200) fail("could not create fixture variant product: " + JSON.stringify(createRes.json));
  const fixtureProduct = createRes.json;

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await page.context().addCookies([inviteCookie]);
  // Product images now come from an external Firebase host (real client catalog,
  // ~100+ images per listing page) instead of local /uploads/*.svg, so "networkidle"
  // needs more headroom than the old 30s default to avoid flaking on slow image loads.
  page.setDefaultNavigationTimeout(60000);
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => fail("JS error on " + page.url() + ": " + e.message));
  const shot = (name, full) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !!full });

  // ---------- storefront ----------
  await page.goto(BASE, { waitUntil: "networkidle" });
  if (!(await page.textContent("h1")).includes("Stock up")) fail("hero headline missing");
  const homeCards = await page.$$(".card");
  if (homeCards.length < 8) fail("product cards missing on home");
  await shot("01-home", true);
  ok("home renders (hero + categories + products)");

  // quick add from card (simple product) — pick whatever the first in-stock card is,
  // rather than a hardcoded demo product id.
  const addBtn = await page.$("[data-add]:not([disabled])");
  if (!addBtn) fail("no addable product card found on home");
  await addBtn.click();
  await page.waitForTimeout(400);
  if ((await page.textContent(".chip.cart .n")) !== "1") fail("cart badge after quick add");
  ok("quick-add updates cart badge");

  // shop page + search + filter
  await gotoShop(page, BASE + "/shop.html?cat=c-dogs");
  const dogCards = (await page.$$("#grid .card")).length;
  if (dogCards < 4) fail("dog category listing");
  await shot("02-shop");
  ok(`shop category filter (${dogCards} dog products)`);

  await gotoShop(page, BASE + "/shop.html?q=" + encodeURIComponent(fixtureProduct.name_en));
  const searchCards = await page.$$("#grid .card");
  if (searchCards.length < 1) fail("search results for fixture product name");
  ok(`search finds the fixture product (${searchCards.length} result(s))`);

  await gotoShop(page, BASE + "/shop.html?sale=1");
  if ((await page.$$("#grid .card")).length < 2) fail("sale filter");
  ok("deals filter shows sale items");

  // product page with variants (fixture product created above)
  await page.goto(BASE + `/product.html?id=${fixtureProduct.id}`, { waitUntil: "networkidle" });
  await page.click('.opt[data-attr="Size"][data-val="M"]');
  await page.click('.opt[data-attr="Color"][data-val="Red"]');
  await page.waitForTimeout(200);
  const stockline = await page.textContent(".stockline");
  if (!stockline.includes("In stock") && !stockline.includes("left")) fail("variant stock line: " + stockline);
  await shot("03-product");
  await page.click("#addbtn");
  await page.waitForTimeout(400);
  if ((await page.textContent(".chip.cart .n")) !== "2") fail("cart badge after variant add");
  ok("variant selection (Size M / Red) + add to cart");

  // cart + checkout
  await page.goto(BASE + "/cart.html", { waitUntil: "networkidle" });
  if ((await page.$$(".citem")).length !== 2) fail("cart items");
  await page.fill("#f-name", "Browser Tester");
  await page.fill("#f-phone", "0798887766");
  await page.fill("#f-address", "Gardens St 44, building 3");
  await shot("04-cart", true);
  await page.click("#place");
  await page.waitForSelector(".confirm .num", { timeout: 5000 });
  const orderNum = (await page.textContent(".confirm .num")).trim();
  if (!/^AE-\d+$/.test(orderNum)) fail("order number: " + orderNum);
  await shot("05-confirm");
  ok(`checkout placed order ${orderNum}`);

  // tracking
  await page.goto(BASE + `/track.html?number=${orderNum}`, { waitUntil: "networkidle" });
  await page.fill("#f-phone", "0798887766");
  await page.click("#go");
  await page.waitForSelector(".tstep.done", { timeout: 5000 });
  await shot("06-track");
  ok("customer tracking shows timeline");

  // arabic toggle
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.click("#lang-toggle");
  await page.waitForLoadState("networkidle");
  if ((await page.getAttribute("html", "dir")) !== "rtl") fail("RTL not applied");
  if (!(await page.textContent("h1")).includes("خزّن")) fail("Arabic hero missing");
  await shot("07-home-arabic", true);
  await page.click("#lang-toggle"); // back to EN
  await page.waitForLoadState("networkidle");
  ok("Arabic toggle → full RTL homepage");

  // ---------- admin ----------
  await page.goto(BASE + "/admin", { waitUntil: "load" });
  await page.waitForSelector("#login", { state: "visible" });
  await shot("08-admin-login");
  await page.fill("#passcode", PASSCODE);
  await page.click("#login-btn");
  await page.waitForSelector("#shell", { state: "visible" });
  await page.waitForSelector(".kpi", { timeout: 5000 });
  await shot("09-admin-dashboard");
  ok("admin login + dashboard KPIs");

  // orders: open the new order, change status
  await page.click('a[data-m="orders"]');
  await page.waitForSelector("tr.row");
  await shot("10-admin-orders");
  await page.click("tr.row"); // newest first
  await page.waitForSelector(".ostatus");
  await page.click('.ostatus button[data-st="preparing"]');
  // Wait for the tag to actually change rather than for a fixed 500ms. The write can be slow
  // when the shared database is unreachable and the server is falling back to local disk, and
  // a timing-based assert here failed while the feature itself worked perfectly.
  await page.waitForFunction(
    () => (document.querySelector(".topbar .tag") || {}).textContent?.includes("Preparing"),
    null, { timeout: 15000 }
  ).catch(() => {});
  const tag = await page.textContent(".topbar .tag");
  if (!tag.includes("Preparing")) fail("status change: " + tag);
  await shot("11-admin-order-detail");
  ok("order opened + status → Preparing");

  // verify tracking reflects it
  const trackRes = await page.evaluate(async (n) => {
    const r = await fetch(`/api/track?number=${n}&phone=0798887766`);
    return (await r.json()).status;
  }, orderNum);
  if (trackRes !== "preparing") fail("tracking status: " + trackRes);
  ok("customer tracking reflects new status instantly");

  // products list + editor (fixture product with 9 variants created above)
  await page.click('a[data-m="products"]');
  await page.waitForSelector("tr.row");
  await shot("12-admin-products");
  await page.evaluate((h) => { location.hash = h; }, `#/products/${fixtureProduct.id}`);
  await page.waitForSelector(".vartable");
  const varRows = (await page.$$(".vartable tr")).length - 1;
  if (varRows !== 9) fail("variant rows: " + varRows);
  await shot("13-admin-product-editor", true);
  ok("product editor shows 9 fixture-product variants (swatches)");

  // create a product through the UI
  await page.evaluate((h) => { location.hash = h; }, "#/products/new");
  await page.waitForSelector("#f-name_en");
  await page.fill("#f-name_en", "UI Test Bow Tie");
  await page.fill("#f-price", "3.5");
  await page.fill("#f-stock", "12");
  await page.click("#save");
  await page.waitForTimeout(600);
  const listHtml = await page.textContent("#plist");
  if (!listHtml.includes("UI Test Bow Tie")) fail("new product not in list");
  ok("created product through admin UI");

  // it appears in the store
  await page.goto(BASE + "/shop.html?q=bow tie", { waitUntil: "networkidle" });
  if ((await page.$$("#grid .card")).length !== 1) fail("new product not in storefront");
  ok("new product live in storefront");

  // delete it again
  await page.goto(BASE + "/admin#/products", { waitUntil: "load" });
  await page.waitForSelector("#pq");
  await page.fill("#pq", "bow tie");
  await page.waitForTimeout(400);
  await page.click("#plist tr.row");
  await page.waitForSelector("#del");
  page.on("dialog", (d) => d.accept());
  await page.click("#del");
  await page.waitForTimeout(600);
  ok("deleted test product");

  // categories view
  await page.evaluate((h) => { location.hash = h; }, "#/categories");
  await page.waitForSelector("[data-csave]");
  await shot("14-admin-categories");
  ok("categories manager renders");

  // appearance: edit hero kicker and save
  await page.evaluate((h) => { location.hash = h; }, "#/appearance");
  await page.waitForSelector("#h-kicker");
  const originalKicker = await page.inputValue("#h-kicker");
  await page.fill("#h-kicker", "E2E was here");
  await page.click("#save");
  // Same reason as the order-status assert: wait for the value to land, not for a fixed delay.
  await page.waitForFunction(
    async () => (await (await fetch("/api/store")).json()).settings.hero.kicker === "E2E was here",
    null, { timeout: 15000 }
  ).catch(() => {});
  await shot("15-admin-appearance", true);
  const heroKicker = await page.evaluate(async () => (await (await fetch("/api/store")).json()).settings.hero.kicker);
  if (heroKicker !== "E2E was here") fail("hero kicker not saved");
  await page.fill("#h-kicker", originalKicker);
  await page.click("#save");
  await page.waitForTimeout(400);
  ok("appearance editor saves hero (verified via public API, then restored)");

  // settings render
  await page.evaluate((h) => { location.hash = h; }, "#/settings");
  await page.waitForSelector("#s-cliq");
  await shot("16-admin-settings");
  ok("settings view renders");

  // mobile viewport sanity
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mob.context().addCookies([inviteCookie]);
  mob.setDefaultNavigationTimeout(60000);
  mob.setDefaultTimeout(60000);
  mob.on("pageerror", (e) => fail("mobile JS error: " + e.message));
  await mob.goto(BASE, { waitUntil: "networkidle" });
  await mob.screenshot({ path: SHOTS + "/17-mobile-home.png", fullPage: true });
  await mob.goto(BASE + `/product.html?id=${fixtureProduct.id}`, { waitUntil: "networkidle" });
  await mob.screenshot({ path: SHOTS + "/18-mobile-product.png" });
  ok("mobile viewport renders clean (no JS errors)");

  await browser.close();

  // clean up the disposable fixture product
  await api("DELETE", `/api/admin/products/${fixtureProduct.id}`);

  console.log(`\nALL ${step} BROWSER TESTS PASSED ✅  — screenshots in shots/`);
})().catch(async (e) => {
  console.error("✗ FAIL:", e.message);
  try { await api("DELETE", `/api/admin/products/${(await api("GET", "/api/admin/products")).json.find((p) => p.sku === "TEST-COLLAR")?.id}`); } catch (_) {}
  process.exit(1);
});
