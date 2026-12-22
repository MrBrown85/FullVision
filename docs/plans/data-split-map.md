# Splitting data.ts: The Map

`shared/data.ts` is 5,314 lines. The rebuild keeps the data layer (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`), and the build plan splits this file by moves only, with a map first. This is that map: what the file holds, what each part leans on, who reads it, and the order.

Written Dec 22 2026 from the code, not from memory. `scripts/split/module-map.mjs` reads the file and every app file that uses it; `docs/plans/data-split-map.json` named the part each name went to, in the order the parts moved, and `tests/data-split-map.test.js` failed when the two disagreed. Both went with the last part (they are in the history of pull requests 2916 to 2920).

**Where it stands:** done, Dec 22 2026. Every part has moved and `data.ts` is 370 lines. Two parts were cut in two so that no new file passes 400 lines (17 and 22, below), and part 4 stayed. `tests/load-order.test.js` holds the order these files load in. The numbers below are the map as drawn, before any move.

```bash
node scripts/split/module-map.mjs shared/data.ts
node scripts/split/load-order.mjs shared/data.ts
```

## In Short

1. **The file has no page parts left.** The earlier splits (pull requests 2326 to 2341) took those out: assessments, rubrics, observations, quizzes and the rest are in 74 `shared/data-*.ts` files already. What is left is the engine every page runs on: the cache, opening a class, the save path, ids made on the device, and live changes.
2. **So no page takes a part.** The build plan says "each page takes its part." Nothing here belongs to one page. This map orders the split by risk instead: what nothing leans on first, the save path and class loading last.
3. **It is one knot.** 17 of the 23 parts lean on each other, directly or through others. They can still be separate files, because they only call each other after everything has loaded. Two statements in the whole file need another part as they load (the class list and the term rating's save, below).
4. **It comes apart into 23 files, none over 377 lines,** inside the 400-line limit for a new file. About 272 lines stay in `data.ts` until the old pages go.
5. **The old cutting tool cannot do it.** `scripts/split/cut.mjs` reads classic scripts, and `data.ts` is now a TypeScript module. The new tool is `scripts/split/cut-module.mjs`. It came with the first group.
6. **207 other files use these names** (99 desktop, 96 shared, 11 phone, and the new app's door). All but three read them from the global table, not through an import. No move changes what any of them reads.

## The Parts

In the order they move. **Leans on** is the other parts of `data.ts` it calls or reads. **Read by** counts the files outside `data.ts` that use one of its names.

### A. What Nothing Leans Back On (453 lines), Moved Dec 22 2026

| #   | New file                     | Lines | What it holds                                                                                                                                         | Leans on | Read by                        |
| --- | ---------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------ |
| 1   | `data-state.ts`              | 150   | The copy of every class in memory (`_cache`), the storage keys, who is signed in, whether the server is in use or in trouble, this tab's recent saves | Nothing  | 32 shared, 1 desktop           |
| 2   | `data-server-baseline.ts`    | 113   | What the server last sent for each field, so a save sends only what changed (`_serverState`, `_rememberServerState`, `_keptText`)                     | Nothing  | 25 shared                      |
| 3   | `data-lookups.ts`            | 115   | Finding an assessment, its rubric and a criterion by id; what a score's key means (`scoreKeyInfo`)                                                    | 1        | 20 desktop, 13 shared, 3 phone |
| 5   | `data-dibels.ts` (it exists) | 19    | The reading benchmark's three windows and four fields. The file is 120 lines and has room                                                             | Nothing  | 2 desktop, 2 shared            |
| 6   | `data-resources-state.ts`    | 56    | Handouts and Links: its limits and what it remembers between reads                                                                                    | Nothing  | 1 shared                       |

### B. Reading (1,473 lines), Moved Dec 22 2026

| #   | New file                        | Lines | What it holds                                                                                                                               | Leans on                       | Read by                        |
| --- | ------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------ |
| 8   | `data-local-copies.ts`          | 278   | Reading and writing the copies kept on the device (`_safeParseLS`, `_safeLSSet`, `_readCopy`, `_saveCopy`, `_saveCourseField`)              | 1, 2, 3, 9, 12, 13, 14, 15, 23 | 50 shared, 1 phone             |
| 9   | `data-course-list.ts`           | 73    | The class list's reading and saving (`loadCourses`, `saveCourses`), the teacher's settings, the class that is open, whether it is archived  | 1, 8                           | 66 desktop, 25 shared, 7 phone |
| 10  | `data-from-server.ts`           | 193   | The server's roster, assessment and score rows turned into the app's shapes                                                                 | 4                              | 2 shared                       |
| 11  | `data-gradebook-from-server.ts` | 336   | A class's gradebook from the server, put into the cache (`_v2GradebookToCache`, `_gradebookCellsToScoreCache`, `_hydrateAssessmentDetails`) | 1, 3, 8, 10                    | 2 shared                       |
| 12  | `data-returned-read.ts`         | 301   | Draft and Returned: what students have been shown (`getReturnedScores`), and Preview as Student's "today"                                   | 1, 3, 4                        | 10 shared, 1 desktop           |
| 13  | `data-sync-status.ts`           | 292   | Saves under way, the sync dot's state, the save problem, the sign-in kept while a long form is open                                         | 1, 8, 9, 22, 23                | 37 shared, 3 desktop, 2 phone  |

### C. Live Changes (636 lines), Moved Dec 22 2026

| #   | New file                  | Lines | What it holds                                                                                                                                  | Leans on                            | Read by  |
| --- | ------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------- |
| 14  | `data-other-tabs.ts`      | 115   | Telling the teacher's other tabs about a change or a new id, and hearing them                                                                  | 1, 8, 9, 15, 19                     | 6 shared |
| 15  | `data-server-changes.ts`  | 332   | Changes arriving from the server: the subscription, waiting for a quiet moment, the reload, telling its own echo apart, coming back to the tab | 1, 9, 23, and the redraw that stays | 9 shared |
| 16  | `data-local-to-server.ts` | 189   | Moving a class made on this device to the server (`_moveCourseDataLocalToCanonical`, one function of 167 lines)                                | 1, 2, 8, 9, 12, 22                  | None     |

### D. The Save Path (1,745 lines), Moved Dec 22 2026

Two parts were cut in two as they moved. With its imports and bridge lines, part 17 would have been 414 lines and part 22 about 410. The table of which parameter holds which kind of id (53 lines) went to `data-id-kinds.ts`, ahead of part 17; what a failed call means (a function the server does not have, a sign-in that has run out; 91 lines) went to `data-server-errors.ts`, ahead of part 22.

| #   | New file                   | Lines | What it holds                                                                                                                                | Leans on                               | Read by                       |
| --- | -------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------- |
| 17  | `data-pending-ids.ts`      | 377   | Ids made on the device that wait for their server id: the id map, the creates still waiting, which ids may be sent                           | 1, 8                                   | 52 shared, 3 desktop, 1 phone |
| 18  | `data-rekey-rows.ts`       | 247   | Rewriting one id in each kind of saved copy                                                                                                  | 1, 2, 3, 8, 14                         | 2 shared                      |
| 19  | `data-rekey.ts`            | 182   | `_rekey`: one id changed everywhere at once (one function of 179 lines)                                                                      | 14, 17, 18, and the redraw that stays  | 1 shared                      |
| 20  | `data-created.ts`          | 247   | What happens when a create lands, or is given up; the save queue's events                                                                    | 1, 6, 8, 9, 13, 14, 16, 17, 18, 19, 21 | 10 shared                     |
| 21  | `data-refused-writes.ts`   | 251   | A save the server refused: the field goes back to what the server has                                                                        | 1, 2, 3, 13, 17, 20                    | 4 shared                      |
| 22  | `data-server-calls.ts`     | 371   | Calling the server: the sign-in guard, the Demo Mode check, the save queue's door (`_writeRpc`, `_rpcOrNoop`), `window.v2`, Report a Problem | 1, 13, 15, 17, 20, 21                  | 67 shared, 14 desktop         |
| 7   | `data-term-rating-save.ts` | 70    | `v2.saveTermRating`, the term rating's save. It adds to `window.v2` as it loads, so it moves after part 22                                   | 13, 17, 22                             | Called through `window.v2`    |

### E. Opening a Class (348 lines), Moved Dec 22 2026

| #   | New file                | Lines | What it holds                                                                                       | Leans on                | Read by                       |
| --- | ----------------------- | ----- | --------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------- |
| 23  | `data-class-loading.ts` | 348   | `loadClass`, `initData`, loading the other classes ahead of time, a load that fails and its retries | 1, 8, 9, 11, 13, 15, 22 | 12 shared, 9 desktop, 1 phone |

### What Stays in data.ts

About 272 lines, with the file's imports above them: 370 in all.

- **Redrawing after a change** (`_invalidateAndRerender` and the press and focus checks beside it, 133 lines). Its first two lines tell the new app that data changed. The rest redraws the old desktop and phone pages, and goes when they do (Stage 15).
- **Seven listeners added as the file loads**: the pointer and wheel listeners on the page, two for `fv:id-rekeyed`, two for the window's `load`, and one for the other tabs' returned grades. Other files listen for the same events (`fv:id-rekeyed` in two more shared files, `pointerdown` in 30), and listeners run in the order they were added. Moving one could change that order, so they stay where they are. The file's own comment at the student-work listener says the same.
- **`GB` and `_mobileRerender`**, the old pages' handles (20 lines).
- **Today's date in the class's time zone** (`courseToday`, `courseDayOf`, 53 lines; it was part 4). It asks `typeof COURSES` before it reads the class list. In another file that would be one more check for a name from another file, a count that may only fall (`scripts/debt-counts.mjs`). It can move when `COURSES` is imported and the check goes.
- **`COURSES` and the line that fills it** (`COURSES = loadCourses()`), which reads five other parts as the file loads. Here it runs after all of them.
- **`_studentWorkRekeyed`** (42 lines), which its listener calls. `data-student-work.ts` is over its limit and cannot take it.

## The Order

Colin said yes to this order, and to doing all of it in Stage 3, on Dec 22 2026 ("Split it all now").

The groups went in three pull requests (2917, 2919 and 2920), each on top of the one before. Inside a pull request each part is its own commit with its own proof, so a part that goes wrong is one revert.

| Pull request | Holds                                                                               | Extra review                                                                                    |
| ------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1            | The cutting tool, its proof, A (1, 2, 3, 5, 6) and B (8 to 13)                      | None                                                                                            |
| 2            | C, parts 15, 14, 16                                                                 | None                                                                                            |
| 3            | D (parts 17, 18, 19, 21, 20, 22, 7: the save path) and E (part 23, opening a class) | Fable read it before it merged, as the build plan asks for the save queue and for class loading |

**The order is the load order.** The new files load in the order they moved, and `data.ts` loads last. A new file imports only from files that moved before it. A name still in `data.ts`, or in a part that moves later, it reads from the global table, where all of them are today. So no two files import each other, and nothing loads earlier than it did. That is why three pairs swapped places from the tables above (15 before 14, 21 before 20, 7 after 22), and why three small functions changed part: `_saveProblemChanged` to part 1, `_loadProblem` and `_savedCopyDescription` to part 13.

The save path and class loading are where a slip costs a teacher's marks, so they move last, by which time the tool has moved 13 parts without trouble.

**All three belong in Stage 3,** before the next page starts. Every later page runs on the same engine, and the build plan allows one split of this file at a time, so a split left for later holds up two page tracks.

## The Gradebook's Part

The build plan says a page is done when "its part of `data.ts` is in its own file." The Gradebook has no part of its own. Through the door it reads twelve names from five parts and what stays:

| Part                        | Names the door reads                                                          |
| --------------------------- | ----------------------------------------------------------------------------- |
| 3, `data-lookups.ts`        | `scoreKeyInfo`                                                                |
| `data.ts`, what stays       | `courseToday`, `COURSES`                                                      |
| 5, `data-dibels.ts`         | `DIBELS_PERIODS`                                                              |
| 9, `data-course-list.ts`    | `getActiveCourse`, `isCourseArchived`                                         |
| 13, `data-sync-status.ts`   | `getSaveProblem`, `getSyncDotState`, `retryFromSyncDot`, `isSupabaseDegraded` |
| 23, `data-class-loading.ts` | `loadClass`, `initData`                                                       |

Everything else it does (a score saved, a class opened) runs through the rest. So for the Gradebook that line of the plan is met when all five pull requests are in.

## How a Move Is Done

A move is made by script and proved by script. Nobody retypes code.

```bash
node scripts/split/cut-module.mjs shared/data.ts --plan docs/plans/data-split-map.json --part data-state.ts --about "What it holds."
node scripts/split/cut-module.mjs --prove origin/main
```

1. **The text does not change.** A part's statements go to the new file as they are, with the comments and types above each. A declaration another file now needs gains `export`, and that is all.
2. **What the new file imports.** Whatever its statements used through `data.ts`'s own imports, which by then includes the parts that moved before. Never `data.ts` itself: the new file loads first, and an import back would run `data.ts` before it. A name still in `data.ts` is read from the global table. The script refuses the cut if that name is not on the table, or if the part reads it as it loads.
3. **Names with a getter and setter are never imported.** Those 63 names are read and set by their bare name, as every other shared file reads them today (`scripts/modules/rules.mjs`, SHARED_VARIABLES and TEST_SEAMS). That is how four variables keep working when the part that sets them is not the file that holds them: `_outboxRefused`, `_initPromise`, `_preloadFull` and `_movingClass`. The plan's check refuses a part that sets another's variable with no setter. It also refuses a part whose move would turn a `typeof` check of a name in the same file into a check of another file's name.
4. **The bridge lines move with their names.** Each new file ends with the lines that put its names on the global table, the same names in the same shape (a plain line, or a getter and setter). No move adds a global name, and none takes one off: those come off last, as the build plan says.
5. **The type declarations follow.** Each name's line in `types/globals/shared/data.d.ts` goes to the new file's own declarations and points at it.
6. **The limits follow.** A long function's entry in `tests/size-baseline/shared/data.ts.json` goes to the new file's baseline, and the file's own number comes down (`node scripts/size-limits.mjs --update`).
7. **The file lists gain a line,** right before `data.ts`: `teacher/entry.js`, `teacher-mobile/entry.js`, `data-api/layer.ts` (held to the phone's list by `tests/door.test.js`), `scripts/eval/app.mjs`, `scripts/lint-ratchet.mjs` and `docs/ARCHITECTURE.md`. `tests/helpers/data-files.js` finds a `shared/data-*.ts` file by its name.
8. **Every other file's import of a moved name points at the new file,** and so does every `import('…').Name` of one.
9. **The proof.** `--prove` reads every app file the branch changed, as it was on main and as it is now. Every top-level statement, bridged name and getter-and-setter those files held is in them now, as many times, node for node, with nothing new, and each file's statements keep their order. Imports and `export` are left to the type check and the lint. CI runs the proof on every pull request whose title starts with "Split:". Then the whole unit suite and the browser tests, with no test edited except where it names a file.
10. **The load order is checked.** `node scripts/split/load-order.mjs shared/data.ts` follows every statement that runs as these files load, through every function it could call in whichever file, and lists each name reached before its file has put it on the global table. `tests/load-order.test.js` holds it on every pull request.
11. **The list shrank.** Each part came off `docs/plans/data-split-map.json` in its own commit. When only `data.ts` was on it the split was done, and the list and its test went.

## What Could Go Wrong

- **A statement that runs as `data.ts` loads can reach back into it.** Group B found one. On a device with no class list, `data.ts` saved one beside `COURSES`, about 600 lines above its bridge. The save calls functions that are now in other files, and those read `data.ts`'s names from the global table, which was not filled yet: the app would have stopped while opening. The save now runs right after the bridge (pull request 2918), and the load order check (step 10 above) fails on any statement like it.
- **Two statements read another part as the file loads.** `COURSES = loadCourses()` reads parts 8, 9, 13, 17 and 23, so it stays in `data.ts`, which loads after all of them. The term rating's save adds itself to `window.v2`, so its file moves after the one that makes `v2`. The plan's check and the cutting tool both refuse any other: a part may not read, as it loads, a name from a file that loads after it.
- **Nine pairs of parts need each other** (the script lists them). Each is one function calling another later, through the global table or an import of an earlier file.
- **A test that spies on a function** with `vi.spyOn(globalThis, …)` sees calls from other files and not from the function's own file. After a move, calls that were in its own file are in another. The module rules found no test that relies on this (Dec 11 2026); the unit suite is the check.
- **Untying the knot is not part of this.** Making the parts stop calling each other (an event in place of a call back) changes code, so each is its own pull request with its own tests, after the switch.

## The Other Long Files

`data.ts` is not the only long file in the data layer, and these ones do belong to pages. The build plan leaves them for Stage 15; this is a first sorting, to confirm when each page's list is written.

| Page (stage)                   | Files over 400 lines                                                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gradebook (3)                  | `data-scoring.ts` 841, `data-server-rows.ts` 742, `data-draft-returned.ts` 543                                                                                                            |
| Grader and Add Work (4)        | `data-student-work.ts` 2,362, `photo-queue.ts` 1,537, `data-reflect.ts` 1,020, `data-revisions.ts` 1,005, `data-feedback-live.ts` 829, `data-markup.ts` 423                               |
| Student (6)                    | `data-student-cards.ts` 826                                                                                                                                                               |
| Observations and Bulletins (7) | `data-bulletins.ts` 1,499, `data-observations.ts` 1,451, `data-bulletins-queue.ts` 890                                                                                                    |
| Assignments (8)                | `data-rubrics.ts` 964, `data-resources.ts` 892, `data-assessments.ts` 678, `data-handout-files.ts` 629, `data-group-rows.ts` 476                                                          |
| Quizzes (9)                    | `data-quizzes.ts` 1,164                                                                                                                                                                   |
| Class Settings (10)            | `data-learning-map.ts` 947, `data-courses-terms.ts` 670, `data-config-settings.ts` 532, `data-categories.ts` 509                                                                          |
| Reporting (11)                 | `data-report-notes.ts` 676, `data-term-ratings.ts` 453                                                                                                                                    |
| Every page (the engine)        | `offline-queue.ts` 1,882, `data-class-bundle.ts` 796, `data-rpc-wrappers.ts` 711, `data-landing.ts` 551, `data-shape-upgrades.ts` 434, `data-utilities.ts` 422, `data-map-helpers.ts` 413 |

`calc.ts` (5,859 lines) is grade math: it waits for Colin's review, after the switch.
