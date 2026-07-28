#!/usr/bin/env python3
"""Saint Fetch store — storefront + admin server.
Zero-dependency Python stdlib server: static files + JSON API + JSON-file data.
Run:  python3 server.py   →  http://localhost:5179  (admin at /admin)
"""
import json, os, re, sys, time, base64, hashlib, threading, mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import firestore_store

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, "public")
UPLOADS = os.path.join(ROOT, "uploads")
DATA = os.path.join(ROOT, "data")
PORT = int(os.environ.get("PORT", "5179"))
LOCK = threading.RLock()

os.makedirs(UPLOADS, exist_ok=True)
os.makedirs(DATA, exist_ok=True)

# ---------- data layer ----------

FILES = {
    "settings": "settings.json",
    "categories": "categories.json",
    "products": "products.json",
    "orders": "orders.json",
}

def _path(name):
    return os.path.join(DATA, FILES[name])

def _load_local(name):
    with LOCK:
        try:
            with open(_path(name), "r", encoding="utf-8") as f:
                return json.load(f)
        except FileNotFoundError:
            return {} if name == "settings" else []

def _save_local(name, value):
    with LOCK:
        tmp = _path(name) + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(value, f, ensure_ascii=False, indent=2)
        os.replace(tmp, _path(name))


# The catalog lives in Firestore so the shop and the Ana Ellie app sell one shelf — Maryam adds a
# product once, on her phone or in this admin, and it shows up in both. Orders stay on local disk
# on purpose: they belong to the shop, the app has no business reading them, and keeping them here
# means a customer's phone number never leaves this machine.
#
# Every successful remote read is mirrored to the JSON file, and a failed read falls back to that
# mirror. A network blip must never empty the shelves.

_REMOTE = {"products"}
_cache = {"products": {"at": 0.0, "value": None}}
_CACHE_TTL = 60.0


def load(name):
    if name not in _REMOTE:
        return _load_local(name)

    entry = _cache[name]
    if entry["value"] is not None and (time.time() - entry["at"]) < _CACHE_TTL:
        return entry["value"]

    try:
        value = firestore_store.fetch_products()
        entry["value"], entry["at"] = value, time.time()
        _save_local(name, value)          # mirror, so an outage degrades to stale not empty
        return value
    except Exception as e:
        print(f"[firestore] read failed, serving the local mirror: {e}")
        return _load_local(name)


def save(name, value):
    _save_local(name, value)
    if name in _REMOTE:
        _cache[name]["value"], _cache[name]["at"] = value, time.time()
        written, failed = firestore_store.push_products(value)
        if failed:
            print(f"[firestore] pushed {written}, FAILED {failed} — the app may be out of date")

def new_id(prefix):
    return prefix + "-" + hashlib.sha1(os.urandom(12)).hexdigest()[:10]

def now_iso():
    return time.strftime("%Y-%m-%dT%H:%M:%S")

def admin_token():
    s = load("settings")
    pc = s.get("adminPasscode", "maryam")
    return hashlib.sha256(("ana-elli-salt::" + pc).encode()).hexdigest()

# ---------- price / stock helpers ----------

def effective_price(p, variant=None):
    if variant:
        base = variant.get("price", p.get("price", 0))
        sale = variant.get("salePrice")
        if sale in (None, "", 0):
            sale = None
    else:
        base = p.get("price", 0)
        sale = p.get("salePrice")
        if sale in (None, "", 0):
            sale = None
    return (sale if sale is not None else base), base, sale

def find_variant(p, vid):
    for v in p.get("variants", []):
        if v.get("id") == vid:
            return v
    return None

def public_product(p):
    q = dict(p)
    return q

# ---------- request handler ----------

class Handler(BaseHTTPRequestHandler):
    server_version = "AnaElli/1.0"

    # ----- plumbing -----
    def log_message(self, fmt, *args):
        sys.stderr.write("[%s] %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    def _send(self, code, body, ctype="application/json; charset=utf-8", headers=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        elif isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        try:
            self.wfile.write(body)
        except BrokenPipeError:
            pass

    def _json_body(self):
        try:
            n = int(self.headers.get("Content-Length", 0))
            if n <= 0 or n > 30_000_000:
                return {}
            return json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception:
            return {}

    def _is_admin(self):
        cookie = self.headers.get("Cookie", "")
        m = re.search(r"ae_admin=([a-f0-9]{64})", cookie)
        return bool(m and m.group(1) == admin_token())

    def _deny(self):
        self._send(401, {"error": "unauthorized"})

    # ----- static -----
    def _serve_static(self, path):
        if path == "/":
            path = "/index.html"
        if path == "/admin" or path.startswith("/admin/"):
            fs = os.path.join(PUBLIC, "admin", "index.html")
        elif path.startswith("/uploads/"):
            fs = os.path.join(UPLOADS, os.path.normpath(path[9:]).lstrip("/"))
        else:
            fs = os.path.join(PUBLIC, os.path.normpath(path).lstrip("/"))
        if not os.path.abspath(fs).startswith((ROOT,)):
            return self._send(403, {"error": "forbidden"})
        if os.path.isdir(fs):
            fs = os.path.join(fs, "index.html")
        if not os.path.isfile(fs):
            return self._send(404, "Not found", "text/plain")
        ctype = mimetypes.guess_type(fs)[0] or "application/octet-stream"
        with open(fs, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        if path.startswith("/uploads/") or path.startswith("/assets/"):
            self.send_header("Cache-Control", "max-age=60")
        self.end_headers()
        try:
            self.wfile.write(body)
        except BrokenPipeError:
            pass

    # ----- GET -----
    def do_GET(self):
        u = urlparse(self.path)
        path, qs = u.path, parse_qs(u.query)

        if path == "/api/store":
            s = dict(load("settings"))
            s.pop("adminPasscode", None)
            cats = sorted(load("categories"), key=lambda c: c.get("order", 0))
            prods = [public_product(p) for p in load("products") if p.get("status") == "active"]
            return self._send(200, {"settings": s, "categories": cats, "products": prods})

        m = re.match(r"^/api/products/([\w-]+)$", path)
        if m:
            for p in load("products"):
                if p["id"] == m.group(1) and p.get("status") == "active":
                    return self._send(200, public_product(p))
            return self._send(404, {"error": "not found"})

        if path == "/api/track":
            number = (qs.get("number", [""])[0]).strip().upper()
            phone = re.sub(r"\D", "", qs.get("phone", [""])[0])
            for o in load("orders"):
                if o["number"].upper() == number and re.sub(r"\D", "", o["customer"]["phone"]).endswith(phone[-6:] if len(phone) >= 6 else phone):
                    return self._send(200, {"number": o["number"], "status": o["status"],
                                            "history": o.get("history", []), "items": o["items"],
                                            "total": o["total"], "createdAt": o["createdAt"]})
            return self._send(404, {"error": "not found"})

        if path.startswith("/api/admin/"):
            if not self._is_admin():
                return self._deny()
            return self._admin_get(path, qs)

        return self._serve_static(path)

    def _admin_get(self, path, qs):
        if path == "/api/admin/me":
            return self._send(200, {"ok": True})
        if path == "/api/admin/overview":
            orders = load("orders")
            prods = load("products")
            today = time.strftime("%Y-%m-%d")
            active_orders = [o for o in orders if o["status"] != "cancelled"]
            def stock_of(p):
                if p.get("type") == "variable":
                    return sum(v.get("stock", 0) for v in p.get("variants", []))
                return p.get("stock", 0)
            low = [{"id": p["id"], "name": p.get("name_en", ""), "stock": stock_of(p)}
                   for p in prods if p.get("status") == "active" and stock_of(p) <= 5]
            return self._send(200, {
                "ordersToday": sum(1 for o in active_orders if o["createdAt"].startswith(today)),
                "revenueToday": round(sum(o["total"] for o in active_orders if o["createdAt"].startswith(today)), 2),
                "ordersNew": sum(1 for o in orders if o["status"] == "new"),
                "revenueAll": round(sum(o["total"] for o in active_orders), 2),
                "ordersAll": len(active_orders),
                "products": len(prods),
                "productsActive": sum(1 for p in prods if p.get("status") == "active"),
                "lowStock": sorted(low, key=lambda x: x["stock"])[:8],
                "recentOrders": sorted(orders, key=lambda o: o["createdAt"], reverse=True)[:8],
            })
        if path == "/api/admin/products":
            return self._send(200, load("products"))
        if path == "/api/admin/categories":
            return self._send(200, sorted(load("categories"), key=lambda c: c.get("order", 0)))
        if path == "/api/admin/orders":
            return self._send(200, sorted(load("orders"), key=lambda o: o["createdAt"], reverse=True))
        m = re.match(r"^/api/admin/orders/([\w-]+)$", path)
        if m:
            for o in load("orders"):
                if o["id"] == m.group(1):
                    return self._send(200, o)
            return self._send(404, {"error": "not found"})
        if path == "/api/admin/settings":
            return self._send(200, load("settings"))
        return self._send(404, {"error": "not found"})

    # ----- POST -----
    def do_POST(self):
        path = urlparse(self.path).path
        body = self._json_body()

        if path == "/api/admin/login":
            s = load("settings")
            if str(body.get("passcode", "")).strip().lower() == str(s.get("adminPasscode", "maryam")).lower():
                return self._send(200, {"ok": True},
                                  headers={"Set-Cookie": "ae_admin=%s; Path=/; Max-Age=1209600; SameSite=Lax" % admin_token()})
            return self._send(403, {"error": "wrong passcode"})

        if path == "/api/admin/logout":
            return self._send(200, {"ok": True},
                              headers={"Set-Cookie": "ae_admin=; Path=/; Max-Age=0"})

        if path == "/api/orders":
            return self._create_order(body)

        if path.startswith("/api/admin/"):
            if not self._is_admin():
                return self._deny()
            if path == "/api/admin/upload":
                return self._upload(body)
            if path == "/api/admin/products":
                p = self._clean_product(body)
                p["id"] = new_id("p")
                p["createdAt"] = now_iso()
                prods = load("products")
                prods.insert(0, p)
                save("products", prods)
                return self._send(200, p)
            if path == "/api/admin/categories":
                cats = load("categories")
                c = {"id": new_id("c"),
                     "name_en": str(body.get("name_en", "")).strip() or "Category",
                     "name_ar": str(body.get("name_ar", "")).strip(),
                     "emoji": str(body.get("emoji", "🐾")).strip() or "🐾",
                     "order": int(body.get("order", len(cats) + 1))}
                cats.append(c)
                save("categories", cats)
                return self._send(200, c)
        return self._send(404, {"error": "not found"})

    # ----- PUT / PATCH / DELETE -----
    def do_PUT(self):
        path = urlparse(self.path).path
        if not self._is_admin():
            return self._deny()
        body = self._json_body()

        m = re.match(r"^/api/admin/products/([\w-]+)$", path)
        if m:
            prods = load("products")
            for i, p in enumerate(prods):
                if p["id"] == m.group(1):
                    np = self._clean_product(body)
                    np["id"] = p["id"]
                    np["createdAt"] = p.get("createdAt", now_iso())
                    prods[i] = np
                    save("products", prods)
                    return self._send(200, np)
            return self._send(404, {"error": "not found"})

        m = re.match(r"^/api/admin/categories/([\w-]+)$", path)
        if m:
            cats = load("categories")
            for c in cats:
                if c["id"] == m.group(1):
                    c["name_en"] = str(body.get("name_en", c["name_en"])).strip()
                    c["name_ar"] = str(body.get("name_ar", c.get("name_ar", ""))).strip()
                    c["emoji"] = str(body.get("emoji", c.get("emoji", "🐾"))).strip() or "🐾"
                    c["order"] = int(body.get("order", c.get("order", 0)))
                    save("categories", cats)
                    return self._send(200, c)
            return self._send(404, {"error": "not found"})

        if path == "/api/admin/settings":
            s = load("settings")
            keep_pass = s.get("adminPasscode", "maryam")
            s.update(body)
            if not str(s.get("adminPasscode", "")).strip():
                s["adminPasscode"] = keep_pass
            save("settings", s)
            return self._send(200, s)
        return self._send(404, {"error": "not found"})

    def do_PATCH(self):
        path = urlparse(self.path).path
        if not self._is_admin():
            return self._deny()
        body = self._json_body()
        m = re.match(r"^/api/admin/orders/([\w-]+)$", path)
        if m:
            status = body.get("status")
            if status not in ("new", "preparing", "delivered", "cancelled"):
                return self._send(400, {"error": "bad status"})
            orders = load("orders")
            for o in orders:
                if o["id"] == m.group(1):
                    if o["status"] != status:
                        o["status"] = status
                        o.setdefault("history", []).append({"status": status, "at": now_iso()})
                    save("orders", orders)
                    return self._send(200, o)
            return self._send(404, {"error": "not found"})
        return self._send(404, {"error": "not found"})

    def do_DELETE(self):
        path = urlparse(self.path).path
        if not self._is_admin():
            return self._deny()
        m = re.match(r"^/api/admin/products/([\w-]+)$", path)
        if m:
            prods = [p for p in load("products") if p["id"] != m.group(1)]
            save("products", prods)
            return self._send(200, {"ok": True})
        m = re.match(r"^/api/admin/categories/([\w-]+)$", path)
        if m:
            cats = [c for c in load("categories") if c["id"] != m.group(1)]
            save("categories", cats)
            return self._send(200, {"ok": True})
        return self._send(404, {"error": "not found"})

    # ----- helpers -----
    def _upload(self, body):
        name = re.sub(r"[^\w.\-]", "_", str(body.get("name", "file")))
        data_url = str(body.get("dataUrl", ""))
        m = re.match(r"^data:([\w/+.\-]+);base64,(.+)$", data_url, re.S)
        if not m:
            return self._send(400, {"error": "bad data url"})
        ext = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp",
               "image/svg+xml": ".svg", "image/gif": ".gif"}.get(m.group(1))
        if not ext:
            return self._send(400, {"error": "unsupported type"})
        raw = base64.b64decode(m.group(2))
        if len(raw) > 8_000_000:
            return self._send(400, {"error": "file too large (max 8MB)"})
        base = os.path.splitext(name)[0][:40] or "img"
        fname = "%s-%s%s" % (base, hashlib.sha1(raw).hexdigest()[:8], ext)
        with open(os.path.join(UPLOADS, fname), "wb") as f:
            f.write(raw)
        return self._send(200, {"url": "/uploads/" + fname})

    def _clean_product(self, b):
        def num(x, d=0):
            try:
                v = float(x)
                return int(v) if v == int(v) else round(v, 2)
            except Exception:
                return d
        def opt_num(x):
            if x in (None, "", 0, "0"):
                return None
            return num(x, None)
        attrs = []
        for a in (b.get("attributes") or [])[:6]:
            vals = [str(v).strip() for v in (a.get("values") or []) if str(v).strip()]
            if str(a.get("name", "")).strip() and vals:
                attrs.append({"name": str(a["name"]).strip()[:30], "values": vals[:12]})
        variants = []
        for v in (b.get("variants") or [])[:80]:
            variants.append({
                "id": v.get("id") or new_id("v"),
                "sku": str(v.get("sku", "")).strip()[:60],
                "options": {str(k)[:30]: str(x)[:40] for k, x in (v.get("options") or {}).items()},
                "price": num(v.get("price"), 0),
                "salePrice": opt_num(v.get("salePrice")),
                "stock": int(num(v.get("stock"), 0)),
                "image": str(v.get("image", "")).strip(),
            })
        ptype = "variable" if (attrs and variants) else "simple"
        return {
            "name_en": str(b.get("name_en", "")).strip()[:120] or "Untitled product",
            "name_ar": str(b.get("name_ar", "")).strip()[:120],
            "sku": str(b.get("sku", "")).strip()[:60],
            "categoryId": str(b.get("categoryId", "")).strip(),
            "brand": str(b.get("brand", "")).strip()[:60],
            "desc_en": str(b.get("desc_en", "")).strip()[:4000],
            "desc_ar": str(b.get("desc_ar", "")).strip()[:4000],
            "price": num(b.get("price"), 0),
            "salePrice": opt_num(b.get("salePrice")),
            "stock": int(num(b.get("stock"), 0)),
            "images": [str(u).strip() for u in (b.get("images") or [])[:8] if str(u).strip()],
            "status": "active" if b.get("status", "active") == "active" else "inactive",
            "featured": bool(b.get("featured")),
            "badge": str(b.get("badge", "")).strip()[:24],
            "tags": [str(t).strip()[:30] for t in (b.get("tags") or [])[:12] if str(t).strip()],
            "type": ptype,
            "attributes": attrs,
            "variants": variants,
        }

    def _create_order(self, b):
        cust = b.get("customer") or {}
        name = str(cust.get("name", "")).strip()
        phone = str(cust.get("phone", "")).strip()
        city = str(cust.get("city", "")).strip()
        address = str(cust.get("address", "")).strip()
        note = str(cust.get("note", "")).strip()[:500]
        payment = b.get("payment", "cod")
        items_in = b.get("items") or []
        s = load("settings")
        if payment not in ("cod", "cliq"):
            return self._send(400, {"error": "bad payment method"})
        if not (s.get("payments", {}).get(payment, True)):
            return self._send(400, {"error": "payment method not available"})
        if len(name) < 2 or len(re.sub(r"\D", "", phone)) < 8:
            return self._send(400, {"error": "Please enter your name and a valid phone number."})
        if len(address) < 4:
            return self._send(400, {"error": "Please enter a delivery address."})
        if not items_in:
            return self._send(400, {"error": "Cart is empty."})

        with LOCK:
            prods = load("products")
            by_id = {p["id"]: p for p in prods}
            items, subtotal = [], 0.0
            for it in items_in[:40]:
                p = by_id.get(str(it.get("productId", "")))
                if not p or p.get("status") != "active":
                    return self._send(400, {"error": "A product in your cart is no longer available."})
                qty = max(1, min(50, int(it.get("qty", 1) or 1)))
                variant = None
                if p.get("type") == "variable":
                    variant = find_variant(p, str(it.get("variantId", "")))
                    if not variant:
                        return self._send(400, {"error": "Please choose options for %s." % p["name_en"]})
                    if variant.get("stock", 0) < qty:
                        return self._send(400, {"error": "Not enough stock for %s (%s left)." % (p["name_en"], variant.get("stock", 0))})
                else:
                    if p.get("stock", 0) < qty:
                        return self._send(400, {"error": "Not enough stock for %s (%s left)." % (p["name_en"], p.get("stock", 0))})
                price, _base, _sale = effective_price(p, variant)
                label = ""
                if variant:
                    label = " / ".join("%s: %s" % (k, v) for k, v in variant.get("options", {}).items())
                img = (variant or {}).get("image") or (p.get("images") or [""])[0]
                items.append({"productId": p["id"], "variantId": (variant or {}).get("id", ""),
                              "name": p["name_en"], "name_ar": p.get("name_ar", ""),
                              "variantLabel": label, "qty": qty,
                              "price": price, "image": img})
                subtotal += price * qty
            # stock decrement
            for it in items:
                p = by_id[it["productId"]]
                if it["variantId"]:
                    v = find_variant(p, it["variantId"])
                    v["stock"] = max(0, v.get("stock", 0) - it["qty"])
                else:
                    p["stock"] = max(0, p.get("stock", 0) - it["qty"])
            save("products", prods)

            fee = float(s.get("deliveryFee", 2))
            free_over = float(s.get("freeDeliveryOver", 25))
            delivery = 0.0 if subtotal >= free_over else fee
            orders = load("orders")
            number = "SF-%d" % (1000 + len(orders) + 1)
            order = {"id": new_id("o"), "number": number,
                     "customer": {"name": name, "phone": phone, "city": city, "address": address, "note": note},
                     "items": items,
                     "subtotal": round(subtotal, 2), "deliveryFee": round(delivery, 2),
                     "total": round(subtotal + delivery, 2),
                     "payment": payment, "status": "new",
                     "createdAt": now_iso(),
                     "history": [{"status": "new", "at": now_iso()}]}
            orders.append(order)
            save("orders", orders)
        return self._send(200, {"ok": True, "number": number, "total": order["total"],
                                "payment": payment,
                                "cliqAlias": s.get("payments", {}).get("cliqAlias", "")})


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print("Saint Fetch store running →  http://localhost:%d   (admin: /admin)" % PORT)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass

if __name__ == "__main__":
    main()
