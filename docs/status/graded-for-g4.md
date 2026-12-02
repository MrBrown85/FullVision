# Group Work Graded Two Ways on the Phone

G4 of group work graded two ways (`docs/plans/graded-for-plan.md`, `docs/decisions/2026-12-02-group-rows-and-student-rows.md`, `docs/status/graded-for.md`): the phone grader on a pair or group piece whose rows are graded two ways. Built on `claude/graded-for-phone`; not released.

When a piece has a row graded for Each Student, or a member apart on a row, the group's card shows a part headed The Group with the group's rows, then a part per member, headed by their face, name and the grade `shared/calc.js` gives them (`assessmentCellValue`, said as the desktop's Students in This Group says it), holding their Each Student rows and any row they are apart on (`teacher-mobile/grade-group-rows.js`, `teacher-mobile/group-rows.css`). A piece with neither key draws as before.

A ⋯ beside a group row opens a half sheet with Grade (Full Name) Separately for each member not apart on it; a ⋯ beside a member's apart row opens one with Back to Group Grade. Back to Group Grade asks Back to Group Grade? only when something would move, naming what moves (`backToGroupOnRowSource`, `backToGroupRowMoves`), then shows Undo (`teacher-mobile/grade-group-moves.js`). The board drew no ⋯ menus; these use the phone's existing half-sheet menu (`.m-more-sheet`) with the desktop's items. Whole-member Back to Group Grade moved to the same file, and on a split piece its question names the group's rows only. The Grader carries the row actions as `gradeSeparatelyOnRow` and `backToGroupOnRow` (`shared/grader-group-rows.js`, new, so `shared/grader.js` is not touched; G3 can use the same two).

A comment on a member's own row is their line alone (`rubric_score.own_comment`, through `teacher-mobile/crit-own.js`), with the placeholder Only on (First)'s sheet and page. A member away (Missing or Excused) keeps a blank, dimmed line and their grade comes from their other rows. While the piece's rubric has not loaded, the card says so above today's rows, Back to Group Grade says nothing was changed, and Missing and Excused say why they can't be set; for a member with own rows, More names the rows to clear first.

Tests: `tests/phone-group-rows.test.js`, `e2e/phone-group-rows.spec.js` (each state at 390 x 844, a fit check in the page's font and a wide one).

Not built: the assessment form's setting (G2), the desktop grader (G3), the student page's words, a rubric's default and the help article (G5 to G7).
