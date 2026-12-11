# The Outbox in IndexedDB

Unsent saves kept in IndexedDB, one record each, so two tabs cannot erase each other's and a full localStorage cannot refuse a mark (`docs/decisions/2026-12-10-outbox-in-indexeddb.md`, plan `docs/plans/outbox-indexeddb-plan.md`).

Not built. On `main`: the plan, and two tests that show the losses and are marked as known to fail (`tests/outbox-no-lost-writes.test.js`). Slice 1 (the storage seam, no change in behaviour) is next; slice 2 (IndexedDB itself) changes how a mark is saved and needs Colin's review.
