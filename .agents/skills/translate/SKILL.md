---
name: translate
description: Quick translation, auto-detecting Arabic vs English. Use when the owner pastes text and asks to translate it, or asks what something means in Arabic or English.
---
# Translate
- Run `node scripts/translate.mjs "النص هنا"` (Arabic auto-translates to English, anything else to Arabic); `--to LANG` for other target languages, `--json` for machine use.
- Uses the free MyMemory API (no key, daily quota); mention it's machine translation for anything nuanced.
- Offline check: tests/translate.test.sh uses a fixture response.
