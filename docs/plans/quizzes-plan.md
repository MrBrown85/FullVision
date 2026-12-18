# Quizzes Build Plan

A quiz is a way students do an assessment, not a new kind of grade. The teacher writes questions on the assessment form ("They Answer a Quiz"), tags each to a competency, and students answer on their own page. A suggested level counts nowhere until the teacher confirms it; Confirm writes ordinary scores through `shared/grader.js`. Colin's decisions are in DECISIONS.md, "Quizzes". The board: "Quizzes Artboard" (https://claude.ai/artifact/55nAacfpnbwSgrEhEGktS3).

Q1–Q7 built and released in #1690 (Nov 24): the contract and database, the Quiz card, the student's quiz screen and routes, Results and Confirm, the returned view, the switch on, and a quiz that goes with its copy. The Quiz Answers Board build that followed is `quiz-board-build-plan.md`.

## Left to Build

**Q8. The two surprises** (Boards 5 and 6). By Question ranked from most missed, with Make a Review Quiz from those questions; the review quiz is a new piece of evidence and the first is never rewritten. While a quiz is being written, a competency short of three questions offers the teacher's own past questions on it, newest first.

## Rules Q8 Keeps

- A suggestion is not a grade. Only Confirm, a level picked by hand, or Update and Return writes a score, and only through `shared/grader.js`.
- All grade math is in `shared/calc.js`. The answer key never reaches a student's device before return.
- A competency needs at least three questions before a level is suggested.
- Not in quizzes: a timer or lockdown, import from outside quiz services, part marks on a Choice with several right answers, a quiz on a pair or group piece, quizzes in the class backup.

## Still Colin's

The district privacy officer's view of quizzes; the email to teachers is drafted and unsent (`docs/emails/2026-11-24-quizzes.md`).
