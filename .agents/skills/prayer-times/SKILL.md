---
name: prayer-times
description: Today's prayer times for the owner's city, with the Hijri date. Use when the owner asks about prayer times, when the next prayer is, or the Islamic date today.
---
# Prayer times
- Run `node scripts/prayer-times.mjs` for Cairo/Egypt (defaults); `--city NAME --country NAME` for elsewhere, `--method N` to change the calculation method (default 5 = Egyptian General Authority), `--json` for machine use.
- Data comes from the free aladhan.com API (no key) and includes the Hijri date (moon-sighting based, may differ by a day from the tabular hijri-date script).
- Answer in Arabic first when the owner writes in Arabic; the five prayers are الفجر الظهر العصر المغرب العشاء (plus الشروق sunrise).
- Offline check: tests/prayer-times.test.sh uses a fixture response.
