# Quizzes Build Plan

A quiz is a way students do an assessment, not a new kind of grade. The teacher writes questions on the assessment form ("They Answer a Quiz"), tags each to a competency, and students answer on their own page. A suggested level counts nowhere until the teacher confirms it; Confirm writes ordinary scores through `shared/grader.js`. Colin's decisions are in DECISIONS.md, "Quizzes". The board: "Quizzes Artboard" (https://claude.ai/artifact/55nAacfpnbwSgrEhEGktS3).

Q1–Q7 built and released in #1690 (Nov 24): the contract and database, the Quiz card, the student's quiz screen and routes, Results and Confirm, the returned view, the switch on, and a quiz that goes with its copy. The Quiz Answers Board (https://claude.ai/artifact/8oKeRDFRQpzNBCXm2Bgvth) followed, all of it released: Stage 1, Grade in the Card (G1–G9); Stage 2, the Quiz Creator redrawn (C1, C2); Stage 3, late writers and corrections (H2–H4); Stage 4, eight more question types with pictures (T0–T8). Its decisions are the `docs/decisions/2026-12-*-quiz-*.md` files; its build switches (`quizCard`, `quizCreator2`, `quizTypes`, `quizBlocks`) are in `shared/build-flags.ts`, all on.

## Left to Build

**Q8. The two surprises** (Boards 5 and 6). By Question ranked from most missed, with Make a Review Quiz from those questions; the review quiz is a new piece of evidence and the first is never rewritten. While a quiz is being written, a competency short of three questions offers the teacher's own past questions on it, newest first.

Also not built:

- U8: a Letter class's quiz scored by competency, with one Score box.
- A word on the Quiz Creator's Undo bar when a changed question has answers in open tries.
- The paper copy (Print Paper Copy, the printed sheet, Enter Paper Answers) and scanning.
- Quizzes on the teacher's phone (it lists a waiting quiz and says to grade it on a computer).
- Retiring the old results screen (`teacher/quiz-results.ts`), when Colin says.
- Later, if wanted: a pass mark, practice mode, timed open and return, a quiz bank. A picture on each choice is not planned.

## Rules Every Slice Keeps

- A suggestion is not a grade. Only Confirm, a level picked by hand, or Update and Return writes a score, and only through `shared/grader.js`.
- All grade math is in `shared/calc.ts`; a change to `quizSuggestions` waits for Colin's review, with its own golden case. The answer key never reaches a student's device before return, and with Corrections on, not before they send fixes.
- A competency needs at least three questions before a level is suggested.
- Not in quizzes: a timer or lockdown, import from outside quiz services, part marks on a Choice with several right answers, a quiz on a pair or group piece, quizzes in the class backup.

## Still Colin's

The three grade-math calls in `docs/decisions/2026-12-08-quiz-text-by-level.md`: the mixed average or by hand, a blank answer as no evidence or Emerging, and By Level in a Letter class.

The district privacy officer's view of quizzes; the email to teachers is drafted and unsent (`docs/emails/2026-11-24-quizzes.md`).
