# The Quiz Answers Board's Ten Calls (2026-12-05)

Colin, Dec 5 2026, on the Quiz Answers Board (https://claude.ai/artifact/8oKeRDFRQpzNBCXm2Bgvth): "i'd like you to build what's there and what we've been talking about. leave out the "Paper copy and scanning" for now while we work on improving it, add the other parts first." He was taken through the board's ten open calls one at a time and picked an answer for each. The build is `docs/plans/quiz-board-build-plan.md`.

## What was decided

1. **The results overlay stays until the card proves out.** Grading moves into the quiz's own card on Assignments. The overlay (`teacher/quiz-results.js`) stays reachable and working until Colin has used the card and says to retire it; retiring it is its own pull request.
2. **Quizzes count in To Grade while any answer waits.** A quiz counts in the Dashboard's To Grade and the app icon until every sent answer is assessed and its levels confirmed, like any other handed-in work. This replaces the quizzes plan's "Any change to what To Grade counts" being out of scope.
3. **A level picked in the card saves at once**, through the grader, as every other grade in FullVision does. Confirm only turns the remaining dashed suggestions solid.
4. **Each comment on an answer has its own For the Student / Only Me switch**, default For the Student. A For the Student comment shows under that answer on the student page once the quiz is returned. A comment given to everyone with the same answer copies into each student's comment and keeps the switch.
5. **Per-answer overrides are built**, for every kind of answer, not only Text: Change Points (with Back to the Key), Count As Right, Doesn't Count for one student. This takes a migration, shown to Colin before it touches `gradebook-prod`.
6. **Points Back defaults to Half** on a new quiz with Corrections on. It can be set to None, Half or All per quiz.
7. **With Corrections on, right answers stay hidden until the student sends fixes.** The student sees Right / Not Right and What Went Wrong first.
8. **The board's wording is built as drawn**: Description for Screen Readers, Description Needed, Partial Credit / All or Nothing, Matches Can Repeat, Descriptors (taken from the competency's wording), To Assess, Ignore Capitals / Ignore Extra Spaces / Ignore Accents, Type and Choices Locked, Single Answer / Multiple Answers, Explanation (replacing "Why…"), Shown on Return, Hold for Other Classes. Today's quiz form wording is replaced where it differs.
9. **Next Student and Next Question stay tinted**, so Confirm is the one filled button in each view.
10. **Order:** grading in the card first, then the redrawn Quiz Creator, then the new question types (Stage 4), then blocks, late writers and corrections (Stage 3).

## What it does not change

- The printed paper copy, entering paper answers and scanning are not built now (Paper.dc.html, PaperSheet.dc.html, Print Paper Copy). They wait while the paper design improves.
- A suggestion is still not a grade until confirmed (DECISIONS, "Quizzes"). Confirm still writes only through `shared/grader.js`. Re-return stays as decided on Dec 4: a change that moves a returned student's score sends them back to "to return".
- How blocks are linked to one quiz: they are not (`2026-12-05-quiz-no-linked-blocks.md`).
