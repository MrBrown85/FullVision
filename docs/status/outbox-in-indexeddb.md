# The Outbox in IndexedDB

Unsent saves kept in IndexedDB, one record each, so two tabs cannot erase each other's and a full localStorage cannot refuse a mark (`docs/decisions/2026-12-10-outbox-in-indexeddb.md`, plan `docs/plans/outbox-indexeddb-plan.md`).

Slice 1 built: the storage seam, no change in behaviour. `shared/outbox-store.js` (`window.OutboxStore`) keeps today's two localStorage values behind `load`, `apply` (compare-and-set writes), `onChange` and `clear`; `shared/offline-queue.js` works through a copy in memory and hands the store small writes; `v2Queue.ready()` resolves at once; `shared/data-rubrics.js` and `shared/data-student-cards.js` read the outbox through `v2Queue.queued()`. The two tests in `tests/outbox-no-lost-writes.test.js` still fail as expected. Slice 2 (IndexedDB itself) is next; it changes how a mark is saved and needs Colin's review.
