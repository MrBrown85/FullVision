# Quiz Types: the Last Database Pieces

What the question types need from the database before the `quizTypes` build switch turns on (`docs/decisions/2026-12-08-quiz-types-finish.md`). In a draft pull request, not merged. Migration `2026120805_quiz_types_finish.sql` is not applied; the `student-submit` edge function changes (it passes `unit_hidden` on) and is deployed after the migration. The switch stays off until both are done.

- **Unit Required hides the unit**: the server sends such a Number With a Unit without its unit and with `unit_hidden`; the student's page (`s/quiz-number.js`) draws no unit and reads any unit typed after the number (`shared/quiz-number.js`). Preview as a Student and the Quiz Creator's preview show the same (`quizStudentBody`). Every Number With a Unit's box opens the full keyboard, with no capitals or corrections.
- **Passages**: a question added under a passage after a try started is listed under its passage by the server, as the page already showed it; a passage's place in a shuffled quiz is one draw (`_quiz_new_order`, `quizNewQuestionOrder`).
- **Ordering**: a new try never starts in the right order (moved on by one when the draw comes out so); an ordering question added whole to a started try follows the same rule on the server and in `quizTryChoices`. Stored orders are kept.
- **Short Answer**: the class bundle's `quiz_assessing` counts a sent Short Answer the key does not take (its Other Answers To Assess), read with `calc.js`'s spelling rules, so a Return from the Gradebook or the phone leaves that student out and names them. A key's change moves the class's version; Count As Right takes the class's lock first.
- **Not built**: the bundle does not count a Number With a Unit To Assess (Missing Unit), which also waits in `calc.js`.
