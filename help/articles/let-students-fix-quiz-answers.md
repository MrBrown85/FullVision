---
title: Let Students Fix Their Quiz Answers
section: Assignments
order: 4.3
summary: With Corrections on, a student fixes the answers marked Not Right on a returned quiz and says what went wrong. A right fix earns back none, half or all of the points missed, once the teacher updates the grade.
checked: 2026-12-08
pages:
  - /assignments
demo: /assignments
keywords:
  - quiz
  - corrections
  - fix
  - fixes
  - retake
  - points back
  - test corrections
labels:
  - Quiz Settings
  - Corrections
  - Allow Corrections
  - Points Back
  - None
  - Half
  - All
  - Save Changes
  - Shown on Return
  - Right and Wrong
  - Fixed To
  - What Went Wrong
  - Half Back
  - All Back
  - Fixed
  - Fix Not Right
  - Update and Return
  - Changed Since Returned
  - Show Answers to Everyone
  - Answers Shown to Everyone
next:
  - grade-a-quiz
  - make-a-quiz
shots:
  - file: let-students-fix-quiz-answers.jpg
    route: /assignments
    steps:
      - click [data-action="openQuizResults"][data-aid="sci8-quiz-light-review"]
      - wait 800
      - scroll .quiz-grade-answers > li:nth-child(8)
      - wait 400
    selector: '.quiz-grade'
---

Corrections lets a student fix the answers marked Not Right once a quiz comes back, and say what went wrong. A right fix earns back a share of the points the answer missed. A fix moves the suggested grade only; the grade itself moves when the teacher updates and returns it.

## Turn On Corrections

1. Open the quiz on the assessment form. In **Quiz Settings**, open **Corrections** and turn on **Allow Corrections**.
2. Choose **Points Back**: **None**, **Half** or **All**. It starts at Half.
3. Choose **Save Changes**.

A student can fix only what they can see was wrong, so turning on Corrections turns on **Right and Wrong** under **Shown on Return**, and turning Right and Wrong off turns Corrections off.

## Which Answers Can Be Fixed

A student can fix an answer marked Not Right on a choice, True or False, Number or Short Answer question worth points. These cannot be fixed:

- A Text answer, or a Short Answer given points by hand, since those points are the teacher's.
- An answer to Fill in the Blanks, Matching or Ordering.
- An answer marked Partly Right.
- An answer the teacher decided for that student: Change Points, Count As Right, Doesn’t Count, or full points given to everyone with that answer.
- A question dropped or given full points for everyone.
- A question worth no points.

A quiz that shows the grade only offers no fixes, and neither does one whose answers wait for a classmate who writes later ([Let a Student Write a Quiz Later](let-a-student-write-a-quiz-later)).

## What the Student Does

On the returned quiz, each answer that can be fixed has Fix It, with the same kind of answer as the question, and a What Went Wrong box, which is optional. A line at the top says how many to fix and what a right fix earns back. A count such as 1 of 2 fixed sits at the foot with Send Fixes.

Send Fixes sends every fix at once, and only once. The page then says the fixes were sent and that the teacher checks them before they count.

Until the fixes are sent, the right answers stay hidden: the student sees only which answers were right and which were not. Once they are sent, the right answers show if the quiz shows them.

## Points Back

A fix that is right by the key earns back a share of the points the answer missed: none, half or all, never more than the question is worth. On a 2-point question marked Not Right, a right fix earns 1 point under Half and 2 under All. A fix that is still wrong changes nothing.

## See the Fixes

The quiz's line on Assignments says how many students sent fixes, such as 17 Answered · 3 Sent Fixes. Selecting it opens the card on those students.

Each fix shows under its answer: **Fixed To** with the new answer, and **What Went Wrong** if the student wrote it. A tag beside the points says how it went: **Half Back** or **All Back**, **Fixed** under None, or **Fix Not Right** when nothing moved.

![A quiz's card with Cece Adeyemi's fixes: one fixed right for half the points back, and one fix that is still not right](img/let-students-fix-quiz-answers.jpg 'Each fix shows under the answer it changed, with what the student said went wrong.')

## Update and Return

A fix changes the suggested level or score, not the grade. **Update and Return** on the card writes the new grades and returns them, as for any change made after Confirm. A level picked by hand is never moved. A student whose returned grade has changed since reads **Changed Since Returned** beside their name until it is returned again. More on Confirm and Update: [Grade a Quiz](grade-a-quiz).

If a student's try is reopened, sent and returned again, the new try can be fixed again. The fixes on the earlier try stay with it.

## Show Answers to Everyone

**Show Answers to Everyone** on the card's bar ends fixing for the whole quiz. After it, no student can send fixes, every student sees the right answers as the quiz shows them, and the fixes already sent still count. It is the way to give the answers to students who never send fixes.

It asks first and cannot be undone. Turning Corrections off and on again does not reopen fixing, since students may already have seen the answers. The Corrections row in Quiz Settings then reads **Answers Shown to Everyone** with the day.
