# Decisions, one file each

Settled product decisions made from 2026-12-01 on, one file each, so two pull requests never edit the same lines. Older decisions are in [`../DECISIONS.md`](../DECISIONS.md), which is no longer added to. A topic with a page in `topics/` has what holds now on that page, and its older files are gone (`2026-12-30-decisions-by-topic.md`). So far: [quizzes](topics/quizzes.md).

## Adding one

- **Name:** `YYYY-MM-DD-short-name.md`, the day it was decided and a few lowercase words with hyphens, for example `2026-12-01-bulletin-notes-two-rows.md`.
- **First line:** `# The decision's title (YYYY-MM-DD)`, in Title Case.
- **Then:** what was decided, as numbered points if there are several, and why in a sentence or two. Quote Colin only where his exact words are the authority. No deliberation, build notes, test lists or status; status lives in `docs/status/`.
- **Nothing else to edit.** The folder is the list. If the topic has a page, edit that instead (below).

## Changing one

Never rewrite a settled decision. A new file supersedes it and names the one it replaces, by file name here or by heading in `DECISIONS.md`. Add "Superseded by `…`" at the top of the old file when it is in this folder.

**A topic with a page:** edit the page in the same pull request, with no new file. Mark the point if it waits on Colin or was the build's call, and say in the pull request what changed and whose word it is.

## Citing one

By topic page and section (`docs/decisions/topics/quizzes.md`, "Corrections"), by file name (`docs/decisions/2026-12-01-bulletin-notes-two-rows.md`) or, for the older ones, by heading (`DECISIONS.md`, "Undo keeps its second send"). `tests/docs-sync.test.js` checks the names, first lines and links, and that `DECISIONS.md` gains no entry dated after 2026-11-30.
