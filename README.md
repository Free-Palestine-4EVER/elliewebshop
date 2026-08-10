# Ellie — Online Pet Store 🐾

Direction A "Market Fresh" storefront + a Shopify-practical admin dashboard.
Built by LOOM for client **Maryam**. Originally white-labelled "Saint Fetch"; rebranded
2026-08-09 to carry the client's real house brand, **Ellie أنا** (English "Ellie", Arabic
"إيلي"), the same name printed on every product pack in the photography. Brand: forest
green `#264132` on sage `#DCEDDA`, kept unchanged through the rebrand since the Ellie
mark is monochrome and doesn't compete with it. Logo assets at `public/assets/brand/`
(`ellie-mark.png`, `ellie-mark-cream.png`, `ellie-lockup.jpg`, `ellie-favicon.png`,
`ellie-icon-512.png`); the old Saint Fetch files are still on disk, just unreferenced.

## Run it

Double-click **"Saint Fetch Store.app"** on the Desktop, or:

```bash
cd ~/Desktop/Projects/AnaElli/store
python3 server.py            # → http://localhost:5179
```

- **Storefront:** http://localhost:5179
- **Admin dashboard:** http://localhost:5179/admin — passcode: **maryam** (rule-7 style: client's first name; change it in Settings)

Zero dependencies: Python 3 stdlib only. Data lives in flat JSON files under `data/`
(products, categories, orders, settings). Uploaded images go to `uploads/`.

## What's inside

**Storefront** (`public/`): home w/ editable hero + promo cards, shop with category/
search/sale filters + sorting, product pages with options & swatches (variant matrix,
per-variant price/stock/image), cart + checkout (cash on delivery + CliQ), order
confirmation, customer order tracking (`/track.html`), full Arabic toggle (RTL),
responsive down to phones.

**Admin** (`public/admin/`): dashboard KPIs + low-stock alerts · orders (status tabs,
detail view, one-click status changes that update customer tracking instantly, WhatsApp
button per customer) · products (CRUD, bilingual fields, image upload w/ cover pick,
options & swatches editor, auto-generated variants table) · categories CRUD ·
appearance (announcement bar, hero text/image EN+AR, side promo cards, bottom strip,
featured-product toggles) · settings (store info, delivery fee + free-over threshold,
payment toggles + CliQ alias, admin passcode).

## Tests

```bash
python3 test_api.py     # 26 API test groups (needs server running)
node test_e2e.cjs       # 20 browser tests + screenshots into shots/
```

## Reset demo data

```bash
python3 seed.py         # restores catalog; keeps orders.json if it exists
```

## Deploying for real (later)

This build runs perfectly on any small VPS (single Python file). Before going public:
put it behind HTTPS (Caddy/nginx), set a strong `adminPasscode` in Settings, replace
placeholder WhatsApp/phone/Instagram in Settings, swap drawn product images for real
photos through the admin, and point the client's domain at it. JSON-file storage is
fine for a single-shop scale (one process, threaded lock).
