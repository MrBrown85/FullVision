---
title: Grade a Quiz
section: Assignments
order: 4
summary: A quiz is graded in its own card on Assignments, by student, by question or by competency. Nothing reaches students until the quiz is returned.
checked: 2026-12-08
pages:
  - /assignments
  - /dashboard
demo: /assignments
keywords:
  - quiz
  - grade
  - marks
  - points
  - drop
  - update
  - return
  - inbox
  - missing
  - excused
labels:
  - To Grade
  - Answered
  - To Assess
  - Not Sent
  - By Student
  - By Question
  - By Competency
  - Next Student
  - Assess Question
  - Change Points
  - Back to the Key
  - Doesn’t Count for
  - Count It for
  - Reopen for
  - Count As Right
  - Give Everyone Full Points
  - Drop This Question
  - Put It Back
  - Add a Comment
  - For the Student
  - Only Me
  - Confirm
  - Undo
  - Return
  - Update and Return
  - Results Screen
  - Results by Question
  - Missing
  - Excused
  - Late
  - Writes Later
  - Points for This Answer
  - Record an Observation for These
  - Use It
  - Changed Since Returned
  - Show Answers to Everyone
  - Class Results
next:
  - make-a-quiz
  - quiz-results-by-question
shots:
  - file: grade-a-quiz.jpg
    route: /assignments
    steps:
      - click [data-action="openQuizResults"][data-aid="sci8-quiz-plant-growth"]
      - wait 800
    selector: '.quiz-grade'
---

A quiz is graded in its own card on Assignments. Each answer is marked from the key as it comes in, and only a written answer waits for the teacher's points. Levels and scores are suggested from the marks and count only once they are confirmed. How a quiz is written is in [Make a Quiz](make-a-quiz).

## Find a Quiz to Grade

A quiz with answers waiting counts in **To Grade** on the Dashboard and on Assignments, and it is one stack in the Inbox. The quiz's card on Assignments has a line such as 18 **Answered** · Confirm Levels. Selecting the line, or the Inbox stack, opens the card on its grading.

![A quiz's card, graded By Student](img/grade-a-quiz.jpg 'The card lists the students, with one student’s answers beside the list.')

## Grade One Student at a Time

**By Student** lists the class with each student's total, such as 9 / 13. A student whose written answer waits reads **To Assess**, and one who sent nothing reads **Not Sent**. Selecting a student shows their answers beside the list; **Next Student** moves down it.

- A choice, true or false or number answer is marked Right, Partly Right or Not Right from the key. A written answer waits for points, typed in its box or stepped by half a point, and so does a Short Answer or a Number with a unit that the key sends To Assess. **Assess Question** jumps to the first answer still waiting.
- A Text answer assessed by level shows the four levels to pick from, with the descriptor of the one given. A level picked saves at once; picked again, it is taken away and the answer waits again.
- **Change Points** gives one student's answer a different score. **Back to the Key** undoes it.
- **Doesn’t Count for** a student takes the question out for that student alone, and their own total is smaller: 8 / 9 rather than 8 / 10. **Count It for** that student puts it back.
- On a quiz graded in levels, each competency shows its suggested level, dashed. Selecting a level saves it at once.
- **Reopen for** a student gives them one more try. It asks first.

For a student who sent nothing, the card offers **Missing**, **Excused** and **Writes Later**, which gives the student their own day to write it ([Let a Student Write a Quiz Later](let-a-student-write-a-quiz-later)). On a quiz not graded in levels, a student who sent answers can be marked **Excused** or **Late**.

## Grade One Question at a Time

**By Question** lists the questions with how many students were right. Selecting one groups equal answers, so one decision covers every student who gave that answer. A written answer has its own box for each student.

- The points box beside a group, **Points for This Answer**, gives every student with that answer those points.
- **Count As Right** adds a wrong answer to the key, for everyone who gave it and anyone who answers later. **Back to the Key** on that answer takes it out again.
- **Give Everyone Full Points** gives every student full points for the question, whatever they answered.
- **Drop This Question** takes the question out for everyone and lowers the quiz's total for everyone: 13 becomes 11 when a 2-point question is dropped. **Put It Back** reverses either.

Count As Right, Give Everyone Full Points and Drop This Question each ask first. Points typed for a group of answers show a bar naming them, with **Undo**.

**Record an Observation for These** students, under an answer several gave, writes one observation for each of them on the question's competency, with the words filled in to keep or change. It is a private note.

**By Competency** (a quiz graded in levels) is a table of each student's level and points on each competency, with their total.

## Comments

**Add a Comment** under an answer opens a box with **For the Student** and **Only Me**. A For the Student comment shows under that answer on the Student Page once the quiz is returned; in a class that holds grades, it shows as of the last return. An Only Me comment never reaches a student.

## Confirm, Return and Update

**Confirm** (Confirm 15 Students) turns every dashed suggestion into a grade. It asks first, naming how many levels or scores it writes, and leaves out a student whose written answer still waits. **Undo** takes back the whole Confirm until the grades are returned.

In a class that holds grades, the confirmed grades are drafts until **Return** (Return 16 Graded) on the card sends them. A student whose written answer still waits is not returned.

When a change made after Confirm moves a grade, such as a dropped question, an answer counted as right or a student's fixes, the card keeps the grade as it was and says so: the card's line reads N Changed, and a level shows what it would be now, with **Use It** to take it for that student. **Update and Return** writes the new grades and returns them to the students who had them; in a class that does not hold grades, Update N Levels writes them. A level picked by hand is never moved. A change that moves only the marks on each question reads Update N Students, and students see the new marks when their grade is next returned. A returned student whose grade has changed since reads **Changed Since Returned** beside their name.

On a quiz with Corrections on, each student's fixes show on their answers, and **Show Answers to Everyone** on the card's bar ends fixing for the whole quiz ([Let Students Fix Their Quiz Answers](let-students-fix-quiz-answers)).

## Results

**Results Screen** opens the quiz's results, with every student's answers and the suggested levels. **Class Results**, from the card's menu or the Gradebook, shows **Results by Question**: how many students were right, partly right and not right on each question, and the wrong answer picked most. Selecting a question opens it in the card. [See How the Class Did on Each Question](quiz-results-by-question) covers it.
