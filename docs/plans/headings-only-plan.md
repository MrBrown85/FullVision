# Grade by Headings

Plan for Colin's approval, 2026-11-05. Nothing is built. Mockups: "FullVision: Grade by Headings" (https://claude.ai/artifact/MBpJNTdfftJFZveXrbptVZ). The full plan, with the sample I Can statements and rubrics for Statistics 12, Humanities 8 and Social Studies 8, is in git history (`git show e285f20a8:docs/plans/headings-only-plan.md`).

**The request.** A teacher, Nov 5: score Statistics 12 on its four Ministry headings (Reasoning and Modelling, Understanding and Solving, Communicating and Representing, Connecting and Reflecting) instead of its 18 competencies.

## The Design

A per-course choice in the New Class wizard, **Grade By: Competencies | Headings**. Under Headings each Ministry heading becomes one ordinary competency: its own bank id, a code from its stem (RM, UND, CM, CN), its competencies' Ministry wording, and two to five I Can statements written for it. No display mode, no hidden rows, no grade math change, no migration for Phases 1–3.

- **Heading ids in the bank.** `scripts/bc_curriculum_derive.py` gives every folder with two or more competencies `heading: { id: 'bc.<course>.hd.<stem>', code }`, frozen by a lock file and test. 1,035 headings in 204 courses; Social Studies and Career Education 8–9 have none.
- **A class needs no new setting:** a tag whose bank id has `.hd.` is a heading. Duplicate Class, backups, Restore and Re-link carry `bank_id` already. A heading can be split back to its competencies in the wizard.
- **Heading I Can statements** (`data/bc-curriculum-heading-ican.json`): two or three per heading, up to five for headings with seven or more competencies, written from the course's own competencies. Each records the competency ids it covers in `covers`; CI fails a heading with an uncovered competency or a code in a statement's text. The competency I Can rules and word caps apply. Written as the bank's were: 56 exemplars for Colin, the rest adapted, then an independent review.
- **Heading rubrics** (`data/bc-curriculum-heading-rubric.json`): one row per I Can statement, named for the skill, four descriptor cells per row (a verb phrase, never "I can"), level order following the class's grade. **Competency rubrics** get written cells to the same standard (about 5,029 rows), read by "+ From Competency" and the printed Competency Rubric; a teacher's own wording still wins.
- **Folders Count as One:** a course by headings has no folders, so its overall is the plain mean of its headings. No formula in `calc.js` changes; tests prove it.
- **Generate:** Phase 1 words a heading as a hand-made competency of that name; Phase 3 writes heading course sets (likely 150–250 sets) by `docs/course-sets/WRITE-BRIEF.md`, after Colin approves a sample.

## Switching an Existing Class

1. No evidence: switch freely, per course, on the Competencies tab.
2. Competencies → headings with scores: Phase 4, Combine into Headings. One idempotent RPC per heading in one transaction, `fold_competencies_into_heading(p_course_id, p_heading jsonb, p_child_tag_ids uuid[], p_idempotency_key uuid)` under `fv_owns_course`. The heading takes every link its competencies had; rubric criteria keep their scores; a piece that scored several competencies gets their mean to the nearest third; overrides are dropped and listed first. Asks first with the grade-change count and offers Download Class Backup. Grade math and deletes: Colin's review.
3. Headings → competencies with scores: not offered.

## Build

- **Phase 1:** heading statements and rubrics written and approved (data only), the derive script and lock file, the wizard's Grade By control, Includes rows, a live column preview ("Your gradebook: 4 columns"), Heading Rubric in "+ From Competency". Demo Mode: the wizard builds Science 8 by Headings; the seed class is unchanged.
- **Phase 2:** the Competencies tab's switch and evidence check, heading-aware Re-link (pairs a hand-made "Reasoning and Modelling" with the bank heading), One per Competency in It, Browse's sentences under a heading, help section "Grade by Headings" in `help/articles/create-a-class.md`.
- **Phase 3:** heading wording (sets, descriptors, comment phrases).
- **Phase 4 (optional):** Combine into Headings, on a Supabase branch, SQL to Colin.

## For Colin to Decide

1. Heading-as-competency over a display mode.
2. The sample I Can statements and rubrics (in git history, above).
3. Whether a heading rubric's rows count as one piece of evidence or one each.
4. Nested courses (ADST and 62 others): folders (9 columns in ADST 8) or the top organizer (3).
5. Phase 4 now or when a teacher with scores asks, and its merge rule (mean to thirds, or lowest when mixed).
6. Phases 1 and 2 as one merge or two.
