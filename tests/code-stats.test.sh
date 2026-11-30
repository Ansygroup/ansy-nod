#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/src" "$T/node_modules/x"
printf 'a\nb\n\n// c\n' > "$T/src/app.ts"
printf 'x\ny\n' > "$T/src/util.js"
printf 'ignored\n' > "$T/node_modules/x/skip.ts"
out=$(node "$D/scripts/code-stats.mjs" "$T")
echo "$out" | grep -q "TypeScript: 1 ملف، 5 سطر" || { echo FAIL ts: "$out"; exit 1; }
echo "$out" | grep -q "JavaScript: 1 ملف، 3 سطر" || { echo FAIL js: "$out"; exit 1; }
echo "$out" | grep -q "الإجمالي: 2 ملف، 8 سطر" || { echo FAIL total: "$out"; exit 1; }
node "$D/scripts/code-stats.mjs" "$T" --json | grep -q '"files": 2' || { echo FAIL json; exit 1; }
echo "code-stats tests: OK"
