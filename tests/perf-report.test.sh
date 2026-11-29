#!/usr/bin/env bash
D=$(cd "$(dirname "$0")/.." && pwd)
node "$D/scripts/perf-report.mjs" --runs 1 | grep -q "perf-report: OK" || { echo FAIL; exit 1; }
node "$D/scripts/perf-report.mjs" --runs 1 | grep -q "== dep-audit" || { echo FAIL; exit 1; }
echo "perf-report tests: OK"
