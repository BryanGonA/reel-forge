#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${REEL_FORGE_REPO:-https://github.com/BryanGonA/reel-forge.git}"
INSTALL_DIR="${REEL_FORGE_DIR:-$HOME/reel-forge}"

echo "=== ReelForge 1-Command Installer ==="

if ! command -v git >/dev/null 2>&1; then
  echo "Error: git is required. Install it and retry."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 20+ is required. Install it from https://nodejs.org/"
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Error: Node.js 20+ is required (detected $(node -v))."
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "Enabling pnpm..."
  corepack enable pnpm 2>/dev/null || npm install -g pnpm
fi

if [ -d "$INSTALL_DIR/.git" ]; then
  echo "Updating existing installation at $INSTALL_DIR..."
  git -C "$INSTALL_DIR" pull --ff-only
else
  echo "Cloning ReelForge into $INSTALL_DIR..."
  git clone -- "$REPO_URL" "$INSTALL_DIR"
fi

cd "$INSTALL_DIR"
echo "Installing dependencies..."
pnpm install

echo "Preparing Remotion rendering browser (chrome-for-testing)..."
pnpm run bootstrap:browser || true

echo ""
echo "ReelForge is ready! Launching http://127.0.0.1:3000 ..."
exec ./start.sh
