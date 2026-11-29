---
name: price-watch
description: Track product prices the user cares about: record each price check, see the trend and lowest seen, and get told when the target price is hit.
---
# price-watch

Track product prices the user cares about: record each price check, see the trend and lowest seen, and get told when the target price is hit.

## Usage
- `node scripts/price-watch.mjs add "اسم المنتج" --target 900 [--url URL]`
- `node scripts/price-watch.mjs check "اسم المنتج" --price 850` — records a price point, reports trend and whether the target was hit.
- `node scripts/price-watch.mjs list | history "اسم" | remove "اسم"`; `--json` on list.
- Fully offline; data lives in $NOD_DATA_ROOT/price-watch.json (or `--file`).
- No scraping: the user (or an agent that checked a store) supplies the price at each check. Arabic output.
