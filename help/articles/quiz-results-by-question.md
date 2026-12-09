---
title: See How the Class Did on Each Question
section: Assignments
order: 4.1
summary: Results by Question, on a quiz's Class Results, lists every question with how many students were right, partly right and not right, and the wrong answer picked most.
checked: 2026-12-08
pages:
  - /assignments
  - /gradebook
demo: /assignments
keywords:
  - quiz
  - item analysis
  - question analysis
  - hardest question
  - wrong answers
  - distractor
labels:
  - Class Results
  - Class Average
  - Results by Question
  - Right
  - Partly Right
  - Not Right
  - Dropped
  - Full Points
  - Most Picked Wrong
next:
  - grade-a-quiz
  - make-a-quiz
shots:
  - file: quiz-results-by-question.jpg
    route: /assignments
    steps:
      - click [data-action="openQuizResults"][data-aid="sci8-quiz-plant-growth"]
      - wait 600
      - click [aria-label="More for Plant Growth Quick Check"]
      - click [data-action="classResults"][data-aid="sci8-quiz-plant-growth"]
      - wait 1000
      - scroll .cr-sec.crq
    selector: '.cr-sec.crq'
---

Results by Question shows how the class did on each question of a quiz, so a question most students missed, or a wrong answer many chose, stands out. It reads each student's counted try and changes no grade.

## Open Results by Question

1. On the Assignments page, open the quiz card's menu (the three dots) and choose **Class Results**. In the Gradebook, the quiz column's **Class Average** opens the same panel.
2. Scroll down to **Results by Question**.

![Results by Question for Plant Growth Quick Check, one row per question](img/quiz-results-by-question.jpg 'Question 4 stands out: only 6 of 18 students were right.')

## Read a Row

Each question is one row, in the quiz's order, with the competency it counts toward.

- The bar and the numbers beside it count the students who were **Right**, **Partly Right** and **Not Right**. Answers not assessed yet are counted apart, such as 3 to Assess. A Text question assessed by level counts the students given each level instead.
- The percent is the share of students right, out of those whose answer has been marked.
- **Most Picked Wrong** names the wrong answer given most, with how many gave it. A Text question names none.

A question taken out for everyone reads **Dropped**. A question given **Full Points** for everyone still counts what students really answered, so it shows how hard the question was. An answer that does not count for one student is left out of that row. With more than one try, each student's counted try is the one read: the best or the latest, as the quiz's settings say.

Selecting a row opens that question in the quiz's card, By Question, to change how it is marked. [Grade a Quiz](grade-a-quiz) covers Count As Right, Give Everyone Full Points and Drop This Question.
