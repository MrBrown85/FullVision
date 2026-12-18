# Handoff Review Plan: S19 (2026-11-12)

Slice S19 of `docs/plans/student-page-build-plan.md`: the cleanup review of Nov 12 and its overnight run (about 50 pull requests merged). The slices, the night's waves and the skeptics' notes are in git history. Kept because `docs/DECISIONS.md`, `docs/decisions/2026-12-10-sign-up-stays-open.md` and `docs/class-loading-plan.md` cite it; it can go once they don't.

## Colin's Rulings That Others Cite

Section 6 of the original listed 23 decisions; Colin's rulings are in DECISIONS, "Handoff review rulings (2026-11-12)". The ones cited elsewhere:

- **Decision 23** (Nov 13): the sign-in re-check runs beside the class load, and the saved class list draws meanwhile (DECISIONS, "Start-up draws the saved class list first"). Built on the desktop; the phone has no re-check.
- **Item 24, closed sign-up:** off Colin's list (Nov 13); sign-up stays open (`docs/decisions/2026-12-10-sign-up-stays-open.md`).
- **Kept:** the two backup tables, `schema.sql`, the `curriculum_data.js` fallback, the two `.xlsx` files. No unused server function is dropped without its own check against the live database.
- **Off Colin's list (Nov 13):** the operations guide, staging and a rehearsed restore, two-step sign-in on the service accounts, Sentry's region disclosure, the district privacy assessment, public or private repo.

## What Is Left

- **One mark saves one mark** (item 8, S19-C9): its own design, `docs/plans/one-mark-save-design.md`. It carries sending an undone cell once (B4), a private score send (B5) and a tab that is behind saving over newer marks. Waiting on it: the write-path docs (B7, item 18) and on-save hooks for `_saveCourseField` (item 21).
- **Unsure, built?** Retire the per-table load, then move the load path (item 10, Colin's: it changes loading). The re-key listener into the student-work file (item 11). The small tidyings: generic helpers into utilities, the self-guards, the second `window.v2` init (item 12). A browser test for Return for Revision with the grade hidden (item 9; the code moved to `shared/data-draft-returned.ts`).
- **Open:** `cmShowImportPreview` is test-only dead code still in `teacher/cm-guardians.ts` and `teacher/dash-class-manager.ts` (item 16). `undoLastScore` stays for a phone Undo button (decision 16).
- **Only when a feature touches it** (item 20): the page-file pieces (the phone Grade tab's two halves, Class Settings' import and wizard, the Gradebook table renderers, the Reports Issue dialog, the shared Return for Revision helpers).
- **Held:** one boot call for `bootstrap_teacher` and `list_teacher_courses` (measure first); retiring the April-era saved-copy readers (old copies may still be on devices); versioned file names and moving the security headers (no gain now).

Closed since: the mark writers and Draft and Returned moved out of `shared/data.js` (`data-write-scores.ts`, `data-scoring.ts`, `data-draft-returned.ts`); undefined names are type errors now that every file is TypeScript; `npm run typecheck` gates CI.
