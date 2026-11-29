---
name: habits
description: Daily habit tracker with check-ins and streaks. Use when the owner wants to build a habit, log a daily activity (reading, exercise, no sugar), or asks about their streak.
---
# Habits
- `node scripts/habits.mjs add "name"` creates a habit, `check "name"` marks today done, `list` shows checkboxes and streaks; `--json` for machine use.
- Data lives in ~/.nod-habits.json (or NOD_HABITS_FILE), fully offline.
- Streaks count consecutive days ending today or yesterday (a streak is not broken until a full day is missed).
- Answer in Arabic when the owner writes in Arabic (عادات / سلسلة الأيام).
