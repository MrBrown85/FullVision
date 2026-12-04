# Hand In and Handed In on the Student Page

`docs/decisions/2026-12-04-handed-in-stays.md`; board "Student Assignments: Hand In, Handed In and Motion" (artboards Main and Chromebook), approved Dec 4 2026. Lane A of four built from that board.

Where it stands: released in #2363 (`docs/releases/2026-12-04-2363.md`). The student page only (`s/page-view.js`, `s/page-view.css`, `s/assignments.js`), with What the Levels Mean taken out of `shared/student-view.js`, `s/student.js` and `s/app.js`. Preview as Student draws the same. No database change.

- **Built:** Hand In My Work and Hand In My Revision with the upload icon; work handed in stays on To Do or Coming Up as a Handed In card with See or Change It, not counted, until its grade comes back; the card folds into it (260 ms, off with Reduce Motion); Not Handed In Yet with a dashed ring (a quiz sent keeps Not Assessed Yet); To Do and Coming Up; on a Chromebook the Description and the action in a bar at the card's foot, always in view; What the Levels Mean removed.
- **Tests:** `tests/student-send.test.js`, `tests/student-card-deck.test.js`, `tests/student-group.test.js`, `tests/student-revise.test.js`, `tests/student-feedback.test.js` and the rest of the student page's unit tests; `e2e/student-hand-in-cards.spec.js` (phone and Chromebook, the wide font, the fold; also in WebKit).
- **Not built:** the Check and Hand In screen, the Sent screen's words and the help sheet (lane B); motion between tabs and screens (lane C); recording's Get Ready (lane D). My Learning's row for work waiting still says Sent (for Colin). The front page's picture of the student page still shows Send My Work until the pictures are retaken.
