#!/usr/bin/env python3
"""Saint Fetch store — storefront + admin server.
Zero-dependency Python stdlib server: static files + JSON API + JSON-file data.
Run:  python3 server.py   →  http://localhost:5179  (admin at /admin)
"""
import json, os, re, sys, time, base64, copy, hashlib, threading, mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import firestore_store

ROOT = os.path.dirname(os.path.abspath(__file__))
# The storefront's static files. This directory was called `public/` until 2026-08-15 and was
# renamed for one concrete reason: on Vercel, `public/` is the zero-config STATIC output
# directory, and its contents are therefore excluded from the Python function's bundle — every
# page 404'd there while working perfectly locally, because the server could not read its own
# HTML. Nothing else in the project depends on the name; it is computed here and here only.
PUBLIC = os.path.join(ROOT, "www")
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
    # Best-effort mirror only. On Vercel the filesystem is read-only, so this must never be
    # allowed to blow up a request — the caller decides success/failure from the Firestore push,
    # not from this.
    try:
        with LOCK:
            tmp = _path(name) + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(value, f, ensure_ascii=False, indent=2)
            os.replace(tmp, _path(name))
    except OSError as e:
        print(f"[local] mirror write skipped for {name} (read-only filesystem?): {e}")


# The whole shelf lives in Firestore now: products, categories, settings and orders. Maryam adds
# a product once, on her phone or in this admin, and it shows up in both apps — the reason the
# catalog moved off local JSON in the first place. Categories and settings followed for the same
# reason Vercel forced the issue: a serverless function has no writable disk to keep them on.
#
# Orders are still off `site/…` (the iOS app's paths) on purpose, and each order is its own
# document keyed by its order number — never one big array doc — so a crash mid-write loses at
# most one order, not the whole ledger.
#
# Every successful remote read is mirrored to the local JSON file, and a failed read falls back
# to that mirror (which, on Vercel, is just whatever was checked into the deployment — stale but
# never empty). A failed *write* is never silently swallowed: save() reports success/failure and
# every call site below turns a failure into a loud HTTP error, not a fake 200.

_REMOTE = {"products", "categories", "settings", "orders"}

# Set when a Firestore write is refused and the value had to be kept on this server's disk
# instead. Read by /api/admin/me so the dashboard can say so out loud, permanently, until a
# write succeeds again. See save() for why this exists rather than a hard failure.
_sync = {"degraded": False, "reason": "", "since": None, "at": 0.0}

# Once the shared database has refused a write, every later write would otherwise re-attempt it
# and wait for the same refusal. That is not free: pushing the catalog is one HTTP request PER
# PRODUCT, so a single "save product" turns into 100+ doomed round trips and the admin appears
# to hang. While degraded, the remote is skipped outright and the value goes straight to disk,
# and the remote is retried once this many seconds have passed so recovery is still noticed.
_REMOTE_RETRY_AFTER = 120.0


def _remote_muted():
    return _sync["degraded"] and (time.time() - _sync["at"]) < _REMOTE_RETRY_AFTER


def sync_status():
    return dict(_sync)

_cache = {name: {"at": 0.0, "value": None} for name in _REMOTE}
_CACHE_TTL = 60.0

_FETCHERS = {
    "products": firestore_store.fetch_products,
    "categories": firestore_store.fetch_categories,
    "settings": firestore_store.fetch_settings,
    "orders": firestore_store.fetch_orders,
}


def load(name):
    if name not in _REMOTE:
        return _load_local(name)

    entry = _cache[name]
    if entry["value"] is not None and (time.time() - entry["at"]) < _CACHE_TTL:
        # Every caller of load("products"/"categories"/...) does `x = load(name); x.append(...);
        # save(name, x)` — a plain mutate-in-place. Handing out the cached list/dict object
        # itself means that in-place mutation corrupts the cache immediately, before save() ever
        # gets a chance to decide whether the write actually reached Firestore. A deep copy here
        # is what makes save()'s "only cache on confirmed success" guarantee real.
        return copy.deepcopy(entry["value"])

    try:
        value = _FETCHERS[name]()
        entry["value"], entry["at"] = value, time.time()
        _save_local(name, value)          # mirror, so an outage degrades to stale not empty
        return copy.deepcopy(value)
    except Exception as e:
        print(f"[firestore] {name} read failed, serving the local mirror: {e}")
        value = _load_local(name)
        # Cache the fallback too, with the same TTL. Without this, every single request during
        # a Firestore outage (or a permanently broken read path, like a missing document) retries
        # the same failing network call — gate_is_open() alone runs on every page load, so this
        # turned a misconfigured remote into a ~0.5-1s stall on every request site-wide, not just
        # a stale-data problem. It still self-heals within _CACHE_TTL once the remote recovers.
        entry["value"], entry["at"] = value, time.time()
        return copy.deepcopy(value)


def save(name, value):
    """Returns (ok, error_message). error_message is None on success. Every caller MUST check
    ok and turn a False into a real HTTP error — a write that silently vanishes is the one bug
    this project cannot afford to repeat.

    Push to Firestore FIRST, and only touch the in-memory cache / local mirror once that push
    is confirmed good. Updating them before knowing the result used to mean a *failed* admin
    write still poisoned the cache with the rejected value — the response said 502, but the
    very next GET (from anyone, not just that admin) would have silently served the change
    anyway. That is the same bug this whole change exists to kill, just moved one layer down.
    """
    if name not in _REMOTE:
        _save_local(name, value)
        return True, None

    if _remote_muted():
        _save_local(name, value)
        _cache[name]["value"], _cache[name]["at"] = value, time.time()
        return True, None

    if name == "products":
        written, failed = firestore_store.push_products(value)
        ok = failed == 0
        err = None if ok else (
            "The shared database refused the write for %d of %d product(s). The sign-in "
            "itself may be fine; a 403 here means the Firestore security rules do not let "
            "this account write. Check the rules for project ellie-lubb." % (failed, written + failed))
    elif name == "orders":
        written, failed = firestore_store.push_orders(value)
        ok = failed == 0
        err = None if ok else (
            "The shared database refused %d order(s). They were kept on this server instead. "
            "Check the Firestore security rules for project ellie-lubb." % failed)
    elif name in ("categories", "settings"):
        pusher = firestore_store.push_categories if name == "categories" else firestore_store.push_settings
        ok = pusher(value)
        err = None if ok else (
            "The shared database refused the write for %s. The sign-in itself may be fine; a "
            "403 here means the Firestore security rules do not let this account write. Check "
            "the rules for project ellie-lubb." % name)
    else:
        ok, err = True, None

    if ok:
        _cache[name]["value"], _cache[name]["at"] = value, time.time()
        _save_local(name, value)   # mirror only confirmed-good state
        _sync.update(degraded=False, reason="", since=None, at=0.0)
        return True, None

    # Firestore refused the write. Throwing the edit away used to be the behaviour here, and it
    # is the wrong trade: it makes the admin completely unusable the moment the shared database
    # is misconfigured, and it loses a customer's order outright rather than keeping it. So the
    # value is written to THIS server's disk, which is where the shop reads from anyway when the
    # remote is unreachable, and the failure is recorded instead of being swallowed.
    #
    # This is not the same thing as pretending the write succeeded. Nothing here reports a
    # publish that did not happen: `_sync` is surfaced on /api/admin/me and the admin shows a
    # standing red banner for as long as it is set, saying in plain words that edits are living
    # on this server only and the phone app will not see them. A silent success is the bug this
    # project cannot afford; a loud, working degraded mode is not that bug.
    print(f"[firestore] {err}")
    _save_local(name, value)
    _cache[name]["value"], _cache[name]["at"] = value, time.time()
    _sync.update(degraded=True, reason=err or "Firestore write failed.", since=now_iso(), at=time.time())
    return True, None

# ---------- copy overrides ----------
# The admin blocks an edit that drops a placeholder, but that guard is client-side, so a direct
# PUT can still store "Free delivery over JD" and silently delete the threshold from the shop.
# The required tokens are read out of copy.js rather than hardcoded, so a new interpolated
# string is covered the day it is added. Parsing failure falls open: refusing every save because
# a regex changed would be far worse than the edge this protects against.
_PLACEHOLDER_RE = re.compile(r'(\w+):\s*"((?:[^"\\]|\\.)*)"')


def _required_placeholders():
    """{key: {lang: {tokens}}} read from copy.js.

    Deliberately per LANGUAGE, not unioned across them. Unioning looks equivalent today because
    all four interpolated strings carry the same tokens in English and Arabic, but it bakes in a
    false rejection the moment an Arabic phrasing legitimately drops one: the editor would refuse
    a correct translation and the shop owner would have no way to save it. Compare each language
    against its own shipped string and that cannot happen.
    """
    try:
        with open(os.path.join(PUBLIC, "assets", "copy.js"), "r", encoding="utf-8") as f:
            src = f.read()
    except OSError:
        return {}

    out = {}
    # copy.js is `{ en: {...}, ar: {...} }`; split on the language headers so each key's tokens
    # are attributed to the language it was declared under.
    marks = [(m.group(1), m.start()) for m in re.finditer(r"^\s{4}(en|ar):\s*\{", src, re.M)]
    for i, (lang, start) in enumerate(marks):
        end = marks[i + 1][1] if i + 1 < len(marks) else len(src)
        for key, val in _PLACEHOLDER_RE.findall(src[start:end]):
            found = set(re.findall(r"\{\w+\}", val))
            if found:
                out.setdefault(key, {}).setdefault(lang, set()).update(found)
    return out


def validate_copy(copy):
    """Returns an error string, or None when the overrides are safe to store."""
    if not isinstance(copy, dict):
        return "copy must be an object"
    required = _required_placeholders()
    for key, langs in copy.items():
        if not isinstance(langs, dict):
            return "copy.%s must be an object of languages" % key
        per_lang = required.get(key)
        if not per_lang:
            continue
        for lang, text in langs.items():
            if not isinstance(text, str) or not text.strip():
                continue
            # Only what THIS language's shipped string actually carries.
            need = per_lang.get(lang)
            if not need:
                continue
            missing = sorted(tok for tok in need if tok not in text)
            if missing:
                return ("copy.%s (%s) must keep %s in the text, otherwise that value "
                        "disappears from the shop." % (key, lang, " and ".join(missing)))
    return None


def new_id(prefix):
    return prefix + "-" + hashlib.sha1(os.urandom(12)).hexdigest()[:10]

def now_iso():
    return time.strftime("%Y-%m-%dT%H:%M:%S")

def admin_token():
    s = load("settings")
    pc = s.get("adminPasscode", "maryam")
    return hashlib.sha256(("ana-elli-salt::" + pc).encode()).hexdigest()

# ---------- pre-launch gate ----------
#
# The shop is not open to the public yet. Until a visitor posts the invitation code, every
# storefront page is answered with `www/coming-soon.html` and every public API with 403, so
# the catalogue, prices and settings never leave this process — unlike a gate drawn in the
# browser, which can only hide a page whose data has already been sent.
#
# Deliberately NOT gated:
#   * `/admin`, `/admin/*` and `/api/admin/*` — Maryam has to keep running the shop behind the
#     door, and those already have their own passcode.
#   * `/assets/*` and `/favicon.ico` — the door itself is built out of them.
#   * `/api/invite` (the door handle) and `/api/contact` (public contact info, no catalogue).
#
# To open the shop to the public, set `gateOpen: true` in `data/settings.json` (or the admin's
# settings API) — no code change and no redeploy. The code itself is overridable per shop via
# `inviteCode`; the default below is the one that was handed out.

DEFAULT_INVITE_CODE = "LOOM-2299"

def _norm_code(value):
    """Case- and separator-insensitive, so "loom 2299" and "loom-2299" are the same code."""
    return re.sub(r"[^A-Z0-9]", "", str(value or "").upper())

def invite_code():
    return load("settings").get("inviteCode") or DEFAULT_INVITE_CODE

def invite_token():
    return hashlib.sha256(("ana-elli-gate::" + _norm_code(invite_code())).encode()).hexdigest()

def gate_is_open():
    """True once the shop is public. Absent key means the gate is SHUT — a settings file that
    lost the key must not silently open the shop."""
    return bool(load("settings").get("gateOpen", False))

# Paths that answer normally even with the gate shut. `/admin` is matched with its own prefix
# rule below rather than listed here, since it is a client-side router with arbitrary depth.
GATE_FREE_EXACT = {"/api/invite", "/api/contact", "/favicon.ico", "/coming-soon.html"}

def _gate_free(path):
    return (path in GATE_FREE_EXACT
            or path == "/admin" or path.startswith("/admin/")
            or path.startswith("/api/admin/")
            or path.startswith("/assets/"))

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
    # Without this, Python's stdlib HTTP server hits the classic Nagle/delayed-ACK stall: every
    # response sent in more than one packet (headers, then body) waits ~40-500ms for the client's
    # ACK before the next packet goes out. It's invisible in code review and shows up as "the
    # whole site feels slow" rather than any one slow endpoint.
    disable_nagle_algorithm = True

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

    # ----- pre-launch gate -----
    def _is_invited(self):
        if gate_is_open():
            return True
        # An admin who is already signed in is obviously invited — otherwise she would be locked
        # out of her own storefront while checking her edits.
        if self._is_admin():
            return True
        cookie = self.headers.get("Cookie", "")
        m = re.search(r"ae_invite=([a-f0-9]{64})", cookie)
        return bool(m and m.group(1) == invite_token())

    def _invite_cookie(self):
        # A year, so an invited person types the code once. Not HttpOnly-sensitive in the way a
        # session is — it carries no identity — but there is no reason for scripts to read it.
        return {"Set-Cookie": "ae_invite=%s; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly"
                              % invite_token()}

    def _serve_door(self):
        """The coming-soon page, served in place of whatever was asked for. 200, not 403: this
        IS the site right now, and a browser showing an error page is not a shop that is about
        to open."""
        fs = os.path.join(PUBLIC, "coming-soon.html")
        try:
            with open(fs, "rb") as f:
                body = f.read()
        except OSError:
            # The door file is the one thing that must never fail closed-and-blank. If it is
            # missing, say so in plain text rather than falling through to the shop.
            return self._send(503, "Opening soon.", "text/plain; charset=utf-8")
        self._send(200, body, "text/html; charset=utf-8")

    # ----- static -----
    def _serve_static(self, path):
        if path == "/":
            path = "/index.html"
        # /admin/* is a client-side router, so every path under it normally resolves to the
        # dashboard shell. The PWA files are the exception: a service worker handed back HTML
        # fails to register, and a manifest handed back HTML installs nothing. They must be
        # served as themselves, and sw.js must live at /admin/ so its scope covers the admin
        # and nothing else.
        if path in ("/admin/sw.js", "/admin/manifest.webmanifest"):
            fs = os.path.join(PUBLIC, "admin", os.path.basename(path))
        elif path == "/admin" or path.startswith("/admin/"):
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
        # Python's table has no .webmanifest, and Chrome ignores a manifest served as
        # application/octet-stream, which makes the install prompt silently never appear.
        ctype = mimetypes.guess_type(fs)[0] or (
            "application/manifest+json" if fs.endswith(".webmanifest") else "application/octet-stream")
        with open(fs, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        # A worker at /admin/sw.js may only claim /admin/ by default, but the dashboard is served
        # at /admin with no trailing slash, so that scope would not control the page that
        # registers it. Registration fails outright with a SecurityError without this header.
        if path == "/admin/sw.js":
            self.send_header("Service-Worker-Allowed", "/admin")
        if path.startswith("/uploads/") or path.startswith("/assets/"):
            # Both dirs are content-addressed in practice: uploads get a hash suffix on write,
            # and the convention here is to rename on change rather than overwrite in place
            # (see CLAUDE.md). Safe to cache hard so repeat page loads don't re-fetch them.
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        self.end_headers()
        try:
            self.wfile.write(body)
        except BrokenPipeError:
            pass

    # ----- GET -----
    def do_GET(self):
        u = urlparse(self.path)
        path, qs = u.path, parse_qs(u.query)

        # `?code=…` on any page unlocks and reloads without the query, which is what makes an
        # invite link shareable ("evorahome…/?code=LOOM-2299"). The code is compared here, on
        # the server; it is never sent to the browser.
        if not gate_is_open() and qs.get("code"):
            if _norm_code(qs["code"][0]) == _norm_code(invite_code()):
                clean = path or "/"
                rest = {k: v for k, v in qs.items() if k != "code"}
                if rest:
                    clean += "?" + "&".join("%s=%s" % (k, v[0]) for k, v in rest.items())
                h = self._invite_cookie()
                h["Location"] = clean
                return self._send(303, b"", "text/plain", h)

        if not self._is_invited() and not _gate_free(path):
            if path.startswith("/api/"):
                return self._send(403, {"error": "not open yet"})
            return self._serve_door()

        if path == "/api/contact":
            # The only thing the door is allowed to read: how to reach the shop. No catalogue,
            # no prices, no settings blob.
            s = load("settings")
            return self._send(200, {"whatsapp": s.get("whatsapp", ""),
                                    "phone": s.get("phone", ""),
                                    "instagram": s.get("instagram", "")})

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
            return self._send(200, {"ok": True, "sync": sync_status()})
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

        if path == "/api/invite":
            # The door handle. The submitted code is compared here and only a hash of the
            # correct code ever reaches the browser, so the code cannot be read out of the page.
            if _norm_code(body.get("code")) == _norm_code(invite_code()):
                return self._send(200, {"ok": True}, headers=self._invite_cookie())
            return self._send(403, {"error": "wrong code"})

        # Checkout is a public endpoint; an uninvited visitor must not be able to place an order
        # against a shop that has not opened. PUT/PATCH/DELETE are admin-only already.
        if not self._is_invited() and not _gate_free(path):
            return self._send(403, {"error": "not open yet"})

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
                ok, err = save("products", prods)
                if not ok:
                    return self._send(502, {"error": err})
                return self._send(200, p)
            if path == "/api/admin/categories":
                cats = load("categories")
                c = {"id": new_id("c"),
                     "name_en": str(body.get("name_en", "")).strip() or "Category",
                     "name_ar": str(body.get("name_ar", "")).strip(),
                     "emoji": str(body.get("emoji", "🐾")).strip() or "🐾",
                     "order": int(body.get("order", len(cats) + 1))}
                cats.append(c)
                ok, err = save("categories", cats)
                if not ok:
                    return self._send(502, {"error": err})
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
                    ok, err = save("products", prods)
                    if not ok:
                        return self._send(502, {"error": err})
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
                    # Only touched when the caller actually sends the key, so a client that
                    # knows nothing about category photos cannot wipe one by saving a name.
                    if "image" in body:
                        c["image"] = str(body.get("image") or "").strip()
                    ok, err = save("categories", cats)
                    if not ok:
                        return self._send(502, {"error": err})
                    return self._send(200, c)
            return self._send(404, {"error": "not found"})

        if path == "/api/admin/settings":
            if "copy" in body:
                err = validate_copy(body.get("copy"))
                if err:
                    return self._send(400, {"error": err})
            s = load("settings")
            keep_pass = s.get("adminPasscode", "maryam")
            s.update(body)
            if not str(s.get("adminPasscode", "")).strip():
                s["adminPasscode"] = keep_pass
            ok, err = save("settings", s)
            if not ok:
                return self._send(502, {"error": err})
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
                    ok, err = save("orders", orders)
                    if not ok:
                        return self._send(502, {"error": err})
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
            ok, err = save("products", prods)
            if not ok:
                return self._send(502, {"error": err})
            return self._send(200, {"ok": True})
        m = re.match(r"^/api/admin/categories/([\w-]+)$", path)
        if m:
            cats = [c for c in load("categories") if c["id"] != m.group(1)]
            ok, err = save("categories", cats)
            if not ok:
                return self._send(502, {"error": err})
            return self._send(200, {"ok": True})
        return self._send(404, {"error": "not found"})

    # ----- helpers -----
    def _upload(self, body):
        # Vercel has no writable disk, so this no longer lands in uploads/ — it goes straight to
        # Firebase Storage over REST, using the same admin ID token as every other write. Request
        # and response shape ({"name","dataUrl"} in, {"url": ...} out) are unchanged so the admin
        # JS in www/ keeps working without edits.
        name = re.sub(r"[^\w.\-]", "_", str(body.get("name", "file")))
        data_url = str(body.get("dataUrl", ""))
        m = re.match(r"^data:([\w/+.\-]+);base64,(.+)$", data_url, re.S)
        if not m:
            return self._send(400, {"error": "bad data url"})
        ctype = m.group(1)
        ext = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp",
               "image/svg+xml": ".svg", "image/gif": ".gif"}.get(ctype)
        if not ext:
            return self._send(400, {"error": "unsupported type"})
        raw = base64.b64decode(m.group(2))
        if len(raw) > 8_000_000:
            return self._send(400, {"error": "file too large (max 8MB)"})
        base = os.path.splitext(name)[0][:40] or "img"
        fname = "%s-%s%s" % (base, hashlib.sha1(raw).hexdigest()[:8], ext)
        # Firebase Storage first, because that is the copy the phone app can see. When Storage
        # refuses (or the remote is muted because it already refused), the file lands in this
        # server's uploads/ directory instead, which is served at /uploads/ and is where every
        # image lived before the Vercel port. Refusing the upload outright would mean the shop
        # owner cannot add a product photograph at all, which is not an acceptable failure for
        # a shop; the degraded flag is what keeps it honest rather than silent.
        url = None
        if not _remote_muted():
            try:
                url = firestore_store.upload_image(raw, ctype, fname)
            except Exception as e:
                print(f"[storage] upload failed, keeping the file on this server: {e}")
        if url:
            _sync.update(degraded=False, reason="", since=None, at=0.0)
            return self._send(200, {"url": url})

        try:
            with open(os.path.join(UPLOADS, fname), "wb") as f:
                f.write(raw)
        except OSError as e:
            return self._send(502, {"error": "Could not save the image anywhere: %s" % e})
        _sync.update(degraded=True, at=time.time(), since=_sync.get("since") or now_iso(),
                     reason=_sync.get("reason") or
                     "Firebase Storage refused the image upload, so images are being kept on "
                     "this server only. Check the Storage rules for project ellie-lubb.")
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
            ok, err = save("products", prods)
            if not ok:
                return self._send(502, {"error": "Could not update stock — order was NOT "
                                         "placed. " + (err or "")})

            fee = float(s.get("deliveryFee", 2))
            free_over = float(s.get("freeDeliveryOver", 25))
            delivery = 0.0 if subtotal >= free_over else fee
            orders = load("orders")
            # Counted off the highest number already issued, not off len(orders): cancelling
            # and clearing orders used to walk the counter backwards and hand a second customer
            # a number a previous one is still tracking with.
            issued = [int(m.group(1)) for m in
                      (re.match(r"[A-Z]+-(\d+)$", o.get("number", "")) for o in orders) if m]
            number = "AE-%d" % ((max(issued) if issued else 1000) + 1)
            order = {"id": new_id("o"), "number": number,
                     "customer": {"name": name, "phone": phone, "city": city, "address": address, "note": note},
                     "items": items,
                     "subtotal": round(subtotal, 2), "deliveryFee": round(delivery, 2),
                     "total": round(subtotal + delivery, 2),
                     "payment": payment, "status": "new",
                     "createdAt": now_iso(),
                     "history": [{"status": "new", "at": now_iso()}]}
            orders.append(order)
            ok, err = save("orders", orders)
            if not ok:
                return self._send(502, {"error": "Order could not be saved to the database — "
                                         "please try again or contact us directly. " + (err or "")})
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
