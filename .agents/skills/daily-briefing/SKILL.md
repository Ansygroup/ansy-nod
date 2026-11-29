---
name: daily-briefing
description: Give the owner a morning briefing with the date, weather and open tasks. Use for "good morning", a daily summary, or before planning the day.
---
# Daily briefing
- Run `node scripts/daily-briefing.mjs --city "Cairo"` for the current briefing; add `--tasks <file>` for open tasks and `--notes <file>` to include the 3 latest quick-note entries (use the quick-note file), `--json` for machine use.
- Weather comes from the free wttr.in service and needs no key; set NOD_CITY for the default city.
- Answer in Arabic when the owner writes in Arabic.
- Offline check: tests/daily-briefing.test.sh uses a fixture response.
