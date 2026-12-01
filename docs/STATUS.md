# Where things stand

What is built, what is released, and what is not built yet. Open work is in `ROADMAP.md`; decisions and their reasons are in `DECISIONS.md` and `decisions/`. Until 2026-11-26 this list was the "Current state" section of `CLAUDE.md` (older plans still call it that).

Since 2026-12-01 each entry is its own file, so two pull requests never edit the same lines here (`decisions/2026-12-01-conflict-proof-shared-files.md`):

- **What is built:** [`status/`](status/README.md), one file per feature, named for it (`status/write-your-work.md`). A change updates its feature's file in the same pull request; a new feature adds a file.
- **What is released:** [`releases/`](releases/README.md), one file per release, named by its day and pull request (`releases/2026-11-30-2067.md`). The newest file is the last release; anything merged to `main` after the commit it shipped is not released. After a release merges, the next pull request to `main` adds its file.

This file keeps only what is stable. `tests/docs-sync.test.js` fails if a feature or release line is added back here.
