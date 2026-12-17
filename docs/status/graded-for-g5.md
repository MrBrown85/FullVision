# Group Work Graded Two Ways: the Student Page (G5)

G5 of `docs/plans/graded-for-plan.md` (removed; in git history) (decision: `docs/decisions/2026-12-02-group-rows-and-student-rows.md`; board "The Student Page, Whose Each Row Is", approved by Colin Dec 2 2026). On a returned pair or group piece, each rubric row (or competency, on a piece scored by competency) says whose mark it is: "You" for a row marked for the student alone (an Each Student row, or one they are apart on), "Your Group" for the others.

Migration applied Dec 2 about 19:45 UTC (md5s checked before and after); `student-submit` v42 deployed Dec 2 about 20:24 UTC from main @ fd650c9d; the app released in #2245 (Dec 2). What was built:

- **The server.** `migrations/2026120206_student_page_row_owner.sql` adds `student_submit._row_owner` (read-only) and one line to `student_submit.page`: each piece gains `row_owner: { mine: [row ids] }`, only for a member in one of the piece's pairs or groups, not Graded Separately or excluded, on work with rows, and only when the list is not empty. Nothing else of `collab_config` reaches a student: not who the group-mates are, not their apart rows, not `groupGradeAside`. The labels follow the setting as it is now, not a copy made at return (Colin, Dec 2). Rehearsal: `migrations/local-test/sections/2026-12-02-student-page-row-owner.md`. Undo: `migrations/local-test/student-page-row-owner-undo.sql`. Baseline, snapshot and `schema.sql` are as live will be after the apply.
- **The edge function.** `supabase/functions/student-submit/card-routes.ts` copies `row_owner.mine` as lower-case uuids, nothing else of it, and only beside a grade it sends: never on work not returned, nor while the piece is Missing or Excused (review of PR 2236).
- **The page.** `s/row-owner.js` marks the rows; `s/page-view.js` draws the line (`s/row-owner.css`). No `row_owner` (an old server or edge function, Individual work, a pair or group piece with nothing split, a student graded separately): today's page, no labels. Preview as Student does not load `s/row-owner.js` and is unchanged.
- **Demo Mode.** `#demo-card-split` (`s/row-owner-demo.js`) adds the board's Jigsaw, a returned pair piece, with `row_owner` worked out on the device by the server's rule. `#demo-card` and the other demo cards are unchanged.

Order: apply the migration, deploy `student-submit`, then release the app. Each step is safe without the next.

Tests: `tests/student-page-row-owner.test.js`, `e2e/student-row-owner.spec.js` (also in WebKit), and the SQL proof `migrations/local-test/student-page-row-owner.sql` (9 of 9 on PostgreSQL 17).

Not built: Preview as Student does not show the labels (it is the teacher's, in `teacher/`); The Whole Rubric shows none (the board draws them on Your Feedback only).
