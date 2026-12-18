# The differential run

`scripts/differential-run.mjs` proves that two builds of FullVision behave the same for a teacher. Code that reads, writes, returns, syncs or deletes marks may move to another file but may not change: the same marks on screen, the same saved copy on the device, the same calls to the server in the same order. Every move of mark-touching code passes this run, main against the branch, before it merges.

It is not part of CI. Run it on a Mac before merging a move.

## How to run it

Build both sides first. A side is a repo checkout with `dist/` built, a built site folder on its own, or a URL serving one.

```bash
# main, in its own worktree
git -C ~/FullVision worktree add /tmp/main-build origin/main
(cd /tmp/main-build && npm ci && npm run build:e2e)
# the branch with the move
npm run build:e2e

TZ=UTC node scripts/differential-run.mjs --a /tmp/main-build --b . --seed 1 --steps 600 --mode both --offline --two-tabs
```

Options:

- `--seed <n>`: the seed of the action sequence. The same seed gives the same steps, so a run can be repeated. Use three seeds for a move (1, 2 and 3).
- `--steps <n>`: steps in each mode.
- `--mode signed-in|demo|both`: signed in against the fake server, Demo Mode, or both (the default).
- `--offline`: ten steps offline in every 200, then back online with the outbox drained. The second and third offline steps are fixed: a piece is made and graded, then a student is added and given a mark.
- `--two-tabs`: a second desktop tab open for a block of steps in every 200, taking about four in ten of the actions while it is open.
- `--screens-every <n>`: how often the screens are compared (default 25; always after the last step).
- `--must-reach <writer,writer,...>`: mark writers (names from `scripts/differential/writers.mjs`) the run must call on both sides. If any was not called, the run ends with exit code 3, even with no difference. A name that is not on the list is refused with exit code 2.

`--seed`, `--steps` and `--screens-every` take whole numbers written in digits. Anything else (`"7 a"`, `1e3`, nothing) is refused with exit code 2, so a typo cannot run a different sequence from the one it names.

It serves each build through `scripts/e2e-server.mjs` on a free port, and cleans up its servers and temporary folder however it ends.

What it prints: a progress line every 25 steps; at the end, per mode, the calls compared by name, the writer ledger (below) and one line with the steps run, the actions by kind, the keys, calls and screens compared and "0 differences". At the first difference it stops and prints the step, the action and what differed.

Exit codes:

- 0: no difference.
- 1: a difference.
- 3: no difference, but a `--must-reach` writer was not called on both sides. The run is no proof for that writer.
- 2: the run could not be done. A step over its 30-second limit is one (it names the step and action). So is a server the run started that stops while the run is going: the run ends at once and says that something outside it stopped the server. Run it again, alone if the machine is busy. So is the run finding that it asked the two builds different things: that is a fault in the run, to be fixed in the run.

Speed on an M5 Pro: 600 steps in both modes with `--offline --two-tabs` take eight to ten minutes with two other runs going, less alone. Three seeds can run at once.

## What it does

Build A and build B each get a browser context. One seeded sequence picks an action, does it in both, lets both finish, and compares after every step:

1. **The saved copy.** Every `localStorage` key as exact text, every IndexedDB store the page has, record by record, and the outbox as one value wherever each build keeps it.
2. **The calls sent to the server**, signed in: name, parameters and order, tab by tab, including tabs that have closed or reloaded. Requests to any other server are compared at the end of each mode.
3. **What a teacher and a student see**, every 25 steps and at the end: the gradebook's Scores grid, the Assignments page, the grader on one student's rubric piece, that student's page, Preview as Student and My Learning for two more, and the Quick Report.

A difference in a list with ids is reported entry by entry, by id.

**The classes.** Signed in: the speed recorder's class (30 students by 60 pieces, every kind of scoring, `scripts/differential/fixtures.mjs`), with ids the server could have made, the student page on, Return Grades When I Return Them and Send Work on; a second small class to switch to. Demo Mode: the Demo class from `login.html?demo=1&student=1`.

**The fake server** (`scripts/differential/fake-server.js`, over `e2e/helpers.js`'s `mockAuth`) answers creates with ids made from the idempotency key, keeps Draft and Returned rows, the class's categories and the student-page switches. Any other `get_` or `list_` read is answered with nothing; a change that makes the app depend on one needs its answer added to `readAnswer`.

**Making A and B the same.** A fake clock (paused at 15:00 UTC, 15 October 2026, moved only by the run), every tab's real work finished before each move, both builds read the same way and in the same order (the run checks its own reads, `scripts/differential/given.mjs`), seeded random numbers (`scripts/differential/page-init.js`), and BroadcastChannel messages delivered in a fixed order.

**Normalised.** Every other value is compared as it is. Listed in `NORMALISE` in `scripts/differential/compare.mjs` and here: the outbox, compared as one value whether in localStorage or IndexedDB (`outboxApart`); and, in the call log, `p_idempotency_key` on the seven saves keyed by `migrations/2026121501_idempotency_keys_seven.sql`.

## The actions

Weighted so marks dominate. `scripts/differential/actions.mjs` names the screen beside each.

- **Through the real screen:** the grader dialog from a gradebook cell; Cmd+Z on the gradebook; Delete Assessment and its Undo; Mark Blank Cells Missing or Excused and its Undo; keys on the Competencies view; switching class; a reload.
- **Through the screen's functions:** levels with + and −, rubric criteria, points, Complete and Incomplete, statuses, the three kinds of comment, Set Everyone To, fills and Clear Score with their Undos, pair and group marks, hand-set levels, term ratings, Return and Return to All (one refused), Return for Revision and Take Back, Send Work on and off, creating, editing and deleting pieces and students (graded before the server answers six times in ten), grading style, calculation method, categories, and the phone's Grade tab.
- **Going back:** the run returns to recently touched cells two to five times in ten, so clears and changes after a change happen.

### The writer ledger

A run guards only what it does. `scripts/differential/writers.mjs` lists every exported function that saves, clears, returns, takes back or restores a mark, and `tests/differential-writers.test.js` fails when a writer-shaped export is on neither of its lists. The run counts the writers it calls and prints those it never reached. **A writer on the "not called" list is not guarded by the run:** the reviewer of a move that touches it checks it by reading or by a test, and says which.

For moves of mark writers out of `shared/data.js` (seeds 1, 2 and 3, 600 steps, both modes, `--offline --two-tabs`):

- Assignment statuses: `--must-reach Grader.setStatus,Grader.markBlankCells,Grader.undoMarkBlankCells,setAssignmentStatus,applyAssignmentStatus,saveAssignmentStatuses`. Not reached: `Grader.deleteAssessmentStatuses`, `Grader.undoMissing`, `setCellStatus`.
- Score writes: `--must-reach upsertScore,setPointsScore,setCompletionMark,saveScores,persistScoreDiffToCanonical,restoreScoreCells,clearScoreEntries,clearScore,upsertCellScore,saveScoreComment,saveTagComment,saveRubricCriterionComment,Grader.setLevel,Grader.setPlusMinus,Grader.setPoints,Grader.setMark,Grader.typeLevel,Grader.typePlusMinus,Grader.clearScore,Grader.clearScoreOnServer,Grader.undoCell,Grader.undo,Grader.deleteAssessmentScores,Grader.setLevelOnPhone,Grader.setPlusMinusOnPhone,Grader.undoOnPhone,Grader.setOverallComment,Grader.setCompetencyComment,Grader.setCriterionComment`. Not reached: `saveRubricCriterionBeyond`, `saveScoreReportNote`, `setRubricCheck`, `saveRubricChecks`, `saveDibelsScore`, `moveRubricScores`, `clearRowScores`, `clearColumnScores`, `fillRubric`, `Grader.carryOverall`, `Grader.moveToRubric`, `Grader.setReportNote`, `Grader.setTick`, `Grader.setWentBeyond`, `Grader.setDibels`.
- Group grading: `--must-reach setGradedSeparately,Grader.gradeSeparately,Grader.backToGroupGrade` (Back to Group Grade is reached in Demo Mode only, so both modes). The group fill inside `upsertScore`, `setPointsScore` and `setCompletionMark` is guarded by the comparisons, not the ledger.

### Not covered

A student opening a returned piece; changing Return Grades or turning the student page off mid-run; a Return the outbox has no room for; photos, Mark Up, the Note for the Report, DIBELS, Advanced Rubric checkboxes, Copy to Another Class; creating a rubric, class or learning-map entry; typed points in the grid and the Scores view's Edit Score; Undo of a fill after its toast; classes that return grades As Soon As I Save or have the student page off; changing a piece's scoring, competencies or groups after it has marks; more than one teacher device; the student's own page (`s/`).

## Proof that it works

PRs #1304 and #1319: main against main on six seeds, twice each, with no difference; main against fifteen copies of main, each with one small change to how marks are saved, every one caught on seeds 1 to 3.

## Files

The run is `scripts/differential-run.mjs` and `scripts/differential/` (`args`, `serve`, `session`, `page-init`, `fake-server`, `fixtures`, `actions`, `probe`, `compare`, `given`, `prng`, `writers`). Tests: `tests/differential-run-helpers.test.js`, `tests/differential-fake-server.test.js`, `tests/differential-writers.test.js`.
