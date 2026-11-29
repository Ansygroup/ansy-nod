---
name: pomodoro
description: Plan a focus session with pomodoro work/break cycles. Use when the owner wants to focus, asks for a pomodoro, or wants a work/break schedule for the next hours.
---
# Pomodoro
- Run `node scripts/pomodoro.mjs --work 25 --break 5 --cycles 4` to print the session plan with clock times; `--start HH:MM` pins the first block, `--json` for machine use.
- Fully offline, no dependencies; suggest 25/5 for deep work or 50/10 for long sessions.
- When the owner writes in Arabic, present the plan in Arabic (تركيز / راحة).
- Combine with quick-note to capture what each focus block was for.
