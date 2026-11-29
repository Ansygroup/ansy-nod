#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
out=$(node "$D/scripts/summarize-url.mjs" --fixture "$D/tests/fixtures/page.html" http://example.com)
echo "$out" | grep -q "Test Article Title" || { echo FAIL: "$out"; exit 1; }
echo "$out" | grep -q "first meaningful sentence" || { echo FAIL: "$out"; exit 1; }
node "$D/scripts/summarize-url.mjs" --fixture "$D/tests/fixtures/page.html" --json http://example.com | grep -q '"summary"' || { echo FAIL json; exit 1; }
node "$D/scripts/summarize-url.mjs" 2>/dev/null && { echo FAIL: expected exit 1; exit 1; }
echo "summarize-url tests: OK"
