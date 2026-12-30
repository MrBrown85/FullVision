# The New Data Layer Has Grade Code of Its Own (2026-12-27)

Point 2: superseded by `2026-12-30-one-place-for-grade-math.md`.

Changes point 1 of `2026-12-26-a-new-data-layer-and-database.md`, which kept `shared/calc.ts`. Colin, Dec 27: "Then write the grade code."

1. **The rules are the same; the code is new.** `layer/grades/` works out every grade on the new data layer, small and in one place. `shared/calc.ts` was built in several layers over a short time.
2. **Today's app keeps `shared/calc.ts`** until the switch. A grading rule changed in one before then is changed in both.
3. **Old is checked against new.** `tests/new-grades-same-as-today.test.js` and `tests/new-quiz-scores-same-as-today.test.js` compare every grade, figure and word on made-up classes and quizzes. Before the switch every real student's grades are compared too.
4. **One difference, on purpose:** a Fill in the Blanks, Matching or Ordering question worth 0 points reads as it was answered, Wrong or partly right. Today it always reads Right. No grade changes.
