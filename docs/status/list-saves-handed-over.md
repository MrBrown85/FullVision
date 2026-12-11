# List Saves Handed Over

A second edit to a list, made while the first save still waited, was held in memory and lost when the page closed: offline, add a unit, type its name, close the tab, and the server kept "Module 1" with nothing on the sync dot. Found Dec 10, 2026 while fixing "Saved Again Before Its Create Lands"; fixed on `main`, not released.

**What was wrong.** Units, the category list, rubrics and the learning map are each saved as a list. A save waited in memory for the one before it to land, so only the first was in the outbox. It took no reload and no local id: two renames of a unit the server already had, made offline, lost the second the same way.

**The rule.** Every write of a save is in the outbox before the call that made the save returns (`shared/data-list-saves.js`, `_runListSave`). The outbox already sends the writes to one record in order, and a row whose create still waits is named by its local id, so nothing has to wait in memory. The baseline (what the server holds, as far as this page knows) moves when the save is handed over, so the next save sends only what changed since. If a save fails, the baseline goes back to what the earliest save that failed was made over, so the next save sends again what did not land, as before. After a new rubric lands, the copy read back from the server becomes the baseline and this page's copy only when no other save of the list came after it or is still on its way; that copy would be behind it. With no outbox (unit tests that do not load it) a save still waits for the one before it.

**Fixed with it.** A rubric the server already has, linked to a competency whose create still waited, never got the link: the baseline said the server had it. The baseline now leaves out a link the save could not send, so the rubric is sent again when the competency lands. A rubric or learning-map row that is still in its list is never deleted, whatever id an old baseline knows it by.

**What changes for a teacher.** Nothing on screen. More writes wait in the outbox while offline (one per edit, where edits after the first used to wait in memory), toward the same cap of 500.

**Tests.** `tests/queued-create-then-edit.test.js`: nine that save twice with nothing awaited in between, read the outbox as storage holds it when the second call has returned, close the page and read the server, for all four kinds; five for a save the server refuses; two for back-to-back saves online; one for the rubric link.

**Not fixed.** A new rubric linked to a competency made in the same offline spell loses the link: the rubric's create lands first, and the page takes the server's copy of the rubric, which has no link, over its own. It failed before this change too; one test is marked `it.fails` for it. A category list that waited more than ten seconds behind one the server refused is not sent (the existing rule: a list is sent only over the list it was made for); the sync dot shows it.
