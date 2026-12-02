# Group Work Graded Two Ways: G3, the Desktop Grader

G3 of `docs/plans/graded-for-plan.md` (see `docs/status/graded-for.md` for G1). Built from the board Colin approved on Dec 2 2026. Not released.

On a pair or group piece whose rows split (a row Graded Individually, or a member apart on one row), the desktop grader shows:

- The group's rows marked once, as before. They are drawn and saved for a member who is with the group on every row. The copy carries them to the others.
- A row Graded Individually as a grid: the level names once, then a line per member with four equal cells. Choosing a member's name shows that member's own pages beside the rubric ("Sent by Priya K. …", or "Not In" and Add Work for them). Its Comment chip opens a box for each member, saved as that member's own line (`critOwn`; a competency's comment on work with no rubric).
- ⋯ on a group's row: Grade <Name> Separately takes that member apart on that row only. Their line appears under the row's levels. Its ⋯ holds Back to Group Grade, which asks first when it would move a mark ("Jordan’s Developing on Simulation becomes Group 2’s Proficient."), then offers Undo.
- Each member's own grade in Students in This Group (calc.js, through the footer's `_graderGrade`). "Same as group", its hint and the footer's one grade are not drawn on such a piece.
- A sentence when the rubric is not loaded (G1 fails closed): the rows are set aside and take no keys.
- 1 to 4 and + or − on a member's line grade that member; ↓ and ↑ go through every row and line.

A piece with neither key is drawn exactly as before.

Files: `teacher/grader-group-rows.js`, `grader-group-rows-draw.js`, `grader-group-rows-act.js`, `grader-group-rows.css`, one-line hooks in `assign-grader-keys.js`, `assign-grader-parts.js`, `assign-grader-work.js`, and one Grader action, `Grader.apartOnRow` (`shared/grader.js`). Tests: `e2e/grader-group-rows.spec.js`; `e2e/group-rows.spec.js` now clicks the member's cell in the grid.

Not built:

- Six-Point and Single-Point rubrics: a sentence says this grader cannot mark a row for each student on them yet, and those rows show no levels.
- An Advanced Rubric's checklist on a row Graded Individually. Each member's ticks are their own, so the chip is not drawn there.
- Setting a row to Each Student, or back to The Group, from the grader. That is the assessment form's (G2).
