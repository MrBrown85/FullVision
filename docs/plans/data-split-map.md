# Splitting data.ts, and the Next Long Files

`shared/data.ts` was 5,314 lines and is 370 since Dec 22 2026: its 23 parts are the `shared/data-*.ts` files that say "Moved from shared/data.ts" at the top, moved by script with no change to the text (pull requests 2916 to 2920; the map of the parts is in git history). This file is how such a split is done, what stayed and why, and which files are next.

```bash
node scripts/split/module-map.mjs shared/data.ts
node scripts/split/load-order.mjs shared/data.ts
```

**The order parts move in is the order they load in.** The new files load in the order they moved, and the file they left loads last. A new file imports only from files that moved before it, and reads any other name from the global table, so no two files import each other and nothing loads earlier than it did. `tests/load-order.test.js` holds it. Parts nothing leans on go first; the save path and class loading go last. Each part is its own commit with its own proof, so a part that goes wrong is one revert.

## What Stays in data.ts

About 272 lines, with the file's imports above them: 370 in all.

- **Redrawing after a change** (`_invalidateAndRerender` and the press and focus checks beside it, 133 lines). Its first two lines tell the new app that data changed. The rest redraws the old desktop and phone pages, and goes when they do (Stage 15).
- **Seven listeners added as the file loads**: the pointer and wheel listeners on the page, two for `fv:id-rekeyed`, two for the window's `load`, and one for the other tabs' returned grades. Other files listen for the same events (`fv:id-rekeyed` in two more shared files, `pointerdown` in 30), and listeners run in the order they were added. Moving one could change that order, so they stay where they are. The file's own comment at the student-work listener says the same.
- **`GB` and `_mobileRerender`**, the old pages' handles (20 lines).
- **Today's date in the class's time zone** (`courseToday`, `courseDayOf`, 53 lines; it was part 4). It asks `typeof COURSES` before it reads the class list. In another file that would be one more check for a name from another file, a count that may only fall (`scripts/debt-counts.mjs`). It can move when `COURSES` is imported and the check goes.
- **`COURSES` and the line that fills it** (`COURSES = loadCourses()`), which reads five other parts as the file loads. Here it runs after all of them.
- **`_studentWorkRekeyed`** (42 lines), which its listener calls. `data-student-work.ts` is over its limit and cannot take it.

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
