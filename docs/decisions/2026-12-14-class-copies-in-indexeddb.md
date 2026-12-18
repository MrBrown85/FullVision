# The Saved Class Copies Move to IndexedDB (2026-12-14)

Colin, Dec 14, after full storage turned his dot red: "I don't care about the stopgap", "ok, make the move".

1. **The saved copy of each class is kept in IndexedDB**, not localStorage (about 5 MB for the whole site).
2. **Why.** His copies outgrew Safari's 5 MB. Nothing was lost, but every failed write turned the dot red.
3. **The server is the record. A copy is only a copy.** One that cannot be kept never turns the dot red; the dot is red only for a change on this device alone that cannot be kept.
4. **FullVision hears about a limit before a teacher does.** A device past half its room reports it to Sentry once a day, sizes only.
5. **This is the rest of D5** of the class loading plan; the outbox was the first half.
6. **Not chosen:** pruning copies and correcting the dot alone; every teacher's classes grow.

Unchanged: what is saved to the server, grade math, Demo Mode (stays in localStorage), the 14 days a copy is kept.
