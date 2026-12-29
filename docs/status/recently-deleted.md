# Recently Deleted

A deleted assessment waits 30 days in Recently Deleted and can be restored (`docs/decisions/2026-12-17-recently-deleted.md`). Released in #2784. On the new tables it is `gone_at` on the row, and `door/recentlyDeleted.ts`.

Not built:

- The help article.
- The live check's delete and restore.

When adding code: a new read or route must leave out rows with a `gone_at`, and a new whole-class write must not change a hidden piece. `tests/db/deleted-assessment-hidden.mjs` checks this for the old tables only.
