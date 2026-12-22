# FullVision: Open Work

FullVision wins by writing BC reports better than anything else, with the student work behind them in the same place. This list is only what is not built yet. Features under way have their own file in [`status/`](status/README.md); what is built is in [`STATUS.md`](STATUS.md) and git history.

## 1. Remove the reasons not to pay

1. **Restore for deleted classes.** Withdraw, Re-enrol and permanent delete of students are built; a deleted class cannot be restored.
2. **Rolling over to next year.** Duplicate Class does not copy reporting terms, rubrics or assessments (each can be copied on its own).
3. **The first ten minutes:** bigger type, a legend for every code (CRT, QAP, NS…), phones sent to the mobile app, and three first-run tips. Unsure how much is built.
4. **One class on two computers.**
   - Two tabs on one class: the tab that is behind saves from its old copy and can undo the other tab's work. Designed in `plans/two-tabs-design.md`, for review; `plans/stale-tab-plan.md` has the cases.
   - Teacher data kept only on one device moves to the server (Colin, Dec 15). Plan: `plans/device-only-to-server-plan.md`; status in `status/device-only-to-server.md`.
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
10. **Quizzes.** Q8 (the most-missed list, Make a Review Quiz, past questions for a thin competency), quizzes on the phone, paper copies. The district privacy officer's view is Colin's to get. Plans: `plans/quizzes-plan.md`, `plans/quiz-board-build-plan.md`.
11. **Each course of a combined class, reported on its own** (district requirement, Nov 25; five Humanities 8 classes). Plan: `plans/per-course-reporting-plan.md`. Not built; six decisions are Colin's.
12. **The App Icon Count.** Check on a real iPhone that a rise in To Grade reaches the icon with the app closed.
13. **Comment bank wording.** The "challenge" wording on a Developing competency, left until real drafts are read in class.

## 3. Bring teachers over from the district tools

**Import scores from Teams, Google Classroom and Schoology**, from a fresh design.

## 4. What the school tier needs

- **Co-teachers and shared classes:** resource teachers, EAs and TOCs, with view-only and edit roles.
- **A principal view:** which classes have finished their Learning Updates.
- **School-wide templates:** shared comment banks, a common questionnaire, one category setup across a department.

## 5. Cut or hide

Six calculation methods, the per-assessment weight, the decay slider, and settings that are only explanation text. Default them (Most Recent for K–9, Mean for 10–12) and put the rest behind Advanced.

## 6. Under the hood

The order is in `docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md` and `docs/decisions/2026-12-17-five-structure-changes.md`, as changed by `docs/decisions/2026-12-21-old-code-guards-and-later-changes.md`. Open plans: `plans/es-modules-plan.md` (slice 11), `plans/vite-plan.md` (its "Still Open"), `plans/typecheck-rest-plan.md` (phase 2), `plans/migration-pipeline-plan.md`, `plans/caching-plan.md` (steps 4 and 5), `plans/outbox-indexeddb-plan.md` (slice 3, from 2027-01-12), `plans/class-copies-indexeddb-plan.md` (part 3).

## How to know it's worth the money

Have three colleagues write one round of Learning Updates in FullVision and in their current tool, and time it.
