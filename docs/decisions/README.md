# Decisions, one file each

Settled product decisions made from 2026-12-01 on. Each is its own file in this folder, so two pull requests never add to the same lines and never conflict over the decision log. Decisions made before then are in [`../DECISIONS.md`](../DECISIONS.md), which is no longer added to.

## Adding one

- **Name:** `YYYY-MM-DD-short-name.md`, the day it was decided and a few words in lowercase with hyphens, for example `2026-12-01-bulletin-notes-two-rows.md`.
- **First line:** `# The decision's title (YYYY-MM-DD)`, in Title Case, as the entries in `DECISIONS.md` are.
- **Then:** who decided and their words, what was decided as numbered points, and what it does not change. The same shape as the entries in `DECISIONS.md`.
- **Nothing else to edit.** There is no index; the folder is the list, and the file names sort by date.

## Changing one

Never rewrite a settled decision. A new file supersedes it and names the one it replaces, by file name here or by heading in `DECISIONS.md`. Add one line at the top of the old file, "Superseded by `…`", when it is in this folder.

## Citing one

By file name (`docs/decisions/2026-12-01-bulletin-notes-two-rows.md`) or, for the older ones, by heading (`DECISIONS.md`, "Undo keeps its second send").

`tests/docs-sync.test.js` holds the names, the first line and the links here, and that `DECISIONS.md` gains no entry dated after 2026-11-30.
