# Type-Checking, and Cutting the Big Files

Every app file is type-checked and strict mode is at 0 errors (Dec 2026); the files are `.ts`. `shared/data.ts` is cut into its parts (`docs/plans/data-split-map.md`). What is left is cutting the other big files where the cut is clean. The rebuild deletes the old `teacher/` screens at the switch (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`), so a cut there pays only until then.

## Rules for Every Pull Request Here

1. **A type-check pull request changes no running code, and a tool proves it** (`scripts/split/same-program.mjs --prove origin/main`). A change to running code is its own pull request first, with a test.
2. **A gather or a cut is its own pull request and carries its proof** (`scripts/split/state.mjs` or `scripts/split/cut.mjs`, `--prove origin/main`). Nothing is retyped by hand.
3. **No silencing.** No `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, and no cast to `any` to make an error go away.
4. **State gets a named type** with every field, named after its file (`SendState`, `GradebookPageState`).

## Left to Cut

A section leaves its file when it is loosely tied: 150 lines or more, sharing 12 or fewer names with the rest (`node scripts/split/map.mjs <file>`; measured Dec 2 2026, measure again first). A piece cut from a closure file is handed the main file's functions through `configure(h)`, and the checker no longer catches a wrong call across the cut.

| File                          | Lines that leave | Sections                                                                  |
| ----------------------------- | ---------------: | ------------------------------------------------------------------------- |
| `teacher/comment-bank.ts`     |            1,894 | Competencies as Skills, The Class's Lines, Generate, the top of the file  |
| `teacher/ui.ts`               |            1,302 | Colour Popover, Help Panel, Report a Problem, Sidebar, Roster Annotations |
| `teacher-mobile/tab-grade.ts` |     940 or 2,595 | The List and The Grader part company; four names cross                    |
| `s/app.ts`                    |              745 | Demo Mode's three answers                                                 |
| `teacher/report-blocks.ts`    |              650 | Curricular Competencies table, Proficiency                                |
| `teacher/page-student.ts`     |              497 | Overview tab                                                              |
| `s/send.ts`                   |              309 | Demo Mode's sample, Unsend and Replace                                    |

`teacher/page-gradebook.ts` (177 lines) and `s/page-view.ts` (153) have one loose section each; they leave when someone next works in the file. `teacher/page-reports.ts` is too tangled to cut without changing running code.

**`teacher/report-questionnaire.ts`** (7,377 lines) gave up Browse Sentences' cases (`report-qn-browse-cases.ts`) and Observations and Voice (`report-qn-voice-observations.ts`). Next, one move each: At a Glance, then the student drawer, and Attendance and Where This Information Comes From. The rest (moving rows, the sentence menus, the Browse sheet, the class's lines, In Their Words, the IE deadline) first need its eleven "what is open" variables made one object, which changes running code and waits for Colin's review. Pieces that touch marks or term ratings need an independent reviewer and the full browser suite.

## Also Open

- `claude/missing-counts-as` (built Nov 30, no pull request, its migration not applied) changes seven files typed and renamed since. Merging it means keeping their types.
- Flaky: `e2e/audio-engine.spec.js:273`, `e2e/grader-recording.spec.js:256` (each failed once on GitHub); `points-ruler-lock.spec.js:76` failed locally on main's code.
