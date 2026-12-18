# The Outbox Moves to IndexedDB (2026-12-10)

Colin, Dec 10: "don't bother with the stop-gap fix. just build the IndexedDB".

1. **The outbox of unsent saves is kept in IndexedDB**, one record per save.
2. **Why.** Two tabs could erase a mark, and full storage refused one.
3. **A mark is still on the device the moment it is made.**
4. **The rulings of 2026-11-13 stand.** No resend of a refused score.
5. **This is the "later" of the class loading plan's D5**, for the outbox.
6. **Not chosen:** one localStorage key per save.
