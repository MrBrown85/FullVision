# Type-check the rest: plan

Colin, Nov 29 2026: "For everything we do from now on, there must be type checking." The hooks check only files that start with `// @ts-check`. This plan moves the last 106 files over, so the rule holds everywhere.

Status: planned Dec 1 2026. Nothing built.

## What was measured

Main at `e33ae954` (Dec 1 2026), `tsc -p tsconfig.json --checkJs`:

- 106 files still on `notYetChecked`, 124,757 lines, 6,531 errors. 436 files are already checked.
- Turning the check on for these files adds no errors to files already checked.
- Two open pull requests, neither touching an unchecked file.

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

## Rules for every pull request here

1. **No behaviour change.** A type-check pull request adds comments (`@type`, `@typedef`, `@param`), casts and declaration files. It changes no statement that runs. The proof is the browser tests passing untouched.
2. **A real bug gets its own pull request first**, with a test, and says what a teacher or student saw. The type-check pull request for that file follows it.
3. **No silencing.** No `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, and no cast to `any` to make an error go away. App code has two `@ts-expect-error` today; this plan adds none. A name another file sets is declared `any` in `types/globals/`, as 131 of the 186 there are now (see "What this does not do").
4. **A state variable gets a named type.** `let S = null` becomes a `@typedef` of the state's shape and `/** @type {SendState | null} */`. This is where most of the value is: the checker then knows every field.
5. **One builder per area, one pull request per area**, checked by a reviewer who did not write it. The reviewer's job is rule 1: read the diff for any line that runs differently.
6. A file over the size limit is split after it is checked, by the same builder, as a separate move-only pull request (`scripts/split/cut.mjs --prove`). Not part of this plan's count.

## Order

### 1. Declarations and the list (one pull request)

- 153 missing names and 79 `window` properties declared in `types/globals/`, each at its owner's path. Clears 1,455 errors and touches no app file, so it conflicts with nothing.
- `scripts/typecheck-ratchet.json` becomes one list per area (`scripts/typecheck-ratchet/<area>.json`). Today every pull request that checks a file edits the same sorted list, and two that remove neighbouring lines conflict, which costs a 15-minute rerun. With a list per area, the area pull requests below never share a file.
- `teacher/dash-class-manager.js` (261 errors, all missing names) and the three files with no errors move over here.

After this step `teacher/page-assignments.js`, the busiest file on main (42 commits in 7 days), drops from 522 errors to 34.

### 2. The small files (one pull request)

51 files with 20 or fewer errors left after step 1: 332 errors, about 25,000 lines. Three have had 5 or more commits in the last week (`teacher/dash-overview.js`, `teacher-mobile/student-detail.js`, `teacher-mobile/grade-photos.js`); those go last, in one sitting.

### 3. One pilot area, to measure the pace

**Shared screens** (`shared/obs-capture.js`, `shared/work-wall.js`): 223 errors, 3,136 lines, 3 commits in 7 days. It is quiet and has every kind of error. Its time and token cost per error sets the schedule for the rest. No estimate is given before this is measured.

### 4. The areas, quietest first

Areas share no files, and because names between files are `any`, typing one area cannot raise errors in another. They can run side by side.

| Area                           | Files | Errors |  Lines | Commits in 7 days | Largest file                  |
| ------------------------------ | ----: | -----: | -----: | ----------------: | ----------------------------- |
| Dashboard and Class Settings   |     3 |    112 |  1,384 |                 9 | `student-edit-dialog.js` 55   |
| Gradebook                      |     5 |    429 | 10,067 |                 9 | `page-gradebook.js` 196       |
| Data layer and sign-in         |     6 |    495 | 16,898 |                11 | `shared/data.js` 261          |
| Student pages and observations |     6 |    412 |  9,103 |                14 | `preview-student.js` 135      |
| App frame                      |     2 |    262 |  3,362 |                25 | `teacher/ui.js` 237           |
| Phone                          |     7 |    800 |  9,256 |                33 | `markup.js` 224               |
| Student page                   |     8 |    861 | 10,704 |                36 | `s/app.js` 325                |
| Assignments and rubrics        |     6 |    409 |  8,471 |                47 | `rubric-bank.js` 171          |
| Reports and comments           |     9 |    941 | 26,054 |                57 | `report-questionnaire.js` 308 |

A busy file (`report-questionnaire.js`, `s/app.js`, `page-assignments.js`, `tab-grade.js`) is checked in one sitting and merged before any feature builder goes back into it. The comments land on lines all through the file, so a feature branch open across that merge will conflict.

### 5. Close

The lists are empty. The ratchet drops `notYetChecked` and requires `// @ts-check` on every file. `docs/testing.md` loses "a file still on `notYetChecked` is not type-checked".

## Work in flight that touches these files

`claude/missing-counts-as` (built, no pull request yet) changes `shared/data.js`, `teacher/ui.js`, `teacher/page-student.js`, `s/page-view.js`, `s/student-data.js`, `shared/backup-restore.js` and `teacher/grading-setup-copy.js`. It lands before the Data layer and App frame areas, or rebases after them. Seventeen other local branches from the last five days touch an unchecked file; each is checked for whether it already merged before its area starts.

## What this does not do

After this plan every file is checked inside itself. Calls between files are still unchecked wherever the name is declared `any` (131 of 186 today, plus the 153 this plan adds). Giving those real types is a second job, sized after this one. It is where a call with the wrong arguments between two files would be caught.

It also leaves `strict` off (`strictNullChecks` is on). Turning on `noImplicitAny` is a third job.

## Models

- Step 1: Sonnet. It is mechanical and has a test that holds the rule (`tests/globals-split.test.js`).
- Steps 2 to 4: Sonnet builders. Naming a state's shape needs reading the file, not design.
- Reviews: Opus, reading for rule 1. The Data layer area and any real-bug pull request that touches `shared/calc.js` inputs or saved data: Fable, and Colin's review where a grade could move.
