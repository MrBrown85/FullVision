# Late Work in Bulk Edit, and the Assignments calendar (2026-12-01)

**Status.** A plan. Nothing is built. Colin, Dec 1: "Build it … orchestrate PRs getting merged release once they're finished", scope "Board as drawn". Due dates stay optional and late work stays open by default; requiring a due date and closing at the end of the semester by default is an idea he has not decided ("Not yet"), so nothing here builds it.

**What it is for.** On Dec 1 students in Colin's Social Studies 10 were locked out of late work and he could not see why from Bulk Edit: "i can't see what students can submit to on their app and what they can't." Bulk Edit gains the late-work setting, and a calendar shows every assessment as a bar from its date assigned to its due date, with its late-work days after it. The calendar is for bulk editing and for seeing when things are due (Colin: "this is for bulk editing and visualizing for teachers when things are due"). It shows nothing about students or their work.

**Board.** "Bulk Edit: Late Work Column", https://claude.ai/artifact/3oENpP2S4Gnuc67BJVdM3p (private to Colin). Copies a builder can read and render: `~/.claude/projects/-Users-brown-colin-FullVision/handoff-calendar/board/` (each `.dc.html` beside `support.js`; serve the folder over http and open the file). `Spans.dc.html` is the working calendar; its script is the reference for every rule below, and `handoff-calendar/tests/` holds the Playwright scripts that drove it. It is a workboard: build from the rules here and the real app's CSS, not from the board's own CSS. Made-up data on it: some dates, the two undated pieces, "Back to List".

## Rules every slice follows

1. **The Assignments top bar does not change** (Colin: "will this stay, because i like it?"): Search, All / Submitted / To Grade / Not In, ⋯, + New Assessment. The calendar is a new item in the ⋯ menu beside Bulk Edit. No view switch.
2. **Every button and every menu item with a word has a line icon before it** (`LINE_ICONS`, `shared/constants.js`). A new choice list is a menu button with icon rows, never a native `<select>`. Bulk Edit's existing native selects (Module, Category, Students Send, the Set… picks) stay as they are.
3. **One name per thing.** The setting is "Late Work" everywhere it is new (the form keeps its question, "Can Students Send After <due>?"). Its choices: "Yes, Marked Late", "Until End of Term", "Until <day>" and "No". The last day is "Until", never "Closes". A piece students cannot send to now says "Closed".
4. **No grade math, nothing about students.** A date change that can move a grade asks first and offers Undo, exactly as Bulk Edit does today (`GradeChange.question`); follow that code, do not write a second rule.
5. **Demo Mode works** for every slice.
6. **Dark until whole.** The calendar is behind the build flag `assignCalendar` (`shared/build-flags.js`) until its last slice turns it on. The Bulk Edit slices ship as they merge.
7. **Size limits.** `teacher/assign-list.js`, `teacher/page-assignments.js` and `shared/data-student-work.js` are at their limits: new code goes in new files.
8. `docs/design.md`, `docs/testing.md` and, for the database slice, `docs/migrations.md` apply in full. Check a designed screen at 1366 × 640, 1536 × 740 and 1920 × 950, and in the wide font.

## What is built

### A. Bulk Edit (board: Proposed, Bulk, States, ClosedFilter, MoveDates)

- **A Late Work column** after Students Send, shown when the class takes student work. The cell is a menu button showing the choice ("Yes, Marked Late", "Until Feb 7", "Until End of Term", "No"); "Until <day>" opens a date field whose earliest day is the due date. Empty when the piece takes nothing or has no due date. Under it, "Closed" in the notice colour (the `alv-sub alv-warn` style) only when students cannot send now.
- **The bulk bar** gains "Late Work…" (the same choices for every ticked row) and one "Dates…" menu that replaces Set Due Date: "Set Due Date" with a date field, then "All Dates 1 Day Later", "All Dates 1 Week Later", "All Dates 1 Day Earlier", "All Dates 1 Week Earlier". "All Dates" moves the date assigned, the due date and an Until day together. Each shows the existing Undo line.
- **A Closed filter** chip beside No Due Date. On, it lists only pieces students cannot send to now, with one action above the rows: "Reopen These N, Marked Late" (sets them to Yes, Marked Late; Undo).
- **Bulk Edit hides the student list** while it is open, and Done Editing brings it back exactly as it was (sort, scroll); focus moves somewhere sensible if it was in the list. The table must fit at 1366 with no sideways scroll; Late Work is about 120 px wide.

### B. The calendar (board: Spans)

- **Getting there.** ⋯ → Calendar. A "Back to List" button sits where Done Editing sits. The student list is hidden as in Bulk Edit. Under the top bar: previous month, the month's name, next month, Today, then the line that says what just changed, with Undo.
- **The grid.** Weeks run Sunday to Saturday; Saturday and Sunday are narrow and shaded; today's number is marked. A month shows six weeks.
- **Bars.** One per assessment, from date assigned to due date, in its module's colour (a tint, with a solid edge in the full colour at its start; no module is grey), its title on it. After the due date a striped stretch in the same colour runs to the last day late work is taken: to the Until day, to the term's end, or on with a dashed end for Yes, Marked Late. No stripe for No, or for a piece that takes nothing. A piece with no due date is an open bar from its date assigned with a dashed end.
- **Rows.** At most three rows of bars a week, then "+ N More" (click to open the week, "Show Less" to close it). Pieces assigned, due or closing that week come first, then dated pieces passing through, then undated ones. A piece keeps its row while anything is dragged. The selected piece always shows.
- **Selecting.** Click a bar: it is outlined in every week it crosses and a bar above the grid shows its title, Assigned, Due, Late Work (a menu with icons) and, for Until, the day; Open opens the form. Escape or a click on an empty day lets go.
- **Dragging.** The left handle sets Assigned, the handle at the due date sets Due, the handle at the end of the stripe sets Until; the middle of a bar moves every date together. Handles have a 24 px grab area; their label shows only while pointed at. While dragging: the bar lifts, a dashed outline stays where it started, a label by the pointer names the date ("Due Fri, Nov 13"), and the days it will cover are tinted. Letting go outside the grid changes nothing. Rules: Due never before Assigned; Due dragged past the Until day makes Late Work Yes, Marked Late (as migration 2026120201 does); Until dragged back onto Due makes it No; the open end of an undated bar sets a due date. A press that moves under 4 px is a click.
- **Keyboard.** Tab reaches bars and handles; Left and Right move a focused handle a day; Shift+F10 or the menu key opens the bar's menu; Cmd/Ctrl+Z undoes. Everything a drag does can be done by typing in the selection bar (WCAG 2.2, 2.5.7).
- **Undo** steps back through every change made in the calendar, one at a time; the line always names the change it will undo.
- **Right-click a bar** (or Shift+F10): a heading with the module's colour, the title and its days in words ("Oct 30 to Nov 6, late until Nov 13"); "Reopen, Marked Late" only when it is closed now; Open; Duplicate; Late Work ›; Module ›; "1 Week Later" and "1 Week Earlier", each naming the due date it gives; Remove Due Date; Hide From Calendar; Delete… (the app's own confirmation). Rows that do not apply are left out. The Until choice names its day ("Until Wed, Nov 11"). Menus stay inside the window.
- **Right-click an empty weekday**, or click its number: "No School This Day". The day is shaded and labelled "No School", and what was due or closed that day moves to the next school day, with Undo. "School Is On This Day" removes the shading and moves back each piece that day pushed, if it still sits where the day put it; a piece changed since is left alone (Colin, Dec 1: "Yes, move back"). The line names what it did ("3 Due Dates Moved Back"), with Undo. What a No School day moved is remembered with the day, on that device, so from another computer it only removes the shading.
- **Drag across empty days** to draw a new assessment: the form opens with those dates.
- **Term ends** are a line at the end of the day, labelled "Term 1 Ends", from the class's reporting terms.
- **Show and hide.** Hide From Calendar hides one piece; clicking a module in the key at the foot hides or shows that module (hidden: a hollow swatch and its name struck through). "N Hidden" lists hidden pieces, each with Show, and Show All. Hidden pieces, hidden modules and No School days are remembered for the class on that device (localStorage); nothing about them is sent to the server. A colour key at the foot names "Assigned to Due" and "Late Work".

### C. "Until End of Term" (database)

A new `after_due` value, `term`: late work closes on the last day of the reporting term that holds the due date, and follows the due date and the class's terms when either changes. It needs a migration that patches existing functions (the full list in `docs/migrations.md`): the check on `assessment.after_due`, `set_assessment_student_work`, the student page's window (`student_submit._work_window` and whatever else reads `after_due`), and the triggers of 2026120201 where they name `until`. A class with no term holding the due date falls back to Yes, Marked Late. Quizzes carry their own `after_due`: give them the same value if it is a small step, else leave the choice off the quiz card and say so. The client reads the same rule (`shared/data-student-work.js`, `_studentWorkWindow`), and the choice appears in the form's row, Bulk Edit and the calendar from one list of choices.

## Slices and order

One builder keeps an area. A pull request that edits a file another open pull request edits waits for it to merge. Whoever orchestrates keeps the order; ask before opening a pull request.

| Slice | What                                                                                                                                                                                         | Files it owns                                                                                          |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A1    | The Late Work column, "Closed", the Closed filter and Reopen. A new `shared/late-work.js`: the list of choices with their words and icons, the word for a piece's setting, and "closed now". | `teacher/assign-list.js` and a new file beside it, a new stylesheet, `shared/late-work.js`             |
| A2    | "Late Work…" and "Dates…" in the bulk bar; the student list hidden in Bulk Edit.                                                                                                             | the same                                                                                               |
| B1    | The calendar's shell behind the flag: ⋯ → Calendar, Back to List, the grid, bars, rows, month buttons, term ends, the keys, show and hide. Nothing can be changed yet.                       | new `teacher/assign-calendar*.js` and stylesheet, `teacher/assign-toolbar.js`, `shared/build-flags.js` |
| B2    | Selecting, the selection bar, dragging, keyboard, Undo.                                                                                                                                      | the calendar's files                                                                                   |
| B3    | The menus, No School This Day, drawing a new assessment, undated bars.                                                                                                                       | the calendar's files                                                                                   |
| C1    | The migration and the client rule for `term`. A draft until applied; Colin sees the SQL first.                                                                                               | `migrations/`, `shared/data-student-work.js`, `shared/data-work-until.js`, the form's row              |
| C2    | "Until End of Term" added to `shared/late-work.js` (after A1 and C1).                                                                                                                        | `shared/late-work.js`                                                                                  |
| B4    | The flag on: teachers see the calendar. Help article and `docs/status/`.                                                                                                                     | `shared/build-flags.js`, `help/`                                                                       |

A1 and B1 and C1 start together. A2 follows A1; B2 follows B1 and A1 (it uses `shared/late-work.js`); B3 follows B2; C2 follows A1 and C1; B4 is last. Every pull request that touches a designed screen or the database gets an independent review before it merges. One release at the end, when all of it is merged and the migration applied.

## Decisions made while planning, for Colin to change if he wants

- "Back to List" is the wording of the way out of the calendar.
- The calendar hides the student list, as Bulk Edit will.
- No School days are kept on the device, not in the database, so a second computer does not show the shading (the moved due dates are saved as usual).
- Days off skip Saturday and Sunday and other No School days; FullVision has no school calendar, so Pro-D days are marked by hand.
