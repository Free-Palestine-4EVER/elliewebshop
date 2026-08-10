# CLAUDE.md — Ellie Pet Store (handoff to zzz)

This folder is a complete, working v1 of the **Ellie online pet store** (formerly white-labelled "Saint Fetch"), handed off from anahata's machine on 2026-07-28 so zzz can continue the work. Everything runs from this folder alone — no install step, no database, no npm dependencies.

## Project context

- Client: **Maryam**. This is one of two deliverables in a LOOM project.
- ⚠️ **Naming — do not mix these up.** The client swapped the names mid-project (2026-07-12), then asked (2026-08-09) for the storefront itself to carry the house brand. Current truth:
  - **Ellie أنا (English "Ellie", Arabic "إيلي") = the house brand AND the pet STORE** → this repo. The shop was built and tested white-labelled as "Saint Fetch"; it now carries the Ellie brand throughout `public/`. Old Saint Fetch assets are kept on disk in `public/assets/brand/` (unreferenced) in case they're needed again — nothing was deleted.
  - **Ana Ellie / Ellie أنا = the pet APP** (pet profiles, digital passport w/ QR, medical records + reminders, lost-pet mode) → separate deliverable, zzz's lane, not in this folder. Note the app and the store now share the same brand name on purpose — see `~/Documents/ellie.md`.
  - Some internal leftovers still say "anaelli" (the `package.json` name, the server log path in `run.sh`). Cosmetic only.
- Deal shape (for context): 1,000 JOD total for app + store, 300 received, 700 due on completion, 150/yr care, 2 domains covered. The store half is scope-complete as v1; remaining work is launch hardening + real content (see "Before real launch" below).

## Status: v1 BUILT + TESTED + REBRANDED (twice)

- Direction picked by anahata: **A "Market Fresh"** (everyday e-commerce feel).
- Reskinned to Maryam's real logo brand: forest green `#264132` on sage `#DCEDDA`; primary `#2F5D48`; accents muted terracotta `#C97B4A` + honey `#E9CD8B`. This palette was kept through the Ellie rebrand (2026-08-09) — the Ellie mark is monochrome black/white line art with no competing colour identity, so the existing green/sage system still carries the brand correctly.
- Ellie brand assets live at `public/assets/brand/`: `ellie-mark.png` (emblem, header/favicon-derived), `ellie-mark-cream.png` (cream recolour for the dark admin sidebar), `ellie-favicon.png` / `ellie-icon-512.png` (resized emblem), `ellie-lockup.jpg` (fuller logo lockup, not yet wired into any page — available for future use). Old Saint Fetch files (`mark.png`, `mark-cream.png`, `favicon.png`, `icon-512.png`, `lockup.png`, `saintfetch-original.png`) are left in place, unreferenced.
- Order numbers were `SF-…`, SKUs `SF-*`, CliQ alias `SAINTFETCH` — user-facing copy in `public/` now reads `AE-…` / `ELLIEANA` as placeholder examples. **The actual generation lives in `server.py` (`"SF-%d"`) and `data/settings.json` (`storeName`, `cliqAlias`) — those still say Saint Fetch and need a separate pass**, out of scope for a `public/`-only edit.
- Tests were all green at handoff: 26 API test groups + 20 browser e2e (screenshots in `shots/`). Not re-run after the Ellie rebrand since it only touched static text/assets, but re-run before shipping.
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

---

## Homepage rebuild + admin PWA (2026-08-09, session 2)

### New photography
All homepage art was regenerated on Higgsfield (Nano Banana Pro, 2K) with visibly happy
animals, keeping the established style DNA: pale lavender-grey seamless, soft diffused studio
light, cream/oatmeal knitted props, no saturated primaries. Files are in
`public/assets/brand/wool/` and are **suffixed `-v2`** on purpose. Do not overwrite an image in
place: the service worker and the browser both cache by filename, so a changed image needs a
changed name (this is a documented trap on other projects here).

- `felt-hero-wide-v2.jpg` (21:9, desktop hero) and `felt-hero-tall-v2.jpg` (4:5, phone hero)
- `felt-cat-{dogs,cats,birds,small,care,human}-v2.jpg` — all six categories now have a photo,
  where before only Dogs and Cats did
- `felt-side-{kitten,hoodie}-v2.jpg` — the two hero side banners, which were emoji
- `felt-kit-{puppy,kitten,refill}-v2.jpg` — the starter kit cards, which were emoji

Everything is resized for delivery (six category tiles total ~270 KB, not the ~5 MB the raw 2K
PNGs weigh). **Higgsfield's Unlimited mode runs one generation at a time**, so a set of nine is
nine serial renders, not a parallel batch. Its composer is also shared across sessions: a stray
reference image from another session attached itself to two of these generations mid-run. Check
`input_images` on the finished job before trusting the output.

### New homepage sections
Below the hero, in order: starter kits, what customers say, the delivery band, and the FAQ.
All four read from settings, all four are bilingual, and all four hide themselves when emptied.
Shipped defaults live in **`public/assets/home-defaults.js`**, loaded by both the storefront and
the admin so the editors prefill with the words actually on the page. An absent settings key
means "never edited, show the default"; a present but empty array means "deleted on purpose,
hide the section". Do not collapse those two cases back together.

The trust strip's four icons now render photographed felted objects (`trustIcons` in settings),
falling back to the original inline SVG paths when no image is set.

### Admin is a PWA
`public/admin/manifest.webmanifest` + `public/admin/sw.js`, scoped to `/admin` only. The worker
caches the shell and **never** anything under `/api/`, because a cached order list is wrong
information rather than a slow one. `server.py` special-cases those two paths, since every other
`/admin/*` path returns the dashboard shell, and adds the `.webmanifest` MIME type.

### CMS gaps that were closed
- Saving Appearance used to rebuild `hero` from scratch and silently drop `imageMobile`.
- Categories had no image editor at all, so category photos could not be set from admin.
- Starter kits, reviews, FAQ and the delivery band all have editors now.

### Degraded writes
See HANDOVER.md. Short version: the Firestore rules for `ellie-lubb` refuse writes (the
password is fine, contrary to the old note), so writes fall back to this server's disk and the
admin shows a standing red banner saying so. `test_api.py` is green at 29 groups in that state.

### Footer and floating WhatsApp (same session)
The footer was one thin grey line; it is now a real footer, rendered by `renderChrome()` in
`store.js` so all five pages share it. It is built entirely from live data: the Shop column is
the actual category list, and each contact row drops itself when its setting is empty, so no
link in it can ever be dead (73 links on the homepage, 0 dead, verified).

Three devices carry the felted art direction into it and nothing does the work twice: a dashed
"topstitch" line sitting on the seam, a 45-degree weave over the plum ground at ~4.5% opacity,
and the oatmeal accent for column headings. Phone numbers are forced `dir="ltr"` — without it
Arabic renders the leading `+` at the wrong end of the number, which is simply a wrong number
on screen.

The floating WhatsApp button is `renderWhatsFloat()`, rendered only when a WhatsApp number is
configured. Its face is a real photograph of a felted paw (`wa-paw-v2.jpg`) shot on the same
lavender seamless as everything else, with the WhatsApp glyph as a corner badge: the paw gives
it Ellie's character, the glyph keeps the half-second recognition that makes the button work.
It greets once per tab via `sessionStorage` (not `localStorage`, so tomorrow's visit greets
again but moving between pages today does not), uses logical `inset-inline-end` so RTL is free,
and honours `prefers-reduced-motion`. The footer reserves ~104px of bottom padding because the
button is viewport-fixed and would otherwise land on the copyright line.

### Photographic bands, review pets and step art (same session, later)
The footer, the "one message away" strip, the three reviews and the three ordering steps were
all flat panels; every one of them now carries photography, and the whole homepage is now
image-led top to bottom.

- **Footer** and **`.strip`** use a photograph as their *background*, shot on deep plum rather
  than the usual lavender so it matches the panel it replaces, with the subject on the right and
  the left two thirds left empty by prompt. A gradient veil over it keeps the copy readable.
  `background-color` is still set on both: the images are ~140KB each, so until they land, and
  permanently if either 404s, the panels are exactly the flat colour they used to be.
  `footer-wide-v2.jpg` is 21:9 for desktop and `footer-tall-v2.jpg` is 9:16 for phones.
- **Review avatars** are photographs of the *customer's pet*, not a stock headshot. Honest (we
  have no photo of "Rand"), more on-brand, and it avoids inventing a human face.
- **Ordering steps** get `step-{1,2,3}-v2.jpg`; a step without an image renders the original
  plain card unchanged.

Two traps worth keeping in mind, both of which bit here:

1. `footer.site > *` sets `position:relative` on every direct child, which silently beat
   `.fveil{position:absolute}` on specificity and put the veil in the document flow instead of
   over the photograph. The selector is now `footer.site > .fveil`.
2. The "How ordering works" block reads `D` (the shipped defaults) well *above* where `const D`
   used to be declared. A `const` read before its declaration is a ReferenceError that kills
   every later section, not a harmless `undefined`. `D` is now declared at the top of the IIFE.

`store.js` also has a capture-phase `error` listener for images: any decorative photo that fails
to load removes itself and the layout falls back to the emoji or plain card it was designed
around, because every one of these paths is client-editable and will eventually point at a file
somebody deleted.

### Mega menu, empty states and the rest of the pages (same session, final pass)

**Mega menu.** The category bar was a row of words; hovering one now opens a panel with that
shelf's own photograph, its live product count, and four real products with real prices, plus
"See all" and "On sale" links. Built by `buildMegaMenu()` in `store.js` entirely from
`store.categories` and `store.products`, because an invented "Popular in Dogs" list would be
wrong the first time the stock changes. Picks are in-stock only, discounted first.

- Desktop opens on hover with a ~220ms close delay, so a diagonal mouse path to the panel does
  not dismiss it on the way. Also opens on keyboard focus, sets `aria-haspopup`/`aria-expanded`,
  and closes on Escape or an outside click.
- Touch has no hover: the first tap opens the panel and a second tap on the same category
  follows the link, so the category page stays reachable.
- Under 760px it is a bottom sheet instead of a dropdown, and `body.mega-open` stands the
  floating WhatsApp button down because they share that corner.

**Empty states.** An empty cart, a search with no hits and a missing product were a single emoji
on white, which is exactly where a shop stops looking staffed. They now use
`AE.emptyState({art, emoji, title, sub, ctaText, ctaHref})` with real photography
(`empty-cart-v2.jpg`, `no-results-v2.jpg`). The emoji is still there as the fallback: the
capture-phase image error handler unhides it and drops the broken image, so every one of these
degrades to the component it used to be rather than to a gap.

**Track page** opens with the delivery-box photograph instead of a 📦 in a circle, since that is
literally the moment the person on that page is waiting for.

`AE.ART` and `AE.emptyState` live in `store.js`, not `home-defaults.js`, because every page
loads `store.js` and only the homepage loads the defaults.

### The `hidden` attribute is not enough on its own
`[hidden]` only sets `display:none` in the UA stylesheet, so **any** author rule that sets
`display` beats it. `.confirm .badge{display:flex}` did exactly that, and the 🎉 emoji fallback
rendered on top of the photograph it existed to stand in for. There is now a global
`[hidden]{display:none !important}` in `store.css`. Every emoji fallback on the site relies on
this, so do not remove it.

### `networkidle` is not "the page has rendered"
Three separate e2e assertions failed on timing while the features themselves worked: two on a
fixed `waitForTimeout(500)` after an action, and one on `waitUntil:"networkidle"` before
counting `#grid .card`. Once the pages started loading real photography these got much worse.
The suite now waits on real conditions (`gotoShop()` waits for cards or the empty state; the
order-status and appearance asserts wait for the value to land). If one of these fails again,
verify the feature by hand before assuming a regression — all three times it was the test.

### Everything on the shop is now editable from the admin (2026-08-10)

The instruction was "everything on the website the admin can change". Two mechanisms, both
override layers rather than 266 hand-written fields:

**Copy.** `public/assets/copy.js` now holds the whole string catalogue (133 keys x EN/AR),
pulled out of `store.js` so the storefront, the admin and the save logic share one table.
`t()` resolves `settings.copy[key][lang]` -> catalogue[lang][key] -> EN -> the key itself. An
override only counts when it is a non-empty string, so **clearing a field in admin restores the
shipped wording** instead of blanking the label, and improving `copy.js` still reaches every key
nobody has overridden. Overrides are stored sparsely: only strings that actually differ.

Admin -> **Content** renders all 266 fields from a manifest, grouped into the 13 places they
appear, EN and AR side by side, with a per-row reset and an "edited" marker. Any key not in the
manifest falls into "Everything else", so a string added to `copy.js` later cannot silently
become uneditable.

**Placeholders are guarded.** `trust_del_t` is "Free delivery over {n} JD" and `cliq_pay` and
`free_note`/`low_stock` are the same shape. Saving is blocked if an edit drops a placeholder,
naming the key and language, because losing `{n}` deletes the delivery threshold from the strip
without any visible error.

**Media.** `settings.media` holds 14 non-product pictures (footer wide + tall, WhatsApp strip,
3 ordering steps, 4 trust icons, empty cart, no results, order placed, tracking), edited under
Appearance -> Site pictures. `steps` and `trustIcons` are also written in the shapes the
storefront already reads. The footer and strip artwork are CSS backgrounds and CSS cannot read
settings, so they are declared `var(--art-footer-wide, url(<shipped>))` etc. and `store.js` sets
the custom property only when an override exists — which means the shipped picture is correct
before JS runs and stays correct if the override is removed.

`currency` is now editable too. It was read next to every price and writable nowhere.

**This is worth much less until the ellie-lubb Firestore rules are fixed**: edits land on one
server's disk, there is no off-box backup, and the iOS app never sees them. The red banner in
the admin says so and clears itself on the first successful remote write.

### Placeholder validation is enforced on the server too
The admin blocks an edit that drops `{n}` / `{total}` / `{alias}`, but that guard is client-side:
a direct `PUT /api/admin/settings` was verified to accept and store `"Free delivery over JD"`,
which silently deletes the threshold from the trust strip. `validate_copy()` in `server.py` now
rejects it with 400 and a message naming the key, the language and the missing token.

The required tokens are **read out of `copy.js` at request time**, not hardcoded, so a new
interpolated string is protected the day it is added, and they are tracked **per language**
rather than unioned across them. Unioning looks equivalent today, because all four interpolated
strings carry the same tokens in EN and AR, but it bakes in a false rejection the moment an
Arabic phrasing legitimately drops one: the editor would refuse a correct translation and the
owner would have no way to save it. Each language is compared against its own shipped string. Parsing failure falls open on purpose:
refusing every settings save because a regex drifted would be far worse than the edge this
closes. Four strings currently carry placeholders: `trust_del_t`, `free_note`, `low_stock` (`{n}`)
and `cliq_pay` (`{total}`, `{alias}`).

### Preflight assets before committing (`python3 preflight_assets.py`)
`copy.js` and `home-defaults.js` were untracked while `index.html` and `store.js` both
`<script src>` them. Committing the HTML without them ships a store where every label falls
through to its raw key. Before any commit here, check that every `src`/`href`, every CSS
`url()` and every image path in `data/*.json` resolves to a file **that is in the index**, not
merely on disk. The repo has no remote, so nothing downstream would catch it.

`preflight_assets.py` does this and exits non-zero with the exact `git add` line to run. It
compares against `git ls-files`, not the filesystem, because a file present on disk but absent
from the index is the whole failure. Routes are filtered out (`/`, anything with `?`, `#` or a
`${` template literal, and `.html` pages), so only real files are checked: 38 today.
