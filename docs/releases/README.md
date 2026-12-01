# Releases, one file per release

Each release into `production` is its own file. The newest file is the last release; anything merged to `main` after the commit it shipped is not released. `docs/STATUS.md` held these as one line until 2026-11-30; they are moved here unchanged, one release a file.

- **Name:** `YYYY-MM-DD-N.md`: the day the release merged and its pull request's number (`2026-11-30-2067.md`).
- **First line:** `# Release #N (YYYY-MM-DD)`.
- **Then:** the pull request's title, the time it merged (UTC), the branch it shipped from (`release/<sha>`), and what it carried: everything on `main` up to which pull request, and the changes a teacher would notice. Anything that happened to the `production` branch with it (recreated, rolled back) goes here too.
- **When:** after the release merges, the next pull request to `main` adds the file (CLAUDE.md rule 8).

`tests/docs-sync.test.js` holds the names and the first line.
