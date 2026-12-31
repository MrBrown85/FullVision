# Work Left, One Page an Area

Each page says what is not built, owed or waiting on Colin in one area. A design that is still to be built from is in `docs/plans/`. A leftover of a line or two goes in `docs/ROADMAP.md`. When the last of a page is built and released, the page is deleted (`docs/decisions/topics/how-we-build.md`).

- **Look for the area's page first.** A new feature's leftovers go in the page for its area. Add a page only when none fits.
- **Name:** a few words in lowercase with hyphens (`student-page.md`).
- **First line:** `# The Area's Name`, in Title Case. `tests/docs-sync.test.js` checks both.
- **A change** updates its page in the same pull request.

## Where a Doc Went

Code comments and older decisions name docs that are gone. Find one with `git log --diff-filter=D -- <its old path>`; all of them are under the tag `before-lean`.
