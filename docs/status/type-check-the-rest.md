# Type-Check the Rest

Every file type-checked, then the biggest files cut where the cut is clean. Plan: `docs/plans/typecheck-rest-plan.md`. Colin, Nov 29 2026: "For everything we do from now on, there must be type checking."

- **Phase 1 is done (Dec 3 2026).** Every app file under `shared/`, `teacher/`, `teacher-mobile/` and `s/` starts with `// @ts-check`, apart from the data files the ratchet exempts (the banks, the demo class, minified files). `npm run typecheck:ratchet` now refuses any file without that line, and the lists of files not yet checked are gone. At the start: 106 unchecked files and 6,540 errors.
- **How it ran:** three runs over Dec 2–3, about 50 pull requests (#2262–#2308 with this close). Each area went fixes, then gather, then types. A fix that changed nothing anyone sees merged after review. A types or gather pull request merged on its proof (`scripts/split/same-program.mjs`, `scripts/split/state.mjs`). One fix changed what a teacher sees and waited for Colin: the Add Tag search in the observation editor (#2303).
- **Decision A** (`docs/decisions/2026-12-03-typecheck-state-set-at-start.md`): state filled before any use gets a non-null cast with a comment naming where it is filled. A value that can really be empty stays `X | null`, guarded first.
- **Decision A tidy-up done (Dec 3):** the 16 casts merged before decision A all held values that can really be empty (phone and rubric screen state while closed, timers, the swiper's ids). Null checks went in first (#2310–#2313), then they were typed `X | null` (#2314). #2270 had none.
- **Still open, later:**
  - `claude/missing-counts-as` changes seven files typed since it was written (`shared/data.js`, `shared/backup-restore.js`, `teacher/ui.js`, `teacher/page-student.js`, `s/student-data.js`, `s/page-view.js`, `teacher/grading-setup-copy.js`). Merging it means keeping their type comments and casts, moving `page-student.js`'s variables to `state`, and its new code passing the check (Colin, Dec 3: type them first).
  - Calls between files: names one file sets and another reads are still declared `any` in `types/globals/`. Typing them is a second job, sized after Phase 2.
- **Next: Phase 2**, cutting the big files where the cut is clean (the plan's Phase 2). Open for Colin when it starts: whether to cut `shared/data.js`.
- **Flaky tests seen:** `e2e/audio-engine.spec.js:273`, `e2e/grader-recording.spec.js:256` (each failed once on GitHub, passed on a re-run); `points-ruler-lock.spec.js:76` fails on main's code locally.
