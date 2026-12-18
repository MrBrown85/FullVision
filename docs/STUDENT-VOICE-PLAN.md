# FullVision Student Voice: Plan

Written 2026-10-17, revised 2026-10-24 to the approved canvas (https://claude.ai/artifact/B7CKPGG7LXFBHwQRxzbCjT). Students answer short questionnaires on their own phones, with no accounts; their answers, goals and reflections sit on the Learner Profile beside the teacher's evidence and feed the report comment.

**Built:** PRs 2 to 9: the Students tab, roster import v2, questionnaire data and templates (`shared/questionnaire-templates.js`, from `scripts/questionnaire_templates.py`), the Questionnaires tab and slips, the `student-submit` edge function, the student page `/s/`, the Learner Profile. The report sent to phones (PR 9) was removed on Nov 24 (`migrations/2026112414_remove_slips_phone_reports.sql`).

## Still to build: missing-work reminders (PR 10, canvas M1 and M2)

- Opened from the gradebook. Students with missing work, all ticked, with their missing assignments and who the email goes to (student, parents, both; "no parent email" flagged).
- A per-student preview: a shared editable intro, due date and closing; the missing list with due dates from the gradebook; signed with the teacher's name.
- Open [Name]'s Draft opens a `mailto:` draft in the teacher's mail app, steps to the next student and marks the row "Draft Opened". Copy Email is the fallback when a draft is too long. No repeat sending in this version.
- No new backend. Check first: the app copies an email address on a click and uses no `mailto:` (Colin, 2026-11-05, `teacher/ui.ts`), so ask him whether this design still stands.

## Still to build: the course question bank

Student-facing questions for every competency in `curriculum_by_course.json`, so a teacher of any course finds the curricular self-assessment already written. Per competency: (1) a rating of its I Can statements on the four-point scale (exists); (2) evidence, "Tell about one time this term you …", written for the subject; (3) a next step with a sentence starter.

- One read-only bank file keyed by course → competency → questions, with a `curriculum_year`, loaded lazily like `curriculum_data.js`, never stored per class. Not built: `shared/curriculum-questions.json` and the batching script `scripts/build_question_bank.py`.
- About 6,000 questions, generated a subject at a time from the Ministry text and I Can statements, then checked for the house rules: no jargon, sentence case, a Grade 8 reading level for grades 8–9 and Grade 10 for 10–12, no yes-or-no questions. A curriculum update regenerates only the changed competencies.
- A class made from a BC course assembles its self-assessment from the bank for that period's competencies. A custom class gets the rating question only. A teacher's edit lives on the class's `question` row.
- Start with Colin's courses (Humanities 8, Socials 10, History 12, Philosophy 12), then the rest by subject.

## Later

- Sending reminders and reports from FullVision (an email service, a sending domain, district approval).
- Interview mode on Observations and the phone.
- Paper entry and a Forms CSV import for classes without phones.
