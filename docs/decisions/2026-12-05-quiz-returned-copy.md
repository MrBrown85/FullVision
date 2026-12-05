# A Student Sees the Quiz as Last Returned (2026-12-05)

Decided Dec 5 2026 for slice G7c of the Quiz Answers Board build, after an independent review of #2398 found that the time comparisons behind `2026-12-05-quiz-comments-wait-for-return.md` point 3 hide returned results and notes: Confirm again with the same marking hides the whole result (live since 2026112407), and a review of an answer hides its note, each with nothing to return. Supersedes point 3 of that decision; points 1 and 2 stand.

## What was decided

1. **In a class that holds grades until Return, a student sees exactly what was last returned of a quiz, and nothing else**: the confirmed try, its marking and its For the Student notes as they were at the last Return.
2. **Any change to them waits as a draft, as a score does**: a changed or undone marking, and a note written, changed, removed or switched to Only Me. Putting it back as it was ends the draft. Return gives the quiz as it is. That a removed note, or one switched to Only Me, also stays with the student until Return was the build coordinator's call, on Colin's word to defer to what users expect (Teams, Dec 5); it waits on his confirmation.
3. **What the student does not see is no change**: Confirm again with the same marking, a review of an answer (its reason or points), and an Only Me note make no draft.
4. **Built by putting the quiz into the grade's copy** (migration `2026120505_quiz_returned_copy.sql`): `_grade_copy` adds the try, its marking and its notes, so the `grade_return` rule that already holds a score holds them too, and `quiz_result` reads the copy the student is given, never a time. The app keeps its rows by the same rule (`shared/data-quiz-copy.js`), in Demo Mode too.
5. **Existing returned quizzes**: each student keeps seeing what they see now. Where that is less than the quiz as it stands (confirmed again, or a note written, since the last Return), the grade becomes "to return", and the next Return gives it. A grade cleared since its Return keeps the quiz it was returned with. An open revision request reads as it does now.
6. **A question left out of a quiz is kept (archived) when a note names it**, as one an answer names already is, so the note the student was given stays in their copy.

## What it does not change

- A class that returns every save at once: every change shows at once. A changed marking or For the Student note is a change to the grade there too, so the piece is returned again and shows as New on the student's page, as a changed score does. Colin should know this before the migration is applied.
- The Only Me switch: an Only Me note never reaches a student.
- The key's accepted answers, read live as the answer and why are.
- The student page shows no "Updated" for a change to the quiz alone; the grade it marks Updated is the grade without the quiz.
