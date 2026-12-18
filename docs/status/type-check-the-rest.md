# Type-Check the Rest

Every file type-checked, then the biggest files cut where the cut is clean (`docs/plans/typecheck-rest-plan.md`; `docs/decisions/2026-12-03-typecheck-state-set-at-start.md`).

- **Built and released:** Phase 1, every app file checked (Dec 3 2026, #2262–#2314). Since then strict mode reached 0 errors (#2785) and the app moved to `.ts` (`docs/plans/ts-rename-plan.md`).
- **Not built:** Phase 2, cutting the big files. `shared/data.ts` is part cut (9,837 lines to 5,022); the closure files and `teacher/ui.ts` are not.
- **Waiting:** `claude/missing-counts-as`, an unmerged branch that changes seven files typed since it was written; merging it means keeping their types.
- **Flaky tests seen:** `e2e/audio-engine.spec.js:273`, `e2e/grader-recording.spec.js:256` (each failed once on GitHub); `points-ruler-lock.spec.js:76` fails locally on main's code.
