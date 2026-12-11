# The Outbox Moves to IndexedDB (2026-12-10)

Colin, Dec 10, after two tests showed a mark being lost on `main` and a choice between a small fix and the standard one: "don't bother with the stop-gap fix. just build the IndexedDB".

1. **The outbox of unsent saves is kept in IndexedDB**, one record for each save, changed only inside transactions. Today it is one block of text in localStorage that every tab reads, changes and writes back whole (`shared/offline-queue.js`).
2. **Why.** Two faults, each held by a test in `tests/outbox-no-lost-writes.test.js`:
   - Two tabs: a mark queued in one tab while another takes a sent save out of the queue is erased, because the second write replaces the whole block.
   - Storage full: localStorage is about 5 MB and the saved class copies share it. A mark the browser has no room for is refused: not queued and not sent. One was refused on live on Dec 8 (`Write refused: upsert_rubric_score (storage_full)`).
3. **A mark is still on the device the moment it is made.** IndexedDB finishes a save a few milliseconds late, so a new save is also written to localStorage at once, under its own key, and that note is erased when IndexedDB has it. A tab closed in between loses nothing.
4. **The rulings of 2026-11-13 stand.** A refused score is still not sent again later (`DECISIONS.md`, "A refused score is not resent; refusals are counted first"). This removes the cause of the storage refusal; it does not bring back the resend. A version on each score, checked by the server, is still the lasting fix for an older score landing over a newer one, and is still measured first.
5. **This is the "later" of the class loading plan's D5** (`docs/class-loading-plan.md`: IndexedDB "when localStorage use passes 50% or quota warnings appear"), for the outbox only. It replaces the line in `docs/write-path-plan.md`, "Out of scope", that leaves the outbox in localStorage.
6. **Not chosen:** keeping the outbox in localStorage with one key for each save, and removing saved class copies to make room. Smaller, but hand-built where the browser has a database for this; the photo queue, students' Send Work and recordings already use IndexedDB.

What it does not change: what is sent, in what order, and to which server function; the sync dot; the 500-save limit; the saved class copies, which stay in localStorage; Demo Mode. The plan is `docs/plans/outbox-indexeddb-plan.md`.
