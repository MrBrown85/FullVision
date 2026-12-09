# Quiz Answers Board build plan (2026-12-05)

**Status (Dec 5, 2026).** Building. G1, G2, G6, G9, C1 and C2 merged; G3–G5 and G7 in pull requests. Colin's ten calls are `docs/decisions/2026-12-05-quiz-board-calls.md`; blocks are not linked (`docs/decisions/2026-12-05-quiz-no-linked-blocks.md`).

**What it is.** The Quiz Answers Board (https://claude.ai/artifact/8oKeRDFRQpzNBCXm2Bgvth) built in the app, apart from the paper copy and scanning. Grading moves into the quiz's own card with By Student / By Question / By Competency, every override on the board, the redrawn Quiz Creator, eight new question types, then late writers and corrections. It builds on the released quizzes (`docs/plans/quizzes-plan.md`, DECISIONS "Quizzes").

**The board is the brief.** Its source files are in `/Users/brown_colin/FullVision/.claude/quiz-board-src/project/` (gitignored, on Colin's Mac): one `*.dc.html` per artboard with the drawn markup, its CSS and its working logic, and `canvas.json` for the rows. Every builder's brief names the artboards it builds and is written from them as they stand that day, not from this plan's summary. Serve them with `python3 -m http.server 8394` inside that folder. Sample names on the boards are made up; Demo Mode keeps its own sample class.

**Not built now:** Paper.dc.html (Enter Paper Answers), PaperSheet.dc.html (the printed copy), Print Paper Copy on the Quiz Creator, and scanning.

## Rules every slice follows

The quizzes plan's twelve rules still hold. In short:

1. A suggestion is not a grade. Only Confirm, a level picked by hand, or Update and Return writes a score, and only through `shared/grader.js`. `tests/grader-guard.test.js` stays as it is.
2. All grade math is in `shared/calc.js`. A slice that changes `quizSuggestions` or adds to it says so at the top of its pull request and waits for Colin's review (CLAUDE.md rule 2). `tests/golden-grades.test.js` stays green; a new rule gets its own golden case.
3. The answer key never reaches a student's device before the quiz is returned to them, and with Corrections on, not before they send fixes (call 7).
4. Every write is safe to repeat (`p_idempotency_key`). One migration pull request at a time (`docs/testing.md`, "More than one pull request"). Each migration is shown to Colin and applied only on his OK.
5. Dark until whole. Each stage's screens draw only behind its build flag (`shared/build-flags.js`): `quizCard` (Stage 1), `quizCreator2` (Stage 2), `quizTypes` (Stage 4), `quizBlocks` (Stage 3). The last slice of a stage turns its flag on.
6. Demo Mode works in every slice, with sample quizzes that show what the slice built.
7. Student screens are checked in WebKit and at every Text Size (quizzes plan rule 12).
8. `docs/design.md` throughout: no grey helper sentences, an icon on every worded button and menu item, Title Case labels, 44 px targets (24 px for inline links), focus handled in every dialog, Reduce Motion honoured.
9. Each slice adds its status to `docs/status/quizzes.md` only through the coordinator, once per stage, so two pull requests don't edit it together.

## Stage 1: Grade in the Card

Artboards: Inbox, Overrides, Letter, Math10, French9, Careers8 (the "Also in Block B / Block D" checklists on Math10 wait for Stage 3).

- **G1 Database (migration).** Per-answer points on any kind of answer with a reason (changed, counted right, doesn't count) and Back to the Key; a dropped question and Full Points for everyone per question; extra accepted answers on the key (Count As Right, Stop Counting); a For the Student / Only Me switch on each answer's note (default For the Student); `quiz_result` returns For the Student notes and the overridden results once returned. New RPCs are idempotent. Rehearsed locally, with a section in `migrations/local-test/sections/`.
- **G2 Grade math and data.** `quizSuggestions` honours G1's overrides, dropped questions, Full Points and accepted answers; Excused on a sent student drops them from Confirm and the total. Data wrappers in `shared/data-quiz-tries.js` and `shared/data-quizzes.js`; the same in Demo Mode's local store. Demo sample quizzes for a Proficiency class, a Letter class and a Complete/Incomplete class. **Colin's review: grade math.**
- **G3 The card, By Student.** The quiz opens in its card on Assignments (the overlay stays reachable, call 1). The view switch, the student list, each competency's level control with a dashed suggestion, the points box (typed, or − and + by half a point, dashed while unassessed), a level picked saving at once (call 3), Add a Comment with its switch (call 4), Missing / Excused, Reopen, Next Student (tinted, call 9). Letter classes: one Score box, Confirm Scores, no By Competency. Complete/Incomplete classes: the real buttons, a dashed suggestion, C / I keys.
- **G4 By Question and the overrides.** Answer groups (the same answer folds into one row; French ignores case and spaces, never accents; Other Answers; Answers Given Once), the name card, Change Points and Back to the Key, Points for This Answer, Count As Right and Stop Counting, Give Everyone Full Points and Drop This Question (each asks first; Drop warns when a competency falls under 3 questions), Doesn't Count for one student, one comment for everyone with an answer, Assess Question N, Enter to the next waiting answer, arrow keys, the glide when rows fold, students lit in the class list.
- **G5 By Competency, Confirm and Update and Return.** Confirm asks with the count and offers Undo; Update N Levels and Use It after a confirmed grade's suggestion changes; Update and Return N lists each move; Changed Since Returned and re-return; the card line's "· N Changed" filters By Student; Record an Observation for These N.
- **G6 To Grade and the Inbox.** A quiz counts in To Grade and the app icon while any answer waits (call 2; `GraderWork.workOn` in `shared/grader.js`). The Inbox's quiz stack ("N to Assess") opens the card.
- **G7 The student page.** For the Student comments under each answer on a returned quiz (`s/quiz-view.js`), the overridden results, and the same in the teacher's Preview as a Student.
- **G7b A note changed after Return.** A note changed after Return needs Return again. Folded into G7c before it merged (#2398).
- **G7c The student sees what was last returned (migration 2026120505).** The confirmed try, its marking and its For the Student notes go into the grade's copy, so the grade_return rule holds each change as a draft until Return, and `quiz_result` reads the copy, never a time (`docs/decisions/2026-12-05-quiz-returned-copy.md`). Existing returned quizzes keep showing what they show; one with something newer becomes "to return". A question left out with a note is archived. In a class that returns at once, a marking or note change shows the piece as New. Demo Mode by the same rule (`shared/data-quiz-copy.js`). **Colin's review: it changes existing grade rows.**
- **G9 Results by Question on Class Results.** A quiz's Class Results panel lists each question with Right / Partly Right / Not Right counts, % right and the most common wrong answer, like Schoology's Item Analysis (Colin, Dec 5). Read only; no migration.
- **G8 Turn it on.** `quizCard` on, help article, status.

Order: G1 → G2 → G3 → G4 → G5 → G8. G6 runs beside them from the start (it reads only what quizzes record today). G7 runs beside G3–G5 once G2 has merged. G3–G5 are one builder, one area (`teacher/quiz-card-*.js`), one pull request at a time.

## Stage 2: The Quiz Creator, Redrawn

Artboard: Creator2. No migration.

- **C1 Questions and the editor.** Numbered rows with competency and points, one open editor (type menu, Type and Choices Locked once answered, Single Answer / Multiple Answers, right marks, Explanation, Competency menu, Points stepper, Done), Add a Question bar, the key-change Undo bar naming how many scores change, removing an answered question asks, Remove Quiz hides once answered, Preview as a Student. Wording as drawn (call 8). The live form's tests ported, never deleted.
- **C2 The right column and settings.** Evidence by Competency table (Needs N More under 3), the Quiz Settings rows (Shown on Return as switches mapped onto today's `shows` and `add_total`, After Due Date, Tries, Counts). The Corrections row arrives with Stage 3. Under 1080 px of card width the column moves below. Turns `quizCreator2` on.

C1 → C2, one builder. Stage 2 runs beside Stage 1 from the start: its files (`teacher/quiz-builder.js`, `teacher/quiz-card-draw.js`, `teacher/quiz.css`) are not Stage 1's. It merges in order behind no Stage 1 slice.

## Stage 4: More Question Types

Artboards: Types, Types2. Each slice is one type end to end: its migration, `calc.js`, the Quiz Creator's editor, the student's view (WebKit, Text Size), and its rows in the card. One at a time, since each touches the same files.

- **T1 Short Answer** (accepted answers, the Spelling row with Ignore Capitals / Extra Spaces / Accents, Other Answers default To Assess, Test an Answer).
- **T2 Fill in the Blanks** (Make a Blank, brackets, Also Accept per blank, Word Bank, equal gaps, N Points per Blank).
- **T3 Matching** (Extra Matches, Matches Can Repeat, Partial Credit / All or Nothing; students use drop-downs).
- **T4 Ordering** (Partial Credit by neighbouring pairs / All or Nothing; Move Up / Move Down).
- **T5 Number With a Unit** (unit, fractions accepted, Unit Required with Missing Unit Wrong / To Assess, the "= 2.25" read-back).
- **T6 Picture on a Question** (Add Picture in every editor, Description for Screen Readers required, View Full Size). Pictures are stored in Canada; the storage design is shown to Colin with the migration.
- **T7 Passage** (a block with its questions, kept together when shuffled, Hide / Show Passage).
- **T8 Text Assessed by Level** (Assessed By Points / Level, Descriptors from the competency's wording). **Colin's review: grade math.**

Turns `quizTypes` on after T8, or earlier per type if Colin asks.

T0 (migration `2026120506_quiz_types.sql`, applied to live on Dec 5 and released in #2405, `docs/releases/2026-12-06-2405.md`) stores the key and answers of every type but T6, so T1–T5 and T7 are app code only. T8 also needs migration `2026120803_quiz_level.sql` (`confirm_quiz` takes a level on a confirmed answer and `quiz_result` sends it, so a returned answer shows its level) and a `student-submit` redeploy after it; its grade rules are `docs/decisions/2026-12-08-quiz-text-by-level.md`. The shapes: `docs/decisions/2026-12-05-quiz-type-storage.md`.

### T6 Picture storage, for Colin to see before it is built

Not built and not in T0. Proposed, as the handouts and the students' photos are stored now:

- **Where.** A private Storage bucket, `quiz-pictures`, in `gradebook-prod` (`ca-central-1`, Canada). Nothing goes to another service. Path `<course id>/<quiz id>/<picture id>.webp`.
- **What is kept.** A table `quiz_picture` (id, quiz, class, Description for Screen Readers 1 to 300 characters, size, uploading or ready), one row a picture; a question names its picture in `quiz_question.body` (`picture`: the picture's id). `save_quiz` already takes `picture` (a version-4 UUID) on every kind since T0, so T6 does not replace it again: the picture is checked against the quiz when a link is made, and an id that is not the quiz's gives none. Row security as the quiz's; the teacher's own class only.
- **Before upload, in the teacher's browser.** Resized to 1600 px on the long side, saved as WebP, which drops the photo's location and camera data. 2 MB at most after that. JPEG, PNG, WebP and HEIC in.
- **Upload.** As handouts: `start_quiz_picture_upload` makes the row and the path, the browser uploads to that path only, `finish_quiz_picture_upload` checks the size and marks it ready. Both idempotent.
- **The student.** Only through the `student-submit` edge function: a link that works for 10 minutes, for a picture on a question of a quiz the student may open (or has had returned). No public link, ever.
- **Removed.** A question's picture removed, the question or the quiz deleted, or the class deleted: the file goes through `submission_file_removal`, as a removed handout's pages do.
- **Copied.** Copying a quiz to another class copies the file to the new class's path, so each class's quiz stands alone.

Calls for Colin: the 2 MB cap and the 1600 px size; a picture on each choice as well as on the question (the board draws the question only); whether HEIC from an iPhone is needed.

## Stage 3: Late Writers and Corrections

Artboards: Corrections, PhoneHeld, PhoneFix, PhoneChanged, and the Corrections rows of Creator2. Hold for Other Classes is not built: each class's quiz stands alone, as in Teams (`docs/decisions/2026-12-05-quiz-no-linked-blocks.md`).

- **H2 Writes Later** (a date per student; their answers count when they write).
- **H3 Corrections** (Corrections switch, Points Back None / Half / All, default Half (call 6); right answers hidden until fixes are sent (call 7); the student's Fix Your Answers with What Went Wrong and Send Fixes; Half Back / Fix Not Right in the card; Update and Return).
- **H4 A question changed while writing** (artboard PhoneChanged; migration `2026120901`, #2486): a question's version moves only on a change to what the student is shown; Changed and "Your teacher changed this question. Check your answer." with Keep My Answer on a question answered before the change, the answer always kept; Pick Up Where You Left Off names the changed questions; the card's Answered Before the Change for a change made while that try was open (`docs/decisions/2026-12-09-quiz-changed-while-writing.md`).

## Later, not in this plan

Retiring the results overlay (call 1, when Colin says), the paper copy and scanning, and the roadmap's Stages 5–7 (pass mark, practice mode, timed open and return, quiz bank, teacher phone).
