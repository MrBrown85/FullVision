---
title: Let a Student Write a Quiz Later
section: Assignments
order: 4.2
summary: Writes Later gives one student their own day to write a quiz, such as a student who was away. The quiz opens to them that day, and the class's right answers wait until they have written it.
checked: 2026-12-08
pages:
  - /assignments
demo: /assignments
keywords:
  - quiz
  - absent
  - away
  - late writer
  - make-up
  - rewrite
labels:
  - By Student
  - Not Sent
  - Writes Later
  - 'On'
  - Missing
  - Excused
  - After Due Date
  - Closed
  - Open
  - Open Until the Term Ends
  - Answers Wait for
  - Set Unmarked to Missing
  - Mark Missing
next:
  - grade-a-quiz
  - let-students-fix-quiz-answers
shots:
  - file: let-a-student-write-a-quiz-later.jpg
    route: /assignments
    flags:
      - quizCard
    steps:
      - click [data-action="openQuizResults"][data-aid="sci8-quiz-plant-growth"]
      - wait 800
      - click .quiz-grade-row:has-text("Ethan Dubois")
      - click [data-ql="wait"]
      - wait 400
    selector: '.quiz-grade'
---

Writes Later gives one student who has not sent a quiz a day of their own to write it, such as a student who was away. Their answers are graded, confirmed and returned like anyone's. The quiz is unchanged for the rest of the class, except that its right answers wait until that student has written it.

## Give a Student a Day

1. On the Assignments page, open the quiz's card and choose **By Student**.
2. Select a student who reads **Not Sent**.
3. Choose **Writes Later**. The day starts at tomorrow; to change it, pick another day beside **On**. The day can be today or later.

The student's row then reads Writes and the day, such as Writes Dec 9. Choosing **Writes Later** again takes the day off.

![A quiz's card with Ethan Dubois given a day to write it, and the menu that releases the answers](img/let-a-student-write-a-quiz-later.jpg 'Ethan writes the quiz on his own day. Until then, the class’s right answers wait for him.')

A student has a day or a status, not both. **Missing** or **Excused** on the card takes the day off, and **Writes Later** takes Missing or Excused off. A status set elsewhere, such as in the Gradebook, keeps the day stored, but the day counts for nothing until the status is taken off. **Set Unmarked to Missing** and **Mark Missing** on blank cells pass over a student whose day has not passed.

## When the Quiz Opens and Closes

Before their day, the quiz is closed to that student, even while it is open to the class. On their Student Page the quiz sits in Coming Up and reads Opens and the day, such as Opens Dec 9, in place of its Start the Quiz button. It opens on the day.

The student's day takes the place of the due date in the quiz's **After Due Date** setting:

- **Closed**: the quiz closes to them after their day.
- **Open Until the Term Ends**: it closes at the end of the term that holds their day.
- **Open**, or Open Until a day before theirs: it stays open to them.

## Answers Wait for a Student Still to Write

While a student with a day has not finished, the class's right answers are held back, so no one can pass them on. A returned quiz that shows which answers were right comes back with the grade and the student's own answers only, and tells them they will see which were right once everyone has written it. A quiz that shows the grade only comes back as usual.

The card's bar names who the answers wait for, such as **Answers Wait for** Ethan, and Return says so before it sends.

A student has finished writing when their try is confirmed, when they have no tries left, or when the quiz has closed to them. A reopened try that has not been sent is not finished.

## Release the Answers

The answers are released when the student finishes. To release them sooner, open Answers Wait for and choose one of these for the student:

- Show Ethan's Answers, once the student has sent a try: their answers open, ready to confirm.
- Mark Ethan Missing, while they have sent nothing.
- Excuse Ethan.
- Take Ethan's Day Off.
