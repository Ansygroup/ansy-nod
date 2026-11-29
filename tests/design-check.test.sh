#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
node "$D/scripts/design-check.mjs" check --dir "$D/tests/fixtures/design-site" | grep -q "عدّى كل فحوص التصميم" || { echo FAIL good; exit 1; }
bad=$(mktemp -d); trap 'rm -rf "$bad"' EXIT
printf '<html><body><p>lorem ipsum</p><img src="x.png"></body></html>' > "$bad/index.html"
node "$D/scripts/design-check.mjs" check --dir "$bad" | grep -q "يحتاج تعديل" || { echo FAIL bad; exit 1; }
node "$D/scripts/design-check.mjs" rules --json | grep -q '"img-alt"' || { echo FAIL rules; exit 1; }
echo "design-check tests: OK"
