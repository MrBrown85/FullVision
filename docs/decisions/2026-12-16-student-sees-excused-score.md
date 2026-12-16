# A Student Sees the Grade Kept Under Excused (2026-12-16)

Colin, Dec 16 2026, of a teacher who excuses a scored assignment: "they want to keep that there for themselves and the student to see, but the assignment itself is excused." It follows `2026-12-16-status-on-scored-work.md`, which kept the score under Excused for the teacher, and changes `DECISIONS.md`, "Student page build rulings" 13 ("Missing wins at once"), for Excused only.

1. **On the student page, an Excused piece that came back with a grade shows that grade.** It stays an Excused piece: it sits in My Learning, its line says Excused, and its chip is the result ("Returned Dec 3 · Excused", "Proficient"). Your Feedback and The Whole Rubric open on it as on any returned piece. An Excused piece with no returned grade shows as before: the Excused chip and nothing to open.
2. **The grade shown is the returned one**, under the same rules as any returned grade: nothing until it is returned, the returned copy while a draft sits on it, only the part the work's scoring uses now.
3. **Missing still wins at once.** A Missing piece shows Missing and no result, whatever was returned before.
4. **Nothing else under Excused changes for the student.** Mark Up, writing comments, a revision's Before and After and group-mates' marks stay hidden, as before.

How: `student_submit._returned_grade` (migration `2026121609_student_sees_excused_score.sql`) sends the grade under Excused; on the device, `shared/grade-state.js` (`studentCopy`, `studentPrevious`), `shared/student-view.js` (the reply for Preview as Student and Demo Mode, and the page's results through `assessmentCellValue`'s `ignoreStatus`) and `s/page-view.js` (the row, My Learning and Your Feedback). The `student-submit` edge function needs no change: it already passed the grade on.

Not changed: how Excused counts in any grade (left out), and the teacher's screens.
