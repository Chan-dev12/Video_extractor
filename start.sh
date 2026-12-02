#!/usr/bin/env sh
# Blade Frame Extractor - local launcher for macOS / Linux
# Starts the local server in this folder and opens the app in your browser.
# The server also lets the app load videos from Google Drive links.
cd "$(dirname "$0")"
PORT=8080

if command -v python3 >/dev/null 2>&1; then PY=python3
elif command -v python >/dev/null 2>&1; then PY=python
else
  echo "Python was not found. Open index.html directly in Chrome or Edge instead"
  echo "(loading from Google Drive links needs Python 3)."
  exit 1
fi

exec "$PY" server.py "$PORT"
