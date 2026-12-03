# Group Work Graded Two Ways on the Assignments List

A fix to group work graded two ways (`docs/plans/graded-for-plan.md`, `docs/decisions/2026-12-02-group-rows-and-student-rows.md`; G1 to G5 released in #2245). Found Dec 2 in Demo Mode on Light Refraction Lab: the Assignments page's own grading list drew a row ticked Grade Individually as one row for the pair, and a level chosen there was saved for Aiden alone. Colin's call (Dec 2): "Member lines", as the desktop grader draws them (G3). Released in #2253 (Dec 2).

On a pair or group piece whose rows split (a row Graded Individually, or a member apart on a row), each row of a group's block in the list is drawn by `teacher/assign-group-lines.js` (styled by `assign-group-lines.css`):

- A row Graded Individually: the row's name, then a line for each linked member, their face and full name at the left (named "Row, Graded Individually", as the grader names its grid). Each line is the list's own criterion row for that member, so a level, − | +, the number keys, Backspace, Comment, the checklist, a Six-Point rubric's scores and a Single-Point rubric's Work On and Went Beyond all write for that member alone, through `shared/grader.js`. A member marked Missing or Excused keeps a dimmed line that takes no clicks; the arrow keys and Tab pass over it, and no comment opens there.
- A row of the group's: one line, drawn for a member with the group on that row (`GraderGroupRows.rowFor`, G3's rule), so the copy carries what is written there to the members with the group and never to a member apart on it. With a member apart on it, the row's name comes first, then the group's line named for the group ("Group 2", its face hidden, as the grader's; "Row, Graded for the Group"), then a line for each member apart ("Row, Graded Separately"). With no one to draw the group's line for, a sentence and nothing to grade: "Everyone in Group 2 is graded separately on this row.", or, when those with the group are Missing or Excused, "Ben Brown is Missing, so no one in Group 2 is graded for the group on this row."
- The comment on the group's line is named for the group, and its Line for One Student is offered only for the members with the group there.
- A member's comment is stored in the same field the graders use, so one box is one stored comment everywhere (`GraderRowNotes`). On a row Graded Individually it is their line of their own (`critOwn`; a Single-Point rubric's is its Work On, as the graders'), and a criterion comment they already hold there shows under it as Earlier Comment. On a row they are apart on it is their criterion comment (`critNote`; the group's, copied before they went apart, until it is changed or cleared), with any line of their own under it ("Cara Only: …"). Each can be changed or cleared there.
- Rows that cannot be read (the rubric has not loaded) are set aside with a sentence, and Fill Row writes nothing and shows no toast.
- Fill Row and Clear on the group's block write every line the block shows: the group's line on each group row (through a member with the group on it) and each member's own lines. A member with a status (Missing, Excused or Late, as Fill Row already skips a student with one) is left out. Set Everyone To is unchanged: each student's cells with no score, a member's own lines included, and marks already there stay. Fill Column (no button on the list) is unchanged: each student without a status, their own line or through the group's copy.
- Rubric work whose rows split is always drawn by its rubric, and the card's ⋯ does not offer Grade by Competencies there: a competency fed by several criteria would write a group's criterion and a member's own at once. The grader dialog draws through the same choice.

Work scored by competencies follows the same rules, a competency a row. A piece with neither key, points work, and every student not drawn as a group are drawn as before.

Left to the graders: taking a member apart on one row, and Back to Group Grade on one row. The list's member strip keeps Grade Separately (the whole piece) only.

Not handled:

- Went Beyond shows in the list only on a Single-Point rubric, as for any student.
- Fill Row on competency work also fills a competency that is not in the rubric (an older quirk, not changed here).
- In a wide font, an Advanced rubric's Checklist and Comment chips run past the 200 px name column on every row of the list. This is older than this change and not fixed here.

Tests: `tests/assign-group-lines.test.js`, `e2e/assignments-group-lines.spec.js`.
