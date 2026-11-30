---
name: expenses
description: expenses skill.
---
# Expenses
- `node scripts/expenses.mjs add 250 food lunch` logs an expense (default currency EGP, `--currency` to change), `list [N]` shows recent, `total [--month YYYY-MM]` sums by category; `--json` for machine use.
- Data lives in ~/.nod-expenses.jsonl (append-only JSONL), fully offline.
- Answer in Arabic when the owner writes in Arabic; categories stay in the owner's words.
- Combine with currency-convert when the owner spends in a foreign currency.
