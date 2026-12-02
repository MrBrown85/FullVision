# Group Work Graded Two Ways: a Rubric's Default (G6)

G6 of `docs/plans/graded-for-plan.md` (decision: `docs/decisions/2026-12-02-group-rows-and-student-rows.md`; the form's tick is G2, `docs/status/graded-for-g2.md`). A rubric keeps Grade Individually on each criterion as its default; a piece takes a copy when the rubric is attached, and after that the piece owns it.

Built, not applied, not released:

- **The server.** `migrations/2026120207_rubric_grade_individually.sql` adds `criterion.grade_individually` (boolean, not null, default false) and carries it in `upsert_rubric` (no key keeps what is stored, so the app already in teachers' browsers keeps the setting), `get_class_bundle`, `duplicate_course` and `import_json_restore`. The student page never sends it. Rehearsal: `migrations/local-test/sections/2026-12-02-rubric-grade-individually.md`. Undo: `migrations/local-test/rubric-grade-individually-undo.sql`. Baseline, snapshot, `schema.sql` and `types/database.d.ts` are as live will be after the apply. The client reads the column, so this merges only after the apply (`docs/testing.md`, a migration pull request is a draft until then).
- **The Rubric Bank's editor window** (`teacher/assign-form-each.js`, `defaultTick`): the same Grade Individually tick on every criterion, always shown, with the hint "Used when this rubric is on pair or group work." as its tooltip. A press changes the draft; Save Rubric keeps it on the rubric (`criterion.gradeIndividually`), Cancel asks first. No piece or score changes. The same window opened from the form (Edit Rubric, Edit All, Edit a Copy) edits the rubric's default too.
- **Attaching a rubric** (`saved` in `teacher/assign-form-each.js`): on Pair or Group work, a row the saved piece does not have yet starts from its criterion's default. That covers a new piece, Start from Past, a rubric changed on the form, a copy to another class (which starts as Individual) made Group, and work that was Individual made Pair or Group. Save writes those rows to the piece through the G2 path (`AssignFormEachSave.save`); unticking one before Save writes nothing for it. Starting from the default is not a change the teacher made, so Cancel does not ask about it. No score moves: a row going back to the group still asks first (G2).
- **A piece owns its copy.** A row on the saved piece's rubric keeps the piece's setting, so editing the rubric's default later never changes a piece, and ticking on the form never changes the rubric. Edit a Copy's criteria take their original's tick on the piece, not the copied default.
- **Data.** Loaded from the bundle and the fallback reader (`shared/data-rubrics.js`), saved with every rubric save (`gradeIndividually` in the payload, `grade_individually` on the wire), so the offline outbox and local-id rekeying carry it. Duplicate in the Rubric Bank and a copy to another class keep it; a linked edit offers a changed default to copies that still had the original's ("Grade Individually on “Notes” → On") and names a copy that changed it there. A backup carries it and a restore sends it. Export All holds no rubric definitions. Demo Mode keeps it in the class's rubrics.

- **A rubric built on the form** (Blank, or Use This Rubric's Competency Rubric) on Pair or Group work takes the piece's ticks as its own defaults when the piece is saved (`keepAsDefaults`, called from `_persistPendingFormRubric` in `teacher/assign-crud.js`). A copy held for the form (Copy From Another Class, Start from Past from another class, Edit a Copy) keeps the defaults it was copied with (`_heldCopy`, never saved).

Colin's calls, Dec 2: the tick is always shown in the Rubric Bank's editor; the hover hint is enough; "Yes, for a new rubric" (a rubric built on the form keeps the piece's ticks; editing an existing rubric from a piece, and the form's ticks on an existing rubric, never change the rubric).

Not handled:

- A rubric changed on a saved piece leaves the old rubric's row ids in `eachStudent`, as G2 does; the data layer ignores ids not on the piece's rubric.

Tests: `tests/rubric-grade-individually.test.js`, `tests/assign-form-each-default.test.js`, `e2e/rubric-grade-individually.spec.js`.
