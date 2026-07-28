#!/bin/bash
# Saint Fetch store — start server (if not already running) and open it.
cd "$(dirname "$0")"
if ! /usr/sbin/lsof -i :5179 >/dev/null 2>&1; then
  nohup /opt/homebrew/bin/python3 server.py >> /tmp/anaelli-server.log 2>&1 &
  sleep 1
fi
/usr/bin/open -a "Google Chrome" "http://localhost:5179" || /usr/bin/open "http://localhost:5179"
