# Quiz Answers Board Build Plan

The Quiz Answers Board (https://claude.ai/artifact/8oKeRDFRQpzNBCXm2Bgvth) built in the app. Colin's ten calls: `docs/decisions/2026-12-05-quiz-board-calls.md`; blocks are not linked: `docs/decisions/2026-12-05-quiz-no-linked-blocks.md`. Build switches in `shared/build-flags.js`: `quizCard`, `quizCreator2`, `quizTypes`, `quizBlocks`, all on.

## Built and Released

- **Stage 1, Grade in the Card** (G1–G9): By Student, By Question and By Competency, every override, Confirm and Update and Return, To Grade and the Inbox, the student page, Results by Question. Released in #2478.
- **Stage 2, the Quiz Creator redrawn** (C1, C2).
- **Stage 4, more question types** (T0–T8): Short Answer, Fill in the Blanks, Matching, Ordering, Number With a Unit, Picture on a Question (#2471), Passage, Text Assessed by Level. Shapes: `docs/decisions/2026-12-05-quiz-type-storage.md`; pictures: `docs/decisions/2026-12-08-quiz-pictures.md`; level rules: `docs/decisions/2026-12-08-quiz-text-by-level.md`.
- **Stage 3, late writers and corrections** (H2 Writes Later, H3 Corrections, H4 a question changed while writing, #2486). `docs/decisions/2026-12-09-quiz-changed-while-writing.md`.

## Left to Build

- A word on the Quiz Creator's Undo bar when a changed question has answers in open tries.
- U8: a Letter class's quiz scored by competency, with one Score box.
- Retiring the old results overlay (call 1), when Colin says.
- The paper copy (Print Paper Copy, the printed sheet, Enter Paper Answers) and scanning.
- A picture on each choice: Colin said the question only; not planned.
- The roadmap's later stages: pass mark, practice mode, timed open and return, quiz bank, quizzes on the teacher's phone.

## Rules Every Slice Keeps

1. A suggestion is not a grade; only `shared/grader.js` writes a score. `tests/grader-guard.test.js` stays as it is.
2. Grade math only in `shared/calc.js`; a change to `quizSuggestions` waits for Colin's review, with its own golden case.
3. The answer key never reaches a student before return, and with Corrections on, not before they send fixes.
4. Every write is idempotent; one migration pull request at a time.
5. Demo Mode works; student screens are checked in WebKit and at every Text Size.

## Waits on Colin

The three open calls in `docs/decisions/2026-12-08-quiz-text-by-level.md`: the mixed average or by hand, a blank answer as no evidence or Emerging, and By Level in a Letter class.
