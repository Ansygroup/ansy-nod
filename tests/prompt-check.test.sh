#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
good=$(mktemp); bad=$(mktemp)
trap 'rm -f "$good" "$bad"' EXIT
printf '### الدور ###\nأنت محرر عربي.\n### المهمة ###\nلخّص النص.\n### القيود ###\nالطول: 3 جمل\n### الشكل ###\nقائمة\n### مثال ###\nمدخل ← مخرج\n' > "$good"
printf 'اكتب حاجة بشكل جيد\n' > "$bad"
node "$D/scripts/prompt-check.mjs" check --file "$good" | grep -q "عدّى كل القواعد" || { echo FAIL good; exit 1; }
node "$D/scripts/prompt-check.mjs" check --file "$bad" | grep -q "ينقصه" || { echo FAIL bad; exit 1; }
node "$D/scripts/prompt-check.mjs" rules --json | grep -q '"no-vague"' || { echo FAIL rules; exit 1; }
echo "prompt-check tests: OK"
