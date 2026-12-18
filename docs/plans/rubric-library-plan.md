# A Rubric Library Across Classes

Plan of 2026-10-18; the full text is in git history. Built and released: Phase 1, copy a rubric to another class (#211); Phase 2, linked copies that offer to update each other on edit (#213, `migrations/20261018_rubric_copy_group.sql`). Rules: DECISIONS.md, "One rubric in several classes" and "Linked rubric copies".

Not built, and only if teachers ask: **Phase 3, teacher templates.** Rubrics that belong to no class: `rubric.teacher_id` with `course_id` nullable, a `teacher_id = auth.uid()` policy, loaded by its own `list_rubric_templates()` call rather than the class bundle, criteria storing competency labels instead of tag ids. "Save as Template" in the editor and "Start From Template" in the Rubric Bank.
