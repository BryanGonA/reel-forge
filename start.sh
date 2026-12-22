#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v pnpm >/dev/null 2>&1; then
  corepack enable pnpm 2>/dev/null || npm install -g pnpm
fi

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies (first run)..."
  pnpm install
fi

# Open browser automatically once Vite is listening
(
  for _ in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:3000 >/dev/null 2>&1; then
      if command -v open >/dev/null 2>&1; then
        open http://127.0.0.1:3000
      elif command -v xdg-open >/dev/null 2>&1; then
        xdg-open http://127.0.0.1:3000
      fi
      break
    fi
    sleep 1
  done
) &

exec pnpm dev
