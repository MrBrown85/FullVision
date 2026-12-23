# Recently Deleted

A deleted assessment waits 30 days in Recently Deleted and can be restored (`docs/decisions/2026-12-17-recently-deleted.md`). Released in #2784 with migrations `2026121710` to `2026121716` applied.

Not built:

- A piece made offline in a class that has no server id yet, then deleted, is still cancelled: it can be undone until the page is left and is in no list.
- The help article.
- The nightly live spec's delete and restore.

When adding code: a new read or route must leave out `deleted_at` rows and be listed in `tests/db/deleted-assessment-hidden.mjs`; a new whole-class write must not change a hidden piece.
