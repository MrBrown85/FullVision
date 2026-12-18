# A Page's Generated Entry Has No Line Limit (2026-12-15)

Claude's call, not Colin's. Narrows `DECISIONS.md`, "Size limits for new code": generated import lists aren't hand-written code.

1. **A page's entry module, as `scripts/modules/entry.mjs` writes it, is not held to the 400-line file limit.**
2. **Only a file that is nothing but that list counts:** one other line and the limit applies.
3. **Nothing else changes:** every other file and function keeps its limit.
