#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for dependency in node python3; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    printf 'Instala %s para ejecutar la comprobación completa.\n' "$dependency" >&2
    exit 127
  fi
done

while IFS= read -r -d '' file; do
  node --check "$file"
done < <(find apps/web -type f -name '*.js' -print0)
node --test tests/unit/*.test.cjs
python3 -B -m unittest discover -s tests/unit -p 'test_*.py'
python3 tools/check-structure.py
