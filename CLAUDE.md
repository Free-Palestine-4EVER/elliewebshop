@AGENTS.md

# Ellie web shop — Next.js rebuild

The Ana Ellie pet-shop storefront, rebuilt on Next 16 + Firestore. It replaces the zero-dependency
Python server at `../saint-fetch-store`, which is now the reference copy, not the running shop.

**The design is frozen and was NOT part of this rebuild.** `public/assets/store.css` and the 20
self-hosted woff2 files are copied byte-for-byte from the old shop, and every component renders the
markup those selectors expect (`.card > .img > img`, `.mega .mp-img img`, and so on). If a change
would alter the rendered DOM shape, it is out of scope unless the client asks for it.

## Why the rebuild happened

The complaint was "slow, photos slow". Three real causes, all fixed:

1. **Every product photo was a hotlinked full-size JPEG** on `ellie-lubb.web.app` — ~120 KB each,
   the same file for a 96px cart thumbnail and a 900px hero, no AVIF/WebP, no `srcset`,
   `max-age=3600`. **116,757 bytes → ~2,000 bytes** at card size. See `lib/img.ts` for why this is
   a hand-built `srcSet` on a plain `<img>` rather than `next/image` (the component's wrapper markup
   would break the frozen CSS), and why the variants are pre-generated rather than optimized at
   request time (**~1.5s → ~2ms** per photo).
2. **The whole shop rendered client-side** after one blocking `/api/store` fetch of all 240
   products. Nothing was on screen until it landed. Every page is server-rendered now.
3. **Navigation had no loading state.** Every route is dynamic (the language is a cookie), and a
   dynamic route without `loading.tsx` leaves the browser on the old page until the server responds
   — it reads as the click having been ignored. Each route has one now, which also lets Next
   partially prefetch these routes instead of not at all.
4. 13.5 MB of orphaned uploads nobody referenced. Deleted.

## Run it

```bash
npm run dev        # → http://localhost:5179 (PORT=5179)
npm run build
npm run images     # regenerate public/img/ — run whenever the catalog gains photography
```

**`npm run images` is not optional after adding product photos.** Anything missing from
`lib/image-manifest.json` falls back to the runtime optimizer, which costs ~1.5s on first view
(~0.76s fetching the source from ellie-lubb.web.app + ~0.7s encoding). Pre-generated images are
static files and serve in ~2ms. It is safe and cheap to re-run: existing variants are skipped.

To serve a production build locally, `next start` does NOT work with `output: standalone`:

```bash
npm run build
cp -R .next/static .next/standalone/.next/static && cp -R public .next/standalone/public
cd .next/standalone && PORT=5179 node server.js
```

Kill the old one by port (`lsof -ti tcp:5179 | xargs kill -9`) — a stale process silently keeps
serving the previous build and every measurement you take will be of the old code.

The shop is **shut** behind the pre-launch gate: `/` redirects to `/coming-soon.html` until you
unlock it with `http://localhost:5179/?code=LOOM-2299`. To open it for good, set `gateOpen: true`
in settings — no code change, no redeploy. An absent key means SHUT (`lib/gate.ts`).

## Architecture

- `app/(shop)/` — the storefront, its own root layout, behind the gate.
- `app/(admin)/`… — there is no admin *app*: `public/admin/index.html` is the original 1,400-line
  dashboard, served unchanged via a rewrite of `/admin`, talking to `app/api/admin/[...path]`.
  That is why the admin API's request/response shapes are fixed — see the note in that file.
- `lib/copy.ts` + `lib/home-defaults.ts` — ported verbatim from the old `www/assets/*.js`.
  `/assets/copy.js` and `/assets/home-defaults.js` are **generated from them** at request time so
  the admin and the storefront cannot drift apart.
- `lib/firestore.ts` — the data layer. Reads degrade **per source**, not all-or-nothing.

## Things that will bite you

- **`applicationDefault()` hangs, it does not throw.** With no credentials it asks the GCE metadata
  server, which off Google Cloud takes ~60s to give up. It failed the production build at 60s per
  page. `credentialsPossible()` in `lib/firestore.ts` exists solely to avoid that; do not "simplify"
  it into a try/catch.
- **`site/storeSettings` and `site/storeCategories` do not exist in Firestore** (404 — no document,
  not permission denied). Every write to them was refused by the security rules, so settings and
  categories only ever lived on the old server's disk. They are served from `seed/` until they are
  pushed up with real credentials. Products *are* in Firestore and publicly readable.
- **Next 16 `images.qualities` defaults to `[75]` only.** Any other `q` is coerced. `lib/img.ts`
  stays on 75 for that reason.
- **`data-scroll-behavior="smooth"` on `<html>` is required, not cosmetic.** store.css sets
  `html { scroll-behavior: smooth }` for in-page anchors. Next 15 and earlier neutralised that
  during route transitions; **Next 16 no longer does**, so without this attribute every navigation
  animates a scroll from wherever you were up to the top — the new page appears to load part-way
  down and slide up. The attribute restores the instant jump while keeping anchors smooth.
- **`middleware` is `proxy` in Next 16.** See `proxy.ts`.
- **The seed carries no `adminPasscode`,** deliberately: the old repo shipped `data/settings.json`
  with the passcode in it to a *public* GitHub repository. Use `ADMIN_PASSCODE` in the environment.
- `i18n.ts` has **no module-level `lang`** and `t()` does **no escaping** — both are notes about
  rendering on a server rather than in one browser tab. The reasons are in the file.

## Environment

| Variable | What it does |
| --- | --- |
| `ADMIN_PASSCODE` | Admin login. Preferred over `adminPasscode` in settings. |
| `ADMIN_SECRET` | Signs admin session tokens. **Required in production** — without it each instance signs with its own key and sessions break across instances. |
| `FIREBASE_SERVICE_ACCOUNT` | Service-account JSON (raw or base64) for Firestore writes off Google Cloud. Not needed on Cloud Run, which uses ADC. |
| `SITE_ORIGIN` | Absolute base for OG/Twitter image URLs. |

## Not done yet

- Firestore still needs `site/storeSettings` + `site/storeCategories` written from `seed/` with real
  credentials — that is what makes the admin's edits durable and visible to the iOS app.
- Deploy to Firebase Hosting + Cloud Run. **Not Vercel**: `*.vercel.app` is unreachable from Jordan,
  which is where the client and every customer is.
