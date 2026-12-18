# Type-Check the Rest, Then Split the Biggest Files: Plan

Colin, Nov 29 2026: "For everything we do from now on, there must be type checking." Colin, Dec 1: the files over 2,000 lines are split too. Status: `docs/status/type-check-the-rest.md`. The measurements, the overnight run and the council's review are in git history.

**Phase 1 is built:** every app file is type-checked (Dec 3 2026, about 50 pull requests). Strict mode reached 0 errors (#2785) and the files are now `.ts` (`docs/plans/ts-rename-plan.md`). **Phase 2 is open.**

## Rules for Every Pull Request Here

1. **A type-check pull request changes no running code, and a tool proves it.** It adds types, casts and declaration files. `scripts/split/same-program.mjs --prove origin/main` reads each changed file before and after, sets comments and types aside, and fails unless the two programs are the same. The pull request says it passed; the reviewer runs it again and does not read the diff for this.
2. **A change to running code gets its own pull request first.** A real bug's pull request has a test and says what a teacher or student saw.
3. **A gather or a cut is its own pull request, and carries its proof** (`scripts/split/state.mjs --prove origin/main` or `scripts/split/cut.mjs --prove origin/main`). Nothing is retyped by hand in one. A gather raises the file's line limit by hand, with the reason.
4. **No silencing.** No `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, and no cast to `any` to make an error go away.
5. **State gets a named type** with every field. A type's name starts with its file's name (`SendState`, `GradebookPageState`), so two files never clash.
6. **One builder per area, start to finish**, checked by a reviewer who did not write it.
7. **A busy file's steps happen in one sitting**, so a feature branch open across them does not conflict.

## Phase 2: Cut the Big Files Where the Cut Is Clean

A section leaves its file when it is loosely tied: 150 lines or more, sharing 12 or fewer names with the rest (`node scripts/split/map.mjs <file>`). No line-count target.

**What a cut costs.** A piece cut from a closure file is handed the main file's functions through `configure(h)`; the checker no longer catches a wrong call across the cut. So cut where few names cross. A piece cut from a plain script, or an ES module that imports what it uses, loses no checking.

**Closure files, one pull request each, most lines first** (sections measured Dec 2 2026; measure again first):

| File                          | Lines that leave | Sections                                                                 |
| ----------------------------- | ---------------: | ------------------------------------------------------------------------ |
| `teacher/comment-bank.ts`     |            1,894 | Competencies as Skills, The Class's Lines, Generate, the top of the file |
| `teacher-mobile/tab-grade.ts` |     940 or 2,595 | The List and The Grader part company; four names cross                   |
| `s/app.ts`                    |              745 | Demo Mode's three answers                                                |
| `teacher/report-blocks.ts`    |              650 | Curricular Competencies table, Proficiency                               |
| `teacher/page-student.ts`     |              497 | Overview tab                                                             |
| `s/send.ts`                   |              309 | Demo Mode's sample, Unsend and Replace                                   |

`teacher/page-gradebook.ts` (177 lines) and `s/page-view.ts` (153) have one loosely tied section each; they leave when someone next works in the file.

**`teacher/ui.ts`** gives up 1,302 lines in five sections: Colour Popover, Help Panel, Report a Problem, the Sidebar, Roster Annotations.

**`shared/data.ts`: being cut** (Colin, Dec 3: "yes, cut it"; 9,837 lines then, 5,022 now). Each move is move-only and merges on the cutter's proof; a start-up slice gets an independent review. Locally: `node scripts/split/cut.mjs shared/data.ts --prove origin/main --piece <new file>`. CI proves every split in a pull request's diff against main, and again on main after the merge (`scripts/split/ci-proof.mjs`). Each split's commit says `Split-proof: shared/data.ts -> <new file>`.

**Not cut by this plan:** `teacher/report-questionnaire.ts` and `teacher/page-reports.ts`. They are too tangled (a typical section shares 32 to 43 names); untangling them changes running code and needs its own plan. Other big files are split when someone next works in them.

## Work in Flight

`claude/missing-counts-as` (built Nov 30, no pull request, its migration not applied) changes `shared/data`, `shared/backup-restore`, `teacher/ui`, `teacher/page-student`, `s/page-view`, `s/student-data` and `teacher/grading-setup-copy`, all typed and renamed since. Merging it means keeping their types (Colin, Dec 3: type them first).
