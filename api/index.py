"""Vercel entrypoint.

Vercel's Python runtime looks for a class literally named `handler` that subclasses
`http.server.BaseHTTPRequestHandler` in a module under `api/`, and calls it per request —
it does not run `serve_forever()` or bind a socket itself. `server.py` already guards its
socket/serve code behind `if __name__ == "__main__":`, so importing it here is safe: no
server starts, and every route (`/`, `/shop.html`, `/api/store`, `/api/admin/...`, static
files under `public/` and `uploads/`) is handled by the exact same `Handler` class that
`python3 server.py` uses locally. No routing logic is duplicated in this file on purpose —
duplicating it is how the local and deployed behaviour drift apart.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from server import Handler as handler  # noqa: E402,F401
