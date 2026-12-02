# Type-check the rest, and split the biggest files: plan

Colin, Nov 29 2026: "For everything we do from now on, there must be type checking." The hooks check only files that start with `// @ts-check`. This plan moves the last 106 files over, so the rule holds everywhere. Colin, Dec 1 2026: the files over 2,000 lines are split in the same pass.

Status: planned Dec 1 2026. Nothing built.

## What was measured

Main at `e33ae954` (Dec 1 2026), `tsc -p tsconfig.json --checkJs`:

- 106 files still on `notYetChecked`, 124,757 lines, 6,531 errors. 436 files are already checked.
- Turning the check on for these files adds no errors to files already checked.
- Two open pull requests, neither touching an unchecked file.
- 14 of the 106 are over 2,000 lines and hold 56,401 lines between them.

## Where the errors come from

Most errors are one missing declaration reported many times.

| Cause                                                                                                   | Errors | Fixed by                                    |
| ------------------------------------------------------------------------------------------------------- | -----: | ------------------------------------------- |
| A name another file sets (`CmEditActions`, `AssignRubricGrading`, `MObserve`) has no declaration        |  1,255 | 153 one-line files in `types/globals/`      |
| A file's own state variable starts as `null` or `[]` with no type (`let S = null`), read as "never"     |  1,508 | A type on each of 224 variables             |
| A value that may be null (1,582 of these are the same state variables; 295 are page lookups)            |  1,877 | The same types, plus a cast at each lookup  |
| A page element used as a specific kind (`.value`, `.focus()`, `.closest()` on an event target)          |    574 | A cast, as the 146 already in checked files |
| A property read from `window` (79 names)                                                                |    200 | Declarations in `types/globals/`            |
| Everything else: wrong shapes passed or assigned, a function reassigned, an untyped object's properties |  1,117 | One at a time                               |

So about 4,840 of 6,531 errors (74%) go away with about 750 declarations. The rest are single fixes.

44 errors may be real bugs: a call that passes arguments the function does not take (27, ten of them in `teacher/report-sheets.js`), a check that is always true (5), arithmetic on something that is not a number (11), a comparison that can never match (2, in `s/send.js` and `teacher/ui.js`). Each is looked at before its file moves over.

## The 14 big files

`scripts/split/state.mjs` and `map.mjs`, run without writing, on each (Dec 1 2026):

| File                              | Lines | Kind         | Variables to gather | Lines free to leave now |
| --------------------------------- | ----: | ------------ | ------------------: | ----------------------: |
| `shared/data.js`                  | 9,921 | Plain script |     tool refuses it |                       — |
| `teacher/comment-bank.js`         | 8,470 | One closure  |                   3 |                   3,103 |
| `teacher/report-questionnaire.js` | 7,152 | One closure  |                  32 |                     298 |
| `teacher/page-gradebook.js`       | 4,464 | One closure  |                  34 |                       1 |
| `teacher-mobile/tab-grade.js`     | 3,606 | One closure  |                   0 |                     988 |
| `teacher/page-student.js`         | 3,113 | One closure  |                  17 |                       1 |
| `teacher/ui.js`                   | 2,807 | Plain script |     tool refuses it |                       — |
| `s/page-view.js`                  | 2,724 | One closure  |                   0 |                   1,479 |
| `s/app.js`                        | 2,707 | One closure  |                  16 |                       0 |
| `teacher/page-assignments.js`     | 2,643 | One closure  |                   0 |                      31 |
| `teacher/report-blocks.js`        | 2,374 | One closure  |                   0 |                     182 |
| `teacher/page-reports.js`         | 2,184 | One closure  |                  25 |                      42 |
| `s/send.js`                       | 2,138 | One closure  |                  10 |                       0 |
| `shared/data-student-work.js`     | 2,098 | Plain script |     tool refuses it |                       — |

What this says:

- **Seven files have variables to gather first** (137 in all). These are the variables behind most of the "never" and "may be null" errors. Gathering them after they were typed would mean typing them twice, so the gather comes first.
- **Four have nothing to gather** and go straight to types, then the cut.
- **Six already use the name `state`**, so the tool is run with `--name pageState` (tried; it works).
- **Three are plain scripts, not one closure** (`shared/data.js`, `teacher/ui.js`, `shared/data-student-work.js`). `state.mjs` and `cut.mjs` stop on them; only `map.mjs` reads them. Their names are already shared between script files, so there is nothing to gather, but the cutter and its proof need a mode for plain scripts before these three are cut. That is a tool change with its own tests. Until it exists they are type-checked and not cut.
- **`teacher/page-assignments.js` was split on Nov 26** (five groups, from about 9,000 lines). 31 lines are free to leave. It is type-checked and left as it is.

Target: each of the other 13 ends under 2,000 lines, cut along the sections `map.mjs` finds. A piece that holds moved code may be over 400 lines (DECISIONS, "Size limits for new code"); the Nov 26 pieces came to about 1,100 each. The other 63 unchecked files over 400 lines are split when someone next works in them, as now.

## Rules for every pull request here

1. **A type-check pull request changes no behaviour.** It adds comments (`@type`, `@typedef`, `@param`), casts and declaration files. It changes no statement that runs. The proof is the browser tests passing untouched.
2. **A gather or a cut is its own pull request, and carries its proof.** `state.mjs --prove origin/main` or `cut.mjs --prove origin/main` passes, and the pull request says so. Nothing is retyped by hand in one. A gather raises the file's line limit by hand, with the reason (DECISIONS expects this).
3. **A real bug gets its own pull request first**, with a test, and says what a teacher or student saw. The type-check pull request for that file follows it.
4. **No silencing.** No `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, and no cast to `any` to make an error go away. App code has two `@ts-expect-error` today; this plan adds none. A name another file sets is declared `any` in `types/globals/`, as 131 of the 186 there are now (see "What this does not do").
5. **State gets a named type.** In a gathered file the one object gets one `@typedef` with every field. In any other file `let S = null` becomes `/** @type {SendState | null} */`. This is where most of the value is: the checker then knows every field.
6. **One builder per area, start to finish**, checked by a reviewer who did not write it. On a type-check pull request the reviewer reads for rule 1: any line that runs differently.
7. **A big file's three steps happen in one sitting.** Gather, types and cut each touch lines all through the file, so a feature branch open across them will conflict. No other builder is in that file until its cut merges.

## Order

### 1. Declarations and the list (one pull request)

- 153 missing names and 79 `window` properties declared in `types/globals/`, each at its owner's path. Clears 1,455 errors and touches no app file, so it conflicts with nothing.
- `scripts/typecheck-ratchet.json` becomes one list per area (`scripts/typecheck-ratchet/<area>.json`). Today every pull request that checks a file edits the same sorted list, and two that remove neighbouring lines conflict, which costs a 15-minute rerun. With a list per area, the area pull requests below never share a file.
- `teacher/dash-class-manager.js` (261 errors, all missing names) and the three files with no errors move over here.

After this step `teacher/page-assignments.js`, the busiest file on main (42 commits in 7 days), drops from 522 errors to 34.

### 2. The small files (one pull request)

51 files with 20 or fewer errors left after step 1: 332 errors, about 25,000 lines. `s/page-view.js` is one of them. Three have had 5 or more commits in the last week (`teacher/dash-overview.js`, `teacher-mobile/student-detail.js`, `teacher-mobile/grade-photos.js`); those go last, in one sitting.

### 3. One pilot area, to measure the pace

**Shared screens** (`shared/obs-capture.js`, `shared/work-wall.js`): 223 errors, 3,136 lines, 3 commits in 7 days. It is quiet and has every kind of error. Its time and token cost per error sets the schedule for the rest. No estimate is given before this is measured.

Then one pilot of the three-step order on **`teacher/page-student.js`** (17 variables, 51 errors, 5 commits in 7 days): gather, types, cut. It shows what the cut costs before the larger files start.

### 4. The areas, quietest first

Each area runs in this order:

1. **Gather** (areas with variables to gather): one pull request for the area's big files.
2. **Types**: one pull request for every file in the area.
3. **Cut**: one pull request per big file. A file as large as `report-questionnaire.js` may take more than one, as Assignments took five.

Areas share no files, and because names between files are `any`, typing one area cannot raise errors in another. They can run side by side.

| Area                           | Files | Errors |  Lines | Commits in 7 days | Big files: gather                                               | Big files: no gather                                      |
| ------------------------------ | ----: | -----: | -----: | ----------------: | --------------------------------------------------------------- | --------------------------------------------------------- |
| Dashboard and Class Settings   |     3 |    112 |  1,384 |                 9 |                                                                 |                                                           |
| Gradebook                      |     5 |    429 | 10,067 |                 9 | `page-gradebook.js`                                             |                                                           |
| Data layer and sign-in         |     6 |    495 | 16,898 |                11 |                                                                 | `data.js`, `data-student-work.js` (cut waits on the tool) |
| Student pages and observations |     6 |    412 |  9,103 |                14 | `page-student.js` (the pilot)                                   |                                                           |
| App frame                      |     2 |    262 |  3,362 |                25 |                                                                 | `ui.js` (cut waits on the tool)                           |
| Phone                          |     7 |    800 |  9,256 |                33 |                                                                 | `tab-grade.js`                                            |
| Student page                   |     8 |    861 | 10,704 |                36 | `s/app.js`, `s/send.js`                                         | `s/page-view.js` (types in step 2)                        |
| Assignments and rubrics        |     6 |    409 |  8,471 |                47 |                                                                 | `page-assignments.js` (not cut)                           |
| Reports and comments           |     9 |    941 | 26,054 |                57 | `report-questionnaire.js`, `page-reports.js`, `comment-bank.js` | `report-blocks.js`                                        |

### 5. The cutter learns plain scripts (one pull request, any time before its three cuts)

`cut.mjs` and its proof take a plain top-level script. Then `shared/data.js`, `teacher/ui.js` and `shared/data-student-work.js` are cut, each its own pull request. `shared/data.js` is the data layer: its cut gets a Fable review, and Colin's if anything about saving or loading could run in a different order.

### 6. Close

The lists are empty. The ratchet drops `notYetChecked` and requires `// @ts-check` on every file. `docs/testing.md` loses "a file still on `notYetChecked` is not type-checked".

## How many pull requests

- Type checking alone: 12 (declarations, small files, the pilot, nine areas).
- Splitting adds at least 18: 4 gathers (Gradebook, Student pages, Student page, Reports), 13 cuts, 1 tool change. More where a file needs its cut in groups.

Each waits about 15 minutes on the browser tests.

## Work in flight that touches these files

`claude/missing-counts-as` (built, no pull request yet) changes `shared/data.js`, `teacher/ui.js`, `teacher/page-student.js`, `s/page-view.js`, `s/student-data.js`, `shared/backup-restore.js` and `teacher/grading-setup-copy.js`. It lands before the `page-student.js` pilot and the Data layer and App frame areas, or rebases after them. Seventeen other local branches from the last five days touch an unchecked file; each is checked for whether it already merged before its area starts.

## What this does not do

After this plan every file is checked inside itself. Calls between files are still unchecked wherever the name is declared `any` (131 of 186 today, plus the 153 this plan adds). Giving those real types is a second job, sized after this one. It is where a call with the wrong arguments between two files would be caught. Every cut adds one more such name.

It also leaves `strict` off (`strictNullChecks` is on). Turning on `noImplicitAny` is a third job.

## Models

- Step 1: Sonnet. It is mechanical and has a test that holds the rule (`tests/globals-split.test.js`).
- Types: Sonnet builders. Naming a state's shape needs reading the file, not design.
- Gathers and cuts: Sonnet. The tools do the work and prove it; the builder picks the sections.
- The cutter's plain-script mode: Opus. A proof that is wrong passes bad cuts.
- Reviews: Opus, reading for rule 1 and checking each proof was run. The Data layer area and any real-bug pull request that touches `shared/calc.js` inputs or saved data: Fable, and Colin's review where a grade could move.
