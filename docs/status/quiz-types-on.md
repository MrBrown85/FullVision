# Quiz Types Turned On

The `quizTypes` build switch (`shared/build-flags.js`, Stage 4 of `docs/plans/quiz-board-build-plan.md`) is on since Dec 8 2026. In a pull request, not merged; Colin merges it. Migration `2026120805_quiz_types_finish.sql` is applied (#2473); the `student-submit` redeploy after it (Unit Required's `unit_hidden`) must be done before a release carries the switch.

- **What teachers see**: the Quiz Creator's Add Question bar and type menu offer every kind, the two used most first: Choice, Short Answer, True or False, Number, Text, Fill in the Blanks, Matching, Ordering, then Passage; Add Picture on every question; a Number's unit, Fractions and Unit Required; a Text question by Level.
- **Demo Mode** makes the seven samples of the other kinds (`seedDemoQuizShort` in `shared/seed-data.js`), each sent by six students, so the sample class's To Grade on its first load is 69, not 27, and the phone's Grade badge reads 99+. No grade moves: the golden grades hold with all twelve samples (`tests/quiz-golden-demo.test.js`).
- **Escape hatch**: like `quizCreator2` and `quizBlocks`, a device can still turn it off (`fv-build-quizTypes` set to `0`, or `?fv-build-off=quizTypes`), which draws the first four kinds as before. The tests of that off state set it so.

Help: "Make a Quiz" names the kinds in the bar's order (#2475).
