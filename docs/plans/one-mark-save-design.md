# One Mark Saves One Mark (S19-C9)

The design of Nov 13 2026. The full text, with the faults, the evidence and two review rounds, is in git history.

## Part A: stop marks being lost

- **Step 4, built and released (PR 1336, Nov 13).** A whole-list save works out what this tab changed against what this tab itself last read or wrote, never against the saved copy as another tab may have left it. For each class it keeps, in memory only, the text of its own scores and statuses (`_keptText`, `_keepText`, `_keptValue` in `shared/data.js`): recorded after a successful write (`_safeLSSet`), at a load (`_loadCourseFromLS`), at `_persistLoadedField`, and re-keyed with the baseline (`_rekeyField`); forgotten with the baseline (`_forgetServerState`). `saveScores` and `saveAssignmentStatuses` use it for the group check and the no-baseline fallback. The guard still reads only the saved copy. This stopped one tab clearing another tab's marks on the server.
- **Step 5, a refused mark sent again: not to be built** (`DECISIONS.md`, "A refused score is not resent; refusals are counted first"). Refusals are counted instead (PR 1360).
- **Step 1, Undo sends each call once: not to be built** (`DECISIONS.md`, "Undo keeps its second send"). The second send is the only one that restores a mark in one case. Step 7 closed with it.

## Part B: not approved, parked

Each needs its own review before it is built; a behaviour step needs Colin.

- **Step 6.** Points, Complete and Incomplete save as one cell (`_setPointsScoreOne`, `_setCompletionMarkOne` send as `_upsertScoreOne` does, keeping the mass-loss check with student and entry counts), so a single mark is never blocked in a tab that is behind.
- **Step 0.** Measure a desktop score entry in `e2e-perf/speed.spec.js`. Build steps 2 and 3 only if a typed score takes over 100 ms to draw at quarter speed; step 13 on the same test for the grader dialog.
- **Steps 2 and 3.** One builder for gradebook rows, then redraw only the rows a mark changed, with a test-only check that the small redraw equals a full one.
- **Step 8.** One function writes the scores copy; on-save hooks replace `_saveCourseField`'s named calls.
- **Step 9.** Draft and Returned runs on the changed cell, not the whole saved copy.
- **Step 10a.** Undo skips a cell another tab has scored since (a third value in the saved copy).
- **Steps 10b, 11 and 12** (a tab that is behind writes only its own cells): superseded by `docs/plans/two-tabs-design.md`.
