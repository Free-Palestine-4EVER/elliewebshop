#!/usr/bin/env python3
"""Check that every asset the shop references is actually in the git index.

Run this before committing. It exists because `www/assets/copy.js` was once untracked while
`index.html` and `store.js` both `<script src>` it: committing the HTML without it ships a store
where all 133 labels fall through to their raw key names ("hero_cta", "shop_by", ...). Every test
passed at the time, because the working tree had the file. This repo has no remote, so nothing
downstream would ever have caught it.

    python3 preflight_assets.py          # exits 1 if anything is referenced but not tracked

Checks four sources of references:
  * src= / href= in every HTML page, including the admin
  * url(...) in store.css
  * asset paths inside data/*.json (product images, category tiles, hero, media overrides)
  * the ART / MEDIA tables in store.js and home-defaults.js

Deliberately compares against `git ls-files`, not the filesystem. A file sitting on disk but not
in the index is exactly the failure this catches.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, "www")

HTML = ["www/index.html", "www/shop.html", "www/cart.html", "www/product.html",
        "www/track.html", "www/admin/index.html"]
JSON_DATA = ["data/settings.json", "data/categories.json", "data/products.json"]
JS = ["www/assets/store.js", "www/assets/home-defaults.js"]


def tracked():
    out = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True)
    return set(out.stdout.split())


def read(rel):
    try:
        with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def references():
    refs = set()
    for rel in HTML:
        refs |= set(re.findall(r'(?:src|href)="([^"]+)"', read(rel)))
    # store.css quotes its url()s; the self-hosted font sheet, which is generated from Google's
    # own CSS, does not — and it is reached through an @import rather than a <link>, so neither
    # the HTML scan nor a quoted-url scan would ever see 20 woff2 files. A font that is on disk
    # but not in the index ships a shop that silently falls back to the system stack, which is
    # precisely the look this typography exists to replace.
    css = ["www/assets/store.css"]
    css += [m if m.startswith("www/") else "www" + m
            for m in re.findall(r'@import\s+"([^"]+)"', read("www/assets/store.css"))]
    for rel in css:
        refs |= set(re.findall(r'url\("?([^")]+)"?\)', read(rel)))
        refs |= set(re.findall(r'@import\s+"([^"]+)"', read(rel)))
    for rel in JS:
        refs |= set(re.findall(r'"(/assets/[^"]+\.(?:jpg|png|webp|svg))"', read(rel)))
    for rel in JSON_DATA:
        try:
            blob = json.dumps(json.loads(read(rel)))
        except ValueError:
            continue
        refs |= set(re.findall(r'"((?:/assets/|/uploads/)[^"]+)"', blob))
    return refs


def is_asset(ref):
    """Filter the things that look like paths but are not files on disk.

    Links carrying a query string or a template literal are routes, not assets:
    `/shop.html?cat=${c.id}`, `/track.html?number=${...}`. External and protocol URLs are
    somebody else's problem. Everything else must resolve to a tracked file.
    """
    if not ref.startswith("/"):
        return False                       # http(s):, tel:, mailto:, wa.me, #anchors
    if "${" in ref or "?" in ref or "#" in ref:
        return False                       # a route, not a file
    if ref.startswith("/api/"):
        return False
    # An asset has a file extension. "/" and "/shop.html"-style routes do not resolve to
    # something that needs tracking, and a route is served by the server, not read off disk.
    return "." in ref.rsplit("/", 1)[-1] and not ref.endswith(".html")


def to_path(ref):
    # /uploads/* is served from the repo root; everything else lives under www/.
    return ref.lstrip("/") if ref.startswith("/uploads/") else "www" + ref


def main():
    index = tracked()
    refs = sorted(r for r in references() if is_asset(r))
    missing = [(r, to_path(r)) for r in refs if to_path(r) not in index]

    print("referenced assets: %d" % len(refs))
    if not missing:
        print("all present in the git index ✓")
        return 0

    print("\nNOT IN THE GIT INDEX — committing now would ship a broken shop:")
    for ref, path in missing:
        on_disk = os.path.exists(os.path.join(ROOT, path))
        print("  %-56s %s" % (ref, "untracked (on disk)" if on_disk else "MISSING FROM DISK TOO"))
    print("\n  git add -- %s" % " ".join(p for _, p in missing))
    return 1


if __name__ == "__main__":
    sys.exit(main())
