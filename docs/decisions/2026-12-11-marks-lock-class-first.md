# Every Writer of Marks Takes the Class Lock First (2026-12-11)

Colin, Dec 11 2026, asked whether to build the fix the mark audit's review proposed for the deadlocks between saves and clears (`2026-12-10-mark-audit.md`, "A deadlock on live that this does not cause"): "Yes, build it". Built as `migrations/2026121101_marks_lock_class_first.sql` (not applied until he says so).

1. **One order for every path.** A parent row first (the piece, the student, the competency), then the class (its `course_sync_cursor` row), then the rows under it, as the student-page functions already do. Before, a write locked its first row and only then the class, from the row's trigger, so two writers of the same marks could lock them in opposite orders.
2. **Thirteen functions follow it.** The single saves (`upsert_rubric_score`, `upsert_tag_score`, `set_rubric_check`, `upsert_score`, `set_score_status`) and `clear_score` take the piece and the student (`FOR KEY SHARE`, the lock their foreign key checks take anyway), the competency for a competency level, then the class. `clear_row_scores`, `clear_column_scores`, `move_rubric_scores` and `import_json_restore` take the class before their first score or mark. `delete_assessment` and `delete_tag` lock the row they delete and then the class; `delete_withdrawn_student` takes the class after the student it already locks.
3. **Three small functions take the locks:** `fv_private.mark_lock_first`, `class_lock_first` and `delete_lock_first`. Each locks only the signed-in teacher's own rows (`fv_owns_course`) and nothing for anyone else; only `authenticated` may run them.
4. **A criterion or a checkbox is taken after the class,** by the write's own foreign key check, because `upsert_rubric` removes one after it holds the class.
5. **Nothing else changes.** Same arguments, same answers, same refusals, same rows and history (`migrations/local-test/marks_lock.py`, `same`).

Result on the lock matrix (`marks_lock.py`, `locks`: the 19 writers and parent lockers, each against each in both orders, paused before each of six shared resources, 2,166 runs): 55 and 58 deadlocks as live is on two runs, none with the file on either. A first draft that changed only the three single saves left 45 and added 5 (a save against a rubric move or a restore, which still locked a row before the class), so every writer was brought into the one order.

Known and accepted: a restore that also adds students or pieces writes them before the classes' locks, and its foreign key checks lock the student and the piece after the class; it could still meet a Student Work settings save or a student being deleted on the same rows at the same moment. Not seen in the matrix; a restore is a rare whole-class step and the outbox retries it.

Not changed: what a teacher sees; Demo Mode; the history (`mark_audit`, `score_audit`, `term_rating_audit`) and what it records; the outbox, which already retried a cancelled write.
