# How the New Grader Works (2026-12-23)

Colin's answers to the seven questions the Grader's list asked (`docs/plans/grader-parity.md`). They hold for the rebuilt Grader, on the web and in the Mac app. Today's Grader stays as it is.

1. **The Comment Bank is in the Grader.** Saved comments, Same As and Last Time are under each comment box, because that is where comments get written.
2. **A quiz score in the Gradebook opens the quiz's own card,** with the answers and Confirm, as from the Inbox.
3. **Undo and Redo work for everything in the Grader,** as in the new Gradebook: a level, points, a status, a tick, a comment, and Back to Group Grade.
4. **Return N Graded leaves out a student whose quiz still has an answer to grade, and says who and why.** Return on that one student asks first.
5. **Both Take Backs give 6 seconds to undo:** a grade's and a Return for Revision's.
6. **Escape in a comment box keeps the words and leaves the box.** A second Escape closes the Grader.
7. **‹ and › follow the order of the page the teacher came from,** everywhere.

## The Comment Tools (later on 2026-12-23)

Four more answers, to the questions the scope of the Comment Bank, Same As, Last Time and the reflection asked.

8. **Same As changes the name.** A comment written for Ben and reused for Ava says Ava. This replaces "Same As stays exactly as it is" (`docs/DECISIONS.md`, 2026-11-25) in the new Grader: today's copies Ben's name into what Ava reads.
9. **On a group's grade the Bank does not offer a kept comment with a name in it.** A group's comment is one comment for everyone, so there is no one name to fill in. Kept comments without a name are offered as usual.
10. **On group work the Grader shows every member's reflection, under their name.** Each answer goes to that member alone.
11. **Enter in a comment takes the grey suggestion when one shows.** With none showing it starts a new line.

The Grader does not wait for an outside review of the Gradebook. A reviewer who did not write the code still reads each part, and anything that changes grade math or deletes data still waits for Colin.
