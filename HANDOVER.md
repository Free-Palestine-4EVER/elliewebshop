# Ellie webshop — handover, 9 August 2026

The shop is `~/Desktop/dev/Client Sites/saint-fetch-store`. Run it with `python3 server.py`
and open http://localhost:5179. Admin at `/admin`, passcode `maryam`.

There is a second project, `~/Desktop/dev/Client Sites/ellie-shop`. **It is not the shop.**
It has no admin at all and its checkout writes nothing anywhere. Do not deploy it.

---

## The one thing that must happen before Maryam touches this

> **Updated 2026-08-09 — read "Still to do" item 1 first.** The section below is kept because
> the Firestore explanation is still accurate, but its headline conclusion is not. The password
> is present and correct; the shared database refuses writes because of its **security rules**.
> And the admin *can* now save: writes fall back to this server's disk and the dashboard says so
> in a standing banner. See "Degraded writes" at the bottom.

**The admin cannot publish to the shared database yet.** It needs Firestore write permission.

The catalog lives in Firestore (project `ellie-lubb`) so the shop and the iOS app sell one
shelf. Reads are public and need no credentials, which is why the storefront works fine.
Writes need to sign in as the shop owner. Without that, an edit is written to the local JSON
mirror, the Firestore push is discarded, and 60 seconds later the next read overwrites the
mirror with what Firestore still says. The edit is gone and nobody is told.

That silent-success behaviour is now fixed: every write path returns HTTP 502 with a visible
error instead of a fake 200. But it still cannot *save* until you do this:

```bash
cd ~/Desktop/dev/Client\ Sites/saint-fetch-store
cat > firebase-account.json <<'JSON'
{ "email": "owner@ellieana.com", "password": "THE-REAL-PASSWORD" }
JSON
```

The file is already gitignored. If the password is lost, reset it in 30 seconds at
`console.firebase.google.com/project/ellie-lubb/authentication/users`.

Verify it took:

```bash
python3 -c "import firestore_store as f; print('writable:', f.is_writable())"
```

Then run the staged catalog corrections (11 em dashes in product copy, plus one product that
has a photo but was never un-hidden):

```bash
python3 /private/tmp/claude-501/-Users-hideyourkids/9b1e5e8c-d628-4bfd-9045-90efafb17c9f/scratchpad/apply_catalog_fixes.py --dry-run
# read the diff, then drop --dry-run
```

---

## What is in the shop

- **240 products**, bilingual, in Firestore at `catalog/products/items` (doc id = SKU).
- **115 are published.** Every one has real Ellie-branded photography.
- **125 are hidden** because no photograph exists for them. Hidden, never deleted: an order
  can still reference the SKU, and one flag brings them back when photos land.
- The photo pool is genuinely exhausted. 133 images were generated on Higgsfield on 28 July,
  130 were downloaded, and 129 were already assigned. Exactly one was unused, and it is the
  one the fix script above assigns. There is no reserve of unused photography.

---

## What was fixed today

**140 of 240 products were unreachable.** Shop categories were derived from a hardcoded table
containing two ids that do not exist in `data/categories.json`: `c-litter` (the real id is
`c-care`) and `c-humans` (`c-human`). Clicking "Litter & care" returned an empty shelf. The
same table also filed whole merchandising categories under a single animal, so cat food sat
under Dogs and dog toys under Cats. Category is now derived per product from `audience` and
the product's own tags (`category_id_for()` in `firestore_store.py`). Cats went from a pile of
dog toys to 27 real cat products.

**Order numbers could collide.** They counted off `len(orders)`, so cancelling or clearing an
order walked the counter backwards and handed a second customer a number the first was still
tracking with. They now count off the highest number ever issued. Prefix is `AE-`.

**Rebranded** from the white-label "Saint Fetch" to Ellie أنا, using the real logo. Old Saint
Fetch assets are still on disk in `public/assets/brand/`, unreferenced, nothing deleted.

**Palette moved to lavender and cream** to match the felted-wool art direction and, more
importantly, the product photography: all 129 packshots were shot on a pale lavender-grey
seamless (`#E4E3F4`). On the old green site every photo sat in a rectangle of a colour that
appeared nowhere else and read as an accident. `--soft` is now that exact ground, so a
packshot and the tile it sits in are one surface. The drawn fallback art for the 125
photoless products was retuned to the same range for the same reason.

**Product images are full-bleed.** They were letterboxed inside a fixed 420px box with 26px of
padding, which made every product look smaller than its photograph. Now square and filled, and
edge-to-edge on a phone.

**CliQ was turned off.** It was advertised with the placeholder alias `SAINTFETCH`, which would
have sent customers' money to an alias that does not exist. Cash on delivery is unaffected and
is what this market expects anyway. **Maryam must enter her real CliQ alias in admin →
Settings and switch it back on.**

**Em dashes removed** from all user-facing copy, English and Arabic, per the project rule.
Eleven remaining ones are in product copy in Firestore and are handled by the fix script above.

**Both test suites are green** again: 29 API groups and 20 browser tests. `test_api.py` had a
stale `== 14` product assertion from before the Firestore migration; `test_e2e.cjs` hardcoded
an absolute path into a different machine's home directory. Both now assert on invariants
rather than magic numbers.

**`seed.py` now refuses to run without `--force`.** It restores a 14-product demo catalog,
which made sense when the catalog was local and is now a very good way to frighten someone.

---

## Deploying to Vercel

The port is done: `api/index.py`, `vercel.json`, empty `requirements.txt`. All four
collections (products, categories, settings, orders) now live in Firestore, because a
serverless function has no writable disk. Image uploads go to Firebase Storage. Orders are one
document each at `orders/{orderNumber}`, never one array document.

```bash
vercel env add SF_FIREBASE_EMAIL      # owner@ellieana.com
vercel env add SF_FIREBASE_PASSWORD
vercel --prod
```

**Read this before promising Maryam a URL.** `*.vercel.app` is blocked in Jordan. Verified
again today from this connection: `vercel.com` → 200, `ellie-shop.vercel.app` → timeout,
`ellie-lubb.web.app` → 200. The deploy will succeed, the CLI will say Ready, and the site will
be invisible to Maryam and to every customer. A custom domain probably bypasses it since the
block looks hostname-based, but **curl it from a Jordanian connection before telling anyone the
shop is open.** The deal covers two domains.

Note also that moving orders into Firestore reverses an earlier deliberate decision to keep
customer phone numbers off the network. That was the cost of hosting somewhere with no disk.

---

## Still to do

1. **Fix the Firestore security rules for project `ellie-lubb`.** The earlier note here said the
   Firebase password was missing and that nothing else mattered until it was supplied. That
   diagnosis was wrong and cost time. Verified on 2026-08-09:

   - The password in `firebase-account.json` (`owner@ellieana.com`) is **correct**.
     `identitytoolkit …:signInWithPassword` returns a valid ID token and a uid.
   - Reading `site/storeSettings` returns **404** — the document has never been created.
   - Writing anything returns **403 PERMISSION_DENIED** — the rules do not let this account
     write. Firebase Storage refuses image uploads the same way.

   So the blocker is the rules (and the missing seed documents), not the credentials. Reproduce
   in one line:

   ```bash
   python3 -c "import firestore_store as f; print(f.push_site_doc(f.STORE_SETTINGS_DOC, {'x':'1'}))"
   ```

   Until that is fixed the shop still trades: see "Degraded writes" below.
2. `data/orders.json` still holds 6 demo and test orders with invented names and phone
   numbers. Empty it to `[]` before Maryam sees the dashboard. A backup of the originals is in
   the session scratchpad.
3. Real phone, WhatsApp and Instagram are still placeholders in admin → Settings
   (`07 9000 0000`, `962790000000`). Instagram is blank, which correctly hides the footer link.
4. Change the admin passcode from `maryam`.
5. Enter the real CliQ alias and re-enable CliQ.
6. Point a domain at it and curl it from Jordan.
7. Photography for the 125 hidden products, then flip `isActive`.

## Rules for this project

- Bilingual is structural, not a toggle. Every user-facing string has an Arabic twin in
  Jordanian retail register, written by a person. Never machine-translated.
- No em dashes in user-facing copy, English or Arabic.
- Never hard-delete a product. `isActive: false`.
- A product with no photo is fine. A product with the WRONG photo is not.
- Always write `attributes` and `variants` as real arrays, never omit them. A missing field
  makes the parser drop the product silently, and that already destroyed the whole catalog once.
- Prices are 3-decimal strings end to end. A float round-trips `15.000` as `14.999999999999998`
  and that eventually prints on a receipt.

---

## Degraded writes (added 2026-08-09)

`save()` in `server.py` used to turn any Firestore write failure into a 502, which meant that
while the rules are broken the admin could not save a single edit and a customer's order was
lost outright. It now writes to this server's `data/*.json` instead and records the failure.
`_upload` does the same, falling back to the local `uploads/` directory when Firebase Storage
refuses the file.

This is a working degraded mode, not a silent one:

- `/api/admin/me` returns `sync: {degraded, reason, since}`.
- The admin shows a permanent red banner across the top for as long as it is set, saying edits
  are on this server only and the phone app will not see them. It cannot be dismissed.
- `test_api.py` prints the same warning and keeps running the write tests.
- While degraded the remote is skipped for 120s at a time (`_REMOTE_RETRY_AFTER`). Without that,
  saving one product meant one doomed HTTP request per product and the admin appeared to hang.

Once the rules are fixed the first successful write clears the flag and the banner disappears
by itself. Nothing needs to be reverted.

**What is NOT covered:** the iOS app reads from Firestore, so anything saved while degraded is
invisible to it, and there is no off-server backup of it. `data/` is the only copy. Back that
directory up before touching the server.
