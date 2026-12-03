# A Comment With No Grade Keeps the Work Open (2026-12-03)

Colin, Dec 3 2026, after feedback-only comments on rough drafts in Philosophy 12 took the assignment off 28 students' To Do list and left them nothing to open: "no grades, just good feedback. these are rough drafts that they're still workign on", then, asked whether to build a fix so a comment with no grade never closes the piece: "Yes, build it". He also asked "what happens when teachers try to write a comment but forget to grade? or purposely don't grade?": the student page treats both the same, since it cannot tell them apart.

1. **A returned grade that shows no result is not Back.** When what the student was given has a comment (or rubric comments) and no level, score, Complete or rubric level, so the student page has no result to show, the piece stays where it would be with nothing returned: on Assignments (Outstanding or Upcoming) while nothing is sent, Sent once work is in. It is never on My Learning's results.
2. **The card keeps everything a piece to do has:** its handout, See the Rubric and Send My Work, and adds See Your Feedback. Send My Work stays the one filled button; See Your Feedback is the tinted one under it.
3. **Your Feedback on it** shows the comment, any rubric comments and See Your Work when there are pages. It has no Your Result and no Reflect on Feedback (reflection is for work that came back with a grade). The line under the title is "No Grade Yet". Back goes to Assignments.
4. **A grade ends it.** Once a level, score or Complete is given and returned, the piece is Back as always.
5. **Needs Revision is unchanged.** A piece returned for revision with a comment and no grade shows the teacher's words in its own block, with no second See Your Feedback.

What this does not change: the server's Draft and Returned rule (`shared/grade-state.js`, the `grade_return` triggers). A comment with no grade is still returned on save, or on Return, as before; the student page reads it differently. No grade math changes. The teacher's lists are unchanged: a comment with no grade is Returned there, as before.

This replaces one clause of `DECISIONS.md`, "See Your Work from My Learning (2026-11-18)", point 2: "returned with no result" is no longer a piece on My Learning.

6. **The teacher's lists stay as they are** (Colin, Dec 3: "yes", to dropping the change). Listing a comment with no grade as To Grade or Not In would catch a forgotten grade, but a teacher who gives comment-only feedback on purpose would never reach All Caught Up. Teachers expect a comment to clear the student from their list, as Teams and Google Classroom do. A forgotten grade already shows in the gradebook as a cell with no level. If missing grades are to be caught, it is at report time (a check before printing), which is not built.
