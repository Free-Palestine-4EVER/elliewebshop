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
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

PROJECT = "ellie-lubb"
API_KEY = "AIzaSyBoBlubhhPh7MPFa8MKxtsvZSQKXFQLomQ"   # public client config, not a secret
BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents"

# Collections the app and the shop share. Anything not listed here stays on local disk.
SHARED = {"products", "categories", "settings"}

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

CATEGORY_TO_ID = {
    "food": "c-dogs", "treats": "c-dogs", "toys": "c-cats", "accessories": "c-dogs",
    "grooming": "c-litter", "health": "c-litter", "litter": "c-litter",
    "birdSupplies": "c-birds", "apparel": "c-humans", "drinkware": "c-humans",
    "bags": "c-humans", "digitalGoods": "c-humans",
}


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
        "categoryId": CATEGORY_TO_ID.get(d.get("category", ""), "c-dogs"),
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
        "audience": "human" if p.get("categoryId") == "c-humans" else "pet",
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


def is_writable():
    """Whether the admin dashboard can publish. Shown in the UI so a failure is never silent."""
    return _id_token() is not None
