# Type-check the rest, then split the biggest files: plan

Colin, Nov 29 2026: "For everything we do from now on, there must be type checking." The hooks check only files that start with `// @ts-check`. This plan moves the last 106 files over, so the rule holds everywhere. Colin, Dec 1 2026: the files over 2,000 lines are split too.

Status: Phase 1 finished Dec 3 2026 (every app file starts with `// @ts-check`). Planned Dec 1 2026, reviewed with the engineering council the same day.

Two phases. **Phase 1** makes every file type-checked. **Phase 2** cuts the big files, where a cut is clean.

## Picking this up in a new session

Colin runs this from more than one Claude account, so a session may start knowing nothing of the last one. Everything it needs is in the repo, on GitHub or in the project folder:

1. **Read this plan from `origin/main`**, and `docs/status/type-check-the-rest.md` for where it stood at the last hand-off.
2. **What is left:** the files still listed in `scripts/typecheck-ratchet.json` (after step 1, the files in `scripts/typecheck-ratchet/`). An empty list means its lane is done.
3. **What is in flight:** every pull request of this plan has a title starting `Type check:` and a branch starting `claude/typecheck-`. `gh pr list --search "Type check in:title" --state all` shows what merged, what is open and what is a draft waiting for Colin.
4. **The last run's notes:** the run sheet (`typecheck-run-sheet.md`) and the newest `NIGHT-REPORT-<date>.md`, both in the project folder on Colin's Mac (`/Users/brown_colin/FullVision`), outside the repo's commits. If they are missing, steps 2 and 3 are enough.
5. **Measure again before starting a lane:** `npx tsc -p tsconfig.json --checkJs --pretty false` lists every error in every file; count the lines that start with a lane's files. For a big file, `node scripts/split/state.mjs <file>` (add `--name pageState` if it says `state` is taken) and `node scripts/split/map.mjs <file>` say what would move, without writing.
6. **Then follow "Running Phase 1 overnight"**: its checks before starting, its lanes, and what waits for Colin.

A session that stops, for any reason, leaves the run sheet current and updates `docs/status/type-check-the-rest.md` in its last pull request.

## What was measured

Main at `30426cd7` (Dec 2 2026), `tsc -p tsconfig.json --checkJs`:

- 106 files still on `notYetChecked`, 124,673 lines, 6,540 errors. 487 files are already checked.
- Turning the check on for these files adds no errors to files already checked.
- No open pull requests, and main's browser run is green.
- 14 of the 106 are over 2,000 lines and hold 56,285 lines between them.
- `main` does not require a branch to be up to date before it merges, so pull requests side by side do not force each other to rerun.

First measured on Dec 1 at `e33ae954`: the same 106 files, 6,531 errors. The 226 commits between moved the total by 9 and no cause by more than 6, so the plan did not change.

## Where the errors come from

Most errors are one missing declaration reported many times.

| Cause                                                                                                   | Errors | Fixed by                                    |
| ------------------------------------------------------------------------------------------------------- | -----: | ------------------------------------------- |
| A name another file sets (`CmEditActions`, `AssignRubricGrading`, `MObserve`) has no declaration        |  1,258 | 154 one-line files in `types/globals/`      |
| A file's own state variable starts as `null` or `[]` with no type (`let S = null`), read as "never"     |  1,514 | A type on each of 224 variables             |
| A value that may be null (1,582 of these are the same state variables; 295 are page lookups)            |  1,877 | The same types, plus a cast at each lookup  |
| A page element used as a specific kind (`.value`, `.focus()`, `.closest()` on an event target)          |    574 | A cast, as the 182 already in checked files |
| A property read from `window` (79 names)                                                                |    200 | Declarations in `types/globals/`            |
| Everything else: wrong shapes passed or assigned, a function reassigned, an untyped object's properties |  1,117 | One at a time                               |

So about 4,850 of 6,540 errors (74%) go away with about 750 declarations. The rest are single fixes.

### Errors a comment cannot fix

125 errors in 35 files need the code looked at, and most need a line of running code changed:

- **89 that no comment fixes:** a function that is assigned again after it is declared (59, 23 of them in `teacher/report-blocks.js`), a variable declared twice with two types (12), a name declared twice (11), a check that is always true or can never match (7).
- **44 that may be real bugs** (8 are also in the 89): a call that passes arguments the function does not take (21, ten in `teacher/report-sheets.js`), arithmetic or a comparison on something that is not a number (12), a check that is always true (5), a comparison that can never match (2), a comment the checker cannot read (3), a name declared twice (1).

53 of the 125 are in Reports and comments: 49 in its nine larger files and 4 in two of the small files.

## The 14 big files

`scripts/split/state.mjs` and `map.mjs`, run without writing, on each (Dec 2 2026). A section is "loosely tied" when it is 150 lines or more and shares 12 or fewer names with the rest of its file.

| File                              | Lines | Kind         | Variables to gather |       Lines in loosely tied sections |
| --------------------------------- | ----: | ------------ | ------------------: | -----------------------------------: |
| `shared/data.js`                  | 9,837 | Plain script |                none |                                    0 |
| `teacher/comment-bank.js`         | 8,470 | One closure  |                   3 |                                1,894 |
| `teacher/report-questionnaire.js` | 7,152 | One closure  |                  32 |                                    0 |
| `teacher/page-gradebook.js`       | 4,464 | One closure  |                  34 |                                  177 |
| `teacher-mobile/tab-grade.js`     | 3,587 | One closure  |                   0 | 940 (The list) or 2,595 (The grader) |
| `teacher/page-student.js`         | 3,113 | One closure  |                  17 |                                  497 |
| `teacher/ui.js`                   | 2,807 | Plain script |                none |                                1,302 |
| `s/page-view.js`                  | 2,724 | One closure  |                   0 |                                  153 |
| `s/app.js`                        | 2,709 | One closure  |                  16 |                                  745 |
| `teacher/page-assignments.js`     | 2,644 | One closure  |                   0 |                         split Nov 26 |
| `teacher/report-blocks.js`        | 2,374 | One closure  |                   0 |                                  650 |
| `teacher/page-reports.js`         | 2,184 | One closure  |                  25 |                                    0 |
| `s/send.js`                       | 2,128 | One closure  |                  10 |                                  309 |
| `shared/data-student-work.js`     | 2,092 | Plain script |                none |                                  193 |

What this says:

- **Seven files have variables to gather** (137 in all): the variables behind most of the "never" and "may be null" errors. Gathering them after they were typed would mean typing them twice, so a gather comes before its file's types.
- **Six already use the name `state`**, so the tool is run with `--name pageState` (tried; it works).
- **The tangled files have no clean cut.** A typical large section of `report-questionnaire.js` shares 43 names with the rest of the file, of `page-reports.js` 32, of `shared/data.js` 26. None has a large section that shares 12 or fewer.
- **Three are plain scripts, not one closure** (`shared/data.js`, `teacher/ui.js`, `shared/data-student-work.js`). `state.mjs` and `cut.mjs` stop on them; only `map.mjs` reads them.

## What a cut costs

Tested Dec 1 2026 with two small files and the project's compiler settings.

- **A piece cut from a closure file** is handed the main file's functions through `configure(h)`, as untyped variables (`teacher/assign-returns.js` is one). The checker still catches a name the piece cannot reach. It no longer catches a call across the cut with the wrong number of arguments or the wrong shape. A section that shares 43 names gives up that check on all 43.
- **The state object keeps its type across a cut**, if the piece says so: a `@typedef` in one script file is known in every other, so the piece's `pageState` takes one line (`/** @type {PageState} */`).
- **A piece cut from a plain script loses nothing.** Its functions are global names, and the checker checks a call from another file as it does inside one. What can change there is the order the files' top-level lines run in.

So a cut is worth it where few names cross, and costs most in exactly the files that are most tangled.

## Rules for every pull request here

1. **A type-check pull request changes no running code, and a tool proves it.** It adds comments (`@type`, `@typedef`, `@param`), casts and declaration files. `scripts/split/same-program.mjs --prove origin/main` reads each changed file before and after, sets comments and brackets aside, and fails unless the two programs are the same. The pull request says it passed. The reviewer runs it again and does not read the diff for this.
2. **A change to running code gets its own pull request first.** That covers the 125 errors above. A real bug's pull request has a test and says what a teacher or student saw. One that changes how code is written and not what it does (a reassigned function, a name declared twice) says so. The type-check pull request for that file follows.
3. **A gather or a cut is its own pull request, and carries its proof.** `state.mjs --prove origin/main` or `cut.mjs --prove origin/main` passes, and the pull request says so. Nothing is retyped by hand in one. A gather raises the file's line limit by hand, with the reason (DECISIONS expects this).
4. **No silencing.** No `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, and no cast to `any` to make an error go away. App code has two `@ts-expect-error` today; this plan adds none. A name another file sets is declared `any` in `types/globals/`, as 163 of the 225 there are now (see "What this does not do").
5. **State gets a named type.** In a gathered file the one object gets one `@typedef` with every field. In any other file `let S = null` becomes `/** @type {SendState | null} */`. This is where most of the value is: the checker then knows every field. A type's name starts with its file's name (`SendState`, `GradebookPageState`), because a `@typedef` in one script file is known in every other and two with one name clash.
6. **One builder per area, start to finish**, checked by a reviewer who did not write it.
7. **A busy file's steps happen in one sitting.** Its fixes, gather and types each touch lines all through the file, so a feature branch open across them will conflict. No other builder is in that file until its types merge.

## Phase 1: every file type-checked

### 1. Declarations, the list and the proof (one pull request)

- 154 missing names and 79 `window` properties declared in `types/globals/`, each at its owner's path. Clears 1,458 errors and touches no app file, so it conflicts with nothing.
- `scripts/typecheck-ratchet.json` becomes one list per lane (`scripts/typecheck-ratchet/<lane>.json`: the small files, the pilot, and one for each area). Today every pull request that checks a file edits the same sorted list, and two that remove neighbouring lines conflict, which costs a 15-minute rerun. With a list per lane, the pull requests below never share a file.
- `scripts/split/same-program.mjs`, with tests: the proof rule 1 needs. Tried as a sketch: comments and casts pass; one added guard fails.
- The three files left with no errors move over here: `teacher/dash-class-manager.js` (261 errors, all missing names), `teacher/qr-slips.js` (2, both missing names) and `s/page-work.js` (none).

After this step `teacher/page-assignments.js`, the busiest file on main (45 commits in 7 days), drops from 522 errors to 34.

### 2. The small files

49 files with 20 or fewer errors left after step 1, once the two that moved in step 1 are set aside: 332 errors, about 25,000 lines. Their code changes first (rule 2), in one pull request; then their types in one. `s/page-view.js` is the only one with 5 or more commits in the last week; it goes last.

### 3. One pilot area, to measure the pace

**Shared screens** (`shared/obs-capture.js`, `shared/work-wall.js`): 223 errors, 3,136 lines, 3 commits in 7 days. It is quiet and has every kind of error, five of the 125 among them. Its time and token cost per error sets the schedule for the rest. No estimate is given before this is measured.

### 4. The areas, quietest first

Each area runs in this order, skipping a step it has nothing for:

1. **Fixes**: the area's share of the 125, in one pull request (rule 2).
2. **Gather**: one pull request for the area's files that have variables to gather.
3. **Types**: one pull request for every file in the area.

Areas share no files, and because names between files are `any`, typing one area cannot raise errors in another. They can run side by side.

| Area                           | Files | Errors |  Lines | Commits in 7 days | Of the 125 | Files to gather                                                 |
| ------------------------------ | ----: | -----: | -----: | ----------------: | ---------: | --------------------------------------------------------------- |
| Dashboard and Class Settings   |     3 |    112 |  1,384 |                 5 |          0 |                                                                 |
| Gradebook                      |     5 |    429 | 10,067 |                 6 |         17 | `page-gradebook.js`                                             |
| Phone                          |     7 |    800 |  9,237 |                 8 |          7 |                                                                 |
| Student pages and observations |     6 |    412 |  9,103 |                10 |          5 | `page-student.js`                                               |
| Data layer and sign-in         |     6 |    496 | 16,808 |                18 |          8 |                                                                 |
| App frame                      |     2 |    264 |  3,362 |                20 |          9 |                                                                 |
| Student page                   |     8 |    864 | 10,696 |                32 |          1 | `s/app.js`, `s/send.js`                                         |
| Assignments and rubrics        |     6 |    409 |  8,475 |                50 |          7 |                                                                 |
| Reports and comments           |     9 |    941 | 26,054 |                50 |         49 | `report-questionnaire.js`, `page-reports.js`, `comment-bank.js` |

### 5. Close

The lists are empty. The ratchet drops `notYetChecked` and requires `// @ts-check` on every file. `docs/testing.md` loses "a file still on `notYetChecked` is not type-checked". Colin's rule now holds for every file.

## Phase 2: cut the big files where the cut is clean

Starts after step 5. A section leaves its file when it is loosely tied (the table above); the piece types the state object it is handed. No line-count target: DECISIONS, "Size limits for new code", says "No line count impresses on its own."

**Closure files, one pull request each, most lines first:**

| File                          | Lines that leave | Sections                                                                 |
| ----------------------------- | ---------------: | ------------------------------------------------------------------------ |
| `teacher/comment-bank.js`     |            1,894 | Competencies as Skills, The Class's Lines, Generate, the top of the file |
| `teacher-mobile/tab-grade.js` |     940 or 2,595 | The List and The Grader part company; four names cross                   |
| `s/app.js`                    |              745 | Demo Mode's three answers                                                |
| `teacher/report-blocks.js`    |              650 | Curricular Competencies table, Proficiency                               |
| `teacher/page-student.js`     |              497 | Overview tab                                                             |
| `s/send.js`                   |              309 | Demo Mode's sample, Unsend and Replace                                   |

`teacher/page-gradebook.js` (177 lines) and `s/page-view.js` (153) have one loosely tied section each. Those leave when someone next works in the file.

**Plain scripts.** `cut.mjs` and its proof take a plain top-level script (`scripts/split/plain.mjs`, whose header lists what the proof establishes and refuses); on `shared/data.js` it proves a piece that loads just before the main file and holds only functions and plain values, and refuses the pieces that hold start-up. Then `teacher/ui.js` gives up 1,302 lines in five sections (Colour Popover, Help Panel, Report a Problem, the Sidebar, Roster Annotations).

**`shared/data.js`: decided by Colin on Dec 3, cut by subject.** It is the file pull requests collide on most (98 commits in 30 days) and has no loosely tied section, but it is a plain script, so cutting it along its sections loses no checking, and two files collide less than one. Colin decided on Dec 3 to cut it by subject, one subject per pull request. Each move merges only on the plain-script proof (`node scripts/split/cut.mjs shared/data.js --prove origin/main --piece <new file>`) and its re-run in CI: the pull request's head commit names the move in a line `Split-proof: shared/data.js -> <new file>`, and the checks job proves the merge against main and proves it again on main after the merge. The class-loading slice (the data layer's start-up, lines that run when the page loads) also gets a Fable review before it merges.

**Not cut by this plan:** `teacher/report-questionnaire.js` and `teacher/page-reports.js`. Splitting them means untangling them first, which changes running code and is design work with its own plan. `teacher/page-assignments.js` was split on Nov 26 and is left. The other 63 unchecked files over 400 lines are split when someone next works in them, as now.

## Running Phase 1 overnight

Written Dec 1 2026 for the first night. It holds for any unattended run of this plan.

### Before it starts

1. **The Mac is plugged in with the lid open.** The builders and every test they run before a push are on this Mac, and a closed lid sleeps them. CI itself runs on GitHub only; the Mac's two runners were removed on Dec 1. Only Colin can do this.
2. **Main's browser run is green**, and no other pull request is waiting to merge into the files of step 1.
3. **Errors are measured again** at the commit the run starts from. This plan's numbers are from `30426cd7` (Dec 2 2026).
4. **Other chats are checked.** An area another session is working in tonight is left out of tonight's list.
5. **The usage card is read**, for the account the run is on, and the stop line below is set against it.

### The pipeline

One session keeps the list. Builders do not choose their own order.

- **Step 1 goes alone and must merge first.** Every later pull request needs its lists and its proof tool. It carries this plan, so builders read it from their own commit.
- **Then lanes, three at a time.** A lane is one builder and one set of files: the small files, the pilot, or one area. Inside a lane the pull requests go one after another (fixes, gather, types), each opened only when the one before has merged.
- **One list file per lane, not per area** (`scripts/typecheck-ratchet/small-files.json`, `pilot.json`, one per area). The small files come from every folder, so a list per area would have the small-files pull request edit every area's list.
- **A type's name starts with its file's name** (`SendState`, `GradebookPageState`). A `@typedef` in one script file is known in every other, so two lanes that each named one `PageState` would both pass alone and fail together on main.
- **A builder is done when its pull request has merged**, not when it opens. It waits on its own run, and deals with a red check as `docs/testing.md` says ("A red check"): read, reproduce on the Mac, sort, fix once, push once.
- **Before its last push a builder merges `origin/main` once** and runs both type checks. They take under a second and catch what another lane merged.
- **One heavy job on the Mac at a time** (a full browser run). Each builder has its own port and its own scratch folder.
- **A pull request the proof passes on skips the browser run on the Mac.** `same-program.mjs` shows the program is the same, so the browser cannot behave differently; GitHub still runs the browser tests before the merge. This changes `docs/testing.md` ("every browser spec that loads a file you changed") for these pull requests only, and step 1 writes it there.

### What merges without Colin, and what waits

| Pull request                                                                      | Overnight                                                                 |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Declarations, lists, the proof tool                                               | Merges after an Opus review of the tool                                   |
| Types (the proof passes)                                                          | Merges; the session runs the proof again itself                           |
| Gather (`state.mjs --prove` passes)                                               | Merges; the session runs the proof again itself                           |
| A fix that changes how code is written and nothing a teacher or student could see | Merges after an Opus review and a full browser run on the Mac             |
| A fix that changes what anyone sees, a grade, or what is saved                    | Opened as a draft for Colin. Its file stays on the list; the lane goes on |
| Anything into `production`, the live database, an edge function                   | Never. This plan needs none                                               |

A file whose fix waits for Colin is left out of its area's types pull request and named in the morning report. One held file never holds its lane.

### The first run's order

1. Step 1.
2. The small files and the pilot, side by side.
3. Areas, three at a time, **the busy ones first**: Assignments and rubrics and Student page, with Phone beside them. At night nobody else is in those files, and the three hold only 15 of the 125 fixes between them. Then Dashboard and Class Settings, and Gradebook.
4. **Reports and comments: its fixes are written and its types are not started** until Colin has seen the fixes. It holds 49 of the 125.

Left out of the first run: every file `claude/missing-counts-as` changes (`shared/data.js`, `teacher/ui.js`, `teacher/page-student.js`, `s/page-view.js`, `s/student-data.js`, `shared/backup-restore.js`, `teacher/grading-setup-copy.js`). That takes out the Data layer and App frame areas until that branch lands.

### When the line stops

- **Main's browser run goes red.** Auto-merge is turned off on what is queued. One fix goes to the front. An unrelated failure gets one re-run, then is set aside (`@flaky`, an issue) and the line moves on.
- **The same kind of failure happens twice.** The lane stops, the cause is named and fixed for every lane, then it restarts.
- **A proof fails twice on one file.** The file is set aside and named in the report. Nothing is forced past a proof.
- **Usage reaches the stop line: 70% of the week.** Builders finish the pull request they are on and start nothing new.
- **The Mac is sleeping, or `git` fails with the developer-tools message.** The run stops and says so; it does not fall back to GitHub to find failures.

### What is on disk

- **The run sheet** (`typecheck-run-sheet.md` in the project folder): one file outside the repo's commits, with every lane, each pull request's number and state, and what is held. The session rewrites it at every change, so a session that is cut off can be picked up from it.
- **The pace**: for each merged pull request, errors cleared, minutes from start to merge, and usage before and after. This is the measurement the pilot was for.
- **The morning report** (`NIGHT-REPORT-<date>.md` in the project folder): what merged, what is a draft waiting for Colin and why, what was set aside, what is unfinished, the pace, and usage spent. Nothing is called done that is not merged.

### Models tonight

The session that keeps the list runs on Opus: it reads results and starts builders, and the Data layer (the one Fable review) is not in tonight's list. Builders are Sonnet; reviews of fixes and of the proof tool are Opus.

## How many pull requests

- **Phase 1:** 27 as planned. Types 12 (declarations, small files, the pilot, nine areas); gathers 4 (Gradebook, Student pages, Student page, Reports); fixes up to 10 (small files, the pilot, and one for each area but Dashboard and Class Settings); the close 1. Expect 5 to 9 more: a fix that waits for Colin is a draft of its own, and each lane with a held file needs a second types pull request once the fix lands. So about 32 to 36.
- **The first night, if every lane finishes:** 17. Step 1; small files 2; the pilot 2; Assignments and rubrics 2; Student page 3; Phone 2; Dashboard and Class Settings 1; Gradebook 3; Reports and comments' fixes 1, as a draft. The longest chain is 9 pull requests one after another (step 1, then a lane of 2, then two lanes of 3), which is over two hours of waiting on browser tests before any building time. How many finish in a night is not known until the first few are timed.
- **Phase 2:** 8 as planned (six closure files, the cutter's plain mode, `ui.js`), more if `shared/data.js` is cut.

Each waits about 15 minutes on the browser tests.

## Work in flight that touches these files

`claude/missing-counts-as` (built Nov 30 and pushed Dec 1 as one unreviewed commit; on Dec 2 it still has no pull request and its migration is not applied) changes `shared/data.js`, `teacher/ui.js`, `teacher/page-student.js`, `s/page-view.js`, `s/student-data.js`, `shared/backup-restore.js` and `teacher/grading-setup-copy.js`. It lands before the Data layer, App frame and Student pages areas, or rebases after them. Other local branches touch unchecked files too; before an area starts, each is checked for whether it already merged.

## What this does not do

After Phase 1 every file is checked inside itself. Calls between files are still unchecked wherever the name is declared `any` (163 of 225 today, plus the 154 this plan adds). Giving those real types is a second job, sized after this one. It is where a call with the wrong arguments between two files would be caught, and it would give back what a closure-file cut costs.

It also leaves `strict` off (`strictNullChecks` is on). Turning on `noImplicitAny` is a third job.

## Models

- Step 1's declarations and lists: Sonnet. Mechanical, and a test holds the rule (`tests/globals-split.test.js`).
- The two proof tools (`same-program.mjs`, the cutter's plain mode): Opus. A proof that is wrong passes bad changes.
- Fixes: Sonnet builds; Opus reviews. Fable, and Colin's review, where a fix touches what `shared/calc.js` is given or what is saved.
- Gathers, types and cuts: Sonnet. The tools do the proving; the builder names the state's shape and picks the sections.
- Reviews: Opus, running each proof again.

## The council's review (Dec 1 2026)

Readings of published views, not anyone's opinion of FullVision. Five changes came out of it, all applied above:

1. "No behaviour change" is proved by a tool, not by a reviewer reading the diff (Fowler; Titus Winters on large mechanical changes: review the tool).
2. The 89 errors a comment cannot fix are named, and go first in their own pull requests with the 44 possible bugs (Nygard: this is the only place behaviour moves).
3. Type checking finishes before any cut (Humble and Forsgren: deliver the rule first, in small batches; Michael Feathers: lean on the compiler before moving code).
4. What a cut costs is written down: checking on the functions that cross it (found by reading `assign-returns.js`).
5. Sections leave by how few names they share, not to reach a line count (John Ousterhout: a piece tied to its parent by 43 names is the same module in two files).

Where they split: Ousterhout would not cut a tangled file at all; Humble and Forsgren would, because two files collide less than one. That is the open `shared/data.js` question. Dan Vanderkam's point stands as the second job: the `any` names between files are the weak point. Stripe and Airbnb moved to types by marking every error to ignore and burning the marks down; rule 4 stays because three quarters of the errors here come from about 750 declarations.
