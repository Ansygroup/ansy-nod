---
name: nod-perf
description: Measure and protect Nod's speed and small footprint. Use when benchmarking startup, checking dependency weight, or before merging anything that adds a dependency or slows startup.
---
# Nod perf
- Startup: `node scripts/bench-startup.mjs --runs 5 -- node scripts/start.mjs --version` (or any entry command). Set `NOD_START_BUDGET_MS` to fail when the median regresses.
- Weight: `node scripts/dep-audit.mjs --count-budget 80 --size-budget-mb 800`. Flags heavy deps (@huggingface/transformers, playwright, baileys, sharp, electron) as lazy-load candidates.
- Rule of thumb: new runtime deps must be lazy-loaded (dynamic import) or justified in the commit message; keep cold start under the budget on a small machine (2 cores, 8GB).
- Tests: tests/bench-startup.test.sh and tests/dep-audit.test.sh run offline, no services needed.
