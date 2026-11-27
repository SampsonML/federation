#!/bin/sh
# Run the test suite with Node if it is installed, otherwise with the JavaScript
# shell that ships inside macOS.
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
if command -v node >/dev/null 2>&1; then
  exec node tests/run.js
elif [ -x "$JSC" ]; then
  exec "$JSC" -m tests/run.js
else
  echo "Install Node.js, or open tests/index.html through a local web server." >&2
  exit 1
fi
