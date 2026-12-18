# A Page's Generated Entry Has No Line Limit (2026-12-15)

Claude's call, not Colin's. Narrows `DECISIONS.md`, "Size limits for new code": generated import lists aren't hand-written code.

1. **A page's entry module, as `scripts/modules/entry.mjs` writes it, is not held to the 400-line file limit.** It is one import line per file, and a baseline would conflict in every pull request that adds a file.
2. **Only a file that is nothing but that list counts:** the generator's mark on line two, and only blank lines, comments, plain relative imports and the entry's last statement. One line of anything else and the limit applies.
3. **Nothing else changes:** every other file keeps its 400-line limit and every function its 50.
