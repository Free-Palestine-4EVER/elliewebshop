/* Browser end-to-end test: storefront shopping flow + admin dashboard, with screenshots. */
const { chromium } = require("/Users/anahata/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core/index.js");
const fs = require("fs");

const BASE = "http://localhost:5179";
const SHOTS = __dirname + "/shots";
if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS);
let step = 0;
const fail = (m) => { console.error("✗ FAIL:", m); process.exit(1); };
const ok = (m) => console.log("  ✓", ++step + ".", m);

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  page.on("pageerror", (e) => fail("JS error on " + page.url() + ": " + e.message));
  const shot = (name, full) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !!full });

  // ---------- storefront ----------
  await page.goto(BASE, { waitUntil: "networkidle" });
  if (!(await page.textContent("h1")).includes("Stock up")) fail("hero headline missing");
  if ((await page.$$(".card")).length < 8) fail("product cards missing on home");
  await shot("01-home", true);
  ok("home renders (hero + categories + products)");

  // quick add from card (simple product)
  await page.click('[data-add="p-mouse"]');
  await page.waitForTimeout(400);
  if ((await page.textContent(".chip.cart .n")) !== "1") fail("cart badge after quick add");
  ok("quick-add updates cart badge");

  // shop page + search + filter
  await page.goto(BASE + "/shop.html?cat=c-dogs", { waitUntil: "networkidle" });
  const dogCards = (await page.$$("#grid .card")).length;
  if (dogCards < 4) fail("dog category listing");
  await shot("02-shop");
  ok(`shop category filter (${dogCards} dog products)`);

  await page.goto(BASE + "/shop.html?q=hoodie", { waitUntil: "networkidle" });
  if ((await page.$$("#grid .card")).length !== 1) fail("search results");
  ok("search finds the hoodie");

  await page.goto(BASE + "/shop.html?sale=1", { waitUntil: "networkidle" });
  if ((await page.$$("#grid .card")).length < 2) fail("sale filter");
  ok("deals filter shows sale items");

  // product page with variants
  await page.goto(BASE + "/product.html?id=p-collar", { waitUntil: "networkidle" });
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
  if (!/^SF-\d+$/.test(orderNum)) fail("order number: " + orderNum);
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
  await page.fill("#passcode", "maryam");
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
  await page.waitForTimeout(500);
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

  // products list + editor
  await page.click('a[data-m="products"]');
  await page.waitForSelector("tr.row");
  await shot("12-admin-products");
  await page.evaluate((h) => { location.hash = h; }, "#/products/p-collar");
  await page.waitForSelector(".vartable");
  const varRows = (await page.$$(".vartable tr")).length - 1;
  if (varRows !== 9) fail("variant rows: " + varRows);
  await shot("13-admin-product-editor", true);
  ok("product editor shows 9 collar variants (swatches)");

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
  await page.fill("#h-kicker", "E2E was here");
  await page.click("#save");
  await page.waitForTimeout(500);
  await shot("15-admin-appearance", true);
  const heroKicker = await page.evaluate(async () => (await (await fetch("/api/store")).json()).settings.hero.kicker);
  if (heroKicker !== "E2E was here") fail("hero kicker not saved");
  await page.fill("#h-kicker", "This week only");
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
  mob.on("pageerror", (e) => fail("mobile JS error: " + e.message));
  await mob.goto(BASE, { waitUntil: "networkidle" });
  await mob.screenshot({ path: SHOTS + "/17-mobile-home.png", fullPage: true });
  await mob.goto(BASE + "/product.html?id=p-collar", { waitUntil: "networkidle" });
  await mob.screenshot({ path: SHOTS + "/18-mobile-product.png" });
  ok("mobile viewport renders clean (no JS errors)");

  await browser.close();
  console.log(`\nALL ${step} BROWSER TESTS PASSED ✅  — screenshots in shots/`);
})().catch((e) => { console.error("✗ FAIL:", e.message); process.exit(1); });
