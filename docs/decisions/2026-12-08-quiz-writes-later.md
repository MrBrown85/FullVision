# A Quiz's Late Writer Gets Their Own Day (2026-12-08)

Settled with slice H2 of the Quiz Answers Board build (`docs/plans/quiz-board-build-plan.md`, Stage 3; artboards Hold, Corrections, PhoneHeld). Colin's calls behind it: each class's quiz stands alone, with no Hold for Other Classes, and Writes Later is still built (`2026-12-05-quiz-no-linked-blocks.md`); quizzes behave as Schoology and Teams quizzes do wherever the board is silent. Points 2, 4 and 6 are the builder's reading of the board for a class on its own and wait on Colin's confirmation.

## What was decided

1. **A day per student, set on the quiz's card.** For a student who has not sent it, the status row is Missing | Excused | Writes Later. Writes Later gives the student a day (tomorrow at first) and shows "On <day>" to change it; pressed again it takes the day off. A day and Missing or Excused do not stand together: setting one takes the other off. The student's row reads "Writes Dec 9".
2. **The quiz opens to that student on the day, by the class's own rule.** Their day takes the place of the due date in the quiz's After Due Date setting: No closes after it, Until End of Term at the end of the term that holds it, and an Until day before it reads as Keep Accepting, the rule every due date is held to since 2026-12-01 (`migrations/2026120201_until_not_before_due.sql`). Before the day it is closed to them, even while it is still open to the class; their card on the student page is dated by their day, sits in Coming Up, and says "Opens Dec 9" in place of a button. One rule, `student_submit._quiz_window`, now asked for one student, decides it for the quiz, every save and every send.
3. **Their answers count when they write.** What they send is graded, confirmed and returned like anyone's. Nothing changes in the grade math.
4. **Not Missing until the day has passed.** Mark Missing on blank cells (the Gradebook's column and student menus, Set Unmarked to Missing, Class Results' Unmarked list) passes over a student whose day is today or later. Excused on blank cells is unchanged.
5. **No other class waits.** There is no Hold for Other Classes, no blocks checklist.
6. **Within the class, the answers wait for a late writer.** While a classmate with a day has not sent it, is not Missing or Excused, and may still write it (their window is open or still to come), a quiz that shows which were right is given back with the grade and the student's own answers only: no marks, notes, right answers or why (the board's PhoneHeld: "You'll see which were right, and the right answers, once everyone has written it."). A quiz that shows the grade only is unchanged. The card's bar says "Answers Wait for Ethan", and a Return's question ends "Answers wait for Ethan." The board drew this only beside Hold for Other Classes; it is kept for one class because without it a returned student can pass the key to the one still to write.
7. **Stored on the server as a small table of its own** (`quiz_write_later`, migration `2026120801_quiz_writes_later.sql`), written only by `set_quiz_write_later` (idempotent), read by the window, `quiz_result` and the class bundle. A day is not copied with a piece or kept in a backup.
8. **Dark until Stage 3 is whole.** Behind the `quizCard` and the new `quizBlocks` build switches; H3 (Corrections) turns `quizBlocks` on.

## What it does not change

- The grade math (`shared/calc.js`), Confirm and the Draft and Returned rule.
- A student without a day: their window, list and result are as before, key for key (proved against live's window in `migrations/local-test/quiz_writes_later.py`, scenario same).
- Late: nothing marks a quiz Late on its own, today or with Writes Later.
