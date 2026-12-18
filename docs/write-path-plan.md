# Write-Path Rebuild Plan

Replaced the whole-array saves in `shared/data.js` with a durable outbox of single-record operations. Phases 0 to 5 are built and released (#118 to #122 and after). The full plan, with the bugs each phase fixed, is in git history; `docs/ARCHITECTURE.md` describes the write path as it is.

## What it built

1. **Operations, not arrays.** Every change is one RPC on one record, with an idempotency key.
2. **One outbox** (`shared/offline-queue.js`) is the only path to the server for writes: same-record operations run in order, transient failures retry with backoff, permanent ones go to the failed list, "not found" on a delete counts as done.
3. **Saves diff against the server baseline** (`_serverState`), not the saved copy (phase 2).
4. **One writer per record** (phase 3): the class manager and syncs no longer write directly.
5. **Realtime without lost edits** (phase 4): a refresh waits until no writes are pending and the class has had no local edit for 2 s, and skips fields edited mid-fetch.
6. **No over-sends** (phase 5): rubrics, categories and their order are sent only when changed.

Conflict policy across devices: last write wins, per field. The outbox moved to IndexedDB on Dec 13 2026 (`docs/decisions/2026-12-10-outbox-in-indexeddb.md`).

## Phase 6 cleanup: what is left

Items 1 and 2 (drop Undo's second send, make the send private) are closed, not to be built (`DECISIONS.md`, "Undo keeps its second send"). Items 3 to 5 are done.

- **Item 6, the April-era legacy readers. Colin's call, not now.** Old data shapes (assignment statuses, `gb-units-`, learning maps with sections, old student records) can still be on a device, because Demo Mode classes and saved copies with no bundle record are never purged.
- **Item 7, the two-tab case of the mass-loss guard.** A tab that is behind is blocked by the guard when another tab has just filled a column, and its mark is not saved (`tests/score-guard-keeps-mark.test.js`, case b). It is fixed by `docs/plans/two-tabs-design.md`. The storage case is fixed (S19-B3, PR 1250).

`tests/write-path-regressions.test.js` holds the bugs phase 0 reproduced.
