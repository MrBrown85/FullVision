---
title: See How the Class Did on Each Question
kind: job
section: Assignments
order: 13
summary: Results by Question lists every question of a quiz, with how many students were right, partly right and not right, and the wrong answer picked most.
checked: 2026-12-29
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
  - Assignments
  - Plant Growth Quick Check
  - Explaining Plant Growth
  - Class Results
  - Results by Question
  - Gradebook
  - Class Average
  - Right
  - Partly Right
  - Not Right
  - Most Picked Wrong
  - Dropped
  - Full Points
next:
  - grade-a-quiz
  - make-a-quiz
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Assignments page, with Assignments ringed in the bar at the top.
  - do:
      - scroll main >> role=button[name="Plant Growth Quick Check"]
      - click main >> role=button[name="Plant Growth Quick Check"]
    alt: The list of assessments, with the quiz Plant Growth Quick Check ringed.
  - do:
      - click role=button[name=/^More for Plant Growth Quick Check/]
    alt: The open quiz, with its ⋯ button ringed.
    crop: role=article[name="Plant Growth Quick Check"]
  - do:
      - hover role=menuitem[name="Class Results"]
      - click role=menuitem[name="Class Results"]
      - scroll role=list[name="Results by Question"]
    alt: The ⋯ menu, with Class Results ringed.
    crop: main
    done:
      see: role=list[name="Results by Question"]
      alt: Results by Question beside the list of assessments, with one row for each question of the quiz.
  - do:
      - click role=link[name="Gradebook"]
    fresh: true
    alt: The Assignments page, with Gradebook ringed in the bar at the top.
  - do:
      - scroll role=button[name=/^Class Results for Explaining Plant Growth/]
      - click role=button[name=/^Class Results for Explaining Plant Growth/]
    alt: The Gradebook, with the class average under Explaining Plant Growth ringed.
    done:
      see: role=list[name="Results by Question"]
      alt: Class Results for Explaining Plant Growth beside the Gradebook.
  - do:
      - scroll role=list[name="Results by Question"]
      - click role=link[name=/Most Picked Wrong. “The plant looks happy”/]
    alt: Results by Question, with the row for the question about a measurement and an opinion ringed.
    crop: role=complementary[name="Explaining Plant Growth"]
    done:
      see: role=region[name="Question 3"] >> role=button[name="Drop This Question"]
      alt: The quiz open By Question at Question 3, with each answer given and how many gave it.
video: quiz-results-by-question.mp4
length: 1:05
scenes:
  - say: 'In Assignments, scroll to the quiz and select it. Here it is Plant Growth Quick Check.'
    steps:
      - point role=link[name="Assignments"] @Assignments
      - scroll main >> role=button[name="Plant Growth Quick Check"] @scroll
      - click main >> role=button[name="Plant Growth Quick Check"] @Check
  - say: 'Open its menu, the three dots, and choose Class Results.'
    steps:
      - click role=button[name=/^More for Plant Growth Quick Check/] @dots
      - click role=menuitem[name="Class Results"] @Results
  - say: 'Scroll the panel down to Results by Question. It lists every question in the quiz. Looking at it changes no grade.'
    steps:
      - scroll role=list[name="Results by Question"] @panel
      - point role=list[name="Results by Question"] @by
  - say: 'Each row counts the students who were Right, Partly Right and Not Right. The percent is the share who were right.'
    steps:
      - point role=list[name="Results by Question"] >> role=link >> nth=0 @row
  - say: 'Question four was the hardest. Only a third of the students were right.'
    steps:
      - point role=list[name="Results by Question"] >> role=link >> nth=3 @four
  - say: 'Most Picked Wrong is the wrong answer given most often, and how many gave it. It can show what to teach again.'
    steps:
      - point role=list[name="Results by Question"] >> role=link >> nth=3 @Most
  - say: "Question eight is a written answer. Three students' answers are still to be assessed, so the percent leaves them out."
    steps:
      - point role=list[name="Results by Question"] >> role=link >> nth=7 @eight
  - say: 'To see every answer given to a question, select its row. The quiz opens there, and the way that question is scored can be changed.'
    steps:
      - point role=list[name="Results by Question"] >> role=link >> nth=3 @select
---

1. Choose **Assignments**.
2. Scroll to the quiz, here **Plant Growth Quick Check**, and select it.
3. Open the ⋯ menu of **Plant Growth Quick Check**.
4. Choose **Class Results**, then scroll the results panel down to **Results by Question**.

This quiz has no confirmed grades yet, so the averages at the top of the panel show dashes. The questions below them already count the answers sent. Opening the results changes no grade.

## Read a Row

Each question is one row, in the quiz's order, with the competency it counts toward, if it has one.

- The numbers count the students who were **Right**, **Partly Right** and **Not Right**. Answers not assessed yet are counted apart, such as 3 to Assess.
- A written question assessed by level counts the students given each level instead. No Answer counts those who left it blank.
- The percent is the share of students right, out of those whose answer has been assessed.
- **Most Picked Wrong** names the wrong answer given most, with how many gave it.

A question dropped for everyone reads **Dropped**. A question given **Full Points** for everyone still counts what students answered, so it still shows how hard the question was. An answer that does not count for one student is left out of that row.

## Open the Results From the Gradebook

1. Choose **Gradebook**.
2. In the **Class Average** row, select the number under the quiz, here **Explaining Plant Growth**.

## Open a Question

1. In **Results by Question**, select a row, here the one whose **Most Picked Wrong** answer is “The plant looks happy”.

The quiz opens at that question, where the way it is scored can be changed: see [Grade a Quiz](grade-a-quiz).
