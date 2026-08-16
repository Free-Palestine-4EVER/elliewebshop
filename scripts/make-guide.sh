#!/usr/bin/env bash
# Render docs/admin-guide.html to a PDF for the shop owner.
#
# The source lives in docs/ and NOT in public/ on purpose: once the real link and passcode are
# filled into it, a copy under public/ would be a publicly reachable page handing out the keys to
# the dashboard. It is copied in only for the seconds it takes to render, then removed.
#
# Usage:  ./scripts/make-guide.sh [output.pdf]
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-$HOME/Desktop/Ellie-Admin-Guide.pdf}"

cp docs/admin-guide.html public/_guide.html
trap 'rm -f public/_guide.html' EXIT

# Served over http rather than opened as file:// so the self-hosted brand fonts and the logo
# resolve — Chrome will not load them cross-origin from a file:// page, and without them the guide
# renders in a system font and stops looking like the shop.
( cd public && python3 -m http.server 5188 >/dev/null 2>&1 ) &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; rm -f public/_guide.html' EXIT
sleep 2

AGENT_BROWSER_SESSION=ellie-guide agent-browser open "http://localhost:5188/_guide.html" >/dev/null
sleep 3
AGENT_BROWSER_SESSION=ellie-guide agent-browser pdf "$OUT"
echo "→ $OUT"
