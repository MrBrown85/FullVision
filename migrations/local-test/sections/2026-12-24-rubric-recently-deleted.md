# A deleted rubric waits 30 days (2026122401, 2026-12-24)

`../2026122401_rubric_recently_deleted.sql`, rehearsed by `rubric_recently_deleted.py` on PostgreSQL 17 on this computer, collated as live. It rebuilds live's structure from the repo (`scripts/db-rebuild.mjs`, whose function fingerprints CI prints from live), fills a class through the app's own functions, and runs the file on copies. No row came from live, and nothing here can reach it.

40 of 40 checks pass, three times over:

- **Today's app.** The same calls it sends for Delete Rubric, on a copy with the file and one without: every other table, the class it reads, its own reads of the rubric tables and the history of marks are the same after. Late saves on the deleted rubric are refused with the same words.
- **The fault.** Delete the assessment, delete the rubric, restore the assessment: without the file no mark is left, with it all 27 levels, their comments and ticks are back, and Returned and draft grades are as they were.
- **For good.** The nightly purge keeps a rubric past 30 days while an assessment in Recently Deleted is on it. After Delete Forever on that assessment, the next purge takes it and nothing else.
- **Who may.** A visitor can run none of it; another teacher reaches nothing; a teacher can't hide or show a rubric by writing the table.
- **At once.** 360 deletes, restores and saves, eight at a time: no deadlock, no mark lost, no assessment in the class left on a deleted rubric.
- **The way back.** The stop and the undo leave the structure, grants, functions and rows as they were. The undo refuses while a rubric is hidden.

What the run found, fixed before it was finished: taking the class's lock before the rubric's deadlocked with a new assessment being put on it, and two deletes of one rubric at once could each lock a different set of assessments. The file now takes one lock per rubric first, then the assessments, the rubric and the class.

Not proven here: live's fingerprints on the day (the file checks them itself and stops), PostgREST's reload of the new arguments, and the time the nightly purge takes at live's size.
