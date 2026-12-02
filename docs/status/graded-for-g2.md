# Grade Individually on the Assessment Form

Slice G2 of group work graded two ways (`docs/plans/graded-for-plan.md`, `docs/decisions/2026-12-02-group-rows-and-student-rows.md`; the data layer is G1, `docs/status/graded-for.md`). Built on `main` behind no switch; not released.

On a Pair or Group piece scored by Rubric or by Competencies, each row has a Grade Individually tick: under the criterion's name in the rubric editor (between the name and + Competency), under the competency chips in the chosen rubric's table, and under each competency on a piece scored by Competencies. Ticked means the row is in the piece's `collab_config.eachStudent`. It never shows on Individual, Points, Complete/Incomplete or DIBELS work, or in the Rubric Bank's editor window. The setting is the piece's, not the rubric's.

The tick is `teacher/assign-form-each.js`, styled from the Student Work card's ticks in `teacher/assign-form-card.css` (it grows past 32px when its name wraps; the Student Work ticks stay 32px). The form holds what changed until Save, and Cancel asks about it like any other change. Save writes through `Grader.gradeRowIndividually` (`shared/grader.js`) to `setRowForEachStudent`. Ticking changes no score and asks nothing (rule 5). Unticking a row of saved work asks first when anyone would move (`backToGroupRowMoves`: members with no mark take the group's, members with differing marks are set apart), and after Save offers Undo, which puts the row back to Each Student and the marks, comments and checks back. When nothing would move it asks nothing. When the saved piece's rubric is not loaded, pressing the tick says so in a sentence under it and changes nothing.

Not handled:

- A refusal at Save (the rubric unloaded between the press and Save) is not shown; the form has closed.
- When Factor or Category and a row back to the group change in one Save, the grade-change toast replaces the row's Undo toast.
- Edit a Copy on an unscored piece does not carry the ticks to the copy's new rows.
- A piece made Individual and back drops `apart` (as in G1).

Tests: `tests/assign-form-each.test.js`, `e2e/graded-for-form.spec.js`.
