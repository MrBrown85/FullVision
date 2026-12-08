# Quiz Types: Unit Required, Passage Order, Ordering Starts and Short Answers Waiting (2026-12-08)

Colin approved the direction of each before `quizTypes` turns on (the T5 and T7 review, and the independent review of the question types). Built in `migrations/2026120805_quiz_types_finish.sql` with the app and edge function changes beside it. It adds to `2026-12-05-quiz-type-storage.md` (6, 7, 10 and 11) and supersedes none of it.

## What was decided

1. **Unit Required hides the unit (T5, option a).** When a Number With a Unit's key has Unit Required, the student must type the unit, so the student is not shown it. The server sends the question's body without `unit` and with `"unit_hidden": true`; nothing else of the key reaches the student. The student's page draws no unit, and the box opens the full keyboard. Preview as a Student, the Quiz Creator's preview and Demo Mode show the same (`quizStudentBody`, `shared/quiz-number.js`). A Number With a Unit's box opens the full keyboard in every case, with no capitals or corrections, since a unit shown may also be typed and an iPhone's decimal pad has no letters.
2. **A question added under a passage after a try started is listed under its passage**, where the passage's first question is, by the server as by the student's page (`quizKeepPassages`). The questions the try already has keep their order; no stored order changes.
3. **A passage's place in a shuffled quiz is one draw**, like a single question's, not the highest of its questions' draws, which put a passage of four first about 1 time in 70 instead of 1 in 5. `_quiz_new_order` and `quizNewQuestionOrder` draw once a block.
4. **An Ordering question never starts in the right order.** A try's mix that comes out in the right order is moved on by one, the first item last, so two items always start the wrong way round; an order left untouched counts as Not Answered, so a student who saw it right had to move it and back. A try already started keeps its stored order. An ordering question added whole to a try started earlier is shown by the same rule, on the server and in `quizTryChoices`.
5. **A Short Answer the key does not take waits in the class bundle** (`quiz_assessing`), as `shared/calc.js` marks it, so a Return from the Gradebook or the phone leaves that student out and names them. The server reads it with `calc.js`'s own spelling rules (`fv_private.quiz_spelled`, proved equal to `quizSpelled` on 32,000 strings under ICU and C). The one difference it cannot remove, a capital sigma lowered under Ignore Capitals (JavaScript gives a final sigma at a word's end), is read as waiting: the student is named, never returned with an answer still to assess. A change to a key now moves the class's version, as a changed question does.

## What it does not change

- No grade, no stored row. `calc.js` marks every answer as before.
- A Number With a Unit To Assess (Missing Unit) is not counted in the bundle's `quiz_assessing`; that is still owed before `quizTypes` turns on.
