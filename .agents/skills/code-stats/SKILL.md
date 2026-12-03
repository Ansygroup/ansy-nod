---
id: code-stats
type: skill
aliases: [إحصائيات الكود, tokei]
---
# Code stats

Count lines of code by language in a directory, fully offline. Idea adapted from XAMPPRocky/tokei (MIT/Apache-2.0, 15k stars).

- Command: `node scripts/code-stats.mjs [DIR] [--json]`
- Skips node_modules, .git, dist, build, coverage; reports files, lines, comments, blanks per language.
- Test: `bash tests/code-stats.test.sh`
