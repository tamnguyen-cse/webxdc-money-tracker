#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# The Snaptic bot packs the committed build (index.html, script.js, style.css) and never runs
# one, so a commit whose build is out of date ships stale code to the phone. Rebuild, then fail
# if the rebuilt files differ from what is staged, or are not staged at all.
built=(index.html script.js style.css)
pnpm -s build >/dev/null
stale=$(git diff --name-only -- "${built[@]}"; git ls-files --others -- "${built[@]}")
if [[ -n "$stale" ]]; then
  echo "The committed build is out of date. Stage the rebuilt files and commit again:" >&2
  echo "$stale" >&2
  exit 1
fi
