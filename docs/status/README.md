# What is built, one file per feature

Each file says what one feature is, where it stands on `main`, whether it is released and what is not built yet. It is the list `docs/STATUS.md` held until 2026-11-30, one line per file, moved unchanged.

- **Name:** a few words in lowercase with hyphens, for the feature (`write-your-work.md`).
- **First line:** `# The Feature's Name`, in Title Case.
- **Then:** where it stands, with its plan and decision cited, as the moved files do.
- **A change** updates its feature's file in the same pull request. **A new feature** adds a file. There is no index to edit; the folder is the list.
- **A release** is recorded in `docs/releases/`, not here; a file here says "Released in #N" when it matters which release carried it.

`tests/docs-sync.test.js` holds the names and the first line.
