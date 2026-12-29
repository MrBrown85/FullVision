# FullVision: Open Work

FullVision wins by writing BC reports better than anything else, with the student work behind them in the same place. This list is only what is not built yet. Features under way have their own file in [`status/`](status/README.md) or `plans/`; what is built is in [`STATUS.md`](STATUS.md) and git history.

## 1. Remove the reasons not to pay

1. **Restore for deleted classes.** Withdraw, Re-enrol and permanent delete of students are built; a deleted class cannot be restored.
2. **Rolling over to next year.** Duplicate Class does not copy reporting terms, rubrics or assessments (each can be copied on its own).
3. **The first ten minutes:** bigger type, a legend for every code (CRT, QAP, NS…), phones sent to the mobile app, and three first-run tips. Unsure how much is built.
4. **One class on two computers.**
   - Two tabs on one class: the tab that is behind saves from its old copy and can undo the other tab's work. Designed in `plans/two-tabs-design.md`, for review.
   - Teacher data kept only on one device moves to the server (Colin, Dec 15). What is left: `status/device-only-to-server.md`.
   - Storage the browser itself clears takes category drafts with it; that cannot be kept.
5. **Student card safety.**
   - Show a count of unknown card codes on the support report, so a run of guesses is seen.
   - The platform's `net` grant to every role: only Supabase can take it back.
   - Turn on two-step sign-in on the Supabase account that holds both the database and the card key.

## 2. Make the core job far better than anyone else

1. **Write comments from the evidence.** The Focus Area pick is kept per device; it needs a server column.
2. **Reports.** Each its own change: Excuse It Instead on a missing piece (changes a grade: Colin's review); IEP Goals for one student; Use in My Other Classes; a long Teacher Comment split across pages; rows left off by printed name, so two rows with the same name go together. Sending reports waits on the district (`report-forms-plan.md`).
3. **Output shaped for MyEd BC.** A per-class export of each student's level and comment, laid out the way the teacher enters it. Plan: `plans/myed-integration.md`.
4. **An evidence trail for every level.** The evidence drawer is built; attaching a photo of student work is not.
5. **Fast capture on the phone:** tap a student, pick a competency, speak or type one line.
6. **Reporting for students on IEPs** against their IEP goals instead of the course competencies.
7. **The BC curriculum bank.** The Province's written permission to reproduce the text (requested); a field test of the I Can statements with a few ELA and SS teachers; a re-fetch each June; showing Big Ideas and Content; retiring the old bank's shape once classes have moved.
8. **Add Work for the Class.** A check in a signed-in class with a real copier scan; a sticker on a page scanned before a class set is printed.
9. **Bulletins.** Stages 2 to 4 (Quick Polls, the TV screen, Whiteboard). Plan: `plans/bulletins-plan.md`.
10. **Quizzes.** Q8 (the most-missed list, Make a Review Quiz, past questions for a thin competency), quizzes on the phone, paper copies. The district privacy officer's view is Colin's to get. Plan: `plans/quizzes-plan.md`.
11. **Each course of a combined class, reported on its own** (district requirement, Nov 25; five Humanities 8 classes). Plan: `plans/per-course-reporting-plan.md`. Not built; six decisions are Colin's.
12. **The App Icon Count.** Check on a real iPhone that a rise in To Grade reaches the icon with the app closed.
13. **Comment bank wording.** The "challenge" wording on a Developing competency, left until real drafts are read in class.
14. **The student's voice.** Missing-work reminders and the course question bank. Plan: `STUDENT-VOICE-PLAN.md`.
15. **A mark's history on screen.** The database keeps the history of rubric levels, competency levels and checklist ticks for 2 years (`decisions/2026-12-10-mark-audit.md`); nothing shows it.
16. **Observations, for Colin:** whether one capture for several students becomes one server row (one row per student today), and whether "Quoted in Report N" also blocks picking that observation again.

Small leftovers of features that are out:

- **Comment bank per rubric:** the bank in the phone grader; the BC library's "Curriculum" line.
- **Points and Proficiency:** the other dialogs built on `AssessmentCopy.dialog` keep their old look; named saved marker sets.
- **Grade Individually:** in a wide font a wrapped label squeezes inside its 32 px tick; a piece made Individual and back drops `apart` and `eachStudent`.
- **Pictures of student work:** a blurred preview while a thumbnail loads. For Colin: keeping thumbnails across a reload, which would write student work to the device.
- **The phone's Undo after a score tap:** the shared undo is ready (`undoChange` in `data-api/undo.ts`); no design says where the button sits or when it shows.
- **Opened, for Colin:** where a teacher sees that a returned piece was opened.
- **The graders' order, for Colin:** they go by last name, not by the roster's sort.

## 3. Bring teachers over from the district tools

**Import scores from Teams, Google Classroom and Schoology**, from a fresh design.

## 4. What the school tier needs

- **Co-teachers and shared classes:** resource teachers, EAs and TOCs, with view-only and edit roles.
- **A principal view:** which classes have finished their Learning Updates.
- **School-wide templates:** shared comment banks, a common questionnaire, one category setup across a department. A teacher's own rubric templates that belong to no class come first (`rubric.teacher_id` with `course_id` nullable), only if teachers ask.

## 5. Cut or hide

Six calculation methods, the per-assessment weight, the decay slider, and settings that are only explanation text. Default them (Most Recent for K–9, Mean for 10–12) and put the rest behind Advanced.

## 6. Under the hood

The order is in `docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md` and `docs/decisions/2026-12-17-five-structure-changes.md`, as changed by `docs/decisions/2026-12-21-old-code-guards-and-later-changes.md`. Open plans: `plans/es-modules-plan.md` (slice 11), `plans/vite-plan.md` (its "Still Open"), `status/type-check-the-rest.md` (cutting the big files), `plans/migration-pipeline-plan.md`, `plans/caching-plan.md` (steps 4 and 5), `plans/outbox-indexeddb-plan.md` (slice 3, from 2027-01-12), `plans/class-copies-indexeddb-plan.md` (part 3).

- **Grade math (Colin's review):** golden tests of the two worked examples. Schoology: 12/13 + 11/13 and 15/17 at 50/50 → 88.35%. Teams: 10 + 40 points in a 50% category contribute 5% and 20%.
- **Mutation testing:** the first full run passed on GitHub (Dec 15); its survivors go to Colin as a list. The weekly run of Dec 21 failed. `teacher/calc-scale.ts` and `shared/grade-state.ts` are not mutated yet.
- **The old class load:** remove `get_gradebook`'s path in `shared/data-class-loading.ts` and the switches `_classBundleEnabled` and `_cacheFirstEnabled`; once `pg_stat_statements` shows no callers, drop the read RPCs nothing uses. Keep `get_student_profile` and paged `get_observations`.
- **Old saved shapes (Colin: not now):** April-era data (`gb-units-`, learning maps with sections, old student records) can still be on a device, so its readers stay.
- **Whole-value saves** (`upsert_rubric`, `save_report_config`, `save_collab`): two devices, the last one wins. Unsure which newer-wins rules already settle.
- **CI's schema snapshot** leaves out `fv_private`.
- **Unsure, each may be fixed:** Class Results never lists a same-date piece made earlier as "before"; a piece made offline takes the time it reached the server; a Best or Lowest report line can name a different piece than the comment bank when three or more tie.
- **Parked:** coverage of `shared/calc.ts` (one hour's try); one start-up call for `bootstrap_teacher` and `list_teacher_courses` (measure first); moving the curriculum files (only with a change that already touches them).
- **Tests not written:** Return for Revision with the grade hidden, in a browser.
- **Live checks:** no alert beyond the GitHub issue; nothing reads the edge functions' own logs.
- **Only if the old screens outlive the switch:** `cmShowImportPreview` is dead code only tests call; the page-file pieces of the phone's Grade tab, Class Settings, the Gradebook tables and the Reports Issue dialog.

## How to know it's worth the money

Have three colleagues write one round of Learning Updates in FullVision and in their current tool, and time it.
