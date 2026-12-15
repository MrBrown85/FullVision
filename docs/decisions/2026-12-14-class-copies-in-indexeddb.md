# The Saved Class Copies Move to IndexedDB (2026-12-14)

Colin, Dec 14, after his sync dot turned red in Safari with no change made ("This device's storage is full, so recent changes may not be saved"), and after hearing what a smaller fix would and would not do: "I don't care about the stopgap", then "ok, make the move".

1. **The saved copy of each class is kept in IndexedDB.** Today it is in localStorage, one block of text for each part of a class, rewritten whole at every change. localStorage holds about 5 MB for the whole site.
2. **Why.** On Dec 14 his classes' copies came to 3.4 million characters, 1.1 million of them one class's scores. Safari refused the rest. Nothing was lost: the outbox was empty and every change was on the server. But the small records written while moving between pages failed too, and any failed write turns the dot red.
3. **The server is the record. A copy is only a copy.** One that cannot be kept never turns the sync dot red. The dot is red for a change that is on this device alone and cannot be kept.
4. **FullVision hears about a limit before a teacher does.** The class loading plan's D5 named the moment to do this (localStorage past 50%, or quota warnings) and nothing watched for it. A device past half of its room now reports it to Sentry, once a day, with sizes only.
5. **This is the rest of D5** (`docs/class-loading-plan.md`). The outbox was the first half (`docs/decisions/2026-12-10-outbox-in-indexeddb.md`), and that decision's "the saved class copies, which stay in localStorage" ends here.
6. **Not chosen:** making room by removing more old copies and correcting the dot alone. Smaller, but every teacher's classes grow.

What it does not change: what is saved to the server or in what order; grade math; Demo Mode, whose data is on the device only and stays in localStorage; view settings; the 14 days a copy is kept; which classes load at sign-in. The plan is `docs/plans/class-copies-indexeddb-plan.md`.
