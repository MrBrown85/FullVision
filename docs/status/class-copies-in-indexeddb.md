# The Saved Class Copies in IndexedDB

The copies of a class this device keeps, moving out of localStorage, which holds 5 MB for the whole site (`docs/decisions/2026-12-14-class-copies-in-indexeddb.md`, plan `docs/plans/class-copies-indexeddb-plan.md`).

Slice 1 built, no change in behaviour: every copy is read, written, removed and looked for through `shared/class-copies.js` (`ClassCopies`), which keeps them in localStorage under the same keys as before. `ClassCopies.ready(cid)` resolves at once. `shared/storage-kinds.js` lists every localStorage key as a saved copy, a value that is only here, or a view setting, and says for each copy which load brings it back and what it carries that the server does not have. `tests/storage-kinds.test.js` fails on a key that is not listed, and on any other file that reaches a copy's key.

Not built: slice 2 (IndexedDB, the move, the sync dot, room) and slice 3 (the old names removed). Slice 2 removes values from teachers' devices, so Colin approves it before it merges.
