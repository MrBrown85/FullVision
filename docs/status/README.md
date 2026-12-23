# Features With Work Left, One File Each

Each file says what one feature is, what is built and released, and what is not built, owed or waiting on Colin. A feature has one file: when a design is still to be built from, or code cites its plan's rules, that file is its plan in `docs/plans/`, and there is none here. A single leftover goes in `docs/ROADMAP.md`. When the last of it is built and released, the file is deleted (`docs/decisions/2026-12-17-finished-docs-leave-the-repo.md`).

- **Name:** a few words in lowercase with hyphens, for the feature (`word-files.md`).
- **First line:** `# The Feature's Name`, in Title Case.
- **Then:** where it stands, with its decision cited.
- **A change** updates its feature's file in the same pull request. **A new feature** with work left adds a file here.
- **A release** is a merged pull request into `production` on GitHub; a file here says "Released in #N" when it matters which release carried it.

`tests/docs-sync.test.js` checks the names and first lines.
