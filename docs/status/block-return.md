# A Block's Own Return on the Assignments List

Colin, Dec 15 2026, after grading a group piece with a three-criterion Advanced rubric on the Assignments page: "there needs to be a button to return a grade/feedback on group assignments more easily. i had to scroll all the way to the top to return it. as soon as i start typing feedback or click a rubric or whatever, a button should appear either above or below the rubric for me to return." The only Return on the class list was the card's Return N Graded, in the card's header, and a group's block is often taller than the window. On `main`; not released yet.

In a class whose Student Page is on and that returns grades When I Return Them (`teacher/assign-block-return.js`, with the blocks' boxes in `teacher/assign-block-boxes.js`; the CSS is beside `.rsg-overall` in `teacher/assignments.css`):

- **A rubric or competency block** (a group's or a student's rows) ends with a place for its own Return, at the end of the line its Overall Comment is on.
- **A group's ledger row** (points or Complete/Incomplete work) has the place at the end of its members' line, or on a line of its own under them when they fill it. The row itself, and its comment's box, are exactly as they were.
- **A ledger's list** ends with the card's own Return N Graded again, under the header's rule and with its action (it asks first). One-line rows have no place: at 820 wide there is no room on the row for one.

What a place does:

- **The place is always there,** at one width, and empty while the block has nothing to return. So the comment's box never changes width, no word moves to another line, and nothing comes up under the pointer.
- **Return** the moment a level, a tick or a mark of the block waits as a draft, and at the first key typed in one of the block's boxes (the Overall Comment, a comment on a criterion, a Single-Point rubric's Work On and Went Beyond, a points box): the button follows the typing, not the save that comes after it. Text typed and deleted again takes it away. A Return that stays a Return keeps its very button, so a click in flight is never lost. The button (`.rsg-return-btn`) shares the rules of the card's tinted Return N Graded, at 32 px high: + New is the page's one solid button (`DECISIONS.md`, "Buttons and breadcrumbs"). On a touch screen it takes a press 44 px high and looks the same. Its hover line says who gets it ("2 drafts: Ava and Ben can’t see them yet."), and on a changed returned grade what they still see.
- **One click, no question.** The block is the grade on screen and is named for who gets it, as the grader dialog is, so it does not ask (the rule of Nov 10: a Return asks when it returns more than the grade on screen, or names nobody). A box edited since it last saved is saved first, the way leaving it saves it, so what is returned is what is typed even when the press comes with a box still in use (a tap, Safari, the keys). A box that was not touched is never written.
- **Not when a Return would return nothing, and not a corrected score.** Typing brings Return only when a Return would return the block: not while its work is out for revision or a quiz answer is still to assess. When saving a box changed what was typed (45 on a 10-point piece is saved as 20, with a toast and Undo; a value that is not a number is put back), nothing is returned on that press and Return stays: the teacher sees what was saved first. A group's Return returns the members still graded with the group, through `AssignReturns._returnDrafts` as every Return on the page; a member graded separately has a block and a Return of their own; a member apart on a row, or Missing or Excused, is not returned.
- **"Returned Dec 15"** in the button's place once it is given, in the words and date of the mark beside the block's name. It repeats that mark on purpose: it is the answer where the click was, and on a tall block the name is out of sight. The place takes the focus (`tabindex="-1"`), so Tab goes on into the next block.
- **Nothing moves, and the place stays under the pointer.** The place is on a line the block already has, so the block is no taller. When a click on Return also closes a comment box above it, or the list is drawn again, the page's scroll is moved by as much as the place moved.
- **The keyboard.** The comment, the comment bank's row under it and Return are in that order on the page, so Tab and a screen reader meet them as the eye does, and going on to Return does not put the bank's row away. The row goes once the block is returned, or when the focus leaves the comment's line. The comments' own Tab walk (a criterion's comment, the next criterion's, the Overall Comment, the next group) stops at Return after the Overall Comment when it shows.
- **A screen reader** is told once, by one quiet line for the page (`#rsg-return-said`, `role="status"`): "Returned to Group 1". A place is not a live region of its own.
- **With To Return pressed,** the card stays on the list while it still has a draft, so a block's Return brings its rows up to date in place and draws nothing again. When the card's last draft is returned the card leaves the list: the card that followed it is brought into view and its head takes the focus.

Found on the way and fixed here, in every class:

- A student with two blocks on one piece (a rubric and a competency outside it) has an Overall Comment box in each, for the one comment, and they were not kept in step: going into the second box and leaving it saved its old text over the comment typed in the first. What is typed in one is now shown in the other.
- With an empty Overall Comment in use, the rubric's comment bank offers its overall comments as chips under the box, and their whole text counted as the narrowest the card could be. In Demo Mode the card grew to 1,334 px in a 1,280 px window and every row above was laid out again (three rows, 54 px shorter each), so the page jumped as the teacher clicked into the box and again as they typed. The bank's box under an Overall Comment now asks for no width of its own (`.rsg-overall .rsg-crit-bank-box`), in every class.

The Draft or Returned mark stays beside the block's name, and the card's Return N Graded stays in its header (it returns every block at once, and asks first). A class that holds no grades (the Student Page off, or As Soon As I Save) draws exactly what it drew before. One student's own view, the grader dialog and the phone are unchanged: each already keeps Return in view (the row under the grader, the dialog's footer, the phone's bar under the card).

Calls made in the build, for Colin to keep or change:

1. **Beside the Overall Comment, not on a row of its own.** A row of its own made every graded block 46 px taller.
2. **No "Draft · Saved. Not returned yet." line beside it.** The Draft mark is beside the block's name, and `docs/design.md` rules out grey helper text; the dialog and one student's view keep the line.
3. **The label is "Return"**, as everywhere else; who gets it is in the hover line and the screen reader's name ("Return, Group 5, Regions Presentation"), not in the button. A touch screen has no hover.
4. **A second grid** (a rubric with a competency outside it) repeats the Overall Comment for each student, so it repeats the place too.
5. **There is no take-back for a Return,** here or anywhere else in FullVision (Take Back is for a Return for Revision only). A grade returned by a slip can be changed and returned again, but what the student saw stays seen. This change adds one-click Returns beside text boxes, so an Undo for a Return is worth deciding on.

Not built:

- An Undo or take-back for a Return.
- A keyboard shortcut for a block's Return (the dialog's ⌘/Ctrl+Enter is Return & Next and is unchanged).

Tests: `tests/assign-block-return.test.js`, `e2e/assignments-block-return.spec.js` (also in WebKit, `e2e/webkit/teacher/assignments-block-return.txt`).
