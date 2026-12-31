# FullVision: Where It Stands and What Is Open

## Where It Stands

FullVision is live at fullvision.ca. Since December 29 2026 the computer app is the React app, and it, the phone page and the student page run on a new data layer and new tables ([`ARCHITECTURE.md`](ARCHITECTURE.md)). The Mac and iPad apps are set aside, with no date.

Built and released: the computer app (scores, rubrics, competencies, the learning map from the BC curriculum, observations, Write Comments and Print Reports), the teacher's phone page, the student page (assignments, Send Work, typed work, recordings, quizzes, feedback, My Learning and Reflect), Bulletins, the help site and Demo Mode.

**Released** is the `production` branch: each release is a merged pull request into it (`gh pr list --base production --state merged`). Anything merged to `main` after the newest one is not released yet.

**Open work** is below. A feature with more left than a line or two has its own page in [`status/`](status/README.md), or in [`plans/`](plans/) when its design is still to be built from. A finished feature has no page: git keeps its history.

FullVision wins by writing BC reports better than anything else, with the student work behind them in the same place.

## 1. Remove the reasons not to pay

1. **Restore for deleted classes.** Withdraw, Re-enrol and permanent delete of students are built; a deleted class cannot be restored.
2. **Rolling over to next year.** Duplicate Class does not copy reporting terms, rubrics or assessments (each can be copied on its own).
3. **The first ten minutes:** bigger type, a legend for every code (CRT, QAP, NS…), and three first-run tips. Unsure how much is built.
4. **One class on two computers.**
   - Teacher data kept only on one device moves to the server (Colin, Dec 15). What is left: `status/removing-old-code.md`, 2.
   - Storage the browser itself clears takes changes not yet sent with it; that cannot be kept.
5. **Student card safety.**
   - Show a count of unknown card codes on the support report, so a run of guesses is seen.
   - The platform's `net` grant to every role: only Supabase can take it back.
   - Turn on two-step sign-in on the Supabase account that holds both the database and the card key.

## 2. Make the core job far better than anyone else

1. **Write comments from the evidence.** The Focus Area pick is kept per device; it needs a server column.
2. **Reports.** Each its own change: Excuse It Instead on a missing piece (changes a grade: Colin's review); IEP Goals for one student; Use in My Other Classes; a long Teacher Comment split across pages; rows left off by printed name, so two rows with the same name go together. Sending reports waits on the district (`status/reports-and-comments.md`).
3. **Output shaped for MyEd BC.** A per-class export of each student's level and comment, laid out the way the teacher enters it. Plan: `plans/myed-integration.md`.
4. **An evidence trail for every level.** The evidence drawer is built; attaching a photo of student work is not.
5. **Fast capture on the phone:** tap a student, pick a competency, speak or type one line.
6. **Reporting for students on IEPs** against their IEP goals instead of the course competencies.
7. **The BC curriculum bank.** The Province's written permission to reproduce the text (requested); a field test of the I Can statements with a few ELA and SS teachers; a re-fetch each June; showing Big Ideas and Content; retiring the old bank's shape once classes have moved.
8. **Add Work for the Class.** A check in a signed-in class with a real copier scan; a sticker on a page scanned before a class set is printed.
9. **Bulletins.** Stages 2 to 4 (Quick Polls, the TV screen, Whiteboard). Plan: `plans/bulletins-plan.md`.
10. **Quizzes.** Q8 (the most-missed list, Make a Review Quiz, past questions for a thin competency), quizzes on the phone, paper copies. The district privacy officer's view is Colin's to get. Plan: `plans/quizzes-plan.md`.
11. **Each course of a combined class, reported on its own** (district requirement, Nov 25; five Humanities 8 classes). Plan: `status/reports-and-comments.md`. Not built; six decisions are Colin's.
12. **The App Icon Count.** Check on a real iPhone that a rise in To Grade reaches the icon with the app closed.
13. **Comment bank wording.** The "challenge" wording on a Developing competency, left until real drafts are read in class.
14. **The student's voice.** Missing-work reminders and the course question bank. Plan: `status/student-page.md`.
15. **A mark's history on screen.** The database keeps the history of rubric levels, competency levels and checklist ticks for 2 years (`decisions/2026-12-10-mark-audit.md`); nothing shows it.
16. **Observations, for Colin:** whether one capture for several students becomes one server row (one row per student today), and whether "Quoted in Report N" also blocks picking that observation again.
17. **Ideas from the November teacher audit, for Colin:** a retest that replaces a score (grade math), exponents and fractions in quizzes, a sign-off checklist outside the grade, and level buttons on every row of a phone class list.

Small leftovers of features that are out:

- **Comment bank per rubric:** the bank in the phone grader; the BC library's "Curriculum" line.
- **Points and Proficiency:** named saved marker sets.
- **Grade Individually:** in a wide font a wrapped label squeezes inside its 32 px tick; a piece made Individual and back drops `apart` and `eachStudent`.
- **Pictures of student work:** a blurred preview while a thumbnail loads. For Colin: keeping thumbnails across a reload, which would write student work to the device.
- **The phone's Undo after a score tap:** the shared undo is ready (`undoChange` in `data-api/undo.ts`); no design says where the button sits or when it shows.
- **Opened, for Colin:** where a teacher sees that a returned piece was opened.
- **Take Back a returned grade:** the Student card has no Take Back beside its Return. On the phone it is on the card's bar, not in a student's ⋯ menu. The grader has none while a revision is open, except that revision's own.
- **Recently Deleted:** a help article, and a delete and restore in the live check. New code leaves out rows with a `gone_at`, and a new whole-class write must not change a hidden piece.
- **The phone's look:** the student page's body text at 17 px; Remind These 8 (a server change); the board photo squared up (a new library). For Colin: a student card made on the spot from the profile (a security review); For Revision in an As Soon As I Save class, where the student already sees the grade; whether `+ Follow Up` stays on the phone's observation cards.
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

The order is in `docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md` and `docs/decisions/2026-12-17-five-structure-changes.md`, as changed by `docs/decisions/2026-12-21-old-code-guards-and-later-changes.md`. Taking out the old data layer, the shared names and the big files: `status/removing-old-code.md`.

- **Grade math (Colin's review):** golden tests of the two worked examples. Schoology: 12/13 + 11/13 and 15/17 at 50/50 → 88.35%. Teams: 10 + 40 points in a 50% category contribute 5% and 20%.
- **Mutation testing:** the first full run passed on GitHub (Dec 15); its survivors go to Colin as a list. The weekly run of Dec 21 failed. `shared/grade-state.ts` is not mutated yet.
- **Old read functions:** once `pg_stat_statements` shows no callers, drop the read RPCs nothing uses. Keep `get_student_profile` and paged `get_observations`.
- **Old saved shapes (Colin: not now):** April-era data (`gb-units-`, learning maps with sections, old student records) can still be on a device, so its readers stay.
- **The report layout is saved as one value** (`reportSetup` in `layer/fields.ts`): two devices, the last one wins.
- **CI's schema snapshot** leaves out `fv_private`, and the new database (`fv` and its functions).
- **Unsure, each may be fixed:** Class Results never lists a same-date piece made earlier as "before"; a Best or Lowest report line can name a different piece than the comment bank when three or more tie.
- **Parked:** coverage of `shared/calc.ts` (one hour's try); one start-up call for `bootstrap_teacher` and `list_teacher_courses` (measure first); moving the curriculum files (only with a change that already touches them).
- **Lighter migrations** (Colin asked December 1; not built). A new migration says its tier. **Additive** only adds, changes at most 100 existing rows and refuses nothing the app sends: it needs a guard, a rehearsal passing in CI, an undo, a check afterwards and Colin's yes. **Full** is everything else, as `migrations.md` says today, plus the rehearsal in CI. The parts: the tiers in `migrations.md`; the rehearsal run in CI by the `db-rules` job, with Supabase's default privileges in its roles, so a function that forgets `service_role` fails there; a test that reads each file's tier, rehearsal and undo lines; one command that writes the after-state. For Colin: point-in-time recovery, a paid Supabase add-on, could make undo files optional for the additive tier. Supabase Branching was looked at and not recommended. The full design is in git history (`plans/migration-pipeline-plan.md`). It was drawn for the old tables, so fit it to `database/` first.
- **Server error reports wait on Colin.** `student-submit` and `teacher-cards` can send their own faults to Sentry (`decisions/2026-12-10-edge-errors-to-sentry.md`). It needs the secret `SENTRY_DSN_EDGE`, both functions deployed since, and an alert rule. Unsure whether any of that is done. Not covered: `badge-push`, and a failed file removal after an answer is sent.
- **Speed.** The bar is 0.1 s for a click and 1 s for a page, on a slowed machine with a full class. `e2e-perf/new-app.spec.js` times the Gradebook, the Grader and Assignments after each merge, and is red over limits looser than the bar. On December 30 the Gradebook opened in 1.7 s and a level in the Grader took 0.7 s, so the bar is not met. Not checked since November: the blur over the phone's pages, Generate rescanning the comment bank, and whether Netlify sends a script uncompressed when its edge re-checks a file. Speed is never bought by keeping more student data on a device or showing a grade from a stale copy.
- **The trial switch:** take out `FV_TRIAL` and `data-api/trial.ts`. app.fullvision.ca only sends people to fullvision.ca now.
- **After a release:** if Sentry shows failed imports, keep the previous release's `bundle/` files in each deploy.
- **Tests not written:** Return for Revision with the grade hidden, in a browser.
- **Live checks:** no alert beyond the GitHub issue; nothing reads the edge functions' own logs.

## How to know it's worth the money

Have three colleagues write one round of Learning Updates in FullVision and in their current tool, and time it.
