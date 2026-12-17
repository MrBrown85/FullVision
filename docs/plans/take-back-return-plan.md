# Take Back a Returned Grade: design

Status: a design, revised 2026-12-16 after an independent review ("fix first") and Colin's answers (section 2). Nothing here is built. It changes no code and no SQL.

Colin, Dec 16 2026, chose "Unreturn any time": a Take Back on returned work, after which the student stops seeing it. This reverses DECISIONS, "Student page build rulings (2026-11-10)" 1 ("a return cannot be undone"); the builder records it as a new file in `docs/decisions/`. Under the Dec 15 rule (a data-layer change gets a written design, then an independent review, before a builder starts) this is that design. Code is cited on `origin/main` at `7c44317bc`. Nothing was read from the live database.

## 1. How Return works today

- **One row per student per piece** in `grade_return` (`migrations/2026110902_grade_return.sql`): `is_draft`, `returned_at` (null: never returned), `returned_copy` (what the student has while a draft sits on it; the check constraint allows it only then), `previous_copy` (the Before of an Updated grade), `updated_at`, `seen_at`, `working_copy`, and since 2026111150 `held_note`, `held_note_at`. The teacher's grade stays in the four score tables; their triggers keep the row.
- **What the student sees** (`student_submit._returned_grade`): nothing while `returned_at` is null; `returned_copy` while a draft sits on a returned grade; otherwise the live grade (`_grade_copy`). Missing hides it; Excused shows the returned grade (2026121609).
- **Every path that returns a grade** goes through `_grade_return_one` or sets `returned_at` itself: `return_grades`; `return_work` (calls `return_grades(..., null)`, 2026111120 ~1024); `return_for_revision` (calls `return_work(..., null)`, ~1158); a save in a class that does not hold grades (`_grade_return_apply`, 2026110902 652–662); a class leaving When I Return Them (`_grade_return_release`, ~958); the nightly repair (2026110905, which settles by the save rule); a restore (`restore_grade_returns`, ~1300). The triggers `markup_given_on_insert` / `markup_given_on_return` then give the marks and writing comments and settle a finished revision.
- **On the device** (`shared/data-server-rows.js`, `returnGrades`, `_sendReturns`; rule in `shared/grade-state.js`, `afterReturn`): the row changes at once; one call per student goes through the outbox under the cell's key (`shared/offline-queue.js` ~226), and `_returnOf` (~326) holds it behind earlier writes to the piece. A refused call is put back from `_returnedHere` (one record per cell, ~543) by `_unreturn`, and the class is read again.
- **What a student reads of a returned piece:** the grade (above); the quiz result (`quiz_result`, from the same copy); recording comments (`_rec_returned`, already asks for `returned_at`); Mark Up (`student_submit.markup`) and writing comments (the writing route), which show `given` with no return check; and `student_submit.feedback` (latest in `migrations/2026111701_assessment_drafts.sql` 368–460), which sends the given-marks count, the latest non-cancelled revision with its `first_grade`, and the reflection with the teacher's answers, none of it checking `returned_at`. `student_submit.reflect` refuses `not_returned`.
- **Counts:** a draft is To Return. The app icon count is To Grade only (2026113002); students get no push.
- **Audit:** `score_audit` and `mark_audit` record grade changes. Nothing records a Return.

## 2. Colin's answers (decided, Dec 16 2026)

1. No Take Back in a class on As Soon As I Save.
2. One student: one press and Undo. A group or a whole piece asks first.
3. An open revision is cancelled by the Take Back; pages already sent stay handed in.
4. On the next Return the piece shows as changed: the taken-back grade is the Before, the new one the After.
5. A whole piece at once: yes, behind a question naming the count.
6. The phone: one student at a time.
7. A finished revision's first grade is hidden after a Take Back too.
8. A report already Sent to Phones is closed by the Take Back; the teacher sends it again.
9. Excused and Missing pieces can be taken back, like any piece.
10. A late-arriving older switch to As Soon As I Save must not return a newer Take Back.

**Answer 8 has nothing to act on today.** `phone_report` and `phone_report_student` and `student_submit.report` were dropped on Nov 24 (`migrations/2026112414_remove_slips_phone_reports.sql`, applied). No report copy is held for a student, so none needs closing. If phone reports come back, their design closes a student's copy on a Take Back; this plan builds nothing for it.

## 3. What Take Back does

The students named stop seeing the piece: no grade, feedback, marks, comments, quiz marking, revision, or reflection. The teacher's grade stays and shows as a draft (To Return). The next Return gives the grade as it then stands, shown as Updated with the taken-back grade as its Before. Nothing is deleted.

It is offered on any piece with a returned row (`returned_at` set), Missing and Excused included, in a class that holds grades (Student Page on, When I Return Them). The server refuses it in any other class (`not_holding`). DIBELS pieces have no Draft or Returned and get no Take Back.

### Where it appears, and its words

Take Back is rare, so it sits behind the ⋯ or ▾ each screen already has (`docs/design.md`, "One strong control per decision").

| Screen              | Where                                                                       | Label                               |
| ------------------- | --------------------------------------------------------------------------- | ----------------------------------- |
| Grader (desktop)    | Return & Next ▾, when the student or group on screen is Returned            | Take Back                           |
| Assignments card    | the card's ⋯ menu, when anyone on the piece is Returned                     | Take Back Returned Work…            |
| Gradebook, Scores   | the cell menu (Shift+F10) on a returned cell; the column menu for the piece | Take Back; Take Back Returned Work… |
| Student card        | where its Return is, once the piece is Returned                             | Take Back                           |
| Phone, grade screen | the student's ⋯ menu, once Returned (one student only)                      | Take Back                           |

One student on screen: one press, then the app's Undo toast for 6 seconds ("Taking back from Jordan"); the call is sent when the toast closes, as the block Return does (`teacher/assign-block-return.js`). Undo sends nothing. A group, or a whole piece, asks first: "Take Back 14 Grades?", a line naming who, "They won't see these grades or feedback until you return them again.", Cancel and Take Back 14. A group names everyone graded together (`_graderReturnIds`); a member graded separately is taken back only on their own.

### What the student sees after

- **The piece is back to "not returned yet":** the line it showed before its first Return. Under Missing it still says Missing; under Excused it says Excused with no grade. The student is not told it was taken back.
- **They had opened it:** `seen_at` stays. On the next Return the piece is New and Updated; the teacher's Opened mark clears until they open it again.
- **They had reflected:** the reflection row stays, hidden with the piece (`feedback`, below), and shows again on the next Return. A new reflection is refused (`not_returned`, already the rule).
- **A revision was open:** cancelled in the same call, as `cancel_revision` cancels (state `cancelled`, nothing deleted). Its pages already sent stay handed in; the teacher grades them as ever.
- **A revision was finished:** the request stays done, and the whole revision (What to Fix, the student's note, the first grade) is not sent while the piece is taken back. It shows again on the next Return.
- **The page is open on their phone:** it changes on the page's next read, as a Return does.

### What happens to each part

| Kept in                                                   | After Take Back                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the four score tables (the grade)                         | unchanged                                                                                                                                                                                                                                                                                                                                                         |
| `grade_return.returned_at`, `returned_copy`, `updated_at` | null                                                                                                                                                                                                                                                                                                                                                              |
| `grade_return.previous_copy`                              | the copy the student had: `returned_copy` when a draft sat on the grade, else the live `_grade_copy`. It is the next Return's Before. The student is never sent it while `returned_at` is null (`_returned_grade` already reads it only when returned). The old Before goes to the history.                                                                       |
| `grade_return.is_draft`                                   | true when the teacher has a grade                                                                                                                                                                                                                                                                                                                                 |
| `grade_return.return_changed_at` (new)                    | the Take Back's change time (section 6)                                                                                                                                                                                                                                                                                                                           |
| `grade_return.taken_back_at` (new)                        | the Take Back's change time: the row is taken back, grade or no grade, until a Return reaches it. Only a Return path clears it.                                                                                                                                                                                                                                   |
| `seen_at`, `working_copy`                                 | unchanged                                                                                                                                                                                                                                                                                                                                                         |
| `held_note`, `held_note_at`                               | unchanged. A held note counts only while `held_note_at = returned_at`, so it stops counting, and a taken-back piece's note does not print (a note prints only once its grade is returned). The next Return gives a new `returned_at`, so the note then prints as it stands.                                                                                       |
| `markup.given`, `writing_comments.given`                  | unchanged; not sent while the viewing student's own row is taken back (`taken_back_at` set). A row never returned is not hidden: `return_work` gives marks to students with no grade (`_markup_give`, 2026111120 1029–1037) and they see them today. Group-mates' marks follow the viewing student's own row. The next Return gives the marks as they then stand. |
| `feedback_reflection`                                     | unchanged; not sent while the piece is taken back                                                                                                                                                                                                                                                                                                                 |
| `revision_request`                                        | an open one cancelled; a done one unchanged                                                                                                                                                                                                                                                                                                                       |

No row is deleted. Clearing the returned columns changes how a grade is returned, so the build needs Colin's review (CLAUDE.md rule 2; DECISIONS, "Still needs Colin").

### Until the next Return

**A taken-back row stays taken back until a Return reaches it,** whatever the teacher saves in between:

- The save rule (`_grade_return_apply`, 2026110902 ~600–635) gains a first case for a row with `taken_back_at` set: `is_draft` becomes whether there is a grade now, and nothing else changes. So take back, clear, grade again keeps `previous_copy` (the Before) and `taken_back_at`; today's branch at ~621 would have dropped the Before.
- A taken-back row counts as To Return whether or not it holds a grade, so a Return button always reaches it. That covers a grade cleared and then taken back, or taken back and then cleared, on work with Mark Up: without it Return Work would return nobody and the student would never see the marks again.
- Every Return path takes a listed taken-back row as it takes a draft: `return_grades` and the class release select `g.is_draft or g.taken_back_at is not null`; `return_work` gives marks and settles revisions for it after. `_grade_return_one` clears `taken_back_at` and stamps the change time. With a grade, it keeps `previous_copy` as the Before and sets `updated_at`, so the student sees Updated with Before and After; if the grade equals the taken-back one, `previous_copy` and `updated_at` are cleared and the piece is plain New. With no grade, it is the existing "cleared grade, returned" case (evening ruling 10): no result, `previous_copy` cleared, the marks given. A Return for Revision on it then makes a request that `revision_start` accepts.
- The app sees it. `list_course_grade_returns` sends `taken_back_at` and keeps rows that have it; `_serverGradeRows` (`shared/data-server-rows.js`) and `_FIELDS` (`shared/grade-state.js` 208) carry it; `GradeState` follows the same rule, through the shared cases.

## 4. Grade math

None in `shared/calc.js`; no formula changes. The teacher's numbers use all work and do not move. The returned-only numbers (the student page, Progress Reports, the Term Questionnaire's facts, MyEdBC Input, Preview as Student) leave out any piece that is not returned (`GradeState.studentCopy`, `returnedScores`), so a taken-back piece leaves them as a draft does. That moves what a student or family sees, which is why every Take Back has Undo and one that reaches past the student on screen asks first.

## 5. The history

A new table, `grade_return_take_back`, one row per student taken back: student, piece, class, when (server time), who, the age sent, and what the student had (`returned_at`, the copy they saw, the old `previous_copy`, `updated_at`, `seen_at`). The copy is `returned_copy` when the row was a draft, else the live `_grade_copy` (`returned_copy` is null then). It is an audit record; the next Return's Before lives on the row. Written only by `take_back_return`; the owning teacher may read their own (`fv_owns_enrollment`); no one writes it. It follows `mark_audit` (2026121005): its rows go with a student or a class deleted for good (a trigger on `enrollment`) and after 2 years (`fv_retention_cleanup`); a piece deleted for good keeps its history (Colin's answer 5 in `recently-deleted-plan.md`). The app shows none of it yet.

## 6. Offline and two devices

The newer change wins (Colin, Dec 16; `migrations/2026121601_newer_change_wins.sql`, `shared/change-age.js`).

- **Every Return path and Take Back carry one change time.** `take_back_return`, `return_grades`, `return_work` and `return_for_revision` take `p_made_ms_ago` (the time is `fv_private.change_time`, 2026121601). `return_for_revision` passes its time to `return_work`, which passes it to `return_grades`, which passes it to `_grade_return_one`. The other paths (a save in a class that does not hold grades, the class release, the repair, a restore) use the server's clock, the newest time there is. Every path stamps `return_changed_at` with that time.
- **The row keeps it, apart from `returned_at`.** `returned_at` stays the server's clock at the Return, as today: "opened" is `seen_at >= returned_at` (2026110902 664, `shared/grade-state.js` 298, `teacher/student-page-students.js` 31), so a change time there would break it. A Return or Take Back is skipped for a student when its time is older than `coalesce(return_changed_at, returned_at)` (rows from before the migration have only `returned_at`). Skipped answers as done and is not an error. Laptop offline Returns at 9, the school PC Takes Back at 10, the laptop connects at 11: the student sees nothing. A Return made at 9 that arrives at 12, then a Take Back made at 11 that arrives at 12:05: the Return stamped 9, so the Take Back stands.
- **A skipped student gets nothing else.** `return_grades` answers who it returned; `return_work` gives marks (`_markup_give`) and settles revisions (`_revision_settle`, 2026111120 1015–1037) only for those students, and for students with no draft as today, never for one skipped or taken back. `return_for_revision` makes its request only if its student was returned or had nothing to return; a skipped student gets no request (today it would insert one, ~1160–1170, and the student would see Revise on a taken-back piece). `student_submit.revision_start` refuses a piece taken back (`not_returned`). Not "not returned": a Return for Revision on marks with no grade leaves no returned row, and that revision must still start.
- **One device's slot.** `ChangeAge.send` keeps its floor for a slow send by endpoint and key (`shared/change-age.js` ~63), so a Return a second after a slow Take Back of the same cell could be placed before it and dropped. The four calls share one slot per cell: the slot is `return ` plus the outbox key for any of them.
- **The outbox.** `take_back_return` with one student gets the cell's key (`_entryKey`, ~214) and joins `_returnOf` (~326), so it waits behind that cell's saves and earlier Returns, and later writes wait behind it. `_returnedHere` is one record per cell, so a Take Back would overwrite a pending Return's record: the Take Back keeps its own record (`_takenBackHere`), and each put-back (`_unreturn`, `_untakeBack`) restores only its own, and only while the row is as it left it. A refused Take Back puts the row back to Returned and has the class read again. Failures show only on the sync dot (rule 5).
- **A class switching to As Soon As I Save (answer 10).** `update_course` already keeps a time per setting (`course.setting_changed`, 2026121608) and leaves out a setting whose held change is newer. A Take Back writes its time into `setting_changed` for `student_page_enabled` and `return_grades` when newer: it counts as the teacher confirming the class holds grades. So a switch made at 9 that arrives after a Take Back made at 10 is left out, the class still holds grades, and no draft is left without a Return button. A switch made after the Take Back stands, and returns the drafts (taken-back ones too) after its question names them (evening ruling 8). `update_course` itself does not change.
- **A grade saved after a Take Back** makes no Return: the row stays a draft.
- **Other devices** reload: `take_back_return` touches the class's sync cursor, as `return_grades` does.
- **The nightly repair** sees a taken-back row in a class that holds grades and leaves it. A test holds this.
- **Lock order.** `update_course` locks the course row (`for no key update`, 2026121608 ~221), then its after-triggers (`course_sync_cursor_course_gradebook`, `grade_return_release`) take the class's cursor lock. `take_back_return` writes `course.setting_changed`, so it takes the locks in the same order: the course row first, then `_grade_return_lock_first`. Nothing else this plan adds writes the course row. The concurrency test (`docs/migrations.md` item 8) runs Take Back against `update_course`, Return and score saves.
- **A class backup.** `shared/backup-restore.js` sends no `grade_returns`, so a restore marks every grade Returned (2026110902 item 7). A restore is always a new class with its Student Page off. `taken_back_at` does not survive it, exactly as a draft does not today; this plan changes neither.

## 7. Idempotency

`take_back_return(p_assessment_id uuid, p_enrollment_ids uuid[], p_idempotency_key uuid default null, p_made_ms_ago bigint default null)` answers `{ taken_back, enrollment_ids, taken_back_at, skipped }`. It takes the class lock (`_grade_return_lock_first`), then `fv_idem_check`, and stores its answer with `fv_idem_store` (rule 7). A retry with the same key answers the stored result and writes no second history row. A student whose row is not returned is skipped, so a second Take Back with a new key changes nothing.

## 8. The migration, sketched

One file, guarded by the fingerprint of every function it replaces or calls, rehearsed in `migrations/local-test/sections/` (`docs/migrations.md`):

1. `grade_return.return_changed_at timestamptz` and `taken_back_at timestamptz` (null on every row; no rewrite). In `course.setting_changed` the time is written as UTC text, as 2026121608 writes it.
2. `grade_return_take_back`, its read policy, its trigger on deleted students, and a line in `fv_retention_cleanup`.
3. `public.take_back_return`: owner check, the course row lock then the class lock (section 6), idempotency, refuses `not_holding`; for each student with `returned_at` set and no newer change (`coalesce(return_changed_at, returned_at)`): cancel an open revision, write the history row, set the row as in section 3, stamp `setting_changed`, touch the sync cursor. Authenticated and service role only.
4. The save rule's taken-back case; `return_grades`, the release and `return_work` take taken-back rows; `list_course_grade_returns` sends `taken_back_at` (section 3). `_grade_return_one` gains the change time, stamps `return_changed_at`, clears `taken_back_at`, and has the taken-back case (section 3); the save rule's own return and the release stamp the server clock. `return_grades`, `return_work` and `return_for_revision` gain `p_made_ms_ago`, pass it down, skip an older change, and give a skipped student no marks, settle and request (section 6). `student_submit.revision_start` refuses a taken-back piece. Old signatures dropped in the same transaction, as 2026121501 did.
5. Student reads hide what was given when the viewing student's own row is taken back (`taken_back_at` set), and nothing else: `student_submit.markup` (2026111701 ~792; group-mates' marks included), `student_submit.writing`'s comments (2026112702 873), `student_submit.reply` (2026111150, which sends the teacher's answer and follow-up answer: it answers `not_returned`), and in `student_submit.feedback` the marks count, the reflection with its answers, and the whole revision. `page`, `quiz_result` and the recording comments already hide a piece with `returned_at` null and do not change.

No existing row changes on apply. `schema.sql` changes in the same pull request. No edge function change: `student-submit` passes on what these return.

## 9. Tests that would prove it

- `tests/fixtures/grade-state-cases.json`, run by both `shared/grade-state.js` and the rehearsal: Take Back on Returned, on a draft over a returned grade, on a grade with no row, on a never-returned draft (no change), under Missing and Excused; then a save; then a Return with a changed grade (Updated, Before) and with the same grade (New); clear then Take Back, Take Back then clear, and Take Back, clear, grade again (Before kept), each then Returned with and without Mark Up.
- Unit: `takeBackReturn` changes the row at once, queues one call per student under the cell's key, and puts back only its own record when refused, with a Return pending on the same cell; `ChangeAge` gives the four calls one slot; Demo Mode works with no server; returned-only numbers drop the piece and the teacher's do not move.
- Rehearsal on local Postgres 17: each state; a same-key retry; an older Return after a newer Take Back and the reverse, through each of the three Return functions, and a late Return arriving before a later-made Take Back; a skipped student gets no marks, no settled revision and no new request; `revision_start` and `reply` refused on a taken-back piece; marks given to a student with no grade still shown; Opened still right after a late Return; the class switch made before a Take Back and arriving after it; `not_holding`; marks, writing comments, `feedback`'s count, reflection and revision hidden, then shown on the next Return; an open revision cancelled; Take Back against `update_course` with no deadlock; the repair leaves the row; anon cannot run it; one history row per student, gone with its student and kept when its piece is deleted.
- Browser (Demo Mode): the grader's Take Back, then Preview as Student shows the piece not returned; the Assignments card's question names everyone; Undo sends nothing; the phone's ⋯; the student page in WebKit.

## 10. Slices

| Slice | What                                                                                                                                                                                                                                                   | Days |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| T1    | The migration, its rehearsal section, the shared cases, the decision file, `schema.sql`                                                                                                                                                                | 3.5  |
| T2    | `GradeState.afterTakeBack` and the Return case, `takeBackReturn`, the outbox keys and put-backs, the shared `ChangeAge` slot, `take_back_return` in `FV_AGED_RPCS` and `BORN_AGED` and the three Return calls in `FV_AGED_RPCS`, Demo Mode, unit tests | 1.5  |
| T3    | Desktop: grader ▾, Assignments ⋯, gradebook cell and column menus, student card, browser spec                                                                                                                                                          | 1.5  |
| T4    | Phone ⋯, the student page in WebKit, help article, status file                                                                                                                                                                                         | 1    |

About 7.5 days. T1 and T2 can be one pull request (Colin, Dec 16: fewer pull requests); it is applied only after an independent review, and T2's client is released only after T1 is applied (PostgREST finds a function by its argument names). T3 and T4 follow.
