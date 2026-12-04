#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
P="$D/scripts/provenance-check.mjs"
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
mkdir -p "$W/source/lib" "$W/candidate"
cat > "$W/source/lib/ledger.js" <<'EOF'
export function settleLedger(entries, limit) {
  const totals = new Map();
  for (const entry of entries) {
    const current = totals.get(entry.account) ?? 0;
    if (current + entry.amount > limit) throw new Error('synthetic limit reached for ' + entry.account);
    totals.set(entry.account, current + entry.amount);
  }
  const rows = [...totals].map(([account, amount]) => ({ account, amount, share: amount / limit }));
  rows.sort((left, right) => right.amount - left.amount || left.account.localeCompare(right.account));
  return { rows, count: rows.length, largest: rows[0]?.account ?? null, synthetic: true };
}
export function describeLedger(result) {
  if (!result.count) return 'The synthetic ledger is empty today.';
  const lines = result.rows.map((row) => row.account + ' holds ' + row.amount.toFixed(2) + ' units');
  return ['Synthetic ledger with ' + result.count + ' accounts', ...lines].join('\n');
}
export function mergeLedgers(first, second) {
  const merged = new Map(first.rows.map((row) => [row.account, row.amount]));
  for (const row of second.rows) merged.set(row.account, (merged.get(row.account) ?? 0) + row.amount);
  return settleLedger([...merged].map(([account, amount]) => ({ account, amount })), Infinity);
}
EOF
node "$P" build "$W/source" "$W/sources.json" --name synthetic/ledger --license MIT --url https://example.com/synthetic --winnow 1 >/dev/null || { echo FAIL build; exit 1; }
test -s "$W/provenance-fingerprints/synthetic_ledger.txt" || { echo FAIL fingerprints; exit 1; }
grep -q 'synthetic limit reached' "$W/sources.json" "$W/provenance-fingerprints/synthetic_ledger.txt" && { echo FAIL source-text-stored; exit 1; }

cp "$W/source/lib/ledger.js" "$W/candidate/copied.js"
sed -e 's/^  /\t\t/' -e 's/  */ /g' "$W/source/lib/ledger.js" > "$W/candidate/respaced.js"
sed -e 's/settleLedger/closeBook/g' -e 's/entries/items/g' -e 's/totals/sums/g' -e 's/account/owner/g' \
  -e 's/amount/value/g' -e 's/rows/lines/g' -e 's/synthetic limit reached for /cap hit: /' \
  -e 's/The synthetic ledger is empty today./Nothing to show./' -e 's/ holds / = /' \
  -e 's/Synthetic ledger with /Book of /' -e 's/ units/ u/' "$W/source/lib/ledger.js" > "$W/candidate/renamed.js"
{ echo 'const header = "unrelated synthetic module";'; sed -n 1,9p "$W/source/lib/ledger.js"; echo 'export const footer = 1;'; } > "$W/candidate/embedded.js"
sed -n 13,15p "$W/source/lib/ledger.js" > "$W/candidate/tiny.js"
cat > "$W/candidate/original.js" <<'EOF'
export function countWords(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const seen = new Set();
  for (const word of words) seen.add(word.toLowerCase());
  return { total: words.length, unique: seen.size, empty: words.length === 0 };
}
export function longestWord(text) {
  let best = '';
  for (const word of text.split(/\s+/)) if (word.length > best.length) best = word;
  return best || 'no synthetic words were given at all';
}
EOF

check() { node "$P" check --sources "$W/sources.json" "$@"; }
for file in copied respaced embedded; do
  out=$(check "$W/candidate/$file.js") && { echo "FAIL $file passed"; exit 1; }
  echo "$out" | grep -q "MATCH .*$file.js ~ synthetic/ledger (MIT)" || { echo "FAIL $file report"; exit 1; }
done
out=$(check "$W/candidate/renamed.js") && { echo FAIL renamed passed; exit 1; }
echo "$out" | grep -qE ' 0 text window\(s\), [1-9][0-9]* structure window' || { echo FAIL renamed structure; exit 1; }
check "$W/candidate/original.js" | grep -q 'OK, 1 file(s)' || { echo FAIL original; exit 1; }
check "$W/candidate/tiny.js" | grep -q 'OK, 1 file(s)' || { echo FAIL tiny-should-be-below-window; exit 1; }
check "$W/candidate/original.js" "$W/candidate/notes.png" "$W/candidate/missing.js" | grep -q 'OK, 1 file(s)' || { echo FAIL filter; exit 1; }
check --json "$W/candidate/copied.js" | grep -q '"ok": false' || { echo FAIL json; exit 1; }

node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1]));d.allow=[process.argv[2]];require("fs").writeFileSync(process.argv[1],JSON.stringify(d))' "$W/sources.json" "$W/candidate/copied.js"
check "$W/candidate/copied.js" | grep -q 'OK, 0 file(s)' || { echo FAIL allow; exit 1; }

node -e '
const d = JSON.parse(require("fs").readFileSync(process.argv[1]));
const names = d.sources.map((s) => s.name);
for (const name of ["affaan-m/ECC", "NousResearch/hermes-agent", "NousResearch/hermes-official-plugins"])
  if (!names.includes(name)) throw new Error("missing " + name);
for (const s of d.sources) {
  if (!/^[0-9a-f]{40}$/.test(s.commit) || !s.license || !s.fingerprints) throw new Error("incomplete " + s.name);
  const text = require("fs").readFileSync(require("path").join(require("path").dirname(process.argv[1]), s.fingerprints), "utf8");
  if (!/^text [0-9a-f]*\nshape [0-9a-f]*\n$/.test(text)) throw new Error("bad fingerprints " + s.name);
}' "$D/scripts/provenance-sources.json" || { echo FAIL committed-sources; exit 1; }
cd "$D" && node "$P" check scripts/provenance-check.mjs tests/provenance-check.test.sh src/server/tool-budgets.ts src/runtime/subagent-receipt.ts tests/subagent-receipt.test.ts tests/tool-budgets.test.ts | grep -q 'OK, 6 file(s)' || { echo FAIL own-files; exit 1; }
echo "provenance-check tests: OK"
