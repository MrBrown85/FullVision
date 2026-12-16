# Take Back a Returned Grade: design

Status: a design for review, written 2026-12-16. Nothing here is built or approved. It changes no code and no SQL.

Colin, Dec 16 2026, chose "Unreturn any time": a Take Back on returned work, after which the student stops seeing it. This reverses DECISIONS, "Student page build rulings (2026-11-10)" 1 ("a return cannot be undone"), which the builder records as a new file in `docs/decisions/`. Under the Dec 15 rule (any data-layer change gets a written design, then an independent review, before a builder starts) this is that design. Code is cited on `origin/main` at `7c44317bc`. Nothing was read from the live database.

## 1. How Return works today

- **One row per student per piece** in `grade_return` (`migrations/2026110902_grade_return.sql`): `is_draft`, `returned_at` (null: never returned), `returned_copy` (what the student has while a draft sits on it), `previous_copy` (the student's Before for an Updated grade), `updated_at`, `seen_at` (when the student opened it), `working_copy`. The teacher's grade stays in `score`, `tag_score`, `rubric_score`, `rubric_check_score`. Triggers on those keep the row; nobody writes it directly.
- **What the student sees** (`student_submit._returned_grade`): nothing while `returned_at` is null; `returned_copy` while a draft sits on a returned grade; otherwise the grade as it stands. Missing hides it; Excused shows the returned grade (2026-12-16).
- **Return** is `return_grades` or `return_work` (the same, plus Mark Up). Both take `p_idempotency_key`, take the class lock, call `_grade_return_one` per student, and touch the class's sync cursor so other devices reload. The triggers `markup_given_on_insert` / `markup_given_on_return` then give the marks and writing comments (`markup.given`, `writing_comments.given`) and close a finished revision request (`_revision_settle`).
- **On the device** (`shared/data-server-rows.js`, `returnGrades` / `_sendReturns`; rule in `shared/grade-state.js`, `afterReturn`): the row changes at once, then one call per student goes through the outbox under the cell's key (`cell:<student>:<assessment>`), so it lands after that cell's score saves. A refused call puts the row back (`_unreturn`) and the class is read again (`_convergeOnServer`). Demo Mode keeps the same rows locally.
- **Where Return is pressed:** the grader's foot (Return & Next ▾: Return, Return for Revision), the grader's To Grade menu (Return N Graded), each Assignments card (Return N Graded) and each rubric block (its own Return with a 6-second Undo, PR 2730), the gradebook's column and header menus, the student card, the phone's Return and Next and its To Return tab. Group work returns every member graded together (`AssignReturns._graderReturnIds`).
- **What hangs off a returned piece:** the quiz result (`quiz_result` reads the same copy, 2026120505); Mark Up and writing comments (`markup.given`, shown by `student_submit.markup` and the writing route); recording comments (`_rec_returned`, which already asks for `returned_at`); Reflect on Feedback (`student_submit.reflect` refuses `not_returned`); revision requests (`revision_request`, with the first grade kept in `first_grade`); the teacher's Opened mark (`seen_at`); the held Note for the Report (`held_note_at` equal to `returned_at`).
- **Counts:** a draft is To Return. The app icon count is To Grade only (`2026113002_app_icon_push.sql`), and students get no push. Nothing notifies a student of a Return; the page shows it on its next read.
- **Audit:** `score_audit` and `mark_audit` record grade changes. Nothing records a Return.

## 2. What Take Back does

A Take Back makes a returned piece, for the students named, exactly as if it had never been returned: the student sees no result, the teacher's grade stays and shows as a draft, and the next Return gives it as it then stands. Nothing the teacher or student wrote is deleted.

It is offered only where there is something to take: a returned grade (`returned_at` set), in a class that holds grades (Student Page on, When I Return Them). Section 9, question 1, covers As Soon As I Save.

### Where it appears, and its words

Take Back is rare, so it sits behind the ⋯ or ▾ each screen already has, never as a new button on a row (`docs/design.md`, "One strong control per decision").

| Screen                   | Where                                                                             | Label                               |
| ------------------------ | --------------------------------------------------------------------------------- | ----------------------------------- |
| Grader (desktop)         | Return & Next ▾, when the student or group on screen is Returned                  | Take Back                           |
| Assignments card         | the card's ⋯ menu, when any student on the piece is Returned                      | Take Back Returned Work…            |
| Assignments rubric block | none: the block's mark already says Returned; the grader is one click away        |                                     |
| Gradebook, Scores        | the cell menu (Shift+F10) on a returned cell; the column menu for the whole piece | Take Back; Take Back Returned Work… |
| Student card             | where its Return is, once the piece is Returned                                   | Take Back                           |
| Phone, grade screen      | the student's ⋯ menu, once Returned                                               | Take Back                           |

One student on screen: one press, then the app's Undo toast for 6 seconds, "Taking back from Jordan", and the call is sent when the toast closes (the block Return's pattern, `teacher/assign-block-return.js`). Undo sends nothing. A Take Back that reaches past the student on screen (a group partner, the whole piece) asks first, as Return does (ruling 1 of 2026-11-10): "Take Back 14 Grades?", a line naming who, "They won't see these grades or feedback until you return them again.", Cancel and Take Back 14. On a group, the names are everyone graded together.

### What the student sees after

- **The piece goes back to "not returned yet":** the same line it showed before its first Return (handed in, or no result). No grade, no Your Feedback, no Whole Rubric, no Mark Up, no writing or recording comments, no quiz marking. The student is not told it was taken back (as a cleared grade, evening ruling 10).
- **They had opened it:** nothing more to do. `seen_at` stays as it was; on the next Return it is older than the new `returned_at`, so the piece shows as New and the teacher's Opened mark clears until they open it again.
- **They had reflected:** the `feedback_reflection` row stays, hidden with the piece, and comes back with the next Return. A new reflection is refused (`not_returned`, already the rule). The teacher still sees the reflection.
- **A revision was open** (Return for Revision, sent or not): question 3.
- **The page is open on their phone:** it changes on the page's next read, as a Return does.
- **Missing and Excused** are statuses, never drafts; Take Back does not touch them.

### The returned copy and the teacher's draft

| Kept in                                                                    | After Take Back                                                                    |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `score`, `tag_score`, `rubric_score`, `rubric_check_score` (the grade)     | unchanged                                                                          |
| `grade_return.returned_at`, `returned_copy`, `previous_copy`, `updated_at` | set to null on the row; the values go into the new Take Back history first (below) |
| `grade_return.is_draft`                                                    | true when the teacher has a grade, so it counts To Return                          |
| `grade_return.seen_at`, `working_copy`                                     | unchanged                                                                          |
| `markup.given`, `writing_comments.given`                                   | unchanged; the student routes stop showing them while the row is not returned      |
| `feedback_reflection`                                                      | unchanged; hidden with the piece                                                   |
| `revision_request`                                                         | question 3                                                                         |

So no row is deleted, and what the student had is kept in the history. Clearing those four columns on the live row is still a change to how a grade is returned, so the pull requests need Colin's review (CLAUDE.md rule 2; DECISIONS, "Still needs Colin": changing how a mark is returned).

## 3. Grade math

None in `shared/calc.js`, and no formula changes. The teacher's numbers come from all work and do not move. The returned-only numbers (the student page, Progress Reports, the Term Questionnaire's facts, Sent to Phones, MyEdBC Input, Preview as Student) already leave out a piece that is not returned (`GradeState.studentCopy`, `returnedScores`). A taken-back piece is not returned, so it leaves them, exactly as a draft does. That moves what a student or family sees. It is the reason a Take Back past the student on screen asks first and every Take Back offers Undo (`docs/design.md`, "Ask first and offer Undo").

## 4. One student, a group, the whole piece

The call takes a list of students, as `return_grades` does. The device sends one call per student, so each goes under its cell's outbox key and lands after that cell's saves, as Return does. A group's Take Back names everyone the group's Return would return (`_graderReturnIds`); a member graded separately is taken back only on their own. The whole piece takes back every Returned student on it, a withdrawn student's row left as it is.

## 5. The history

A new table, `grade_return_take_back`, one row per student taken back: the student, piece and class, when (server time), who, and what the student had (`returned_at`, the copy they saw, `previous_copy`, `updated_at`, `seen_at`). Written only by `take_back_return`; the owning teacher may read their own (`fv_owns_enrollment`); no one writes it. It goes with the student or class, and after 2 years (`fv_retention_cleanup`), as `mark_audit` does. The app shows none of it yet. A Take Back changes no score, so `score_audit` and `mark_audit` get nothing.

## 6. Offline and two devices

- **One device, offline:** the row changes at once and the call waits in the outbox under the cell's key, after the cell's saves and any Return before it. A refused call puts the row back to Returned and has the class read again, as `_unreturn` does for Return. Failures show only on the sync dot (rule 5).
- **Two devices:** the newer change wins, by Colin's rule of Dec 16 (`migrations/2026121601_newer_change_wins.sql`, `shared/change-age.js`). Return and Take Back each send their age (`p_made_ms_ago`). The row gains `return_changed_at`, the time (server clock, less the age) of the last Return or Take Back it took. A Return or Take Back older than that changes nothing for that student and answers as done. So: Return on the laptop offline at 9, Take Back on the school PC at 10, laptop back at 11: the 9 o'clock Return is skipped, the student sees nothing. The other way round, the 10 o'clock Return stands. `return_grades` and `return_work` gain the argument in the same migration; each is added to `FV_AGED_RPCS` only after it is live.
- **A grade saved after a Take Back** makes no Return: the row stays a draft, as a draft never returned does today.
- **Other devices learn of it** through the class's sync cursor, which `take_back_return` touches as `return_grades` does.
- **A class that stops holding grades** (As Soon As I Save chosen, or the Student Page turned off) returns every draft, taken-back ones too, after its question names them (evening ruling 8). Accepted: no draft is left where no Return button shows.
- **The nightly repair** (`_grade_return_repair_class`) settles a taken-back row as a draft never returned, which it is. A test holds this.

## 7. Idempotency

`take_back_return(p_assessment_id uuid, p_enrollment_ids uuid[], p_idempotency_key uuid default null, p_made_ms_ago bigint default null)` returns `{ taken_back, enrollment_ids, taken_back_at }`. It checks `fv_idem_check` under the class lock and stores its answer with `fv_idem_store` (rule 7). A retry with the same key answers the stored result and writes no second history row. A student whose row is not returned is skipped, so a second Take Back with a new key changes nothing.

## 8. The migration, sketched

One file, `migrations/2026121X_take_back_return.sql`, guarded by the fingerprints of every function it replaces or calls, rehearsed in `migrations/local-test/sections/`, as `docs/migrations.md` asks:

1. `grade_return` gains `return_changed_at timestamptz` (null on every row; no rewrite).
2. The table `grade_return_take_back`, its read policy, its `gone` trigger on enrollment, and a line in `fv_retention_cleanup`.
3. `public.take_back_return`: owner check (`fv_owns_assessment`), `_grade_return_lock_first`, idempotency, then for each student whose row has `returned_at` and no newer `return_changed_at`: the history row, then `returned_at`, `returned_copy`, `previous_copy`, `updated_at` to null, `is_draft` to whether `working_copy` is not null, `return_changed_at` to the change's time. Touches the sync cursor. Authenticated and service role only; anon and PUBLIC revoked.
4. `return_grades` and `return_work` gain `p_made_ms_ago`, skip an older Return, and stamp `return_changed_at`. Old signatures dropped in the same transaction, as 2026121501 did.
5. `student_submit.markup` and the writing route show given marks and comments only while the row is returned or the class returns at once (`_rec_returned`'s rule, reused).
6. Question 3's revision step, if chosen.

No existing row changes on apply. `schema.sql` is updated in the same pull request. No edge function change: `student-submit` passes on what these return.

## 9. Questions for Colin

1. **As Soon As I Save classes.** (a) Take Back only in classes on When I Return Them; (b) also there, holding that piece as a draft until it is returned, which needs a Draft mark and a Return button those classes do not show today. **Recommend (a)**: a class that returns every save would return it again on the next save.
2. **One student: ask, or Undo only?** (a) One press and a 6-second Undo, as the block Return; (b) a question every time. **Recommend (a)**, with the question for a group or the whole piece.
3. **An open revision.** (a) Take Back also cancels the open request (`cancel_revision`'s change; the pages already sent stay handed in); (b) Take Back is not offered until the revision is cancelled or its grade returned. **Recommend (a)**: "any time" was the call, and the student should not keep a request whose first grade they no longer see.
4. **On the next Return, Before and After?** (a) The piece comes back as New, with no Updated and no Before; (b) it comes back as Updated, with the taken-back grade as its Before. **Recommend (a)**: a Take Back is usually a wrong student or a wrong grade, and (b) would show that grade again.
5. **The whole piece at once.** (a) Offer Take Back Returned Work… on the Assignments card and gradebook column; (b) one student or group at a time only. **Recommend (a)**, behind its question.
6. **The phone.** (a) One student at a time, from the grade screen's ⋯; (b) also a bulk Take Back. **Recommend (a)**: the phone is for the job in the moment.

## 10. Tests that would prove it

- `tests/fixtures/grade-state-cases.json`, run by both `shared/grade-state.js` and the server rehearsal: Take Back on Returned, on a draft over a returned grade, on a legacy grade with no row, on a never-returned draft (no change), under Missing and Excused; then a save, then a Return.
- Unit: the data layer's `takeBackReturn` changes the row at once, queues one call per student under the cell's key with its own idempotency key, and puts the row back when refused; Demo Mode works with no server; returned-only numbers leave the piece out and the teacher's do not move.
- Rehearsal on local Postgres 17: each state; a retry with the same key; an older Return after a newer Take Back and the reverse (by `p_made_ms_ago`); marks and writing comments hidden, then given again on the next Return; `reflect` refused; question 3's revision step; the nightly repair leaves the row; anon cannot run it; one history row per student.
- Browser (Demo Mode): grader Take Back, then Preview as Student shows the piece not returned; the Assignments card's question names everyone; Undo sends nothing; the phone's ⋯. The student page in WebKit.

## 11. Slices

| Slice | What                                                                                          | Days |
| ----- | --------------------------------------------------------------------------------------------- | ---- |
| T1    | The migration, its rehearsal section, the shared cases, the decision file, `schema.sql`       | 1.5  |
| T2    | `GradeState.afterTakeBack`, the data layer's `takeBackReturn`, Demo Mode, unit tests          | 1    |
| T3    | Desktop: grader ▾, Assignments ⋯, gradebook cell and column menus, student card, browser spec | 1.5  |
| T4    | Phone ⋯, WebKit student page check, help article, status file; `FV_AGED_RPCS` once T1 is live | 1    |

About 5 days. T1 and T2 can go in one pull request (Colin, Dec 16: fewer pull requests), applied only after an independent review. T3 and T4 wait on the apply.
