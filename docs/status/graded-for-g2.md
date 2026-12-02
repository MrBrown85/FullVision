# Grade Individually on the Assessment Form

Slice G2 of group work graded two ways (`docs/plans/graded-for-plan.md`, `docs/decisions/2026-12-02-group-rows-and-student-rows.md`; the data layer is G1, `docs/status/graded-for.md`). Built on `main` behind no switch; not released.

On a Pair or Group piece scored by Rubric or by Competencies, each row has a Grade Individually tick: under the criterion's name in the rubric editor (between the name and + Competency), under the competency chips in the chosen rubric's table, and under each competency on a piece scored by Competencies. Ticked means the row is in the piece's `collab_config.eachStudent`. It never shows on Individual, Points, Complete/Incomplete or DIBELS work, or in the Rubric Bank's editor window. The setting is the piece's, not the rubric's.

The tick is `teacher/assign-form-each.js`, styled from the Student Work card's ticks in `teacher/assign-form-card.css` (it grows past 32px when its name wraps). The form holds what changed until Save, and Cancel asks about it like any other change. Save writes through `Grader.gradeRowIndividually` (`shared/grader.js`) to `setRowForEachStudent`.

- Ticking changes no score and asks nothing (rule 5).
- Unticking a row of saved work asks first only when a member with no mark would take the group's mark (`backToGroupRowMoves`); the question also names members whose differing marks they keep. When the only change is that members keep their own marks, nothing is asked: after Save the Undo message says so ("Priya and Jordan keep their own marks on Simulation."). Undo puts the row back to Each Student and the marks, comments and checks back.
- One Save gives one Undo message. When the same Save changes the Factor, Category or Date Assigned in a way that moves grades, `GradeChange.offerUndo` names both in one message and its Undo undoes both.
- When the saved piece's rubric is not loaded, a press that would change a row says so in a sentence under the tick and changes nothing; pressing back to the saved setting is always allowed. If the rubric goes unloaded after a press, Save stops at the tick with the same sentence and writes nothing, as Title and Max Points stop it at their box.
- Edit a Copy gives the copy's criteria their original's tick, on scored and unscored work alike.

Not handled:

- The Student Work card's ticks keep their fixed 32px height, so in a wide font a wrapped label there squeezes inside the tick (Grade Individually's own ticks grow).
- A piece made Individual and back drops `apart` (as in G1).

Tests: `tests/assign-form-each.test.js`, `e2e/graded-for-form.spec.js`.
