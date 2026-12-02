# Group Work Graded Two Ways: G3, the Desktop Grader

G3 of `docs/plans/graded-for-plan.md` (see `docs/status/graded-for.md` for G1). Built from the board Colin approved on Dec 2 2026. Not released.

On a pair or group piece whose rows split (a row Graded Individually, or a member apart on one row), the desktop grader shows:

- The group's rows marked once, as before. They are drawn and saved for a member who is with the group on every row. The copy carries them to the others.
- When nobody is with the group on every row (in a pair, one member apart on each row, say), a group's row the drawn member is apart on is still the group's: its levels are the group's line, its keys, comment and checklist are written for a member with the group on that row, and nothing on it writes for the member apart. With everyone apart on a row, it says so and has nothing to grade.
- A row Graded Individually as a grid: the level names once, then a line per member, a cell a level. On a Six-Point (or any own-column) rubric the cells are its columns, headed by number and name, with no − | +; a cell or a key stores what the column counts as (`RubricScale.toStored`), as the grader's own buttons do. A Single-Point rubric has the four levels with − | +, and Work On and Went Beyond for each member instead of one Comment. Choosing a member's name shows that member's own pages beside the rubric ("Sent by Priya K. …", or "Not In" and Add Work for them). Its Comment chip opens a box for each member, saved as that member's own line (`critOwn`; a competency's comment on work with no rubric). Any other comment a member already holds on the row (one given to the group before the row was set to Each Student, or Went Beyond) shows under theirs, labelled, where it can be changed or cleared, and marks the chip.
- An Advanced Rubric's checklist on a row Graded Individually: the chip and list are the chosen member's ("Priya Kaur’s Checklist"), their own ticks stored per student as today (`Grader.setTick`), a tick moving their level as the grader's checklist does (`RubricChecks.levelAfterTick`).
- ⋯ on a group's row: Grade <Full Name> Separately on <Row> takes that member apart on that row only (the members card's ⋯ keeps Grade Separately, the whole piece). Their line appears under the row's levels. Its ⋯ holds Back to Group Grade on <Row>, which asks first when it would move anything ("Back to Group Grade on Simulation in Jigsaw?"). Its sentence names each thing that moves, in the phone's words: the level ("Jordan’s Developing on Simulation becomes Group 2’s Proficient."), the comment and Went Beyond note (taken, replaced or cleared), and the ticked boxes. Then it offers Undo. Undo puts back the member's level, ticks, and own comment and Went Beyond on that row, writing '' when they had none so the group's copied comment does not stay on the server.
- The whole-student Back to Group Grade's sentence names the rows that stay the member's own: rows graded for each student, and the rows they are apart on.
- Each member's own grade in Students in This Group (calc.js, through the footer's `_graderGrade`). "Same as group", its hint and the footer's one grade are not drawn on such a piece.
- A sentence when the rubric is not loaded (G1 fails closed): the rows are set aside and take no keys.
- 1 to 4 (1 to 6 on a Six-Point rubric) and + or − on a member's line grade that member; ↓ and ↑ go through every row and line. The grids are tables, not ARIA grids: ← and → stay the grader's next and previous student.
- A row's ⋯ menu opens upward, or the column scrolls, so it never runs under the Overall Comment.
- Sends and Late (the plan's "Not checked yet", answered): each send is stored per student, with its own day, and Late is per student (their own send's day, or their status, set by hand). One member's late send does not mark the group Late. The grader shows the chosen member's own send; when they sent nothing and someone in the group did, their pages read "Not In" and never Late (any member can send group work, Colin's Dec 2 call). Only the grader does this; the Assignments page behind it is unchanged.

A piece with neither key is drawn exactly as before.

Files: `teacher/grader-group-rows.js`, `grader-group-rows-kinds.js` (the columns and the checklist for each kind of rubric), `grader-group-rows-notes.js` (the comment boxes), `grader-group-rows-draw.js`, `grader-group-rows-act.js`, `grader-group-rows-back.js` (Back to Group Grade on a row), `grader-group-rows.css`, one-line hooks in `assign-grader-keys.js`, `assign-grader-parts.js`, `assign-grader-work.js`, and one Grader action, `Grader.apartOnRow` (`shared/grader.js`). Tests: `e2e/grader-group-rows.spec.js`, `tests/grader-group-rows-undo.test.js` (Undo with the RPCs recorded, and each sentence); `e2e/group-rows.spec.js` now clicks the member's cell in the grid.

Not built:

- Setting a row to Each Student, or back to The Group, from the grader. That is the assessment form's (G2).
