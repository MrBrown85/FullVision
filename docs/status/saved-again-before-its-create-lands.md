# Saved Again Before Its Create Lands

A record made offline and edited again before its create reached the server lost the edit, with nothing on the sync dot: offline, add a unit; reload; rename it; reconnect, and the server kept the first name. Found Dec 10, 2026 by an independent review; fixed on `main`, not released.

**What was wrong.** The second save was queued under the create's own outbox entry id. The outbox sent the first of the two entries and dropped both. Units, the category list, rubrics (with their criteria and checkboxes) and learning-map rows (folder, subject, section, competency) all did it; within one page load their saves wait for one another, so it took a reload or a tab opened later. A new rubric was worse: the edit cancelled the queued create, and the writes waiting on the rubric went with it.

**The rule.** While a record's create waits in the outbox, its entry is never written to again. A later save is its own entry with its own idempotency key; it names the record by its local id, waits on that id and is re-keyed when the create lands (`shared/data-map-helpers.js`, `_createQueued`). A create is cancelled only when its record is removed. The outbox itself now keeps one entry for an id: the same write asked again joins it, another is refused where the sync dot shows it (`shared/offline-queue.js`, `enqueue`; `docs/plans/outbox-indexeddb-plan.md`, "What slice 1 found").

**Fixed with it.** A student's name changed before the enrol landed was never sent (the edit needs the person's id, which only the enrol returns); it now waits behind the enrol. A unit removed before its create was sent was created anyway; the create is now cancelled. A category list saved from Class Settings while a row's create waited takes the id the create was given.

**Tests.** `tests/queued-create-then-edit.test.js` (one per kind of record, with a reload, a later tab, a lost answer and a page closed mid-send), `tests/outbox-queue-order.test.js` (one entry for an id), `e2e/offline-unit-rename-after-reload.spec.js` (a real offline reload).

**Not fixed.** An outbox an older build left with two entries under one id still sends them as one. The second loss found with this one, a list's saves waiting in memory for one another, has its own file: `docs/status/list-saves-handed-over.md`.
