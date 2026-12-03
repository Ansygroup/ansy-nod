---
id: json-fix
type: skill
aliases: [json repair]
---
# JSON fix

Repair malformed JSON from model output instead of retrying, fully offline. Idea adapted from josdejong/jsonrepair (ISC).

- Command: `json-fix.mjs --file FILE [--json|--compact]` or pipe via stdin.
- Extracts JSON from prose or code fences, closes truncated strings and brackets, strips trailing commas.
- Test: `bash tests/json-fix.test.sh`
