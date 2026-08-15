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

from server import Handler as _Handler  # noqa: E402


class handler(_Handler):
    """The entrypoint has to be a top-level `app`/`application`/`handler` DEFINED in this module:
    Vercel's builder inspects the source, and an aliased import (`from server import Handler as
    handler`) is not recognised — the deploy fails with "Could not find a top-level handler".
    Subclassing adds no behaviour and keeps all routing in `server.py`."""
