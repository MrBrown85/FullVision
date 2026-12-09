# Quiz Types Turned On

The `quizTypes` build switch (`shared/build-flags.js`, Stage 4 of `docs/plans/quiz-board-build-plan.md`) is on since Dec 8 2026. In a pull request, not merged; Colin merges it. Migration `2026120805_quiz_types_finish.sql` is applied (#2473) and `student-submit` is deployed with its `unit_hidden`.

- **What teachers see**: the Quiz Creator's Add Question bar and type menu offer every kind, the two used most first: Choice, Short Answer, True or False, Number, Text, Fill in the Blanks, Matching, Ordering, then Passage; Add Picture on every question; a Number's unit, Fractions and Unit Required; a Text question by Level.
- **Demo Mode** makes the seven samples of the other kinds (`seedDemoQuizShort` in `shared/seed-data.js`), each sent by six students, and on the first load with the student page on assesses, confirms and returns them through Grader (`seedDemoQuizTypesReturned`, the same guarded one-time step as `seedDemoQuizReturned`; Reset Demo Data runs it again), but for the three Short Answers on Plant Words Check its key does not take, left To Assess. So the sample class's To Grade on its first load is 33 (Plant Growth 18, the Growth Journal 5, Plant Words 3 and the class's 7), not a wall of work (U9). The golden grades hold (`tests/quiz-golden-demo.test.js`).
- **Escape hatch**: like `quizCreator2` and `quizBlocks`, a device can still turn it off (`fv-build-quizTypes` set to `0`, or `?fv-build-off=quizTypes`), which draws the first four kinds as before. The tests of that off state set it so.

Help: "Make a Quiz" names the kinds in the bar's order (#2475).
