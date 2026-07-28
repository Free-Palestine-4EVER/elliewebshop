# CLAUDE.md — Saint Fetch Pet Store (handoff to zzz)

This folder is a complete, working v1 of the **Saint Fetch online pet store**, handed off from anahata's machine on 2026-07-28 so zzz can continue the work. Everything runs from this folder alone — no install step, no database, no npm dependencies.

## Project context

- Client: **Maryam**. This is one of two deliverables in a LOOM project.
- ⚠️ **Naming — do not mix these up.** The client swapped the names mid-project (2026-07-12). Current truth:
  - **Saint Fetch = the pet STORE** → this repo.
  - **Ana Elli = the pet APP** (pet profiles, digital passport w/ QR, medical records + reminders, lost-pet mode) → separate deliverable, zzz's lane, not in this folder.
  - Some internal leftovers still say "anaelli" (the `package.json` name, the server log path in `run.sh`). Cosmetic only.
- Deal shape (for context): 1,000 JOD total for app + store, 300 received, 700 due on completion, 150/yr care, 2 domains covered. The store half is scope-complete as v1; remaining work is launch hardening + real content (see "Before real launch" below).

## Status: v1 BUILT + TESTED + REBRANDED

- Direction picked by anahata: **A "Market Fresh"** (everyday e-commerce feel).
- Fully reskinned to Maryam's real logo brand: forest green `#264132` on sage `#DCEDDA`; primary `#2F5D48`; accents muted terracotta `#C97B4A` + honey `#E9CD8B`. Logo assets at `public/assets/brand/` (mark.png, mark-cream.png, lockup.png, favicon, icon-512).
- Order numbers `SF-…`, SKUs `SF-*`, CliQ alias `SAINTFETCH`.
- Tests were all green at handoff: 26 API test groups + 20 browser e2e (screenshots in `shots/`).
- **All current catalog/orders data is DEMO** — drawn SVG product art, fake phone numbers, 3 staged demo orders. Nothing here is real customer data.

## Run it

```bash
cd <this folder>
python3 server.py        # → http://localhost:5179
```

- Storefront: http://localhost:5179
- Admin: http://localhost:5179/admin — passcode **maryam** (changeable in admin Settings)
- Port via `PORT` env var if 5179 is taken.
- `run.sh` has anahata-machine paths (`/opt/homebrew/bin/python3`, opens Chrome) — adjust or ignore; plain `python3 server.py` is the reliable way.

## Architecture (the whole thing is 3 files of logic)

- **`server.py`** — zero-dependency Python 3 stdlib server (`ThreadingHTTPServer`). Serves static files from `public/`, uploads from `uploads/`, and a JSON API. Data layer = flat JSON files in `data/` (`settings.json`, `categories.json`, `products.json`, `orders.json`) behind a single `threading.RLock`. Admin auth: passcode login → token cookie (`/api/admin/login`), checked by `_is_admin()`.
  - Public API: `GET /api/store` (everything the storefront needs), `GET /api/track` (order tracking), `POST /api/orders` (checkout).
  - Admin API under `/api/admin/…`: `me`, `overview` (KPIs + low stock), `products` / `categories` (full CRUD via GET/POST/PUT/PATCH/DELETE), `orders` (status flow: new → preparing → delivered/cancelled — reflected instantly in customer tracking), `settings`, `upload` (base64 image → file in `uploads/`).
- **`public/`** — storefront pages (`index`, `shop`, `product`, `cart`, `track`) + `public/admin/` dashboard. Full Arabic/English toggle with RTL, responsive.
- **`seed.py`** — restores the 14-product demo catalog (keeps `orders.json` if present). Run it if the data gets mangled.

## Tests

```bash
python3 server.py &      # server must be running first
python3 test_api.py      # 26 API test groups
node test_e2e.cjs        # 20 browser tests; uses playwright-core driving an installed Chrome; screenshots → shots/
```

Keep these green — they cover checkout, admin CRUD, variants, order status flow, and the AR toggle. Add to them when adding features.

## Scope boundary (agreed with client)

"Shopify-practical" admin for THESE features and only these: products CRUD w/ categories, options & swatches (variant matrix w/ per-variant price/stock/image), payment options (COD + CliQ), hero/homepage editing, featured & sale toggles, basic site info. A literal Shopify rebuild (apps marketplace, multi-store, etc.) is explicitly OUT of scope. Everything else in the client's big spec docx = future paid phases.

## Before real launch (the remaining work)

1. Deploy on a small VPS behind HTTPS (Caddy/nginx). Single Python process is fine at this scale; JSON-file storage is intentional and adequate for one shop.
2. Change `adminPasscode` in Settings to something strong.
3. Replace placeholder phone/WhatsApp/Instagram in Settings with Maryam's real ones.
4. Swap the drawn demo products for her real catalog + photos (via the admin, or edit `data/` + `uploads/` directly).
5. Point the client's domain at it (domain budget already in the deal).

## Conventions carried over

- Client-facing passcodes = client's first name, lowercase (hence **maryam**) — for pre-launch only; harden at launch.
- Metric units and JOD everywhere.
- Bilingual EN/AR is a hard requirement — every user-facing string has an `_ar` twin; keep that pattern for anything new.
