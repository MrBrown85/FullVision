# A Comment for One Student Stays Theirs (2026-12-29)

A comment written for one student alone stays with that student (Colin: "Keep it with them"), and a comment for the group no longer takes its place (Colin, the same day: "Yes, keep both"). It holds for the Overall Comment and for a comment on a row.

1. **Each student graded with a pair or group has a line of their own in the Grader,** under their name in Students in This Pair: "Ana Only:", as rows in Assignments have. They stay graded with the group. One graded separately has no line: their Overall Comment is their own.
2. **It never reaches the others in the group,** on their page, their feedback or their report. The group's next grade still reaches everyone.
3. **The student reads the group's comment and then theirs, as a new paragraph,** on their page, their report and a printed sheet, with nothing said of whose is which. The same words in both are said once. The others read the group's alone. What was returned doesn't change until the next Return.
4. **Words never go from one student to another.** Undo, Redo, Mark Blank Cells and its Undo, and Back to Group Grade give a student the group's words or none. One who came back to the group since gets what the group was told before, and never what a classmate was told alone. `tests/words-never-cross.test.js` presses all of it at random, a thousand times.
5. **The group's box holds only what is the group's,** in the Grader, in Assignments and on the phone page. Changing, emptying or undoing one leaves the other, and a comment for one student and then one for the group are two steps to undo. A comment typed in the group's box is for the group, also while everyone in it is Missing or Excused.
6. **What was written before counts as their line:** to a student who is Missing or Excused, or while the work was still Individual. What every member of the group has is the group's, and stays so when the work is made Individual and a group's again.
7. **It is so in a group students make with a code, too, which nobody saves.** What a student was told while they worked alone is theirs, on the whole work and on a row, whoever joins, in whatever order. What was told to the group reaches all of it, also one who was out or joins later. The same when a partner is taken off the roster and put back: what was written in between is for the one who was there.
8. **On a row, what was written while the work was Individual stands on that student's line there,** in Assignments. A competency's row takes no new line, only what was there.
9. **Grade Separately puts both in the student's one Overall Comment.**
10. **Back to Group Grade takes off what they were told while graded separately, and their line stays,** as long as its words still stand in their comment. A line reworded in that one box is part of what goes. It asks first, and Undo gives it all back.
11. **Back to Group Grade while nobody else is there to take the group's comment from** leaves with them alone what they were told on their own. What was the group's when they were set apart is still the group's.
12. **A row graded for each student, made the group's again, gives the others no student's line.** The student gets the group's comment, as the form says before it is saved.
13. **Mark Blank Cells passes over a student with a line.**
14. **A class backup keeps whose each comment is.**
15. **Changed on two devices at once, the last change to a student's comment stands,** and with the next grade they have the group's comment as the others do.
16. **Comments written before this can't be told apart in a group the teacher made,** and count as the group's. In one that students made, words only one of them has are that student's. There were no Missing or Excused marks on the live database when it was decided.

The database keeps one text for each Overall Comment, the group's words and then the student's own, and a note of which are whose. The note is made as the comment is typed, or as the teacher saves the groups. The device is not told when a comment was written, so it can't go by that. So nothing changed in the database. A label for the student would need such a change.

Why: a student could read words meant for a classmate, and a comment written for one student was lost, unseen, when one was written for the group. The old app gave such a comment to the group with the next grade, and deleted it when the student came back to a group with a grade. This goes against it on purpose. It adds to `2026-12-26-group-members-keep-their-own-grade-when-missing.md`.
