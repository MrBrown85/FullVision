---
title: Grade a Quiz
section: Assignments
order: 4
summary: A quiz is graded in its own card on Assignments, by student, by question or by competency. Nothing reaches students until the quiz is returned.
checked: 2026-12-05
pages:
  - /assignments
demo: /assignments
keywords:
  - quiz
  - grade
  - marks
  - points
  - drop
  - update
  - return
labels:
  - To Grade
  - Answered
  - Text
  - By Student
  - By Question
  - By Competency
  - Count As Right
  - Give Everyone Full Points
  - Drop This Question
  - Put It Back
  - Change Points
  - Back to the Key
  - Doesn’t Count for
  - Add a Comment
  - For the Student
  - Only Me
  - Confirm
  - Update and Return
  - Results by Question
next:
  - make-a-quiz
  - grade-an-assessment
shots:
  - file: grade-a-quiz.jpg
    route: /assignments
    flags:
      - quizCard
    steps:
      - click [data-action="openQuizResults"][data-aid="sci8-quiz-plant-growth"]
      - wait 800
    selector: '.quiz-grade'
---

A quiz is graded in its own card on Assignments. Students' answers are marked as they come in, and only a **Text** answer waits for points. How a quiz is written is in [Make a Quiz](make-a-quiz).

## Find a Quiz to Grade

A quiz with an answer waiting counts in **To Grade** on the Dashboard and in the Inbox, where it is one stack. Opening the stack, or selecting the line on the quiz's card on Assignments (such as 12 **Answered** · Confirm Levels), opens the card.

![A quiz's card, graded By Student](img/grade-a-quiz.jpg 'The card lists the students, with one student’s answers beside the list.')

## Grade One Student at a Time

**By Student** lists the students and shows one student's answers. A multiple-choice, true or false, or number answer is marked Right, Partly Right or Not Right from the key. A **Text** answer waits at To Assess until points are typed, or stepped by half a point.

- **Change Points** gives one student's answer a different score. **Back to the Key** undoes it.
- **Doesn’t Count for** a student takes the question out for that student alone. Their own total is then smaller: 8 / 9 rather than 8 / 10.
- On a quiz graded in levels, select a level for each competency. A suggestion shows dashed and is saved only when it is selected or confirmed.

## Grade One Question at a Time

**By Question** groups equal answers, so one decision covers every student who gave that answer.

- **Count As Right** adds a wrong answer to the key, for everyone who gave it and anyone who answers later.
- **Give Everyone Full Points** gives every student full points for the question, whatever they answered.
- **Drop This Question** removes it for everyone and lowers the quiz's total for everyone. It asks first, and **Put It Back** reverses either.

**By Competency** (levels quizzes only) shows each student's level for each competency.

## Comments

**Add a Comment** on an answer opens a box with **For the Student** and **Only Me**. A For the Student comment shows under that answer on the Student Page once the quiz is returned, and in a class that holds grades, only as of the last return. An Only Me comment never reaches a student.

## Confirm, Update and Return

**Confirm** turns the remaining dashed suggestions into grades. A level selected in the card is saved at once.

When an override changes a grade already confirmed, the card keeps the grade as it was and says so. **Update and Return** (Update N Levels in a class that does not hold grades) applies the changes, and a grade that was returned goes back to To Return. Students see nothing until it is returned.

## Class Results

Class Results shows **Results by Question**: how many students were right, partly right and not right on each question.
