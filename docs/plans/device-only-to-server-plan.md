# Teacher Data Kept Only on a Device Goes to the Server

Decided 2026-12-15. Colin: "Yes." to planning it, then "move all of it". This is the method. Follow it as written; if the code disagrees with it, stop and say so.

Context: the saved class copies are moving to IndexedDB (`docs/decisions/2026-12-14-class-copies-in-indexeddb.md`, `docs/plans/class-copies-indexeddb-plan.md`), and that decision says "the server is the record". `shared/storage-kinds.js` lists every key the app keeps in localStorage. It marks the copies that also carry something the server does not have (the `has` notes), and the values that are only on the device. This plan sends all of that teacher data to the server. Then a device's copies are only a cache: a wiped device signs in and draws the same screens.

## The rules every slice follows

1. **Everything goes up.** Every piece of teacher data that today lives only on a device goes to the server, old and unused pieces included. Nothing is deleted. Only three kinds of value stay on the device, each with a line below saying why it is not teacher data:
   - a queue of unsent work, which the outbox sends or keeps on its failed list;
   - a lock or mark with no teacher content;
   - Demo Mode, which has no server by design.
2. **It works offline first** (Colin, Dec 15: "teachers might not have good wifi so it should work offline and then synch once they connect"). This is the pattern Google Docs and Linear use. The device keeps a copy of the server's value and reads and changes it offline exactly as today. A change goes into the outbox (`shared/offline-queue.js`) as a call to an RPC that takes `p_idempotency_key`, and is sent when the connection returns. A class load lays the changes still waiting back over what the server sent, as `_unsentCourseChanges` does for class settings (`shared/data-class-bundle.js:595-610`), so a load never shows a change undone. A problem shows only on the sync dot (rule 5).
3. **What teachers expect.** A teacher's work is saved to their account and appears on every device. Nothing disappears without a word. Where the code has a choice, the plan takes what best practice and a teacher would both expect, says so as decided, and gives one line of why.
4. **The first send.** A device sends what only it holds once, at its next class load, before that load's server values replace its copy. Each part is sent once per class per device, and the device notes it as done in `fv-sent-up:<class>:<part>`. It never overwrites a newer server value:
   - **A field or row the server already has** is not sent.
   - **A new table, where two devices both hold a value for the same key:** each value carries the time it was made on its device, and the server keeps the later one (`on conflict … do update … where excluded.made_at > current.made_at`).
   - **Two devices with different keys:** both go up.
5. **Two devices editing later.** Each item resolves the way the RPC that saves it already works, cited where it is described below. A new table has one row for each thing the teacher can change, and the later arrival wins, in the outbox's order, as `upsert_goal` and `upsert_core_self_assessment` do (`migrations/20261025_core_self_assessment.sql`, `on conflict … do update`).
6. **On the server.**
   - Student data stays in `gradebook-prod` (`ca-central-1`), with no new service.
   - Every new table has row-level security through `fv_owns_course` or `fv_owns_enrollment`, or `teacher_id = auth.uid()` for the teacher's own lists. It also gets the `same_teacher` trigger, and a class's table gets the `course_sync_cursor` trigger so another device's open class refreshes, as `goal` has (`docs/schema.generated.sql:675`).
   - Every new write is a `public` function, granted to `authenticated` only and idempotent through `fv_idem_check` and `fv_idem_store` (CLAUDE.md rule 7).
   - A record the app makes offline has a local id and is re-keyed when the server answers (rule 6).
7. **Migrations.** Each one is drafted to `docs/migrations.md`:
   - fingerprints from live and guards first;
   - rehearsed on the local harness, PostgreSQL 17 collated like live, with its own section in `migrations/local-test/sections/`, or on a Supabase branch;
   - a tested undo;
   - checked against what the released app already sends.

   It is shown to Colin and applied only on his OK (rule 1). The app change that calls a new function merges after the migration is live (`docs/migrations.md` 9; the note above `FV_IDEMPOTENT_RPCS`, `shared/constants.js:1231-1248`).

8. **No grade math changes.** `shared/calc.js` is not touched. A slice that changes which value a grade is worked from is marked for Colin's review (rule 2).
9. **Demo Mode** keeps every item on the device, under the same keys, through the same functions.
10. **The proof every slice carries:**
    - edit offline;
    - reload offline, and the edit is still there;
    - reconnect, and the server has it;
    - a second device then shows it;
    - a device with the old value that has never sent it sends it once and only once;
    - a device that is wiped and signs in draws the same screen.

    The browser spec runs on `mockAuth` (`e2e/helpers.js`) with a fake server that keeps the new rows, in the way of `scripts/differential/fake-server.js`. The "second device" is a second browser context whose fake server is filled from the first one's calls.

## What is only on a device today

Each item says what it is in a teacher's words, where the code keeps it, what the server has, and where it goes.

### A. Term ratings (`gb-term-ratings-<class>`)

**A1. The nine old disposition ratings.** These are the nine disposition pills the Term Questionnaire had before the six work habits replaced them on Oct 28 (DECISIONS 14).

- **Today:** nothing writes or reads them. Only the `TermRating` type names them (`shared/data.js:57`), and a class load keeps them (`shared/data-class-bundle.js:508-561`). The server has nowhere for them: `term_rating_dimension` is keyed by a learning-map section, not by a disposition (`docs/schema.generated.sql:2115-2130`).
- **Goes to:** a new column, `term_rating.old_dispositions jsonb` (an object; null for none). It is sent once by a new function, `save_term_rating_old_dispositions(p_enrollment_id, p_term, p_dims, p_idempotency_key)`, which writes the column only while it is null. Nothing reads them, as today.
- **Why keep what nothing shows:** Colin's "move all of it"; a device that is lost should not take them with it.

**A2. A rating the server never got.** Before Oct 2026 term ids read as NaN, so ratings never left the device. A rating saved for a student whose own save had not landed waits too: `upsertTermRating` sends only for a sendable id (`shared/data-term-ratings.js:53`), the rating is re-keyed with the student (`shared/data.js:2541-2548`), and it waits for the next load.

- **Today:** every class load sends whatever the server lacks (`shared/data-class-bundle.js:562-577`). `save_term_rating` sets only the fields it is sent (`shared/data-term-ratings.js:160-164`), so two devices resolve field by field, the later arrival winning.
- **Changes to:** the rating is queued behind the student's own save (blocked on its local id) and re-keyed when it lands, as flags are (slice 3). The load-time send stays as the one-time send of rule 4. Slice 12 removes it.

**A3. Incomplete Evidence waiting for a date.** The server refuses IE without a deadline (`term_rating_ie_needs_deadline`, `docs/schema.generated.sql:2052-2075`). So `_termRatingPatch` keeps IE on the device until a date is picked (`shared/data-term-ratings.js:203-211`).

- **Today:** the questionnaire holds a new IE choice on the page until the date is picked, then saves both together (`teacher/report-questionnaire.js:2577-2591`). Only a rating saved by an older build can hold IE with no date.
- **Goes to:** `term_rating`. The check becomes "an approved rating with IE has a date". Approval already waits for a date (`teacher/report-questionnaire.js:2650-2656`), so nothing approved changes. **What a report prints in place of a grade: Colin's review (rule 2), and decision 1 below.**

**A4. Dead fallbacks.** These go when the slice that touches them is built, not separately. The load's fallbacks for a server without `reporting_basis`, `ie_deadline` or `draft_meta` (`shared/data-class-bundle.js:538-549`) never run: live has all three columns (`docs/schema.generated.sql:2052-2070`).

### B. A report layout the server never got (`gb-report-config-<class>`)

The Report Card's layout as this device last saved it.

- **Today:** `saveReportConfig` sends it for a class on the server (`shared/data-term-ratings.js:236-262`). A class load replaces the device's layout only when the server's `blocks_config` is not empty (`shared/data-class-bundle.js:198-207`). So a layout saved before the save reached the server is used here and never sent.
- **Goes to:** `report_config`, through `save_report_config`, which slice 2 gives an idempotency key. The first send goes only when the server's `blocks_config` is empty.
- **Two devices:** the function stores the whole layout as it is sent (`shared/data-term-ratings.js:241-247`), so the later save of the whole layout wins. That is as today, and right for one document a teacher arranges.

### C. A student's records saved before the student reached the server

This is the goal, reflection, Core Competency self-assessment and goal date of a student added offline or still being made.

- **Today:**
  - Goals and reflections are sent only for a server id (`teacher/page-student.js:264-269`, `:301-305`). They are re-keyed when the student lands (`shared/data.js:2541-2548`), but nothing sends them then. A class load replaces them with the server's.
  - Self-assessments are sent only for a server id (`shared/data-student-records.js:329`). They are not re-keyed (`coreSelf` is missing from `shared/data.js:2542`), so they are never sent.
  - Goal dates are stamped on the device (`setGoalDate`, `shared/data-student-records.js:284-292`). Saving the goal sets `goal.updated_at`, which `list_course_goal_dates` reads (`migrations/20261025_goal_dates.sql`), so the server already has the right date. But only `loadStudentProfileSummaries` reads it (`shared/data-profile-summaries.js:264`), not a class load.
- **Goes to:** `goal`, `reflection` and `core_self_assessment`, through `upsert_goal`, `upsert_reflection` and `upsert_core_self_assessment`, which get idempotency keys in slice 2. Each is queued behind the student's own save, blocked on its local id, as `_isSendableId` allows for flags (`shared/data.js:2225`). `coreSelf` and `goalDates` join the re-key.
- **Two devices:** one row for each student and competency, the later arrival winning (`on conflict … do update`). The first send goes only where the server has no row.
- **After:** a class load reads goal dates and self-assessments with the rest of the class, not only when the student page opens.

### D. No School days (`gb-assign-cal-noschool-<class>`)

The Assignments calendar's No School This Day: the day, and each piece it moved and from where, so School Is On This Day can move them back (`teacher/assign-calendar-keep.js:1-15`, `:60-75`).

- **Today:** the moved due dates are on the server; the day and its list are not.
- **Goes to:** a new table `no_school_day (course_id, day date, moves jsonb, made_at, updated_at, primary key (course_id, day))`, with RLS `fv_owns_course`.
  - **Functions:** `set_no_school_day(p_course_id, p_day, p_moves, p_made_at, p_idempotency_key)`, `clear_no_school_day(p_course_id, p_day, p_idempotency_key)` and `list_no_school_days(p_course_id)`.
  - **Two devices:** one row for each day, the later arrival winning.

### E. Suggested for Your Bank (`gb-bank-suggest:<class>:<term>`)

After a class's comments are approved, the sentences offered for the teacher's own bank, and the teacher's Keep and Skip answers (`teacher/comment-personal.js:56`, `:1840-1975`).

- **Today:** Keep saves the sentence to `comment_template` on the server. The offered sentences, the Skip answers and the sheet's Done are on the device only, so another device offers the same sentences again.
- **Goes to** two new tables, with RLS `fv_owns_course`:
  - `comment_bank_review (course_id, term, offered jsonb, status text, updated_at, primary key (course_id, term))`;
  - `comment_bank_answer (course_id, term, item_key text, answer text check (answer in ('keep', 'skip')), made_at, primary key (course_id, term, item_key))`.
  - **Functions:** `note_bank_offered`, which merges student by student so two devices' offers join; `set_bank_answer`; `set_bank_review_status`; `list_bank_review`. Each write takes a key.
  - **Two devices:** an answer is one row, the later arrival winning.
  - **What `offered` holds:** a student's name and the sentence lifted from their comment, as the device holds them today. Students' words in this class, under the same rules as the comment itself.

### F. Undo Last Marking (`gb_rowStatus_<class>_<student>`, `gb_bulkStatus_<class>_<piece>`)

What the last Mark Row and the last Mark Blank Cells Missing or Excused changed, so Undo can put it back (`teacher/gradebook-student-menu.js:57-69`, `teacher/page-gradebook.js:3323-3341`).

- **Today:** on the device only. Undo puts back only a cell still showing what the marking set (`teacher/gradebook-student-menu.js:107`), so an Undo from another device cannot take back a later change.
- **Goes to:** a new table `marking_undo (course_id, scope text check (scope in ('row', 'column')), target_id uuid, changes jsonb, made_at, primary key (course_id, scope, target_id))`, with RLS `fv_owns_course`.
  - **Functions:** `set_marking_undo` (a null `p_changes` clears it) and `list_marking_undo`, each write with a key.
  - **Two devices:** one row for each student or piece, and the later marking wins, as it does on one device today.
- **Review:** Missing and Excused change grades, so Undo from a second device changes them. **Colin's review (rule 2).**

### G. What Quiz Confirm wrote (`gb-quiz-written-<class>`)

Each score Confirm put in a cell, so a later Confirm of the same quiz replaces its own score and never one the teacher set by hand (`shared/data-quiz-tries.js:291-305`).

- **Today:** on the device only. Another device has no record, so it treats every score as the teacher's and keeps it. `confirm_quiz` records what was confirmed on each try but writes no score (`migrations/2026111805_quiz_results.sql:15-18`); the app writes the scores.
- **Goes to:** a new table `quiz_written_mark (enrollment_id, assessment_id, target text, score numeric, modifier smallint, made_at, primary key (enrollment_id, assessment_id, target))`. `target` is a competency id or `points`. RLS is `fv_owns_enrollment`.
  - **Functions:** `note_quiz_written(p_assessment_id, p_marks jsonb, p_idempotency_key)`, queued right behind the scores it describes, and `list_quiz_written(p_assessment_id)`.
  - **Two devices:** one row for each cell, the later Confirm winning.
- **Review:** a second device's Confirm will replace Confirm's own scores, as the first device's does. **That changes which scores a Confirm replaces: Colin's review (rule 2).**

### H. Category changes not yet saved (`gb-category-draft-<class>`)

Class Settings' categories and weights as edited when a save could not be made, what was typed when the list had changed on another device, and the note that Copy Grading Setup left them alone (`shared/data-categories.js:462-497`).

- **Today:** categories need a connection ("Categories need a connection to save", `teacher/cm-edit-actions.js:215-217`). The list's age is checked in the browser before a save (DECISIONS, "Class settings on two computers" 4 and 7).
- **Changes to:** the database checks the list's age itself, as the ROADMAP's item 7 lists. `save_categories` gains `p_if_version` and `p_idempotency_key`, and the class's list carries a version that every save raises. Then a category save waits in the outbox like any other:
  - **Offline:** the change shows at once and is sent on reconnect.
  - **A save over an older list:** refused. It goes to the outbox's failed list, the sync dot turns red, the class is read again, and Class Settings shows What You Typed from the failed entry, as it does from the draft today.
  - **The draft:** becomes outbox entries and their failed list. The Copy Grading Setup note goes with the class's `bundle-meta` record. What the teacher typed is never dropped.
- **Review:** this replaces "Categories need a connection to save", and categories and weights make the grade. **Colin's review (rule 2).**

### I. Backups before a change of shape (`gb-mig-bak-<part>-<class>`)

A part's old text, kept before the app first changed its shape on this device: statuses (`shared/data-landing.js:149-176`), the learning map (`shared/data-learning-map.js:20`).

- **Today:** on the device only, and read by nothing.
- **Goes to:** a new table `device_backup (id, course_id, part text, data jsonb, taken_at, sent_at)`, with RLS `fv_owns_course`, deleted with the class.
  - **Functions:** `save_device_backup(p_course_id, p_part, p_data, p_taken_at, p_idempotency_key)`, refused past 1 MB a row. Read by no screen.
  - **Two devices:** both rows are kept: a backup is a record of one device at one time.
  - **What it holds:** student data, as the class does.

### J. A class's own sentence starters from before Oct 22

Each class had its own starters until they became the teacher's (DECISIONS, "Sentence starters belong to the teacher").

- **Today:** a device with no teacher list folds its class lists into one (`_foldClassStarters`, `shared/data-observations.js:914-947`). The server merged the class lists it had on Oct 22 (`migrations/20261022_teacher_sentence_starters.sql`). A class list that never reached the server is replaced by the server's list at the next load (`shared/data-class-bundle.js:208-215`).
- **Goes to:** `observation_template`, through `upsert_observation_template`, which takes a key already (`docs/schema.generated.sql:2637`). The first send adds each starter whose wording, trimmed and in any case, the server's list lacks, as the Oct 22 merge did.

### K. Already sent at a class load, kept until nothing is left to send

- **Class settings** (`gb-courseconfig-<class>`). Every setting has a column (`shared/data-config-settings.js:167-201`). A value from before the columns existed, or from a backup restored by an older build, is sent at load (`shared/data-class-bundle.js:724-779`, `_courseRowNeverUpdated`). A save the outbox had no room for is sent with the next save (`_settingsNotSent`, `shared/data-config-settings.js:478`). `update_course` merges setting by setting (DECISIONS, "Class settings on two computers" 3).
- **A curriculum link only this device has** (`_sendUpCurriculumTags`, `shared/data-map-helpers.js:355-370`).

These need no new home. Slice 1 counts how often each send still happens; slice 12 removes the sending code once the counts have been zero for 30 days.

### Not teacher data: these stay on the device

- **Queues of unsent work.** The outbox's kind. Each is sent, or kept on its failed list, by the code that owns it; none holds anything the server should already have:
  - `fv-sync-queue-v1`, `fv-sync-dead-letter-v1`, `fv-oq-j:`, `fv-idmap-v1`;
  - `gb-quiz-unsent-` (`shared/data-quizzes.js:446-460`), `gb-quiz-pictures-` (`shared/data-quiz-pictures.js:10-30`);
  - `gb-bulletins-pending-` (`shared/data-bulletins-queue.js:10-30`);
  - `gb-handout-uploads` (`shared/data.js:5206`), `gb-work-uploads` (`shared/data-student-work.js:1119`);
  - `gb-cards-printed-here` (`shared/data-student-cards.js:114-135`);
  - `gb-comment-templates-removed` (`teacher/comment-personal.js:48`).

  The copies' own waiting rows are queues too: a class or student still being made, texts whose save waits (`courses`, `competency-descriptors`, `comment-templates`, `withdrawn`).

- **Saves the server refused, kept to tell the teacher.** These are the failed list's kind; the server refused them, so they cannot be stored there:
  - `gb-bulletins-returned-`: a post's words offered back once (`shared/data-bulletins.js:752-770`);
  - `gb-work-dropped`: when photos were refused after the screen said sent (`shared/data-student-work.js:1120`).
- **Locks and marks with no teacher content:**
  - `noSendUp`, the lock a discarded save leaves (`shared/data-config-settings.js:397`);
  - `dirty` and `lastOpenedAt` in `gb-bundle-meta` (the server has its own `course_opened`);
  - the learning map's `_customized`, which marks a copy as a real map rather than the built-in sample (`shared/data-learning-map.js:121-151`), and `_version`, a count nothing reads (`:166`).
- **Copies with nothing extra.** Withdrawn students' records are a copy of rows the server keeps (`shared/data-withdrawn.js:5-31`, `:264-293`; `enrollment.roster_position`).
- **Demo Mode's keys** (`shared/storage-kinds.js`, the list after "Demo Mode and a class with no server"). Demo Mode has no server by design (CLAUDE.md rule 4).
- **View settings** (`VIEW` in `shared/storage-kinds.js`). Losing one loses no work. The display choices that should follow the teacher are moving through `getViewPref` (ROADMAP item 7).

One thing the ROADMAP gets wrong: "the Focus Area pick is kept per device" (ROADMAP item 2.1). `rating.focusSectionId` is read (`teacher/comment-bank.js:2768`, `teacher/report-blocks.js:807`) but nothing writes it, so nothing is kept anywhere. Nothing to move. Whether the pick should exist is a separate question.

## Idempotency keys (CLAUDE.md rule 7)

These write functions take no `p_idempotency_key` today (`docs/schema.generated.sql`):

| Function                      | Line  |
| ----------------------------- | ----- |
| `save_term_rating`            | :2595 |
| `save_report_config`          | :2589 |
| `update_course`               | :2624 |
| `upsert_goal`                 | :2633 |
| `upsert_core_self_assessment` | :2631 |
| `upsert_reflection`           | :2639 |
| `save_term_attendance`        | :2594 |

Slice 2 gives each one the key, defaulted to null so the released app still works. Each old signature is dropped in the same transaction, since PostgREST picks an overload by argument names. Each is added to `FV_IDEMPOTENT_RPCS` once the migration is live. `save_categories` (`:2580`) gets its key in slice 11, with its version.

A key protects a resend only while the server remembers it. The job `fv_idempotency_cleanup` (`migrations/20260423_write_path_idempotency.sql`, section 3) forgets every key after 24 hours, and the outbox drops no entry by age (`shared/offline-queue.js`: "for as long as it takes"). So slice 2 also has M1b, from the independent review of M1: the job keeps keys 30 days, for every keyed function. The window starts when a save reaches the server. `fv_idempotency` then holds 30 days of keys, not one: about rows per day × 30 rows, and (bytes now ÷ rows now) × rows per day × 30 bytes. M1b's pre-check reports both, read from live.

## Slices

One builder, one slice at a time, smallest risk first. Each is one pull request with its own proof (rule 10) and the checks of `docs/testing.md`. A slice with a migration has two pull requests: the migration, shown to Colin and applied on his OK, then the app change after it is live.

1. **Count what is only here.** Once a day, a device reports to Sentry how many values of each item above it holds, and each time a load-time send (A2, K) fires: counts only, no ids. No change in behaviour; no migration.
   - _Proves:_ how much there is to move, and the baseline for slice 12.
2. **Idempotency keys.** Migrations M1 (the seven functions above) and M1b (keys kept 30 days), then `FV_IDEMPOTENT_RPCS`.
   - _Proves:_ a save whose answer was lost and is sent again changes the row once (a local-harness test for each function), and `scripts/differential-run.mjs` against `main` shows no difference.
3. **A student's records follow the student** (C, and A2's queueing). No migration.
   - _Proves:_ add a student offline, write a goal, a reflection, a self-assessment and a term rating, reload offline, reconnect, and the server has all four under the student's server id. A second device shows them, with the goal's date. A device holding such records from before sends each once.
4. **Report layouts and old starters** (B, J), through functions that exist. No migration.
   - _Proves:_ a device whose layout the server lacks sends it, and one whose server layout is newer does not. A class's own starter the teacher's list lacks is added once, and a wording already there is not.
5. **No School days** (D). Migration M2.
6. **Suggested for Your Bank** (E). Migration M3.
7. **Backups before a change of shape** (I). Migration M5.
8. **Undo Last Marking** (F). Migration M4. **Colin's review (rule 2).**
9. **Term ratings: the old dispositions and IE waiting for a date** (A1, A3). Migration M6. **Colin's review (rule 2).**
10. **What Quiz Confirm wrote** (G). Migration M7. **Colin's review (rule 2).**
11. **Categories save offline** (H). Migration M8. **Colin's review (rule 2).**
12. **What this lets go.** 30 days after slice 11 is released, and once slice 1's counts have been zero for 30 days. No migration.

## What this lets go, in slice 12

- **The load-time sends:**
  - the term rating send (`shared/data-class-bundle.js:562-577`);
  - the class settings send-up with its `sendUp` and `_courseRowNeverUpdated` cases (`:724-779`);
  - `_sendUpCurriculumTags`;
  - the report layout kept when the server's is empty (`:198-207`);
  - the first-send code of slices 3 to 11 and its `fv-sent-up:` notes.
- **`noSendUp`**, with `_discardWrite`'s use of it (`shared/data-config-settings.js:397`), since nothing is left for a load to send.
- **The `has` notes in `shared/storage-kinds.js`**, every one. Every copy becomes one a load brings back whole, so the split between plain copies and copies that carry device-only data (#2720's `PLAIN_CLASS_COPIES`) goes. Storage-full and the 14-day purge may then remove any copy of a class with nothing waiting.
- **"Only here"** shrinks to the outbox's queues and failed lists, and Demo Mode.
- **The class-copies move** (`docs/plans/class-copies-indexeddb-plan.md`) then carries only copies. Its "a copy can carry something the server does not have … the move carries them over" has nothing left to carry.

## Migrations

| #   | Slice | What it does                                                                                                          |
| --- | ----- | --------------------------------------------------------------------------------------------------------------------- |
| M1  | 2     | `p_idempotency_key` on the seven functions                                                                            |
| M1b | 2     | the job `fv_idempotency_cleanup` keeps keys 30 days, not 24 hours                                                     |
| M2  | 5     | `no_school_day` and its three functions                                                                               |
| M3  | 6     | `comment_bank_review`, `comment_bank_answer` and their four functions                                                 |
| M4  | 8     | `marking_undo` and its two functions                                                                                  |
| M5  | 7     | `device_backup` and `save_device_backup`                                                                              |
| M6  | 9     | `term_rating.old_dispositions`, its function, and the IE check for approved ratings only                              |
| M7  | 10    | `quiz_written_mark` and its two functions                                                                             |
| M8  | 11    | a version on a class's category list, raised by every save, and `save_categories(…, p_if_version, p_idempotency_key)` |

Every one is shown to Colin and applied only on his OK (rule 1). None deletes or rewrites existing rows. M6 changes a check on what is printed in place of a grade, and M8 what a category save may overwrite: both are rule 2.

## What Colin decides

1. **IE waiting for a date (A3), on the server.**
   - _Best practice:_ the database refuses a half-made state, so the check stays as it is, and an IE with no date stays on the one device that has it until a date is picked there.
   - _What a teacher expects:_ the choice is on every device.
   - **Recommendation:** relax the check to approved ratings only. Approval already waits for a date, so nothing a teacher approved can lack one. This is also rule 2: it decides what a report prints in place of a grade on a second device.
   - **Decided (Colin, Dec 15 2026: "Yes, allow it"):** an IE saves without a date and reaches every device; the date is still required before the rating can be approved, so a report never prints an undated IE. Migration M6 relaxes `term_rating_ie_needs_deadline` to approved ratings; its SQL is still shown to Colin before it touches gradebook-prod (rule 1).
2. **Rule 2 reviews, each in its own pull request:** slices 8 (Undo from a second device changes Missing and Excused), 9 (term ratings), 10 (which scores Confirm replaces) and 11 (categories and weights saved offline, replacing "Categories need a connection to save").
3. **Rule 1: each migration's SQL**, M1 to M8, before it reaches `gradebook-prod`.

## Risks

- **A first send that wins over newer work.** Rule 4 sends only what the server lacks, or keeps the later of two times. Each slice's proof includes a device with an old value meeting a newer server value.
- **A send that never ends.** Each part's first send is noted as done for the class on that device. Slice 1's counts show whether any keeps firing.
- **The released app beside the new functions.** M1 defaults the key to null, so a save the released app queued still lands. M8 refuses a category save without a version only after the release that sends one, with the green-dot check before that release (DECISIONS, "Class settings on two computers" 5).
- **Size.** `device_backup` and `comment_bank_review` are capped per row. Slice 1's counts show the sizes before either is built.

## Out of scope

- View settings, beyond what ROADMAP item 7 already moves.
- Questionnaires for a signed-in class, which are read from the server and never kept on the device (`shared/questionnaires.js:1-12`), so they do not open offline.
- Demo Mode.
- The move to IndexedDB itself.
