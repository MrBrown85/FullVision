# The Outbox in IndexedDB

Decided 2026-12-10 (`docs/decisions/2026-12-10-outbox-in-indexeddb.md`).

Slice 1 (the storage seam, #2604) and slice 2 (IndexedDB, #2680, released in #2691 on Dec 13 2026) are built. The code is the record of how: `shared/outbox-store.js`, `shared/outbox-idb.js`, `shared/outbox-idb-store.js`, `shared/outbox-notes.js`, `shared/outbox-mirror-idb.js`, `shared/outbox-old.js`. The full plan, with what each slice found and every start-up reader of the outbox, is in git history.

## The shape, in short

- Each tab keeps the queue in memory (the mirror). Every change goes to the store as small compare-and-set writes, so no tab overwrites another blind. Other tabs hear each commit over the BroadcastChannel `fv-outbox-v2`.
- IndexedDB `fv-outbox`: store `q` by `seq` with a unique index on `id`, `dead` by `id`, and `meta`. A new entry is also a note in localStorage (`fv-oq-j:<id>`) until its transaction commits; the next page puts back a note whose entry never committed.
- An entry is sent only once the store says this tab's claim on it was applied.
- The data layer waits for `v2Queue.ready()` wherever it reads the outbox at start-up. An IndexedDB that answers neither the open nor the first read within 4 seconds leaves the page on localStorage.
- A tab on IndexedDB sends under the lock `fv-outbox-v2`; an older tab keeps `fv-sync-queue-v1`. The old localStorage outbox is taken into IndexedDB only when no tab holds the old lock.
- Build switch `outboxIdb`, on. Off moves IndexedDB's entries back to localStorage first.

## Left: slice 3

From 2027-01-12, 30 days after slice 2's release: remove the old localStorage value's import (`shared/outbox-old.js`) and the old names.

## Risks

- A page that cannot read `fv-outbox` shows the server's values. A teacher who sees a mark missing may type it again; a mark now keeps the newer change (`docs/decisions/2026-12-18-newer-mark-wins.md`), so the older one sent later no longer lands over it.
- A release taken back to a build before slice 2 does not read IndexedDB: saves there wait until a build that reads it ships again. They are not lost.
- A start-up reader added later that does not wait for `ready` sees an empty outbox and could reload a class over unsent marks. `e2e/outbox-idb.spec.js`, "a page whose outbox loads late", guards the readers that exist.
