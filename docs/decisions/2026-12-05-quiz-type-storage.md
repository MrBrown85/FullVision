# Where Each Quiz Type Keeps Its Key and Answers (2026-12-05)

Settled with T0 of the Quiz Answers Board build, Stage 4 (`docs/plans/quiz-board-build-plan.md`; artboards Types and Types2). Colin's rule for the board: quizzes behave as Schoology and Teams quizzes do wherever the board is silent. One migration, `migrations/2026120506_quiz_types.sql`, gives every type but pictures (T6) its place, so each type after it is app code only. `shared/calc.js` marks every answer, as before; the server stores raw answers and checks their shape.

## What was decided

1. **Four new kinds, three new columns, one new table.** `quiz_question.kind` also takes `short`, `blanks`, `match` and `order`. A Number With a Unit is a `number`, a Passage is a table, and Text Assessed by Level is a `text`. New: `quiz_question.body` (what the kind shows the student beyond the prompt and choices), `quiz_question.passage_id`, `quiz_key.rules` (how answers are marked; key data, never sent to a student), `quiz_answer.given_level`, and the table `quiz_passage` (id, quiz, title, text).
2. **Short Answer (T1).** Key `answer`: the accepted answers, 1 to 20 strings. `rules`: `{ignore_caps, ignore_spaces, ignore_accents, others}`, where `others` is `assess` (To Assess, the default) or `wrong`. The student's answer: one string, 1 to 200 characters, trimmed. A To Assess answer is given points by hand (`mark_quiz_answer`), and Count As Right takes a short answer (`set_quiz_accepted`).
3. **Fill in the Blanks (T2).** `body`: `{parts, bank}`, the sentence as text pieces with `null` for each blank (1 to 20 blanks), and the Word Bank, if any. Key `answer`: for each blank in order, the answers it accepts. `rules`: the three spelling switches. The student's answer: a string for each blank, `''` for one left empty, at least one filled.
4. **Matching (T3).** `choices` (id and text, as a choice question's) are the matches, extra matches included; `body`: `{items, reuse}`, the items to match and Matches Can Repeat. Key `answer`: a match id for each item. `rules`: `{score: each | all}` (Partial Credit or All or Nothing). The student's answer: a match id or `null` for each item, at least one chosen.
5. **Ordering (T4).** `choices` are the items; key `answer`: their ids in the right order. `rules`: `{score: steps | all}`. The student's answer: every item's id once, in their order. The student's starting order is shuffled and is never the right one.
6. **Number With a Unit (T5).** `body`: `{unit}`. `rules` (optional): `{fractions, unit_required, missing_unit: wrong | assess}`. The student's answer: a number as now, or the text as typed (1 to 100 characters, a fraction or a unit with it), which `calc.js` reads. Storing the text keeps either reading of the board's unit open: a unit shown beside the box, or typed by the student and checked by Unit Required.
7. **Passage (T7).** `quiz_passage` rows come and go with the quiz's save (`passages`, each with an id the app makes); a question names its passage in `passage_id`. A passage removed leaves its answered questions with no passage. Shuffled questions keep a passage's questions together and in order.
8. **Text Assessed by Level (T8).** `body`: `{long, levels}`, Long Answer and the four descriptors. A teacher gives a level (1 Emerging to 4 Extending) with `level_quiz_answer`; it is stored in `quiz_answer.given_level`, and a new answer from the student clears it, as it clears given points. How a level becomes a grade is T8's, and needs Colin's review then.
9. **Once answered, the shape is locked.** As with a choice question's choices, a blank, an item to match or a choice cannot be added or removed once a student has answered, and the kind cannot change.
10. **What the student sees.** `body` and the passage reach the student's quiz and the returned view. `rules` and the key never do before the return, and `rules` never do at all.

## What it does not change

- `quiz_result`, `_grade_copy` and `_grade_copy_in_use` are not replaced. Confirm, the overrides (`2026-12-05-quiz-grading-math.md`) and the Return path are as they were.
- Every existing question, key and answer reads the new columns as null; the four first kinds save and mark as before.
- Pictures on a question (T6) are not stored yet. Their storage is shown to Colin first (`docs/plans/quiz-board-build-plan.md`, "T6 Picture storage").
