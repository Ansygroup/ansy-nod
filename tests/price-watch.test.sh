#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
F=$(mktemp)
trap 'rm -f "$F"' EXIT
out=$(node "$D/scripts/price-watch.mjs" --file "$F" add "سماعة" --target 900)
echo "$out" | grep -q 'اتضاف "سماعة"' || { echo FAIL add: "$out"; exit 1; }
out=$(node "$D/scripts/price-watch.mjs" --file "$F" check "سماعة" --price 1000)
echo "$out" | grep -q "أول تسجيل" || { echo FAIL first: "$out"; exit 1; }
out=$(node "$D/scripts/price-watch.mjs" --file "$F" check "سماعة" --price 850)
echo "$out" | grep -q "نزل من 1000" || { echo FAIL drop: "$out"; exit 1; }
echo "$out" | grep -q "وصل الهدف" || { echo FAIL target: "$out"; exit 1; }
out=$(node "$D/scripts/price-watch.mjs" --file "$F" list)
echo "$out" | grep -q "آخر سعر 850" || { echo FAIL list: "$out"; exit 1; }
node "$D/scripts/price-watch.mjs" --file "$F" remove "سماعة" | grep -q "اتشال" || { echo FAIL remove; exit 1; }
echo "price-watch tests: OK"
