# Write Comments

The Term Questionnaire rebuilt from its intention: what happened in class on the left, one box per part; the Teacher Comment on the right. Board: "Teacher Comment Board", artboard Term Questionnaire · The Ideal (https://claude.ai/artifact/DKrmmQUAJndT3xiaEcGGKo#artboard-Ideal). Code: `teacher/report-wc*.ts`.

Built and released: the page (#1893 and after), every box, Say This, Other Ways, dragging within a box, the typed comment read back into sentences, the whole-comment notes, Comment Bank at the cursor, and the Needs a Look list.

## Not Built (Waiting on Colin)

- **Sentences from observations.** The Observations box is read-only until Colin decides: a Concern or a note naming another student would go into a family's report.
- **If Handed In** on the Missing Work box, the teacher-only projected grade (new grade math; it never prints). The teacher's student page has one (`teacher/student-outlook.ts`).
- **Grade So Far This Year as a line** of the grade since September (reads `calc.js` at earlier dates; his review).
- **+ What You Wrote on It** (quotes the teacher's feedback on the best piece) and **+ His Next Chance** (names the next assessment of the same skill).
- **Skills | Topics**: no sentence is tagged to a unit yet.
- **Whether approval should block Issue Reports:** not now; revisit after a term of use.
- **Translating the student's Voice answers for the comment:** deferred with the Learner Profile's Translate link (privacy).

## After the Page (Needs New Saved Data)

- The next-step bank by subject and grade, written as the I Can statements were: Colin approves examples, the rest are adapted and checked, the result is data, no AI calls.
- A teacher's own next steps, kept under a competency for the class.
- A second closing for students who need a conversation.

## Rules

- One box per part of the comment, each led by its evidence. No grey source line, no superfluous grey text; an empty part shows one button. One name per thing: Strength, Work Habits, the student's Voice, Missing Work.
- Approve and Next is always on; where approving would print something wrong, it goes to that box.
- Year to date: "so far this year" and "since the report", never "this term", in the five missing-work sentences too.
- A competency's name is never the next step; a step is something the student can do. The projected grade never prints.
- Adding and editing take one click. Motion is 140 to 200 ms; Reduce Motion turns it off.
- Comments only: the page never changes a gradebook status.
- Grades and levels only through `calc.js`; test in a Proficiency class and a Letter class.
- No grade math, migration or change to what is saved without Colin.
- `teacher/report-questionnaire.ts` is at its size limit: new code goes in new files.
