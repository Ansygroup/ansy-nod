---
id: cron-explain
type: skill
aliases: [شرح cron, جدولة]
---
# Cron explain

Explain a cron expression in Arabic and list upcoming run times, fully offline. Idea adapted from kelektiv/node-cron (MIT, 9k stars).

- Command: `node scripts/cron-explain.mjs "*/15 9-17 * * 1-5" [--next N] [--json]`
- Handles ranges, lists, steps, and month/day names (jan-dec, sun-sat).
- Test: `bash tests/cron-explain.test.sh`
