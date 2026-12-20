#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
find "$ROOT/patches" -type f -name '*.test.js' -print0 | sort -z | while IFS= read -r -d '' f; do
  echo "==> $f"
  node --test "$f"
done
find "$ROOT" -type f -name '*.js' -print0 | while IFS= read -r -d '' f; do
  node --check "$f"
done
echo 'Syntax checks: OK'
