# A Quiz Comment Waits for Return (2026-12-05)

Point 3 superseded by `2026-12-05-quiz-returned-copy.md`.

Colin, Dec 5 2026, asked whether a For the Student comment on a quiz answer (call 4 of `2026-12-05-quiz-board-calls.md`) should follow the class's Return setting: "yes, comments wait for Return."

## What was decided

1. **In a class that holds grades until Return, a For the Student comment shows to the student only as of the last return**, as the grade does (`DECISIONS.md`, "A Note for the Report waits with its grade"). A comment written, changed or switched to For the Student after the last return waits for the next one.
2. **In a class that does not hold grades, it shows once the quiz is returned**, as G1 built it.
3. **Built as the smaller design:** `student_submit.quiz_result` sends a comment only if the class does not hold grades or the comment's row was last written at or before the student's last return (migration `2026120503_quiz_notes_wait.sql`). While a comment waits, the student sees none, not the version from the last return; keeping that version needs a second copy of each comment taken at each return. A points change on an answer also sets the row's time, so it holds that answer's older comment until the next return too.

## What it does not change

- The Only Me switch: an Only Me comment never reaches a student.
- The accepted answers on the key, read live as the answer and why are.
