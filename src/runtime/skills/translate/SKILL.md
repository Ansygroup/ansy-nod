---
name: translate
description: translate skill.
---
# Translate
- Run `node scripts/translate.mjs "النص هنا"` (Arabic auto-translates to English, anything else to Arabic); `--to LANG` for other target languages, `--json` for machine use.
- Uses the free MyMemory API (no key, daily quota); mention it's machine translation for anything nuanced.
- Offline check: tests/translate.test.sh uses a fixture response.
