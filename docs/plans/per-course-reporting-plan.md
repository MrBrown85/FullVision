# Reporting Each Course of a Combined Class (2026-11-25)

Nothing here is built, and it waits on the six decisions below. Until then a combined class is reported in the new app as in today's: one overall and one comment for each student (`reporting-parity.md` A15, `reporting-print-parity.md` S21). The district wrote on Nov 25: where distinct Ministry courses are taught together (English 8 and Social Studies 8 as Humanities 8), learning is reported separately for each course. FullVision gives a combined class one overall and one Teacher Comment per student, so the teacher splits both by hand.

**Today.** A class's Ministry courses are its subjects; each competency belongs to one. With Each Course Counts Equally on, `rollUpSectionLevels` (`shared/calc.js`) already rolls up each course and averages them, but never shows the two figures. The report lists rows by folder, not course. One comment per student and term (`term_rating.narrative_html`). On Nov 25 five live Humanities 8 classes (123 students) had two courses; one keeps both under one heading with a Social Studies competency in an English folder, so the app cannot tell its courses apart. 44 comments were already written as one per class.

**What a teacher gets.** For a class with two or more courses, per student and course: a proficiency, a comment written and approved on its own, and both on the printed report under the course's name. A one-course class sees no change.

## Stages

| Stage | What                                                                                                                                                                                                               | Database   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| P1    | `courseLevels(cid, sid)` in `calc.js`, sharing the roll-up Each Course Counts Equally already does; as of a term via `readAsOfTerm`; printed via `formatLevel`. Golden tests show no figure moves. Colin's review. | None       |
| P2    | Which course is this? Class Settings › Competencies sorts each folder (or one competency) into a course. "Course" in both Class Settings and Grading.                                                              | None       |
| P3    | The report prints each course as a heading with its level and rows; Overall Proficiency prints a line per course.                                                                                                  | None       |
| P4    | A comment per course in Write Comments, with a switch between courses; Generate drafts from that course's evidence only. The largest stage: everything that reads one comment.                                     | Decision 2 |
| P5    | Per-course levels in the gradebook, dashboard, phone, student page, Print Grades and exports, per decision 4.                                                                                                      | None       |
| P6    | Ready for MyEd per course (`myed-integration.md` item 3); waits on its open questions.                                                                                                                             | None       |

P1, P2 and P3 touch different files and can be built at once. Demo Mode's sample class has one course; tests build a two-course class.

Not in this plan: English 10's paired courses and any combined class on letters and percents; Insufficient Evidence for one course only; attendance, habits and reflections (they stay once per report).

## Colin's Decisions

1. Does a combined class still show one combined overall? Recommended: not on the printed report; in the app where a single figure sorts or colours a list.
2. How a per-course comment is stored. Recommended: (a) its own row per course, a new table beside `term_rating`, one migration; not (b) one comment with headings inside.
3. The 44 comments already written. Recommended: none changed; each shows beside the course boxes with Copy Into each course, until used or dismissed.
4. Where a per-course level shows first. Recommended: the report and Write Comments, then the gradebook, then the student page and phone.
5. Insufficient Evidence for one course. Recommended: not in the first build.
6. Each Course Counts Equally, if the combined overall leaves the report. Recommended: leave it.

Not checked: MyEd's comment character limit and the Post Columns a combined class shows (`myed-integration.md` section 10, question 1).
