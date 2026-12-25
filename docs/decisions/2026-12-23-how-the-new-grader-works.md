# How the New Grader Works (2026-12-23)

The lead sent Colin seven picks for the questions the Grader's list asked (`docs/plans/grader-parity.md`), and asked: "Should I build the Grader with these picks?" On 2026-12-23 he answered "Yes". He gave no reasons. Each pick is quoted below as he saw it; what follows "Added" he was not asked.

1. **"Comment Bank: put your saved comments, Same As and Last Time under each comment box."**
2. **"Clicking a quiz score in the Gradebook: open the quiz's own card, with the answers."** Added by the lead: with Confirm, as from the Inbox.
3. **"Undo: make ⌘Z work for everything in the Grader."** Added by the lead: Redo too, as in the new Gradebook. "Everything" is read as a level, points, a status, a tick, a comment, and Back to Group Grade.
4. **"Returning a quiz with an answer still to grade: Return All leaves that student out and says why. Returning just that student asks first."** Added by the lead: it also says who.
5. **"Take Back: give 6 seconds to undo, for both grades and revisions."**
6. **"Escape in a comment box: keep your words and leave the box. A second Escape closes the Grader."**
7. **"‹ and › order: follow the order of the page you came from."**

The lead decided that these hold on the web and in the Mac app, and that today's Grader stays as it is.

The Grader does not wait for an outside review of the Gradebook. Told that the plan called for one first, and that he might be asked about it, Colin said "Skip that" (2026-12-23). The lead decided that a reviewer who did not write the code still reads each part. Anything that changes grade math or deletes data still waits for Colin, by the standing rule in `CLAUDE.md`.

**Fixed on the Mac, and still to be tried by hand before any Mac build reaches a teacher:** after a box in another window had the keyboard, the first key typed in the Grader was lost. When a window comes back to the front, the box that had the keyboard now has it again, on every page, with the caret where it was (`ios/TeacherDesk/Sources/TeacherDesk/Frame/BoxKeeper.swift`; `GraderLostKeysTests`). Once in three runs beside other suites, a letter typed in the Grader landed in another window's box that a test had opened. That has been seen since only when a test's windows are never told they are in front, so it is taken for a fault of the tests. The tests' app is never truly in front, so a try by hand in the first real build is still to come.

## The Comment Tools (later on 2026-12-23)

Four more answers, to the questions the scope of the Comment Bank, Same As, Last Time and the reflection asked.

8. **Same As changes the name.** A comment written for Ben and reused for Ava says Ava. This replaces "Same As stays exactly as it is" (`docs/DECISIONS.md`, 2026-11-25) in the new Grader: today's copies Ben's name into what Ava reads.
9. **On a group's grade the Bank does not offer a kept comment with a name in it.** A group's comment is one comment for everyone, so there is no one name to fill in. Kept comments without a name are offered as usual.
10. **On group work the Grader shows every member's reflection, under their name.** Each answer goes to that member alone.
11. **Enter in a comment takes the grey suggestion when one shows.** With none showing it starts a new line.
