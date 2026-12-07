# What to Fix Is Optional (2026-12-06)

Colin, Dec 6 2026, on the phone's Return for Revision sheet: "teachers shouldn't need to write anything here. sometimes feedback will be in the assignment itself. if there is nothing written in the 'what to fix' from teachers, don't display a blank message for students, just don't display the space for the message at all so they don't know any differently. only show if there is a comment from the teacher. let's cut the grey helper text where we can".

1. **Return for Revision sends with What to Fix empty,** on the phone and the desktop. "Write what to fix first." is gone. An empty or blank note is stored as an empty string.
2. **The student sees no space for it.** With no words, the Needs Revision card and Your Feedback show no Your Teacher block (the criterion to revise, the first version and Hand In My Revision still show); Before and After shows no Your Teacher Asked. The teacher's own revision card on the desktop grader leaves out "You asked:".
3. **No grey lines on the sheet.** The phone and desktop sheets lose the student and assignment line under the title; the desktop sheet loses "Until the New Version Is Graded: Keep this grade", as the phone's did on Nov 26 (the grade is still kept).
4. **The database must allow it first.** `revision_request.what_to_fix` and the `return_for_revision` and `set_revision_request` checks require 1 to 2000 characters; a migration widens them to 0 to 2000. The app that sends an empty note does not ship before that migration is applied, or a signed-in teacher's return would be refused.

It does not change: Hide is still left out (Nov 11); Revise By and the criterion pick are unchanged; a note the teacher writes shows exactly as before.
