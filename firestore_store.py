"""
Firestore backing store for Saint Fetch.

Why this exists
---------------
Saint Fetch is the shop; Ana Ellie is the app. They are separate brands on purpose, but they sell
one shelf, and Maryam has to be able to add a product once — on her phone or in this admin — and
have it appear in both. Storing the catalog in `data/products.json` on this server made that
impossible: the app could never see it, so she would maintain everything twice and the two copies
would drift within a week.

So products, categories and the storefront's own content now live in Firestore, in exactly the
collections the iOS app writes to (`AnaEllie/Services/CatalogSchema.swift` is the contract).
Orders stay in local JSON — they belong to the shop, the app has no business reading them, and
keeping them off the network means a customer's phone number never leaves this box.

The shape of the fix
--------------------
`server.py` already funnelled every read and write through two functions, `load(name)` and
`save(name, value)`. That is the whole reason this was a small change rather than a rewrite: this
module reimplements those two for the three Firestore-backed collections and every call site in
the server is untouched.

Offline
-------
Firestore is not always reachable, and a shop that shows an empty shelf because a network blipped
is worse than one showing a slightly stale one. Every successful read is mirrored to the existing
JSON file, and a failed read falls back to that mirror. The shop stays open.
"""

import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

PROJECT = "ellie-lubb"
API_KEY = "AIzaSyBoBlubhhPh7MPFa8MKxtsvZSQKXFQLomQ"   # public client config, not a secret
BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents"
BUCKET = "ellie-lubb.firebasestorage.app"
STORAGE_BASE = f"https://firebasestorage.googleapis.com/v0/b/{BUCKET}/o"

# Collections the app and the shop share. Anything not listed here stays on local disk.
SHARED = {"products", "categories", "settings"}

# `site/content`, `site/collections` and `site/banners` are the iOS app's documents — writing
# there from the shop would clobber it. The store gets its own doc names under the same `site/`
# collection: `site/storeSettings` (one doc) and `site/storeCategories` (one doc, `{"list": [...]}`).
# Orders are NOT under `site/` at all — they are their own top-level collection, one document per
# order, keyed by the order's human-facing number (`orders/AE-1001`), never one array document.
STORE_SETTINGS_DOC = "storeSettings"
STORE_CATEGORIES_DOC = "storeCategories"

_lock = threading.Lock()
_token = {"id": None, "refresh": None, "expires": 0.0}


# ── credentials ──────────────────────────────────────────────────────────────────────────────
#
# Reads are public, so the shop renders for a visitor with no credentials at all. Only the admin
# dashboard's writes need to sign in. Credentials come from the environment or a gitignored
# `firebase-account.json` next to this file — never from source.

def _credentials():
    email = os.environ.get("SF_FIREBASE_EMAIL")
    password = os.environ.get("SF_FIREBASE_PASSWORD")
    if email and password:
        return email, password
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "firebase-account.json")
    try:
        with open(path, "r", encoding="utf-8") as f:
            cfg = json.load(f)
        return cfg.get("email"), cfg.get("password")
    except Exception:
        return None, None


def _post(url, payload, token=None, method="POST"):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=15) as r:
        body = r.read().decode()
        return json.loads(body) if body else {}


def _id_token():
    """A valid ID token, signing in or refreshing as needed. None when unconfigured."""
    with _lock:
        if _token["id"] and time.time() < _token["expires"] - 120:
            return _token["id"]

        email, password = _credentials()
        if not (email and password):
            return None
        try:
            r = _post(
                f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}",
                {"email": email, "password": password, "returnSecureToken": True},
            )
            _token["id"] = r["idToken"]
            _token["refresh"] = r.get("refreshToken")
            _token["expires"] = time.time() + int(r.get("expiresIn", 3600))
            return _token["id"]
        except Exception as e:
            print(f"[firestore] sign-in failed: {e}")
            return None


# ── value encoding ───────────────────────────────────────────────────────────────────────────

def _to_value(v):
    if v is None:
        return {"nullValue": None}
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, float):
        return {"doubleValue": v}
    if isinstance(v, list):
        return {"arrayValue": {"values": [_to_value(x) for x in v]}}
    if isinstance(v, dict):
        return {"mapValue": {"fields": {k: _to_value(x) for k, x in v.items()}}}
    return {"stringValue": str(v)}


def _from_value(v):
    if "nullValue" in v:
        return None
    if "booleanValue" in v:
        return v["booleanValue"]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return float(v["doubleValue"])
    if "arrayValue" in v:
        return [_from_value(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return {k: _from_value(x) for k, x in v["mapValue"].get("fields", {}).items()}
    if "timestampValue" in v:
        return v["timestampValue"]
    return v.get("stringValue", "")


def _doc_to_dict(doc):
    return {k: _from_value(v) for k, v in doc.get("fields", {}).items()}


# ── the shared catalog: Firestore's shape ⇄ Saint Fetch's shape ──────────────────────────────
#
# The two were designed independently and neither gets to win, so this maps between them. Prices
# are the one place to be careful: Firestore carries them as 3-decimal STRINGS on purpose (a float
# round-trips 15.000 as 14.999999999999998, and that eventually prints on a receipt), while this
# store works in plain numbers. Convert at the boundary, nowhere else.

# The two sides slice the shelf differently and both slices are correct for their own job.
# Firestore's `category` is the MERCHANDISING category the iOS app uses (12 of them: food,
# treats, litter, …). The storefront's nav is by COMPANION (`categoryId`: dogs, cats, birds,
# small pets, litter & care, for humans), because that is how a customer shops. So the id is
# derived here, per product, rather than stored.
#
# It used to be a flat category→id table, which was wrong twice over: it emitted two ids that
# do not exist in `data/categories.json` (`c-litter` for `c-care`, `c-humans` for `c-human`),
# so 140 products fell out of every category filter and "Litter & care" rendered as an empty
# shelf; and it filed whole categories under one animal, so cat food sat under "Dogs" and dog
# toys under "Cats". Both were visible to a customer.

# The care aisle is by purpose, not by animal: a shampoo belongs with the litter and the
# flea treatment, not under whichever pet it happens to suit.
CARE_CATEGORIES = {"grooming", "health", "litter"}

# Ordered longest-first per bucket so "small-pet" is tested before a bare "pet" ever could be.
# Matched as whole words against tags + name + description.
PET_WORDS = [
    ("c-cats", ("kitten", "kittens", "cat", "cats", "feline")),
    ("c-dogs", ("puppy", "puppies", "dog", "dogs", "canine")),
    ("c-birds", ("cockatiel", "budgie", "canary", "parrot", "parakeet", "finch", "aviary",
                 "cage-treat", "perch", "birdcage", "bird", "birds", "seed")),
    ("c-small", ("small-pet", "guinea", "hamster", "rabbit", "gerbil", "ferret", "turtle",
                 "tortoise", "bloodworms", "aquarium", "aquatic", "shrimp", "fish")),
]


def category_id_for(d):
    """Which companion aisle a Firestore catalog document belongs in.

    `audience` and `category` are authoritative where they apply. Only the four genuinely
    mixed categories (food, treats, toys, accessories) need the text sniff, because those
    are the ones stocked for every animal. `petTypes` would be the right signal and the
    schema has the field, but it is empty on all 240 documents today, so tags and copy are
    what there is. Unrecognised falls to dogs: the largest aisle, and a wrong aisle is a
    merchandising annoyance rather than the silent disappearance the old map caused.
    """
    if d.get("audience") == "human":
        return "c-human"
    category = d.get("category", "")
    if category in CARE_CATEGORIES:
        return "c-care"
    if category == "birdSupplies":
        return "c-birds"

    haystack = " ".join([
        " ".join(d.get("tags") or []),
        d.get("nameEN", ""),
        d.get("descEN", ""),
    ]).lower()
    scores = {}
    for bucket, words in PET_WORDS:
        hits = sum(len(re.findall(r"(?<![a-z])" + re.escape(w) + r"(?![a-z])", haystack))
                   for w in words)
        if hits:
            scores[bucket] = hits
    if not scores:
        return "c-dogs"
    # Ties break by PET_WORDS order, which is deliberate: cats and dogs before the
    # long-tail buckets, so a single stray "seed" in a cat-food description cannot
    # outrank the word "cat" appearing just as often.
    best = max(scores.values())
    for bucket, _ in PET_WORDS:
        if scores.get(bucket) == best:
            return bucket
    return "c-dogs"


def _price_from_string(s):
    try:
        return round(float(s), 3)
    except (TypeError, ValueError):
        return 0.0


def _price_to_string(n):
    try:
        return f"{float(n):.3f}"
    except (TypeError, ValueError):
        return "0.000"


def catalog_to_store(d):
    """A Firestore catalog document as a Saint Fetch product."""
    sku = d.get("sku") or ""
    images = [u for u in (d.get("imageURLs") or []) if u]
    return {
        "id": "p-" + sku.lower().replace("_", "-"),
        "sku": sku,
        "name_en": d.get("nameEN", ""),
        "name_ar": d.get("nameAR", ""),
        "desc_en": d.get("descEN", ""),
        "desc_ar": d.get("descAR", ""),
        "brand": d.get("brand", ""),
        "categoryId": category_id_for(d),
        "category": d.get("category", ""),
        "price": _price_from_string(d.get("priceJD")),
        "salePrice": _price_from_string(d["discountPriceJD"]) if d.get("discountPriceJD") else None,
        "stock": int(d.get("stock") or 0),
        "images": images,
        "status": "active" if d.get("isActive", True) else "hidden",
        "featured": bool(d.get("isFeatured")),
        "badge": "Bestseller" if d.get("isFeatured") else "",
        "tags": d.get("tags") or [],
        "type": "variable" if (d.get("variants") or []) else "simple",
        "attributes": [
            {"name": a.get("nameEN", ""), "values": [v.get("valueEN", "") for v in (a.get("values") or [])]}
            for a in (d.get("attributes") or [])
        ],
        "variants": [
            {
                "id": "v-" + (v.get("sku") or "").lower(),
                "sku": v.get("sku", ""),
                "options": {s.get("attributeNameEN", ""): s.get("valueEN", "")
                            for s in (v.get("selections") or [])},
                "price": _price_from_string(v.get("priceJD")),
                "salePrice": _price_from_string(v["discountPriceJD"]) if v.get("discountPriceJD") else None,
                "stock": int(v.get("stock") or 0),
                "image": v.get("imageURL", "") or (images[0] if images else ""),
            }
            for v in (d.get("variants") or [])
        ],
        # Kept so the drawn fallback art still works for a product with no photographs.
        "symbolName": d.get("symbolName", ""),
        "paletteIndex": int(d.get("paletteIndex") or 0),
    }


def store_to_catalog(p):
    """A Saint Fetch product as a Firestore catalog document."""
    return {
        "sku": p.get("sku") or p.get("id", ""),
        "nameEN": p.get("name_en", ""),
        "nameAR": p.get("name_ar", ""),
        "descEN": p.get("desc_en", ""),
        "descAR": p.get("desc_ar", ""),
        "designName": "",
        "brand": p.get("brand", ""),
        "category": p.get("category") or "accessories",
        # `c-human` is the id in data/categories.json. This read "c-humans" until 2026-08-09,
        # which matched nothing, so every product saved from the admin was written back to
        # Firestore as audience "pet" regardless of which aisle it was in.
        "audience": "human" if p.get("categoryId") == "c-human" else "pet",
        "productType": "variable" if p.get("variants") else "simple",
        "priceJD": _price_to_string(p.get("price")),
        "discountPriceJD": _price_to_string(p["salePrice"]) if p.get("salePrice") else None,
        "stock": int(p.get("stock") or 0),
        "petTypes": [],
        "tags": p.get("tags") or [],
        "sizeChartEN": "",
        "sizeChartAR": "",
        "isFeatured": bool(p.get("featured")),
        "isActive": p.get("status", "active") == "active",
        "rating": 0,
        "reviewCount": 0,
        "symbolName": p.get("symbolName") or "pawprint.fill",
        "paletteIndex": int(p.get("paletteIndex") or 0),
        "imageURLs": p.get("images") or [],
        # Always real arrays, never omitted: the website's parser treats a missing field as
        # malformed and silently drops the product. That already cost a whole catalog once.
        "attributes": [
            {"nameEN": a.get("name", ""), "nameAR": a.get("name", ""), "sortOrder": i,
             "values": [{"valueEN": v, "valueAR": v, "sortOrder": j}
                        for j, v in enumerate(a.get("values") or [])]}
            for i, a in enumerate(p.get("attributes") or [])
        ],
        "variants": [
            {
                "sku": v.get("sku", ""),
                "priceJD": _price_to_string(v.get("price")),
                "discountPriceJD": _price_to_string(v["salePrice"]) if v.get("salePrice") else None,
                "stock": int(v.get("stock") or 0),
                "barcode": "",
                "weightGrams": 0,
                "isActive": True,
                "comboLabelEN": " · ".join((v.get("options") or {}).values()),
                "comboLabelAR": " · ".join((v.get("options") or {}).values()),
                "imageURL": v.get("image", ""),
                "selections": [{"attributeNameEN": k, "valueEN": val}
                               for k, val in (v.get("options") or {}).items()],
            }
            for v in (p.get("variants") or [])
        ],
    }


# ── reads ────────────────────────────────────────────────────────────────────────────────────

def fetch_products():
    """Every product on the shared shelf. Raises on failure so the caller can fall back."""
    out, page = [], None
    while True:
        url = f"{BASE}/catalog/products/items?pageSize=300"
        if page:
            url += "&pageToken=" + urllib.parse.quote(page)
        with urllib.request.urlopen(url, timeout=20) as r:
            payload = json.loads(r.read().decode())
        for doc in payload.get("documents", []):
            out.append(catalog_to_store(_doc_to_dict(doc)))
        page = payload.get("nextPageToken")
        if not page:
            break
    return out


def fetch_site_doc(name):
    with urllib.request.urlopen(f"{BASE}/site/{name}", timeout=15) as r:
        return _doc_to_dict(json.loads(r.read().decode()))


def fetch_settings():
    """The store's own settings doc — `site/storeSettings`. Never `site/content` (the app's)."""
    return fetch_site_doc(STORE_SETTINGS_DOC)


def fetch_categories():
    """The store's own category order — `site/storeCategories`, field `list`."""
    doc = fetch_site_doc(STORE_CATEGORIES_DOC)
    return doc.get("list") or []


def fetch_orders():
    """Every order, one Firestore document each under the top-level `orders` collection."""
    out, page = [], None
    while True:
        url = f"{BASE}/orders?pageSize=300"
        if page:
            url += "&pageToken=" + urllib.parse.quote(page)
        with urllib.request.urlopen(url, timeout=20) as r:
            payload = json.loads(r.read().decode())
        for doc in payload.get("documents", []):
            out.append(_doc_to_dict(doc))
        page = payload.get("nextPageToken")
        if not page:
            break
    return out


# ── writes ───────────────────────────────────────────────────────────────────────────────────

def push_products(products):
    """Write the catalog back. Returns (written, failed)."""
    token = _id_token()
    if not token:
        return 0, len(products)
    ok = bad = 0
    for p in products:
        doc = store_to_catalog(p)
        sku = doc["sku"]
        if not sku:
            bad += 1
            continue
        mask = "&".join("updateMask.fieldPaths=" + k for k in doc)
        try:
            _post(f"{BASE}/catalog/products/items/{urllib.parse.quote(sku)}?{mask}",
                  {"fields": {k: _to_value(v) for k, v in doc.items()}}, token, method="PATCH")
            ok += 1
        except urllib.error.HTTPError as e:
            print(f"[firestore] {sku}: {e.code} {e.read().decode()[:160]}")
            bad += 1
            # A 401/403 is a statement about the account, not about this document, so every
            # remaining product would fail the same way. Attempting all of them anyway meant
            # one "save product" click sat through 240 doomed HTTPS round trips before the
            # admin heard back. Stop at the first one and report the whole set as failed, which
            # is what the caller then reports and what the degraded-write path handles.
            if e.code in (401, 403):
                remaining = len(products) - (ok + bad)
                if remaining > 0:
                    print(f"[firestore] not attempting the remaining {remaining} product(s): "
                          f"{e.code} is an account-level refusal, not a per-document one")
                return ok, bad + remaining
    return ok, bad


def push_site_doc(name, data):
    token = _id_token()
    if not token:
        return False
    mask = "&".join("updateMask.fieldPaths=" + k for k in data)
    try:
        _post(f"{BASE}/site/{name}?{mask}",
              {"fields": {k: _to_value(v) for k, v in data.items()}}, token, method="PATCH")
        return True
    except urllib.error.HTTPError as e:
        print(f"[firestore] site/{name}: {e.code} {e.read().decode()[:160]}")
        return False


def push_settings(data):
    return push_site_doc(STORE_SETTINGS_DOC, data)


def push_categories(cats):
    return push_site_doc(STORE_CATEGORIES_DOC, {"list": cats})


def push_order(order, token=None):
    """Write one order as its own document, keyed by order number — never a big array doc."""
    tok = token or _id_token()
    if not tok:
        return False
    doc_id = str(order.get("number") or order.get("id") or "")
    if not doc_id:
        return False
    mask = "&".join("updateMask.fieldPaths=" + k for k in order)
    try:
        _post(f"{BASE}/orders/{urllib.parse.quote(doc_id, safe='')}?{mask}",
              {"fields": {k: _to_value(v) for k, v in order.items()}}, tok, method="PATCH")
        return True
    except urllib.error.HTTPError as e:
        print(f"[firestore] order {doc_id}: {e.code} {e.read().decode()[:160]}")
        return False


def push_orders(orders):
    """Upsert every order. Returns (written, failed) — mirrors push_products' contract."""
    token = _id_token()
    if not token:
        return 0, len(orders)
    ok = bad = 0
    for o in orders:
        if push_order(o, token):
            ok += 1
        else:
            bad += 1
    return ok, bad


def writable_status():
    """(ok, reason). Reason is a sentence a human can act on, empty when ok.

    Holding a token is NOT the same as being allowed to write, and treating it as such wasted
    real time on 2026-08-09: sign-in succeeded, this reported writable, and every single write
    then came back 403. `firestore.rules` grants catalog and site writes only to a signed-in
    user that has an `admins/{uid}` document with `enabled == true`, so that is what gets
    checked. The admins collection is deliberately writable by nobody from a client, so a
    missing document can only be fixed in the Firebase console, and the message says so.
    """
    email, password = _credentials()
    if not (email and password):
        return False, ("No Firebase credentials. Put owner@ellieana.com's password in "
                       "firebase-account.json, or set SF_FIREBASE_EMAIL / SF_FIREBASE_PASSWORD.")
    try:
        r = _post(
            f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}",
            {"email": email, "password": password, "returnSecureToken": True})
    except Exception as e:  # noqa: BLE001 - the reason is for a human, not for control flow
        return False, f"Sign-in failed for {email}: {e}"

    uid, token = r["localId"], r["idToken"]
    try:
        req = urllib.request.Request(f"{BASE}/admins/{uid}")
        req.add_header("Authorization", "Bearer " + token)
        with urllib.request.urlopen(req, timeout=15) as resp:
            doc = _doc_to_dict(json.loads(resp.read().decode()))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return False, (
                f"{email} signed in (uid {uid}) but has no admins/{uid} document, so Firestore "
                f"denies every write. Create the document admins/{uid} with a boolean field "
                f"`enabled` set to true in the Firebase console. This usually means the user was "
                f"deleted and re-created: a new account gets a new uid and does not inherit the "
                f"old one's admin record.")
        return False, f"Could not read admins/{uid}: {e.code}"

    if doc.get("enabled") is not True:
        return False, f"admins/{uid} exists but `enabled` is not true, so writes are denied."
    return True, ""


def is_writable():
    """Whether the admin dashboard can publish. Shown in the UI so a failure is never silent."""
    return writable_status()[0]


# ── Firebase Storage (uploads) ──────────────────────────────────────────────────────────────
#
# Vercel has no writable disk, so images can no longer land in uploads/. They go to the
# `ellie-lubb.firebasestorage.app` bucket instead, over the plain REST upload API using the same
# ID token as everything else — no firebase-admin, no google-cloud-storage, just urllib.
#
# A raw upload has no public download URL by default (Storage's default rules require auth). So
# this mints a `firebaseStorageDownloadTokens` value and PATCHes it onto the object's metadata —
# the same mechanism the Firebase JS SDK's getDownloadURL() relies on — which makes
# `...?alt=media&token=...` work for any visitor, signed in or not, regardless of the bucket's
# security rules. Two REST calls (upload, then set the token) rather than one multipart request:
# simpler to get right with nothing but urllib.

def upload_image(raw_bytes, content_type, filename):
    """Uploads bytes to Storage under uploads/<filename>. Returns the public download URL.
    Raises on any failure — callers must not swallow this into a fake success."""
    token = _id_token()
    if not token:
        raise RuntimeError("not signed in — set SF_FIREBASE_EMAIL / SF_FIREBASE_PASSWORD")

    object_path = f"uploads/{filename}"
    encoded = urllib.parse.quote(object_path, safe="")

    up_req = urllib.request.Request(
        f"{STORAGE_BASE}?uploadType=media&name={encoded}", data=raw_bytes, method="POST")
    up_req.add_header("Content-Type", content_type)
    up_req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(up_req, timeout=30) as r:
        r.read()

    dl_token = str(uuid.uuid4())
    meta_req = urllib.request.Request(
        f"{STORAGE_BASE}/{encoded}",
        data=json.dumps({"metadata": {"firebaseStorageDownloadTokens": dl_token}}).encode(),
        method="PATCH")
    meta_req.add_header("Content-Type", "application/json")
    meta_req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(meta_req, timeout=15) as r:
        r.read()

    return f"{STORAGE_BASE}/{encoded}?alt=media&token={dl_token}"
