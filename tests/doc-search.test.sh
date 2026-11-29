#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
out=$(node "$D/scripts/doc-search.mjs" --dir "$D/tests/fixtures/docs" "قهوة")
echo "$out" | grep -q "a.md" || { echo FAIL rank: "$out"; exit 1; }
node "$D/scripts/doc-search.mjs" --dir "$D/tests/fixtures/docs" "رياضة" --json | grep -q '"file": "b.md"' || { echo FAIL json; exit 1; }
node "$D/scripts/doc-search.mjs" --dir "$D/tests/fixtures/docs" "مشموجود" | grep -q "مفيش نتائج" || { echo FAIL none; exit 1; }
echo "doc-search tests: OK"
