# Every Writer of Marks Takes the Class Lock First (2026-12-11)

Colin, Dec 11: "Yes, build it", then "Apply it". Ends the deadlock in `2026-12-10-mark-audit.md`.

1. **One order for every path.** Parent row (piece, student, competency), then the class, then the rows under it.
2. **Thirteen functions follow it.** Every writer of marks: the single saves, the clears, moves, restore and the deletes.
3. **Three small functions take the locks:** only on the signed-in teacher's own rows.
4. **A criterion or a checkbox is taken after the class,** by its foreign key check.
5. **Nothing else changes.** Same arguments, answers, refusals and history.

Accepted: a restore that adds students or pieces can still rarely deadlock; the outbox retries it.
