# Recently Deleted Assessments, and Score History That Outlives a Delete: Plan

**Approved by Colin on Dec 10 2026; his six answers are at the end and stand. Brought up to date on Dec 16 2026** against `origin/main` at `d6444109d` and the live functions in `migrations/baseline/30-functions.sql`. Nothing is built. The independent design review of Dec 16 (Colin's Dec 15 rule for data-layer changes) found the design sound and asked for the fixes now in this text.

**In one line:** a deleted assessment is hidden, not destroyed. It waits in a Recently Deleted list for 30 days and comes back whole with Restore, Undo or Ctrl/Cmd+Z; after 30 days the nightly cleanup deletes it for good. The history of a cleared score, and of a piece deleted for good, is kept 2 years.

**What the Dec 16 update changed:** history outlives a purged piece (answer 5; section 5); a delete and a restore settle by the newer change (section 4); what the saved class copies do (section 4); three server writes that would damage a hidden piece (section 2); how a delete meets Take Back (section 6); the device no longer keeps a second copy of a deleted piece when signed in; one branch, six small migrations, no build switch (sections 8 and 9).

## What Colin Asked For

Dec 10 2026: "Deleted scores should keep their history. teachers need to be able to control-z to undo if they delete columns by accident." Then, to a 30-day Recently Deleted for assessments: "Yes, draft it".

## 1. What Happens Today

- **Gradebook.** Delete Assessment asks, hides the column and holds the real delete 10 seconds behind an Undo toast (`teacher/page-gradebook.js`, `_deleteAssessWithUndo`, `_commitDeleteAssess`, 3604 to 3670). Ctrl/Cmd+Z takes that Undo while it waits (3991). The delete becomes final when the toast ends, when another toast replaces it (`showUndoToast`, `teacher/ui.js` 2501), on `pagehide`, and at Sign Out (`shared/supabase.js` 479).
- **Assignments page.** It asks, then deletes at once, with no Undo (`teacher/assign-past.js`, `_confirmDeleteAssess`, 718). The phone has no Delete Assessment.
- **What a delete sends.** `delete_assessment(p_id)`, and one `delete_observation` for each observation linked to the piece (`deleteAssessmentObservations`, `shared/data-observations.js` 338). Scores, statuses, ticks, prints and DIBELS are dropped from this device's copy and **nothing is sent for them** (`_cleanOrphanedScores`, `shared/data-assessments.js` 620; pinned by `tests/pin-gradebook-writes.test.js`). The Dec 10 plan said statuses were sent as clears; that is not so now. The Assignments page also drops the piece's unsent quiz saves, pictures waiting to upload and Confirm's local record (`forgetQuiz`, `shared/data-quizzes.js` 911); in Demo Mode the quiz and its tries too.
- **The server.** `delete_assessment` locks the piece, then the class (`fv_private.delete_lock_first`, 2026121101), and runs `delete from assessment`. By foreign key go score, tag_score, rubric_score, rubric_check_score, dibels_score, assessment_tag, rubric_print, term_rating_assessment, quiz and its children, quiz_write_later, quiz_written_mark (2026121603), teams, recordings and takes, writing drafts. By trigger go `grade_return`, student work and its files (queued on `submission_file_removal`), Mark Up, revisions, reflections and handouts. A bulletin or an observation keeps its row with the link set to null.
- **History.** `score_audit` (written by the database since 2026121004, applied Dec 10) holds only `score_id`, `on delete cascade`: clear a score or delete a piece and its history goes. `mark_audit` (2026121005, applied Dec 11 as 20261211095342; `docs/status/mark-audit.md` still says not applied) has no foreign keys: it already keeps a cleared level's history and a purged piece's, logs each mark a purge removes, and goes with its student, its class or at 2 years. No screen shows either.
- **A deleted class** already works this way: `deleted_at`, then `fv_retention_cleanup` after 30 days.

## 2. The Direction, Tested Against the Code

**An assessment gets `deleted_at`, as a class has.** Delete sets it. Every row attached stays where it is, hidden. Restore clears it. `fv_retention_cleanup` deletes pieces 30 days after, and today's cascades and triggers then remove everything, files included. Copying a piece to a trash table was weighed and dropped: about twenty tables, files and return state would be copied out and written back, and each write-back would fire the audit, return and sync triggers.

**What the code makes the build do:**

1. **Every read must filter.** Most read functions are `SECURITY DEFINER`, so row security hides nothing. `student_submit._listed` (the check that hides Drafts) covers most student routes, directly or through `_work_window` and `_quiz_window`. The rest are listed in section 3. **The proof is a database test, not a list.** It takes the functions from the catalog (every one `authenticated` or `fv_student_submit` may run that returns something), and calls them on a class whose hidden piece has marks, a DIBELS score, a team, an unfinished take, a quiz, a bulletin, a linked observation and a report comment that mentions it. It fails if the piece's id or that observation's is in any answer, and if a function is neither called nor exempt by name. Exempt: the functions this plan adds, and `get_class_dashboard`, `get_report` and `get_term_rating`, which the app no longer calls.
2. **Ownership checks do not change.** `fv_owns_assessment` and the cell checks still say yes for a hidden piece, so a mark saved from a tab that still shows the column lands, hidden, and comes back with a restore. Refusing it would make a dead letter and a red dot (`docs/migrations.md`, item 9).
3. **Three writes would damage a hidden piece without naming it as their target, and must leave it whole.** All were missed on Dec 10.
   - `clear_row_scores(student, class)` deletes the student's marks on every piece of the class, hidden ones included. Its Undo puts back only what the screen had. It must take only pieces not deleted.
   - `fv_private.term_rating_lists` replaces a report comment's mentions with the list the app sends. The app's list lacks a hidden piece, so saving the comment would drop the mention for good. It must keep the mentions of hidden pieces, and of observations linked to them.
   - Editing a bulletin that was loaded before its piece was deleted. The piece is no longer among the choices, so the box reads None and the save sends `assessment_id: null` (`teacher/page-bulletins.js` 247 and 412, `shared/data-bulletin-files.js` 48). The app stops sending it for a piece the class does not hold. The server guards too, for the app already open: `fv_private.bulletin_patched` keeps a link to a hidden piece when a patch sends null, unless the same patch makes the bulletin an announcement, which links no assessment.
4. **`delete_category` and `save_categories` refuse while any piece uses the category**, hidden ones included. They must count pieces not deleted only.
5. **The app already open in browsers** still sends `delete_observation` for linked observations. A piece deleted from it comes back without them. Nothing else is lost; its statuses come back.

## 3. Where a Deleted Assessment Disappears

The server leaves it out of every answer. The app takes it out of the loaded class the moment it is deleted, as now.

- **The class bundle** (`get_class_bundle`, `get_gradebook`, `get_observations`): the set of pieces at the top filters, so scores, levels, ticks, prints, quiz counts and tags go with it, and so do linked observations and their count. The bundle gains `recently_deleted`, how many pieces the list holds.
- **Other teacher reads that filter:** `get_learning_map`, `get_student_profile`, `list_course_student_profiles` (its recent observations), `get_assessment_detail`, `get_withdrawn_student_records`, `get_submission_writing`, `fv_status_counts`, `course_draft_count`, `_push_class_to_grade`, and the `list_` functions for course submissions (both), feedback, recordings, grade returns and resources, assessment copies and markup, DIBELS (`list_course_dibels`), team requests (`list_team_requests`), and quizzes (`list_quiz`, `list_quiz_tries`, `list_quiz_pictures`, `list_quiz_written`). A read given a hidden piece's id answers as for a piece that does not exist.
- **Student routes:** `_listed` gains `and p_assessment.deleted_at is null`. Eight routes reach a piece without it and each gets the same check: `quiz_fix`, `reply`, `revision_start`, `revision_finish`, `revision_unsend`, `seen`, `teacher_original_link`, `rec_take_list`. The helpers that also read a piece (`_grading_started`, `_group_members`, `_rec_returned`, `_returned_grade`, `_row_owner`, `_team_teacher_group`) **stay as they are**: routes reach them only for a piece already checked, and `_grading_started` feeds `_team_graded`, which stops `change_groups` from moving a graded student. Saying no there for a hidden piece would open that guard. A student sending to a piece deleted mid-send is refused as for a piece that does not exist. The open page changes on its next read.
- **Copies:** `duplicate_course` skips a hidden piece, `duplicate_assessment` refuses one (P0002). A linked copy in another class stays, as today; a restored piece is still in its copy group.
- **Reports already issued** keep their printed copy, as today. **Bulletins** show no link while the piece is hidden, to the teacher (`fv_private.bulletin_json`) or the student; the purge sets the link to null.
- **Gradebook, Assignments, calendar, Bulk Edit, Dashboard, exports and backups** draw from the loaded class, which no longer holds it.

**Grade math:** `shared/calc.js` is not edited. It computes from the loaded class, so every number for work not deleted is as before. A delete takes the piece's marks out of every grade, as today; a restore puts them back, so it moves grades: **CLAUDE.md rule 2, Colin's review.** A unit test holds that every student's `studentGradeSummary` after delete and restore equals the one before.

## 4. What Changes in the Data Layer, and How It Settles

### The server calls

- **`delete_assessment(p_id, p_idempotency_key default null, p_made_ms_ago default null)`** sets `deleted_at` instead of deleting. The old one-argument function is dropped in the same transaction (as 2026121501 did), so the app already open keeps working: no age means now. It answers `{deleted: true}`, or `{deleted: false}` when a newer restore stands and nothing changed (the app already open ignores the answer). A piece already in the list does not restart its 30 days. A piece that no longer exists answers P0002, which the outbox counts as done (`_isGoneOnDelete`).
- **`restore_assessment(p_id, p_idempotency_key, p_made_ms_ago)`** clears `deleted_at`. It answers `{restored: true}`, also when the piece was never hidden; `{restored: false, gone: true}` when it was purged; `{restored: false}` when a newer delete stands. None is an error.
- **`delete_assessment_forever(p_id, p_deleted_at, p_idempotency_key)`** deletes now, only if the piece is in the list **and** its `deleted_at` is the one the list showed. Otherwise it changes nothing and answers `{deleted: false}`: a piece restored, or restored and deleted again on another device, is never destroyed by an old press. Rule 2: it deletes data.
- **`list_deleted_assessments(p_course_id)`**: id, title, `deleted_at`, the date it goes for good.

All four run as the teacher. The three writes take the piece's row and then the class's lock (`delete_lock_first`). All are granted to `authenticated` and the service role, never to `fv_student_submit` or anon.

### Two devices: the newer change wins

Same rule as the rest of the server move (`shared/change-age.js`, `fv_private.change_time`, 2026121601). The piece gets a second column, `deleted_changed_at`: when the last delete or restore was made. A delete or restore older than it changes nothing and says so. The class's version then does not move, and the server would go on answering "not modified" to a screen that shows the wrong thing; so on that answer the app forgets the class's version (`_classVersion`) and reads the class again in full. A repeat (a delete of a piece already deleted) moves this time forward but not `deleted_at`.

`deleted_at` is always the server's clock at arrival, never the change time. A delete made offline six weeks ago must get its full 30 days, not be purged the night it lands.

| What happens                                                          | Result                                                                                     |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Laptop deletes offline at 9, PC restores at 10, laptop connects at 11 | Stays restored. The laptop reads the class again and shows it.                             |
| PC restores at 9 (offline), laptop deletes at 10, PC connects at 11   | Stays deleted.                                                                             |
| A mark, edit, Return or student's work lands on a hidden piece        | Kept, hidden, there after a restore. An edit never brings a piece back; only Restore does. |
| Restore arrives after the purge or Delete Forever                     | Gone. The list drops the row.                                                              |
| Delete Forever arrives after a restore                                | Nothing. The piece stays.                                                                  |

**One slot for the pair.** `ChangeAge` keeps its floor for a slow send by function name and key (#2774). Delete and Restore are two names, so a Restore a second after a slow Delete could be placed before it and dropped: the teacher presses Undo and the column stays gone. The two must share one slot per piece. Take Back needs the same for its four Return calls; one small map from function name to slot name in `shared/change-age.js` serves both. `delete_assessment` and `restore_assessment` join `FV_AGED_RPCS`, and `restore_assessment` joins `BORN_AGED`.

### The outbox

`restore_assessment` and `delete_assessment_forever` join `BARRIER_ENDPOINTS` and `_assessmentOf` (`shared/offline-queue.js` 243, 252), `_P_ID_KINDS` and `_baselineRowOf` (`shared/data.js` 2265, 1834). All three share the key `id:<p_id>`, so delete, restore, delete go in the order made, and behind every earlier write to the piece. `delete_assessment` and the two new calls also join the list of calls that carry an idempotency key (line 123). None is in `_ECHO_SAFE_RPCS`, so the class is read again once they land.

**A piece made offline and deleted before it was sent** is now sent: create, its marks, then delete, and it waits in the list like any other. (Today the create is cancelled, and the marks waiting behind it are dropped.) So Undo is one restore behind them, with nothing to rebuild. The one exception: a class that itself has no server id yet sends nothing for its pieces, so there a deleted piece can be undone until the page is left and is in no list; its question says only that.

### The saved class copies (IndexedDB)

The server is the record and a copy is only a copy (`docs/decisions/2026-12-14-class-copies-in-indexeddb.md`). The danger is a deleted piece coming back, or a restored one staying away, from an old copy.

- **Online:** a delete and a restore each move the class's version (`course_sync_cursor_assessment_gradebook`), so no older copy can be answered "not modified". The class downloads.
- **This device, before the delete has landed:** a reload can open a copy, or download an answer, that still holds the piece; offline that lasts the whole session. So both ways in (`_bundleToCache`, `_loadSavedCopy`) leave out any piece whose last waiting call in the outbox is a delete, from the class and from the baseline alike. No download is committed to the cache while a write waits (`commitClassCopy`), and a trimmed load records no version either (`_recordClassSaved`), so a trimmed class is never taken for the server's, in the cache or in memory: if the delete then changes nothing, the next read brings the piece back. A reload with a restore still waiting shows the piece once the restore lands.
- **A load already under way** when the teacher deletes or undoes: both change the class through `_saveCourseField`, so the load skips those fields and runs again (`_refreshMustSkip`).
- **Undo puts back the class and the baseline together.** If only the class got the piece, the next save would see a new piece and send `create_assessment` for it.
- **No second copy on the device.** Signed in, the Dec 10 plan's `gb-deleted-<class>` store is dropped: it would put students' marks back into localStorage, which is full on real devices, and would restore old marks over newer ones. The page holds the deleted piece in memory for Undo and Ctrl/Cmd+Z, offline too. The list is the server's and needs a connection.

### What could be lost

Linked observations when the delete comes from the app already open in a browser (section 2). What was cascaded away while the piece was hidden: deleting a rubric, category, module, competency or student does to a hidden piece what it does to any piece (below). Nothing else. Nothing is deleted before 30 days except by Delete Forever.

### What a restore brings back

The piece as the database holds it now. A restore repairs nothing.

- **Marks, statuses, comments, Mark Up, work, files, quiz and tries, teams, reflections:** as they were. An Excused piece is Excused again, with the returned grade the student could see.
- **A returned grade** shows to the student again with its old dates, so nothing looks new. A draft stays a draft. If the class was switched to As Soon As I Save meanwhile, its drafts were returned by that switch, as every draft was.
- **Rubric deleted meanwhile:** no rubric, no rubric levels. **Category deleted:** no category. **Competency deleted:** its levels gone. Grades can differ from before. **Module deleted:** no module.
- **A student withdrawn** keeps their marks, hidden with them; **one deleted for good** took them along; a new student has none.
- **A No School day marked meanwhile** did not move its dates.
- **The class deleted:** its list is out of sight with it, and each piece's 30 days still count from its own delete.

### The purge

In `fv_retention_cleanup`, one transaction, in this order:

1. Lock every piece over 30 days, in id order (`for update skip locked`; one that is busy waits for tomorrow).
2. Lock their classes, in id order (`_grade_return_lock`).
3. Check again that each is still hidden and over 30 days, then delete its linked observations (today's delete removes them) and the piece.

All the pieces come before any class because every save locks its piece and then the class (`fv_private.mark_lock_first`). Taking one piece and its class, then asking for the next piece, would hold a class while waiting on a piece, the reverse, and could deadlock with a save. `delete_lock_first` is no use here: it locks only a signed-in teacher's own piece, and the nightly job has no one signed in, so it would lock nothing. The purge has its own exception block: if it fails, the rest of the cleanup still runs and the answer says so. The answer gains `assessments_purged`. It deletes data: rule 2.

## 5. History

Colin's answers 4 and 5: score history is kept 2 years after a clear, and 2 years for a piece deleted for good. It goes sooner only with its class or a permanently deleted student. `mark_audit` already does exactly this; `score_audit` is brought to the same rules.

| What is deleted                                    | `score_audit` today | After migration 1                                                    |
| -------------------------------------------------- | ------------------- | -------------------------------------------------------------------- |
| One score cleared (Clear, Clear Row, Clear Column) | Goes with the row   | Kept 2 years, with a row for the clear (old value to nothing)        |
| A piece in Recently Deleted                        | (not possible)      | Untouched: no score row is deleted                                   |
| A piece purged or Deleted Forever                  | Goes                | Kept 2 years. Each score it held is recorded as removed at the purge |
| A student deleted for good, a class purged         | Goes                | Goes                                                                 |

**The change:** `score_audit` gains `enrollment_id`, `assessment_id` and `course_id`, filled for the rows there now from their score. The foreign key to `score` is dropped and `score_id` stays as a plain, nullable column. **There is no foreign key to the assessment or the enrollment**: the first would lose the history at the purge, the second would lock the student inside a save that holds the class's lock (why `mark_audit` has none). A statement trigger on `enrollment` deletes a student's rows, and so a class's (as `mark_audit_gone`), with an index on `enrollment_id`. `fv_private.score_audit_row` also fires on delete, and writes nothing when the student or class is what is going. The read rule becomes `fv_owns_enrollment(enrollment_id)`. The 2-year purge is already there. `term_rating_audit` does not change: it goes with its report comment, which no piece deletes.

**The privacy page** (`privacy.html`, "How long it is kept"), with the release:

- "Change history is kept for at most 2 years, and is deleted sooner with its class." becomes "Change history is kept for at most 2 years, also for a score or an assessment that was deleted. It is deleted sooner with its class, or when its student is permanently deleted."
- New: "**Deleting an assessment** hides it right away. Its teacher can restore it, with its scores and the work students sent, for 30 days. Then it is permanently deleted. The teacher can also delete it permanently sooner."

Teachers are emailed before that release (answer 3; `DECISIONS.md`, "Student page build rulings (2026-11-10, late night)", 20).

## 6. Recently Deleted and Take Back

Take Back (`docs/plans/take-back-return-plan.md`, branch `claude/bundle-take-back`) is built beside this and ships in the same pull request. A delete and a restore never touch `grade_return`, so the two stay apart:

- **A taken-back piece, deleted and restored,** is still taken back: the student sees nothing of it, it counts as To Return, and its next Return shows the Before. Section 4's "shows to the student again" holds only for a grade that is returned when the piece comes back.
- **Deleted with a Take Back waiting.** In its 6-second Undo, the delete's toast closes that toast, so the Take Back is sent first. In the outbox, the delete waits for it (a barrier). From another device later, `take_back_return` must land on a hidden piece, not refuse it: refused, it would be a red dot, and a restore would show the student a grade the teacher took back. The same holds for the three Return calls. A student sees the result only after a restore.
- **Undo of a delete** undoes the delete only, never the Take Back before it.
- **The Take Back record** (`grade_return_take_back`) already outlives a piece deleted for good, for 2 years, as answer 5 asks (its migration 2026121701).
- **Five functions both change:** `student_submit.revision_start`, `student_submit.reply`, `list_course_grade_returns`, `course_draft_count`, `fv_retention_cleanup`. Take Back's migrations (2026121701 and 2026121702) are applied first. This plan's versions start from the text on `claude/bundle-take-back`, and their guards expect it.

## 7. What the Teacher Sees

**Delete, on the Gradebook and the Assignments page.** Both call one `deleteAssessment(cid, aid)`. The delete is sent at once.

- **It asks first** (answer 2). Title: **Delete “Lab 3”?** Message: "It moves to Recently Deleted with its scores and the work students sent. You can restore it there for 30 days." With a linked copy, the existing sentence follows ("It is also in Science 9; that copy stays."). Buttons: **Cancel**, **Delete**.
- **The toast:** "Deleted “Lab 3”" with **Undo**, 10 seconds. When it goes, the piece is still in the list.
- **Ctrl/Cmd+Z** restores the piece while the delete is the page's newest step, after the toast too, until the teacher leaves the page. On the Gradebook it joins the 50-step stack (`_undoStack`); the Assignments page gets one for deletes. In a text field Ctrl/Cmd+Z stays the field's own.
- **Nothing makes a delete final but 30 days or Delete Forever.** The Gradebook's hold and its `pagehide` commit go. `dismissUndoToast()` at Sign Out **stays**: the block Return, and Take Back, send when their toast closes (the Dec 10 plan removed it).

**Recently Deleted** (answer 1): an item in the Assignments page's ⋯ menu, there when the class has something deleted (the bundle's `recently_deleted` count, kept in the class's record, plus this page's own deletes; a record without a count shows the item). Desktop only. It opens a dialog, newest first. Each row: the name, "Deleted Dec 10", "27 days left", **Restore** (the one strong button) and a quiet **Delete Forever** (answer 6), which asks: **Delete “Lab 3” Forever?** "Its scores, comments and the work students sent can't come back." Buttons **Cancel**, **Delete Forever**. Waiting deletes go first, then the list is read. Restore from the list sends the call, then reads the class. Offline the dialog says "Recently Deleted needs a connection."

**An artboard comes before this screen is built** (`docs/design.md`): the dialog and its menu item at 1366, 1536 at 125% and 1728, and in the wide font. The question, toast and Ctrl/Cmd+Z need none.

**Demo Mode** has no server, so a delete moves the piece with everything under it (scores, levels, ticks, statuses, linked observations, quiz and tries) into `gb-deleted-<class id>`; Restore puts it back; 30 days drops it when the class loads. The key is listed in `shared/storage-kinds.js` as a value that is only here. Nothing signed in reads or writes it.

**Student work, files and photos** (answer 3) stay in Storage for the 30 days, seen by no one, and come back with a restore. The purge deletes the rows and queues the files (`submission_gone`, `submission_file_removal`), as a delete does today. A new file in `docs/decisions/` supersedes ruling 5 of "Student page build rulings (2026-11-10, late night)" on this point ("with it" becomes "30 days after it"). "Photos stay with the class" does not change.

## 8. Migrations

Numbers 2026121710 to 2026121719 are this plan's. Each follows `docs/migrations.md`: fingerprints from live, guards first, rehearsed on PostgreSQL 17, a tested undo, a concurrency test, an independent review. Applied one at a time, in this order, after Take Back's. As built there are seven (the reads split in two so each file can be sent whole; the largest is 44 KB); the record is `migrations/local-test/sections/2026-12-17-recently-deleted.md`.

1. **`2026121710_score_history_stands_alone`** (section 5). **Writes to existing rows:** fills three new columns on every `score_audit` row (about 3,500); no value changes and no row is deleted. Needs none of the others.
2. **`2026121711_assessment_deleted_at`.** `deleted_at` and `deleted_changed_at` (null on every row; no rewrite), a partial index, `_listed` and the eight student routes.
3. **`2026121712_hidden_from_class_load`.** `get_class_bundle` (with the class's `recently_deleted` count) and `get_gradebook`.
4. **`2026121713_hidden_from_class_reads`.** The observation, learning map, student profile, assessment detail and withdrawn-student reads.
5. **`2026121714_hidden_from_lists`.** The `list_` functions, `get_submission_writing`, the counts, `_push_class_to_grade`, `list_no_school_days` (found by the catalog test) and `bulletin_json`.
6. **`2026121715_writes_leave_hidden_whole`.** `clear_row_scores`, `term_rating_lists`, `bulletin_patched`, `delete_category`, `save_categories` and `duplicate_assessment` (`duplicate_course` copies no assessments and is unchanged).
7. **`2026121716_assessment_recently_deleted`.** The switch: `delete_assessment` hides; the three new functions; the purge. **Deletes data and moves grades (rule 2).** Concurrency: delete, restore, Delete Forever and the purge (with several due pieces in several classes) against `upsert_score`, `clear_row_scores`, `return_grades`, `take_back_return` and a student's send.

Nothing can be hidden until 7, so 2 to 6 change nothing anyone sees. They are separate because `docs/migrations.md` asks for files small enough to send whole: together these functions are about 150 KB.

**Undoing 7 once pieces are hidden:** putting the old `delete_assessment` back is the fast stop, and hidden pieces stay hidden and restorable. Dropping the columns would show or lose them, so the full undo refuses while any piece is hidden.

**Order with the release:** the migrations are applied, then the pull request merges, then the release goes out. The release must not go before 2026121716 is live: the app sends `p_idempotency_key` to `delete_assessment`, which only 16 gives it. The app already open works throughout (its deletes become restorable), so no build switch is needed. Rolling the app back after that is safe for the same reason.

## 9. The Build: One Branch

`claude/bundle-recently-deleted`, into the one bundled pull request. The slices are only the order of work. Days are counted as in the Dec 10 plan.

| #   | Slice                                                                                                                                                              | Proved by                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Days |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| 1   | Migration 1                                                                                                                                                        | `tests/db/grade-audit.sql`: a cleared score, row and column, and a purged piece, keep their history; a deleted student and class take it; another teacher cannot read it                                                                                                                                                                                                                                                                                                                                                                                     | 1.5  |
| 2   | Migrations 2 to 5                                                                                                                                                  | New `tests/db/deleted-assessment-hidden.sql` (every read and route, section 2); `tests/db/student-routes.mjs` journey; `clear_row_scores` and a saved report comment and an edited bulletin leave a hidden piece whole; `delete_category` with one                                                                                                                                                                                                                                                                                                           | 3.5  |
| 3   | Migration 6                                                                                                                                                        | Every line of section 4's table; a six-week-old delete keeps 30 days; one key twice is one restore; Delete Forever with an old `deleted_at` does nothing; the purge removes rows, queues files and keeps history; a taken-back piece restored is still taken back; the concurrency test                                                                                                                                                                                                                                                                      | 2.5  |
| 4   | The data layer and Demo Mode: `deleteAssessment` and restore, the outbox, the shared slot, the copies, no more observation deletes or dropped quiz saves on delete | Unit: delete then restore gives back the same marks, statuses, observations and grades, and sends no create; a slow delete then Undo ends restored; a delete that changes nothing brings the piece back on screen; offline delete, reload: the piece stays away, from a saved copy and from a download; a piece made offline; Demo Mode at 30 days (`TZ=UTC`)                                                                                                                                                                                                | 2.5  |
| 5   | The screens, after the artboard                                                                                                                                    | New `e2e/recently-deleted.spec.js` (Demo Mode): delete in the Gradebook, reload, restore from the list; delete on Assignments, Ctrl/Cmd+Z; a second toast leaves it restorable; Delete Forever asks. The specs that pin today's delete are ported (`pin-delete-assessment-then-grade`, `pin-assignments-list-actions`, `pin-gradebook-edits-reload`, `guard-keeps-mark`, and `tests/pin-gradebook-writes.test.js`). WebKit: the piece leaves the student page and returns. Wide font. The nightly live spec gains delete and restore (written, not run here) | 3    |
| 6   | Words: the privacy page, the help article, the decision file, `docs/status/recently-deleted.md`, the stale line in `docs/status/mark-audit.md`, `schema.sql`       | `tests/docs-sync.test.js`, the help build                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 0.5  |

**Total: about 13.5 builder days** (12 before: the newer-wins rule, the three writes found in section 2, the saved copies and Take Back). Slices 1 and 4 do not wait on 2 and 3.

**Files Take Back also edits:** `shared/change-age.js`, `shared/offline-queue.js`, the Assignments ⋯ menu and the Gradebook column menu. Take Back merges into the bundle first; this branch takes its slot map rather than making a second.

## 10. Risks

- **A read missed:** a deleted piece shows, or a student sees it. Held by the test in slice 2.
- **A write missed:** some other whole-class write changes a hidden piece. Every function that updates or deletes marks, pieces, observations, mentions or a bulletin's link was listed from the live functions on Dec 16; the three in section 2 are the only ones that reach a hidden piece without naming it, apart from the cascades in section 4. The reviewer repeats that search.
- **Delete then Undo within seconds** makes the column leave and come back on another open device. Accepted.
- **Storage** holds a deleted piece's files 30 days longer. Small.
- **The nightly job stops:** pieces stay hidden longer, as a deleted class would. Its answer reports `assessments_purged`.

## 11. Out of Scope

Recently Deleted for rubrics, categories, competencies, observations, bulletins, students (Withdrawn) or classes (the operator restores one). A screen that shows history. Deleting an assessment on the phone. Undo for Delete Forever.

## What Colin Decides

Nothing new. The mock-up (section 7) is shown to him before slice 5, and the email to teachers goes out before the release.

## Colin's Answers (2026-12-10)

Colin, Dec 10: "go with your recommendations for all six questions". The recommendations put to him were this plan's, except number 5, where he was offered and took the other way.

1. Recently Deleted lives in the Assignments page's ⋯ menu.
2. Delete still asks first.
3. Photos and files students sent are kept the 30 days and come back with a restore. The privacy page changes, and teachers are emailed first.
4. A cleared score keeps its history for 2 years, in a table of its own that teachers never see (A2).
5. **The history of a piece deleted for good is kept for 2 years (B2), not removed with the piece (B1).** His words earlier the same day: "Deleted scores should keep their history." The privacy page already says change history is kept for 2 years, or until its class is deleted; that stays true. History still goes with a deleted class, a permanently deleted student, and at 2 years.
6. The list has a Delete Forever button, which asks first.

Answer 5 is built into section 5 and migration 1 (Dec 16 2026); the rest of the plan follows the other five as answered.
