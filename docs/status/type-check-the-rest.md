# Type-Checking, and Cutting the Big Files

Every app file is type-checked and strict mode is at 0 errors (Dec 2026); the files are `.ts`. `shared/data.ts` is cut into its parts (`docs/plans/data-split-map.md`). What is left is cutting the other big files where the cut is clean. The old `teacher/` screens are out of use since December 29 2026 and are to be deleted (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`), so what is below for them matters only for a file a live app still imports.

## Rules for Every Pull Request Here

1. **A type-check pull request changes no running code, and a tool proves it** (`scripts/split/same-program.mjs --prove origin/main`). A change to running code is its own pull request first, with a test.
2. **A gather or a cut is its own pull request and carries its proof** (`scripts/split/state.mjs` or `scripts/split/cut.mjs`, `--prove origin/main`). Nothing is retyped by hand.
3. **No silencing.** No `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, and no cast to `any` to make an error go away.
4. **State gets a named type** with every field, named after its file (`SendState`, `GradebookPageState`).

## Left to Cut

A section leaves its file when it is loosely tied: 150 lines or more, sharing 12 or fewer names with the rest (`node scripts/split/map.mjs <file>`; measured Dec 2 2026, measure again first). A piece cut from a closure file is handed the main file's functions through `configure(h)`, and the checker no longer catches a wrong call across the cut.

| File                            | Lines that leave | Sections                                                                 |
| ------------------------------- | ---------------: | ------------------------------------------------------------------------ |
| `shared/comment-bank-engine.ts` |            1,894 | Competencies as Skills, The Class's Lines, Generate, the top of the file |
| `s/app.ts`                      |              745 | Demo Mode's three answers                                                |
| `shared/report-blocks.ts`       |              650 | Curricular Competencies table, Proficiency                               |
| `s/send.ts`                     |              309 | Demo Mode's sample, Unsend and Replace                                   |

`s/page-view.ts` (153) has one loose section; it leaves when someone next works in the file.

## Also Open

- `claude/missing-counts-as` (built Nov 30, no pull request, its migration not applied) changes seven files typed and renamed since. Merging it means keeping their types.
- Flaky: `e2e/audio-engine.spec.js:273`, `e2e/grader-recording.spec.js:256` (each failed once on GitHub); `points-ruler-lock.spec.js:76` failed locally on main's code.
