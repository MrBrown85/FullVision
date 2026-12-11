# A Create On Its Way When The Page Closed

A record made online, the page closed before the server's answer came back, and the record removed after the reload: the server kept it, with nothing waiting, nothing failed and the sync dot idle, and it came back at the next load. Found Dec 10, 2026 by the independent review of "Saved Again Before Its Create Lands"; fixed Dec 11. Not released yet.

**What was wrong.** A create that was tried is not cancelled when its record is removed; the removal is queued after it (`docs/status/list-saves-handed-over.md`). "Tried" was read from the entry's count of attempts, which only a failed attempt raised. A create sent for the first time when the page closed had no attempts. Its only mark was the one that says the owner of the outbox has started it, and the next owner clears those marks so every entry is free to go again. So nothing said it had been sent, and removing its record cancelled it.

**The rule.** When a new owner of the outbox clears a mark an owner before it left, the entry counts one attempt (`shared/offline-queue.js`, `_clearSentMarks`). It may have landed. Removing its record then queues the removal after the create, as for any tried create. Units, rubrics, learning-map rows, students and assessments.

**What else an attempt changes.** The entry's next wait after a failure is one step longer. A category list that was on its way when the page closed has the server's list read before it is sent again, as after any failed attempt. A Mark Up save that was on its way stays apart from the next one, as after any failed attempt.

**The sync dot's sentence for a refused write.** A write refused because another already waits under its id showed the storage-full sentence. It now reads "A recent change was not saved, so make it again" (`shared/data-utilities.js`, `_saveProblemText`). No caller reaches that refusal today; it is the outbox's own guard.

**Tests.** `tests/queued-create-then-edit.test.js`: five for a create on its way when the page closed, one per kind; 95 seeded runs of one edit per page (the review's, with a page closed mid-send added), ten of which fail with this rule taken out and six with the tried-create rule taken out; the refused write's sentence.
