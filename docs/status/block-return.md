# A Rubric Block's Own Return, With Undo

Built Dec 15 2026; not released.

Colin, Dec 15 2026: "if a button that says 'return' is below one rubric, the user expects it to only return that rubric to that group or student. that's what they expect and how it should be. also … include an undo button there if the teacher changes their mind."

- **Where.** The Assignments page's class list, in a class that returns grades When I Return Them. Each rubric or competency block (a group's or a student's) ends with a place for Return at the end of the line its Overall Comment is on. The place is always there and always as wide, so the comment's box never changes width and nothing moves. A class that returns grades As Soon As I Save draws the line exactly as before.
- **When it shows.** While the block has a draft (the page's own sweep keeps it current, `AssignReturns._refreshReturns`), and from the first key typed in one of the block's boxes.
- **A press.** A box of the block still in use is left first, so its ordinary save runs; nothing else is saved. If the block then has nothing to return, nothing happens. Otherwise the app's Undo toast says "Returning to Group 5" for six seconds and the button reads "Returning…", disabled. There is no question to answer. Undo sends nothing and the block is still a draft. When the toast closes without Undo the grades are sent: `Grader.returnGrades` for exactly the students the grader dialog's Return returns for that block (`_graderReturnIds`), and no other block. The block's mark beside its name then says Returned and the place is empty.
- **What closes the toast.** Six seconds, another Undo toast taking its place (a second block's Return, or a change elsewhere that offers its own Undo), or leaving for another page of the app: each sends the block. Closing the tab or reloading during the six seconds sends nothing, and the block is still a draft.
- **Focus.** On a press the keys go to the button's place (it is focusable, not a Tab stop) without the page scrolling. Ordinary Tab from the Overall Comment goes through the comment bank, then to Return. Return is not a stop in the comments' own Tab walk (`teacher/crit-comment.js`), so typing on after Tab can never press it.
- **An open criterion comment.** A click anywhere outside an open criterion comment puts it away and the rows under it move up. A press on Return scrolls the page by as much, so the button stays under the pointer.
- **Code.** `teacher/assign-block-return.js` (the place, what it says, the press), called from `_rsgOverallCommentHtml` in `teacher/assign-rubric-grading.js` and from two lines of `teacher/assign-returns.js` (the sweep and the `returnOne` action). CSS: `.rsg-overall.has-return`, `.rsg-return`, `.rsg-return-btn` in `teacher/assignments.css`.
- **Tests.** `tests/assign-block-return.test.js` (19); `e2e/assignments-block-return.spec.js`, in Chromium and WebKit.

Not in it, on purpose:

- Ledgers. Points and Complete/Incomplete rows keep the card's Return N Graded at the top.
- Any button at the end of the card, saving of other boxes, mirroring of boxes (#2733), and any change to the shared dialog or focus helpers.
- A piece with a rubric and a competency outside it draws two blocks a student, so two places: each returns the same student.
- A larger press area for touch: the button is 28 px high, as the card's Return N Graded is.
