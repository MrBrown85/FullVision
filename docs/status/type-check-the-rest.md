# Type-Check the Rest

Every file type-checked, then the biggest files cut where the cut is clean. Plan: `docs/plans/typecheck-rest-plan.md` (its "Picking this up in a new session" says how to start). Colin, Nov 29 2026: "For everything we do from now on, there must be type checking."

- **Where it stands (Dec 3 2026, afternoon):** 6,540 errors at the start, 1,237 now; 106 unchecked files at the start, 18 now. Run 1 (overnight Dec 2–3) merged 16 pull requests (#2262, #2265–#2278, #2281). Run 2 (Dec 3, daytime) merged 16 more (#2279, #2280, #2283–#2296).
- **Lists that are empty:** the pilot, Phone, Assignments and rubrics, Gradebook, and Reports and comments.
- **Lists that are not:**
  - Small files: 3 (`teacher/page-dashboard.js` 20 errors; `s/page-view.js` 2 and `teacher/grading-setup-copy.js` 4, which wait on `claude/missing-counts-as`).
  - Dashboard and Class Settings: 1 (`teacher/student-cards.js` 43).
  - Student page: 1 (`s/student-data.js` 57). It waits on `claude/missing-counts-as`.
  - Student pages and observations: 6 (425 errors; `preview-student.js` 135, `page-observations.js` 110, `student-edit-dialog.js` 54, `page-student.js` 48, `student-evidence.js` 43, `page-starters.js` 35). Not started. `page-student.js` needs a gather and waits on `claude/missing-counts-as`; the other five can go now. `filterPopoverItems` is called in `page-observations.js` and defined nowhere, so it goes in this lane's fixes.
  - Data layer and sign-in: 6 (452 errors). Not started. `shared/data.js` (238) and `shared/backup-restore.js` (37) wait on `claude/missing-counts-as`; `data-student-work.js` (59), `supabase.js` (46), `photo-queue.js` (46) and `offline-queue.js` (26) can go now.
  - App frame: 1 (`teacher/ui.js` 234). Not started. It waits on `claude/missing-counts-as`.
- **Decision A (Dec 3):** state set at page start is typed non-null with a commented cast; values that can really be empty stay `X | null` and get guards in a fixes pull request first. `docs/decisions/2026-12-03-typecheck-state-set-at-start.md`.
- **Pipelining (Colin, Dec 3):** pull requests in a chain open one after another, not stacked on each other, so no check runs twice. Lanes share no files. main's protection does not require a branch to be up to date, so a merge in one lane restarts nothing in another.
- **Flaky tests seen:**
  - `e2e/audio-engine.spec.js:273` failed on #2296, which changed no code it loads. It passed on a re-run.
  - `e2e/grader-recording.spec.js:256` failed once on GitHub.
  - `points-ruler-lock.spec.js:76` fails on main's code locally.
- **Next:**
  1. Dashboard and Class Settings, with `teacher/page-dashboard.js`.
  2. Student pages and observations, all but `page-student.js`: fixes, then types.
  3. The four Data layer files `claude/missing-counts-as` does not touch.
  4. Once `claude/missing-counts-as` has merged (or Colin says to go ahead without it): `shared/data.js`, `shared/backup-restore.js`, `teacher/ui.js`, `teacher/page-student.js` (gather, then types), `s/student-data.js`, `s/page-view.js`, `teacher/grading-setup-copy.js`.
  5. The close (step 5).
- **Waiting for Colin:** whether the seven files `claude/missing-counts-as` changes wait for it (40 files changed, no pull request, unchanged for 2 days), or are typed first and that branch merges over them.
- **Still open, later:** a tidy-up that adds decision A's comment to the casts already merged in #2270 and #2276, or types them `X | null`.
- **Not built:** the close (step 5), Phase 2.
