#!/usr/bin/env python3
"""End-to-end API tests for the Saint Fetch store server (run against localhost:5179)."""
import json, urllib.request, urllib.error, base64, sys

BASE = "http://localhost:5179"
COOKIE = {"v": ""}
PASS_COUNT = {"n": 0}

def req(method, path, body=None, expect=200, admin=False):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, method=method)
    r.add_header("Content-Type", "application/json")
    if admin and COOKIE["v"]:
        r.add_header("Cookie", COOKIE["v"])
    try:
        resp = urllib.request.urlopen(r)
        code = resp.status
        raw = resp.read().decode()
        setc = resp.headers.get("Set-Cookie", "")
        if setc:
            COOKIE["v"] = setc.split(";")[0]
    except urllib.error.HTTPError as e:
        code = e.code
        raw = e.read().decode()
    assert code == expect, f"{method} {path} → {code}, expected {expect}: {raw[:200]}"
    try:
        return json.loads(raw)
    except Exception:
        return raw

def ok(name):
    PASS_COUNT["n"] += 1
    print("  ✓", name)

# ---------- public ----------
store = req("GET", "/api/store")
assert len(store["products"]) == 14 and len(store["categories"]) == 6
assert "adminPasscode" not in store["settings"], "passcode must not leak publicly!"
ok("GET /api/store (passcode not leaked)")

p = req("GET", "/api/products/p-collar")
assert p["type"] == "variable" and len(p["variants"]) == 9
ok("GET single product w/ variants")

req("GET", "/api/products/p-nope", expect=404)
ok("404 on unknown product")

# admin endpoints reject without login
req("GET", "/api/admin/overview", expect=401)
req("PUT", "/api/admin/settings", body={}, expect=401)
req("DELETE", "/api/admin/products/p-collar", expect=401)
ok("admin endpoints locked without login")

# ---------- login ----------
req("POST", "/api/admin/login", body={"passcode": "wrong"}, expect=403)
ok("wrong passcode rejected")
req("POST", "/api/admin/login", body={"passcode": "Maryam"})  # case-insensitive
assert COOKIE["v"], "no cookie set"
ok("login sets session cookie (case-insensitive passcode)")

ov = req("GET", "/api/admin/overview", admin=True)
assert ov["products"] == 14
ok("overview KPIs")

# ---------- order flow ----------
before = req("GET", "/api/products/p-dogfood")["stock"]
vbefore = [v for v in req("GET", "/api/products/p-collar")["variants"] if v["id"] == "v-sf-collar-m-red"][0]["stock"]
order = req("POST", "/api/orders", body={
    "customer": {"name": "Test Customer", "phone": "0791234567", "city": "Amman", "address": "Rainbow St 12"},
    "payment": "cod",
    "items": [{"productId": "p-dogfood", "qty": 2},
              {"productId": "p-collar", "variantId": "v-sf-collar-m-red", "qty": 1}],
})
assert order["number"].startswith("SF-")
# dogfood: sale 18 → 36; collar variant 15 → 51; ≥25 → free delivery → 51
assert order["total"] == 51, f"total {order['total']}"
ok(f"order placed ({order['number']}), totals correct incl. sale price + free delivery")

after = req("GET", "/api/products/p-dogfood")["stock"]
assert after == before - 2
vstock = [v for v in req("GET", "/api/products/p-collar")["variants"] if v["id"] == "v-sf-collar-m-red"][0]["stock"]
assert vstock == vbefore - 1
ok("stock decremented (simple + variant)")

small = req("POST", "/api/orders", body={
    "customer": {"name": "Small Order", "phone": "0790000001", "city": "Amman", "address": "Somewhere 5"},
    "payment": "cliq", "items": [{"productId": "p-mouse", "qty": 1}]})
assert small["total"] == 6 and small["cliqAlias"] == "SAINTFETCH"  # 4 + 2 delivery
ok("small order pays delivery fee; CliQ alias returned")

req("POST", "/api/orders", body={"customer": {"name": "X", "phone": "1", "address": ""}, "items": [{"productId": "p-mouse", "qty": 1}]}, expect=400)
ok("bad customer data rejected")
req("POST", "/api/orders", body={"customer": {"name": "Greedy", "phone": "0791111111", "address": "Test st"},
    "items": [{"productId": "p-treats", "qty": 99}]}, expect=400)
ok("over-stock order rejected")
req("POST", "/api/orders", body={"customer": {"name": "NoVar", "phone": "0791111111", "address": "Test st"},
    "items": [{"productId": "p-collar", "qty": 1}]}, expect=400)
ok("variable product without variant rejected")

# tracking
tr = req("GET", f"/api/track?number={order['number']}&phone=0791234567")
assert tr["status"] == "new"
ok("public tracking finds order")
req("GET", f"/api/track?number={order['number']}&phone=0000000000", expect=404)
ok("tracking with wrong phone rejected")

# ---------- admin order management ----------
orders = req("GET", "/api/admin/orders", admin=True)
oid = [o for o in orders if o["number"] == order["number"]][0]["id"]
upd = req("PATCH", f"/api/admin/orders/{oid}", body={"status": "preparing"}, admin=True)
assert upd["status"] == "preparing" and len(upd["history"]) == 2
tr2 = req("GET", f"/api/track?number={order['number']}&phone=0791234567")
assert tr2["status"] == "preparing"
ok("status change reflects instantly in public tracking")
req("PATCH", f"/api/admin/orders/{oid}", body={"status": "flying"}, admin=True, expect=400)
ok("invalid status rejected")

# ---------- admin product CRUD ----------
np = req("POST", "/api/admin/products", body={
    "name_en": "Test Bandana", "name_ar": "بندانة", "sku": "SF-BAND", "categoryId": "c-dogs",
    "price": 5, "salePrice": "", "stock": 10, "images": [], "status": "active", "featured": False,
    "attributes": [{"name": "Size", "values": ["S", "L"]}],
    "variants": [{"sku": "SF-BAND-S", "options": {"Size": "S"}, "price": 5, "stock": 4},
                 {"sku": "SF-BAND-L", "options": {"Size": "L"}, "price": 6, "stock": 4}],
}, admin=True)
assert np["type"] == "variable" and len(np["variants"]) == 2 and np["variants"][0]["id"]
ok("create product w/ variants (server assigns variant ids)")

upd = req("PUT", f"/api/admin/products/{np['id']}", body={**np, "price": 5.5, "featured": True}, admin=True)
assert upd["price"] == 5.5 and upd["featured"] is True
ok("update product")

pub = req("GET", "/api/store")
assert any(x["id"] == np["id"] for x in pub["products"])
ok("new product visible in public store")

req("PUT", f"/api/admin/products/{np['id']}", body={**np, "status": "inactive"}, admin=True)
pub = req("GET", "/api/store")
assert not any(x["id"] == np["id"] for x in pub["products"])
ok("inactive product hidden from public store")

req("DELETE", f"/api/admin/products/{np['id']}", admin=True)
assert not any(x["id"] == np["id"] for x in req("GET", "/api/admin/products", admin=True))
ok("delete product")

# ---------- categories ----------
nc = req("POST", "/api/admin/categories", body={"name_en": "Fish", "name_ar": "أسماك", "emoji": "🐟"}, admin=True)
req("PUT", f"/api/admin/categories/{nc['id']}", body={"name_en": "Fish & Aquatic", "emoji": "🐠", "order": 9}, admin=True)
cats = req("GET", "/api/admin/categories", admin=True)
assert any(c["name_en"] == "Fish & Aquatic" for c in cats)
req("DELETE", f"/api/admin/categories/{nc['id']}", admin=True)
ok("category create/update/delete")

# ---------- settings ----------
s = req("GET", "/api/admin/settings", admin=True)
req("PUT", "/api/admin/settings", body={"deliveryFee": 2.5}, admin=True)
s2 = req("GET", "/api/admin/settings", admin=True)
assert s2["deliveryFee"] == 2.5
req("PUT", "/api/admin/settings", body={"deliveryFee": 2}, admin=True)
ok("settings update")

# ---------- upload ----------
import io
from PIL import Image
buf = io.BytesIO()
Image.new("RGB", (2, 2), (46, 158, 91)).save(buf, "PNG")
png1x1 = base64.b64encode(buf.getvalue()).decode()
up = req("POST", "/api/admin/upload", body={"name": "test.png", "dataUrl": "data:image/png;base64," + png1x1}, admin=True)
assert up["url"].startswith("/uploads/")
ok("image upload via base64")
req("POST", "/api/admin/upload", body={"name": "evil.sh", "dataUrl": "data:text/x-sh;base64,ZWNobw=="}, admin=True, expect=400)
ok("non-image upload rejected")

print(f"\nALL {PASS_COUNT['n']} TEST GROUPS PASSED ✅")
