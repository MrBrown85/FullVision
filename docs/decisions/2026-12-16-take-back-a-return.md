# Take Back a Returned Grade (2026-12-16)

Colin, Dec 16 2026, chose "Unreturn any time": a teacher can take back work they returned, and the student stops seeing it. This replaces DECISIONS, "Student page build rulings (2026-11-10)" 1 ("a return cannot be undone"). The design is `docs/plans/take-back-return-plan.md`; his ten answers are its section 2.

1. Take Back is offered only in a class that holds grades (Student Page on, When I Return Them), on any piece with a returned grade, Missing and Excused included, never on DIBELS. The server refuses it elsewhere (`not_holding`).
2. The student stops seeing the piece whole: grade, feedback, Mark Up, comments, quiz marking, revision and reflection. The teacher's grade is not touched and shows as a draft. Nothing is deleted.
3. One student: one press and Undo for six seconds. A group or a whole piece asks first, naming everyone.
4. An open revision is cancelled with it; pages already sent stay handed in. A finished revision is hidden with the piece.
5. The next Return shows the piece as changed: the grade taken back is the Before. The same grade again is plain New.
6. The newer of a Return and a Take Back wins, whichever device reaches the server last; a late, older switch to As Soon As I Save does not return a newer Take Back.
7. Each Take Back is recorded (`grade_return_take_back`), kept as mark_audit's history is: gone with the student or the class, and after 2 years.

It does not change: grade math (`shared/calc.js`), Return itself, a class on As Soon As I Save, or what a student sees of work never returned.
