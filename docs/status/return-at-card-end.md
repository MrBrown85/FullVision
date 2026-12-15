# Return N Graded at the End of an Open Card

Built Dec 15 2026; not released.

Colin, Dec 15 2026: after grading a group at the bottom of a long opened assessment card on the Assignments page, he had to scroll all the way to the top to return it.

- **What it does.** An open card on the Assignments page draws its Return N Graded a second time, at the end of the card's list, at the right. It is the header's button under the header's rule: drawn only while the assessment has drafts and the whole class is on screen, the same question ("Return 3 Grades Now?"), the same students. Both come, change and go together. A card with nothing to return ends as it did before, with no gap. After a Return the page stays where the teacher is; the keys go to the card's next header button without the page scrolling to it, as before.
- **Which cards.** Every card the header's button is on: rubric pieces, points and Complete/Incomplete ledgers, group and individual. Not a DIBELS benchmark (it is not returned), not with one student open (Return is under their grader), and not in a class that returns grades As Soon As I Save.
- **Where.** `teacher/assign-return-ends.js` (the one builder for both places; `returnSlotHtml` for the header, `returnFootHtml` for the end), called from `_cardBodyHtml` and `renderAssessCard` in `teacher/assign-dibels.js`. Both places carry `data-return-slot-aid`, so `AssignReturns._refreshReturns` fills and empties the two in one sweep. The look is `.assess-return-foot` in `teacher/assignments.css`.
- **Also fixed.** A click into an empty Overall Comment made the card wider than the window when the rubric's comment bank held overall comments (1,334 px in a 1,280 px window): the bank's box under the Overall Comment no longer asks for a width of its own (`.rsg-overall .rsg-crit-bank-box`).
- **Safari.** A dialog now gives the focus back to what opened it without moving the page (`teacher/focus-back.js`, one line, every dialog that uses it). Safari scrolls to the focus a moment after it is given, and by then the Return had moved the focus to the card's header: the page jumped 6,000 px to the top of the card. Chromium never did.
- **Tests.** `tests/assignments-return.test.js` ("the end of an open card"); `e2e/assignments-return-at-end.spec.js`, in Chromium and WebKit.

Not built, on purpose:

- No Return for one group or one student's block, nothing that appears at the first key typed, no reserved place, and nothing that saves or mirrors a comment box. The first version of this (branch `claude/group-return-near-rubric`) did those in about 600 lines; this one is the small version.
- A quiz graded in its own card (the quizzes switch) keeps only the header's button: its body is a panel with its own scrolling lists, drawn by `teacher/quiz-card-grade.js`.
