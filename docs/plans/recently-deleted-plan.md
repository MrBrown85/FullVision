# Recently Deleted Assessments

Approved by Colin Dec 10 2026. A deleted assessment is hidden, not destroyed: it waits 30 days in Recently Deleted (the Assignments page's ⋯ menu) and comes back whole with Restore, Undo or Ctrl/Cmd+Z; then the nightly cleanup deletes it. A cleared score's history, and a purged piece's, is kept 2 years. Built and released in #2784 (migrations `2026121710` to `2026121716`). Decision: `docs/decisions/2026-12-17-recently-deleted.md`. Status: `docs/status/recently-deleted.md`.

## Still to build

- **A piece made offline in a class that itself has no server id yet**, then deleted, is cancelled: it can be undone until the page is left and is in no list. (A piece made offline in a class with a server id is sent, then deleted, and waits in the list.)
- **The help article.**
- **The nightly live spec** gains delete and restore.

## Out of scope

Recently Deleted for rubrics, categories, competencies, observations, bulletins, students or classes. A screen that shows history. Deleting an assessment on the phone. Undo for Delete Forever.

## Risks still worth a check

- A new read or route that forgets `deleted_at`, so a deleted piece shows, or a student sees it. `tests/db/deleted-assessment-hidden.mjs` checks every teacher function; a new one must be added there.
- A new whole-class write that changes a hidden piece without naming it.
