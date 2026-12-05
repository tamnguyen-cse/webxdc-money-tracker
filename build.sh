#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
out="money-tracker.xdc"
if [[ -e "$out" ]]; then trash "$out"; fi
zip -9 -r -X "$out" index.html style.css script.js manifest.toml icon.png LICENSE css js data \
  -x '*.DS_Store'
unzip -l "$out" | tail -3
