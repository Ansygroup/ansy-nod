---
name: summarize-url
description: Summarize a web page or article link into key sentences. Use when the owner shares a link and asks what it says, or wants a TLDR.
---
# Summarize URL
- Run `node scripts/summarize-url.mjs "https://..." [--sentences N]`; `--json` for machine use.
- Extractive summary (key sentences from the page, no AI); for a deeper rewrite, summarize the output in your own words after.
- Answer in Arabic when the owner writes in Arabic; pair with the translate skill for English articles.
