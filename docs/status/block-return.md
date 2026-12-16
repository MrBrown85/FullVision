# A Rubric Block's Own Return, With Undo

Built Dec 15 2026; not released.

Colin, Dec 15 2026: "if a button that says 'return' is below one rubric, the user expects it to only return that rubric to that group or student. that's what they expect and how it should be. also … include an undo button there if the teacher changes their mind."

- **Where.** The Assignments page's class list, in a class that returns grades When I Return Them. Each rubric or competency block (a group's or a student's) ends with a place for Return at the end of the line its Overall Comment is on. The place is always there and always as wide, so the comment's box never changes width and nothing moves. A class that returns grades As Soon As I Save draws the line exactly as before.
- **When it shows.** While the block has a draft, kept current by the page's own sweep (`AssignReturns._refreshReturns`): at once on a level or a tick, and when a typed comment saves (about 0.8 s after the last key, or on leaving the box). It does not show at the first key: nothing is saved then, so there is nothing a Return could return.
- **A press.** A box of the block still in use is left first, so its ordinary save runs; nothing else is saved. The app's Undo toast then says "Returning to Group 5" for six seconds and the button reads "Returning…", disabled. There is no question to answer. Undo sends nothing and the block is still a draft. When the toast closes without Undo the grades are sent: `Grader.returnGrades` for exactly the students the grader dialog's Return returns for that block (`_graderReturnIds`), and no other block. The block's mark beside its name then says Returned and the place is empty.
- **What closes the toast.** Six seconds, or another Undo toast taking its place (a second block's Return, or a change elsewhere that offers its own Undo): each sends the block. Leaving for another page of the app does not close it early: the return is sent when its six seconds pass, from whichever page is showing. Closing the tab or reloading during the six seconds sends nothing, and the block is still a draft.
- **With To Return pressed.** As after the page's other Returns, the list is drawn again: a card whose last draft a block returned leaves the list. While the card still has a draft it stays, and the page does not move.
- **Focus and Tab.** On a press the keys go to the button's place (focusable, not a Tab stop) without the page scrolling. Return is an ordinary Tab stop after the Overall Comment and its comment bank, and is not a stop in the comments' own Tab walk (`teacher/crit-comment.js`). Where no comment bank shows (a competency-only piece, or the `commentBank` flag off), ordinary Tab from the Overall Comment lands on Return, so typing on presses it at the first space; the Undo toast covers that.
- **Two blocks a student.** A piece with a rubric and a competency outside it draws two blocks a student, so two Returns; each returns the same student. Accepted.
- **Code.** `teacher/assign-block-return.js` (the place, what it says, the press), called from `_rsgOverallCommentHtml` in `teacher/assign-rubric-grading.js` and from two lines of `teacher/assign-returns.js` (the sweep and the `returnOne` action). It reads `AssignReturns` and `AssignGraderParts` through their bridges and does not import them: an import ran the grader's files before the recording files they wait on, and the grader's recording card stopped drawing (caught by GitHub's run on #2735). CSS: `.rsg-overall.has-return`, `.rsg-return`, `.rsg-return-btn` in `teacher/assignments.css`.
- **Tests.** `tests/assign-block-return.test.js` (18); `e2e/assignments-block-return.spec.js`, in Chromium and WebKit.

Not in it, on purpose:

- Ledgers. Points and Complete/Incomplete rows keep the card's Return N Graded at the top.
- Any button at the end of the card, saving of other boxes, mirroring of boxes (#2733), and any change to the shared dialog or focus helpers.
- Return at the first key typed, and scrolling the page when a press closes an open criterion comment (every other click outside one moves the rows under it the same way).
- A larger press area for touch: the button is 28 px high, as the card's Return N Graded is.
