# Take Back a Returned Grade

Colin, Dec 16 2026, chose "Unreturn any time": Take Back on returned work, after which the student stops seeing it until the next Return. Built and released in #2784 (T1 to T3 and the phone). The rules are in `docs/decisions/2026-12-16-take-back-a-return.md` and the code (`shared/data-take-back.js`, `GradeState.afterTakeBack`, `teacher/take-back-ui.js`, `teacher-mobile/grade-take-back.js`). Status: `docs/status/take-back-return.md`.

## Still to build

- **The Student card's Take Back**, where its Return is, once the piece is Returned.
- **The phone:** the plan puts Take Back in the student's ⋯ menu; it sits on the card's bar.
- **A help article.**

Colin's answers that bind it: no Take Back in a class on As Soon As I Save; one student is one press and Undo, a group or a whole piece asks first; the phone takes back one student at a time; an open revision is cancelled; the next Return shows the taken-back grade as Before.
