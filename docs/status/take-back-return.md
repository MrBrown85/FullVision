# Take Back a Returned Grade

Built Dec 16 2026 and released in #2784 (Dec 17), its migrations applied. It changes how grades are returned (CLAUDE.md rule 2). The decision: `docs/decisions/2026-12-16-take-back-a-return.md`; the design: `docs/plans/take-back-return-plan.md`.

- **Server.** `migrations/2026121701_take_back_return.sql` (the teacher's side: `take_back_return`, the history table, a change time on every Return path, the newer change wins) and `migrations/2026121702_take_back_student_reads.sql` (the student page hides a piece taken back). Rehearsal: `migrations/local-test/sections/2026-12-16-take-back-return.md`. The client sends the change's age on the three Return calls too, so it is released only after both files are applied.
- **Data.** `shared/data-take-back.js` (the row at once, one `take_back_return` per student under the cell's key, its own put-back), `shared/take-back-match.js`, the rule in `GradeState.afterTakeBack`; `shared/change-age.js` gives a Return and a Take Back of one cell one slot.
- **Desktop.** `teacher/take-back-ui.js`: the grader's Return & Next ▾ (beside Returned when there is nothing to return), the Assignments card's ⋯ Take Back Returned Work…, the gradebook's cell menu Take Back and column menu Take Back Returned Work…. One student waits on Undo for six seconds; more ask first.
- **Phone.** `teacher-mobile/grade-take-back.js`: Take Back beside Returned on one student's grading card, with Undo.
- **Tests.** The shared cases (`tests/fixtures/grade-state-cases.json`, run by GradeState and the SQL rehearsal); `tests/take-back-data.test.js`; `e2e/take-back.spec.js` (signed in with the fake server and the student's card, and Demo Mode).

Not in it yet:

- The Student card's own Take Back (the plan's table lists it beside its Return).
- The phone's Take Back sits on the card's bar, not in a student ⋯ menu.
- No Take Back in the grader while a revision is open: that revision's own Take Back is there, and two buttons named Take Back would be one too many.
- A help article.
