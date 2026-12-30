# One Place Works Out a Grade (2026-12-30)

Colin: "we should absolutely be only a single- that's the defining piece of this entire app." Replaces point 2 of `2026-12-27-grade-code-rewritten.md`, which let `shared/calc.ts` stay beside it.

1. **`layer/grades/` is the place.** Every grade, level, percent, average and quiz mark, a teacher's and a student's, on the web, on an iPhone and from the server, is to come from there, and so are the words and letters for one. Everything else asks it and shows the answer.
2. **Nothing new works out a grade anywhere else.** `tests/one-grade-place.test.js` follows every file the live app is built from, and a pull request can't merge while one takes a new name from `shared/calc.ts`, does a grade's sum itself, or takes a part of the calculator out to do one.
3. **What still does is listed, and the list only gets shorter** (`tests/one-grade-place.json`). It is held to name by name, so one coming off makes no room for another, and an import the check can't follow fails. On December 30 it holds a student's grades (the student page, `student-submit` and Preview as Student, all through `shared/student-view.ts`), which quiz answers read right or wrong, percents that `door/` works out from points, words and letters in report comments, and the parts of `shared/calc.ts` that load and aren't used. They move one step at a time, a student's grades first.
4. **Until a student's grades have moved,** a rule changed in `layer/grades/` is changed in `shared/calc.ts` too.
5. **The check sees the usual shapes of a grade's sum, not every one** (`scripts/one-grade-place/sums.mjs` says which it misses). A sum that has the shape and isn't a grade says so in the code.

Why: with two copies, a teacher and a student can be shown different grades for the same work.
