#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# Builds into the app root (vite.config.ts), then packs the store's .xdc from the same files the
# Snaptic bot packs, plus LICENSE: index.html, script.js, style.css, manifest.toml, icon.png and
# the sample data/seed.js. `pnpm xdc` runs this.
out="money-tracker.xdc"
pnpm -s build
if [[ -e "$out" ]]; then trash "$out"; fi
zip -9 -X "$out" index.html script.js style.css manifest.toml icon.png LICENSE data/seed.js
unzip -l "$out" | tail -3
