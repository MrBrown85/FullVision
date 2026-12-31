# Reports and Comments

What is left of Write Comments, Print Reports and reporting each course of a combined class. All three pages are built and released: the code is `features/reporting/` and `features/print-reports/`, with the comment engine still in `shared/`.

## Each Course of a Combined Class

**Not built. It waits on the six decisions below.** The district wrote on November 25 2026: where distinct Ministry courses are taught together (English 8 and Social Studies 8 as Humanities 8), learning is reported separately for each course. FullVision gives a combined class one overall and one Teacher Comment a student, so the teacher splits both by hand.

**Today.** A class's Ministry courses are its subjects, and each competency belongs to one. With Each Course Counts Equally on, the grade already rolls up each course and averages them, but never shows the two figures. The report lists rows by folder, not course. On November 25 five live Humanities 8 classes (123 students) had two courses. One keeps both under one heading with a Social Studies competency in an English folder, so the app can't tell its courses apart. 44 comments were already written as one a class.

**What a teacher gets.** For each student and course: a proficiency, a comment written and approved on its own, and both on the printed report under the course's name. A one-course class sees no change.

| Stage | What                                                                                                                                                                                                     | Database   |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| P1    | Each course's level, from the roll-up Each Course Counts Equally already does, as of a term. Worked out in `layer/grades/`, the one place for grades. Golden tests show no figure moves. Colin's review. | None       |
| P2    | Which course is this? Class Settings › Competencies sorts each folder (or one competency) into a course. "Course" in both Class Settings and Grading.                                                    | None       |
| P3    | The report prints each course as a heading with its level and rows. Overall Proficiency prints a line a course.                                                                                          | None       |
| P4    | A comment a course in Write Comments, with a switch between courses. Generate drafts from that course's evidence only. The largest stage: everything that reads one comment.                             | Decision 2 |
| P5    | Each course's level in the Gradebook, Dashboard, phone, student page, Print Grades and exports, by decision 4.                                                                                           | None       |
| P6    | Ready for MyEd by course (`docs/plans/myed-integration.md`, item 3). Waits on its open questions.                                                                                                        | None       |

P1, P2 and P3 can be built at once. Demo Mode's sample class has one course, so tests build a two-course class. Not included: English 10's paired courses, combined classes on letters and percents, and attendance, habits and reflections, which stay once a report.

**Colin's six decisions:**

1. Does a combined class still show one combined overall? Recommended: not on the printed report; in the app, where a single figure sorts or colours a list.
2. How a course's comment is stored. Recommended: its own row a course. Not one comment with headings inside.
3. The 44 comments already written. Recommended: none changed. Each shows beside the course boxes with Copy Into each course, until used or dismissed.
4. Where a course's level shows first. Recommended: the report and Write Comments, then the Gradebook, then the student page and phone.
5. Insufficient Evidence for one course. Recommended: not in the first build.
6. What becomes of Each Course Counts Equally, if the combined overall leaves the report. Recommended: leave it.

## Write Comments

What happened in class is on the left, one box a part, and the Teacher Comment is on the right. Board: "Teacher Comment Board", artboard Term Questionnaire · The Ideal (https://claude.ai/artifact/DKrmmQUAJndT3xiaEcGGKo#artboard-Ideal).

**Waiting on Colin:**

- **Sentences from observations.** The Observations box is read-only until he decides: a Concern, or a note naming another student, would go into a family's report.
- **If Handed In** on the Missing Work box: the teacher-only projected grade, already worked out in `door/outlook.ts` for the card on a student's name. It never prints.
- **A line graph of the grade since September** in the Grade So Far This Year box. It reads the grade at earlier dates. His review.
- **+ What You Wrote on It** (quotes the feedback on the best piece) and **+ Next Chance** (names the next assessment of the same skill).
- **Skills | Topics:** no sentence is tagged to a unit yet.
- **Whether approval should block Issue Reports.** Not now; look again after a term of use.
- **Translating the student's Voice answers.** Deferred with the Learner Profile's Translate link (privacy).

**Needs new saved data:**

- A next-step bank by subject and grade, written as the I Can statements were: Colin approves examples, the rest are adapted and checked. The result is data, with no AI calls.
- A teacher's own next steps, kept under a competency for the class.
- A second closing for students who need a conversation.

**Rules:**

- One box for each part of the comment, led by its evidence. No grey helper text. An empty part shows one button.
- One name for each thing: Strength, Work Habits, the student's Voice, Missing Work.
- Approve and Next is always on. Where approving would print something wrong, it goes to that box.
- "So far this year" and "since the report", never "this term".
- A competency's name is never the next step. A step is something the student can do. The projected grade never prints.
- Adding and editing take one click. Motion is 140 to 200 ms, and Reduce Motion turns it off.
- The page never changes a gradebook status.
- Test in a Proficiency class and a Letter class. No grade math, migration or change to what is saved without Colin.

## Print Reports

- **Send.** No email leaves FullVision before the district answers on teacher-to-family email. The new app keeps no family emails (`docs/decisions/2026-12-23-no-family-or-student-emails-in-the-new-app.md`), so where the addresses would come from is a question for Colin first. To build: a page a family opens by link with a birth-date check, sending through SES in `ca-central-1` with a queue, a delivery log and bounce handling, recipients with a composer and preview, assessment emails from the graded rubric, and PDF attachments last.
- **The questions to put to the district,** written down so Colin can ask them. Not yet written.
- **A read-only Reports tab on the phone:** the class's issued copies by term, and the live report for one student. Parked.

**Risks to hold:** the fit must hold with the wider fonts of Linux and Windows, not only a Mac. A `<tfoot>` repeated on each page is not a free running footer, and Chromium does not implement `break-after: right`. Anything that changes what a family sees, or how a grade is shown, is written as a decision first.
