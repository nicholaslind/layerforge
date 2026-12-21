#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "LayerForge needs Node.js 18 or newer."
  echo "Install it from https://nodejs.org and run ./start.sh again."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Installing LayerForge dependencies. This only happens once..."
  npm install
fi

echo "Starting LayerForge studio..."
node server/index.js
