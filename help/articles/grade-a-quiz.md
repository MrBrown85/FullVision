---
title: Grade a Quiz
section: Assignments
order: 12
summary: A quiz is scored from its right answers as students send it. The teacher scores the written answers, checks the suggested levels and confirms them.
checked: 2026-12-29
pages:
  - /assignments
  - /quizzes
keywords:
  - quiz
  - confirm
  - suggested level
  - written answers
  - drop a question
  - change points
  - return
labels:
  - Assignments
  - Plant Growth Quick Check
  - Answered
  - Question
  - Proficient
  - Data Patterns
  - To Assess
  - Points
  - Confirm
  - Return
  - Returned
  - Back
  - Undo
  - By Student
  - By Question
  - Give Everyone Full Points
  - Count As Right
  - Drop This Question
  - Drop Question
  - Dropped for Everyone
  - Put It Back
  - Update
  - To Grade
  - Change Points
  - Update and Return
  - Changed Since Returned
  - Doesn’t Count for
  - Not Sent
  - Missing
  - Excused
  - Reopen for
  - Add a Comment
  - For the Student
  - Only Me
next:
  - return-grades
  - make-a-quiz
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - scroll role=article[name="Plant Growth Quick Check"] >> role=link[name=/Answered/]
      - click role=article[name="Plant Growth Quick Check"] >> role=link[name=/Answered/]
    alt: The list of assessments, with 18 Answered · Confirm Levels ringed on Plant Growth Quick Check.
    crop: main
  - do:
      - click role=group[name="Data Patterns for Cece Adeyemi"] >> role=button[name="Proficient"]
    alt: Cece Adeyemi's suggested levels, each with a dashed line round it, and Proficient ringed for Data Patterns.
    crop: main
  - do:
      - click role=button[name=/^Noor Al-Rashid/]
      - scroll role=textbox[name=/^Points for Question 8/]
      - fill role=textbox[name=/^Points for Question 8/] | 2
      - point role=textbox[name=/^Points for Question 8/]
    alt: Noor Al-Rashid's answer to Question 8, with 2 typed in its Points box and ringed.
    crop: main
  - do:
      - click role=button[name=/^Mateo Cruz/]
      - scroll role=textbox[name=/^Points for Question 8/]
      - fill role=textbox[name=/^Points for Question 8/] | 1
      - click role=button[name=/^Fatima Hassan/]
      - scroll role=textbox[name=/^Points for Question 8/]
      - fill role=textbox[name=/^Points for Question 8/] | 1.5
      - point role=textbox[name=/^Points for Question 8/]
    alt: Fatima Hassan's answer to Question 8, with 1.5 typed in its Points box and ringed.
    crop: main
  - do:
      - click role=button[name=/^Confirm/]
      - click role=alertdialog >> role=button[name=/^Confirm/]
    alt: The message that asks before 53 levels are confirmed, with Confirm 53 Levels ringed.
  - do:
      - click main >> role=button[name=/^Return/]
      - click role=alertdialog >> role=button[name=/^Return/]
    alt: The message that asks before 18 grades are returned, with Return 18 Graded ringed.
  - do:
      - click role=button[name="Back"]
      - scroll role=article[name="Plant Growth Quick Check"] >> role=link[name=/Answered/]
    alt: The quiz with every answer scored, and Back ringed at the top left.
    crop: main
    done:
      see: role=article[name="Plant Growth Quick Check"] >> text=/18 Returned/
      alt: Plant Growth Quick Check on Assignments, with 18 Returned beside its dates.
  - do:
      - scroll role=article[name="Plant Growth Quick Check"] >> role=link[name=/Answered/]
      - click role=article[name="Plant Growth Quick Check"] >> role=link[name=/Answered/]
      - scroll role=button[name=/^Change Points for Question 9/]
      - click role=button[name=/^Change Points for Question 9/]
      - fill role=textbox[name=/^Points for Question 9/] | 1
      - point role=textbox[name=/^Points for Question 9/]
      - press Tab
    alt: Cece Adeyemi's answer to Question 9, with 1 typed in its Points box and ringed.
    crop: main
  - do:
      - click main >> role=button[name=/^Update and Return/]
      - click role=alertdialog >> role=button[name="Update and Return"]
    alt: The message that says Drawing Conclusions moves from Developing to Proficient, with Update and Return ringed.
  - do:
      - click role=tab[name="By Question"]
      - click role=list >> role=button[name=/^Question 4/]
      - click role=region[name=/^Question 4/] >> role=button[name="Drop This Question"]
    alt: By Question, with Question 4 open and Drop This Question ringed.
    crop: main
  - do:
      - click role=button[name="Drop Question"]
    alt: The message that says the quiz becomes out of 11, with Drop Question ringed.
    done:
      see: text="Dropped for Everyone"
      alt: Question 4 reading Dropped for Everyone, with Put It Back beside it and Update 18 Students at the top.
  - do:
      - click main >> role=button[name=/^Update/]
      - click role=alertdialog >> role=button[name="Update"]
    alt: The message that says only the marks on each question change, with Update ringed.
  - do:
      - click role=tab[name="By Student"]
      - click role=button[name=/^Hannah Berg/]
      - click role=button[name="Missing"]
    alt: Hannah Berg, who has not sent the quiz, with Missing ringed beside Excused and Writes Later.
    crop: main
  - do:
      - click role=button[name=/^Cece Adeyemi/]
      - scroll role=button[name=/^Add a Comment for Question 7/]
      - click role=button[name=/^Add a Comment for Question 7/]
      - fill textarea:focus | The data shows more light helped, not that nothing else does.
      - point role=button[name="For the Student"]
    alt: A comment typed under Cece Adeyemi's answer to Question 7, with For the Student ringed beside Only Me.
    crop: main
---

Choice, number and other set answers are scored by the quiz. A written answer waits for the teacher. Nothing counts toward a grade until it is confirmed.

1. Choose **Assignments**.
2. Scroll to the quiz, here **Plant Growth Quick Check**, and select the blue line 18 **Answered** · Confirm Levels.
3. The first student is open, here Cece Adeyemi. A level with a dashed line is the quiz's suggestion. To change one, select another, here **Proficient** in **Data Patterns**. It saves at once, and **Return** 1 Graded appears: leave it until step 7.
4. Select a student who reads **To Assess**, here Noor Al-Rashid. Read the answer to Question 8 and type its **Points**.
5. Type the **Points** for each other student who reads **To Assess**, here Mateo Cruz and Fatima Hassan, until none is left.
6. Choose **Confirm** 18 Students, at the top right. In the message, choose **Confirm** 53 Levels. **Undo** takes it back until the grades are returned.
7. Choose **Return** 18 Graded. In the message, choose **Return** 18 Graded again.
8. Choose **Back**. The quiz now reads 18 **Returned**.

The numbers on **Confirm** and **Return** are how many students or levels each covers. Confirm does not change a level chosen by hand, and leaves out a student whose written answer still waits. The students stay counted in **To Grade** until their levels are confirmed.

A class set to show grades as soon as they are saved has no **Return** step: students see the levels once they are confirmed.

## Change the Points on an Answer

1. On the quiz, **Plant Growth Quick Check**, select 18 **Answered**. Point to an answer, here Cece Adeyemi's to Question 9, and choose **Change Points**. Type the **Points**, here 1, and press Tab.
2. The student now reads **Changed Since Returned**. Choose **Update and Return**. In the message, choose **Update and Return** again.

Before the quiz is confirmed, the suggested level follows the change and only **Confirm** is needed. **Doesn’t Count for**, beside Change Points, takes the question out for that student alone.

## Drop a Question for Everyone

1. Choose **By Question**, then the question, here **Question** 4. The page lists every question: choose the **Drop This Question** under Question 4.
2. In the message, choose **Drop Question**. The quiz's total goes down for everyone. **Put It Back** undoes it.
3. If the quiz was already confirmed, choose **Update**. In the message, choose **Update** again. If the levels stay the same, students see the new marks once **Return** is chosen.

Two other buttons there change how a question is scored. **Give Everyone Full Points** gives full points whatever the answer. **Count As Right**, beside a wrong answer, adds that answer to the right ones.

## Mark a Student Who Sent Nothing

1. Choose **By Student**, then a student who reads **Not Sent**, here Hannah Berg. Choose **Missing** or **Excused**.

To give one more try instead, even after the quiz closes, choose **Reopen for** the student, at the top right. It is hidden while the student is marked Missing or Excused: choose the mark again to remove it.

## Comment on an Answer

1. Select the student, here Cece Adeyemi. Point to an answer and choose **Add a Comment**. Type it, then keep **For the Student** or choose **Only Me**.
