# The Outbox Moves to IndexedDB (2026-12-10)

Colin, Dec 10: "don't bother with the stop-gap fix. just build the IndexedDB".

1. **The outbox of unsent saves is kept in IndexedDB**, one record per save, changed only inside transactions, instead of one localStorage block every tab rewrites.
2. **Why.** Two tabs could erase a queued mark, and full storage (about 5 MB, shared with class copies) refused one; one was refused on live on Dec 8.
3. **A mark is still on the device the moment it is made.** Each new save is also written to localStorage at once, under its own key, until IndexedDB has it.
4. **The rulings of 2026-11-13 stand.** No resend of a refused score; a server-checked version on each score is still the lasting fix.
5. **This is the "later" of the class loading plan's D5**, for the outbox only.
6. **Not chosen:** one localStorage key per save.

Unchanged: what is sent and in what order, the sync dot, the 500-save limit, class copies in localStorage.
