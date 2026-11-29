---
id: slides-deck
type: skill
aliases: [عرض تقديمي]
---
# slides-deck

Build a static HTML slideshow from a markdown deck (slides split by `---`). Idea adapted from Slidev (MIT, https://github.com/slidevjs/slidev, 49k+ stars); the renderer is a small dependency-free implementation.

## Usage
- `node scripts/slides-build.mjs --file deck.md --out deck.html [--rtl] [--title "عنوان"]`
- Markdown subset: # / ## / ### headings, - bullets, **bold**. Keyboard arrows navigate; respects prefers-reduced-motion. Use --rtl for Arabic decks.
