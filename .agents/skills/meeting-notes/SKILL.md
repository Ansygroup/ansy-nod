---
id: meeting-notes
type: skill
aliases: [ملخص اجتماع, action items]
---
# Meeting notes

Summarize a meeting transcript into decisions, action items, and topics, fully offline. Idea adapted from BasedHardware/omi (MIT, 14k stars).

- Command: `node scripts/meeting-notes.mjs --file TRANSCRIPT [--json]`
- Transcript: one utterance per line, optionally "Name: text".
- Output: Arabic sections for participants, top topics, decisions, follow-up actions.
- Test: `bash tests/meeting-notes.test.sh`
