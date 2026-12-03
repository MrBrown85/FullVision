# Grade Individually on the Assessment Form

Slice G2 of group work graded two ways (`docs/plans/graded-for-plan.md`, `docs/decisions/2026-12-02-group-rows-and-student-rows.md`; the data layer is G1, `docs/status/graded-for.md`). Built on `main` behind no switch; released in #2245 (Dec 2).

On a Pair or Group piece scored by Rubric or by Competencies, each row has a Grade Individually tick: under the criterion's name in the rubric editor (between the name and + Competency), under the competency chips in the chosen rubric's table, and under each competency on a piece scored by Competencies. Ticked means the row is in the piece's `collab_config.eachStudent`. It never shows on Individual, Points, Complete/Incomplete or DIBELS work. The setting is the piece's; the Rubric Bank's editor window shows the rubric's own default, which a piece copies when the rubric is attached (G6, `docs/status/graded-for-g6.md`).

The tick is `teacher/assign-form-each.js`, styled from the Student Work card's ticks in `teacher/assign-form-card.css` (it grows past 32px when its name wraps; its gaps are tighter so the name fits one line in Inter on Linux and ChromeOS too). The form holds what changed from the moment it opens (a new form, Edit, or the page starting again clears it) until Save, and Cancel asks about it like any other change. A press asks nothing. What Save does is `teacher/assign-form-each-save.js`; it writes through `Grader.gradeRowIndividually` (`shared/grader.js`) to `setRowForEachStudent`.

- Ticking changes no score and asks nothing (rule 5).
- Save Changes asks first, before anything is written, when a row going back to the group would give a member with nothing on it the group's mark (and says which of the mark, comment, Went Beyond note and checkboxes go with it). It works this out on the piece as Save will write it, with the form's pairs or groups (`groupRowMovesOn` in `shared/data-group-rows-set.js`), so regrouping in the same form cannot move a mark unasked. A Yes holds only for that form.
- When the only change is that members with differing marks keep their own, nothing is asked: after Save the Undo message says so ("Priya and Jordan keep their own marks on Simulation.").
- One Save gives one Undo, and it puts back every row the save changed (ticked on or off, a mark moved or not) and the marks, comments and checks it copied. When the same Save changes the Factor, Category or Date Assigned in a way that moves grades, `GradeChange.offerUndo` names both in one message and its Undo undoes both.
- Individual work keeps no rows of its own: saved as Individual, or saved from Individual to Pair or Group, the piece drops `eachStudent` and `apart` here as the server does.
- When the saved piece's rubric is not loaded, a press that would change a row says so in a sentence under the tick, in a live region a screen reader announces (kept in the accessibility tree when empty, and the tick's description). If the rubric goes unloaded after a press, Save stops at the tick with the same sentence and writes nothing, as Title and Max Points stop it at their box. Pressing back to the saved setting is always allowed.
- Edit a Copy gives the copy's criteria their original's tick, on scored and unscored work alike. Save asks its questions (the row's, then the Factor's) before the copy goes into the class's rubrics, so a No writes nothing; a Yes to the Factor holds until the save is done or a form opens.
- The piece's server id landing while its form is open keeps the unsaved ticks.

Not handled:

- The Student Work card's ticks keep their fixed 32px height, so in a wide font a wrapped label there squeezes inside the tick (Grade Individually's own ticks grow).
- A piece made Individual and back drops `apart` (as in G1), and now `eachStudent` with it.

Tests: `tests/assign-form-each.test.js`, `e2e/graded-for-form.spec.js`.
