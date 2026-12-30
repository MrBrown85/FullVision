---
title: Let a Student Write a Quiz Later
kind: job
section: Assignments
order: 14
summary: Writes Later gives one student their own day to write a quiz, such as a student who was away. The quiz opens to that student on the day.
checked: 2026-12-29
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
  - Assignments
  - Plant Growth Quick Check
  - Grade Submissions
  - Not Sent
  - Writes Later
  - 'On'
  - Coming Up
  - Missing
  - Excused
  - Answers Wait for
  - Excuse
  - Mark
next:
  - grade-a-quiz
  - let-students-fix-quiz-answers
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Assignments page, with Assignments ringed in the bar at the top.
  - do:
      - scroll main >> role=button[name="Plant Growth Quick Check"]
      - click main >> role=button[name="Plant Growth Quick Check"]
    alt: The list of assessments, with the quiz Plant Growth Quick Check ringed.
  - do:
      - click role=button[name="Grade Submissions"]
    alt: The open quiz, with Grade Submissions ringed.
    crop: role=article[name="Plant Growth Quick Check"]
  - do:
      - click role=button[name=/^Hannah Berg/]
    alt: The quiz's list of students, with Hannah Berg, who reads Not Sent, ringed.
    crop: main
  - do:
      - click role=region[name="Hannah Berg"] >> role=button[name="Writes Later"]
    alt: Hannah Berg's scores, with Writes Later ringed beside Missing and Excused.
    crop: main
    done:
      see: role=list[name="Students"] >> role=button[name=/^Hannah Berg Writes/]
      alt: Hannah Berg's row reads Writes and the day, Writes Later is chosen, and the day is beside On.
  - do:
      - click role=button[name=/^Answers Wait for/]
    alt: The top of the quiz, with the button that reads Answers Wait for Hannah and Ethan ringed.
  - do:
      - click role=menuitem[name=/^Excuse Hannah/]
    alt: The list under Answers Wait for, with Excuse Hannah ringed.
    crop: main
    done:
      see: role=list[name="Students"] >> role=button[name="Hannah Berg Excused"]
      alt: Hannah Berg's row reads Excused, and the answers now wait only for Ethan.
video: let-a-student-write-a-quiz-later.mp4
length: 1:00
scenes:
  - say: 'A student who was away can have their own day to write a quiz. In Assignments, select the quiz, here Plant Growth Quick Check.'
    steps:
      - point role=link[name="Assignments"] @Assignments
      - scroll main >> role=button[name="Plant Growth Quick Check"] @select
      - click main >> role=button[name="Plant Growth Quick Check"] @Check
  - say: 'Choose Grade Submissions. The quiz opens on a screen of its own.'
    steps:
      - click role=button[name="Grade Submissions"]
  - say: 'In the list, select a student who reads Not Sent. Here it is Hannah.'
    steps:
      - click role=button[name=/^Hannah Berg/] @Hannah
  - say: 'Then choose Writes Later. The day starts as tomorrow. To change it, pick a day beside On.'
    steps:
      - click role=region[name="Hannah Berg"] >> role=button[name="Writes Later"] @Later
      - point role=region[name="Hannah Berg"] >> input[type="date"] @change
  - say: 'The list now shows the day. Until then, the quiz is under Coming Up on the Student Page and cannot be started. On the day, it opens for that student.'
    steps:
      - point role=list[name="Students"] >> role=button[name=/^Hannah Berg Writes/] @list
  - say: 'The rest of the class cannot see the right answers until everyone with a day has written the quiz. The button at the top names who the answers wait for.'
    steps:
      - point role=button[name=/^Answers Wait for/] @button
  - say: 'To take the day off again, choose Writes Later a second time.'
    steps:
      - point role=region[name="Hannah Berg"] >> role=button[name="Writes Later"] @choose
---

1. Choose **Assignments**.
2. Scroll to the quiz, here **Plant Growth Quick Check**, and select it.
3. Choose **Grade Submissions**. The quiz opens on a screen of its own, which has Writes Later.
4. Select a student who reads **Not Sent**, here Hannah Berg.
5. Choose **Writes Later**.

The day starts as tomorrow. To change it, pick a day beside **On**. A day before today is not accepted. Choosing **Writes Later** again takes the day off.

Until the day, the quiz is under **Coming Up** on the student's own Student Page and cannot be started. In Demo Mode, Ethan Dubois already has a day. To see his Student Page, select him on the Dashboard, choose View as Student, then Coming Up.

A student has a day or a status, not both. **Missing** or **Excused** takes the day off.

## Release the Right Answers

While a student with a day has not written the quiz, the right answers are held back from the rest of the class. Once the quiz is returned (see [Grade a Quiz](grade-a-quiz)), View as Student in its ⋯ menu shows a classmate's copy. It has the grade and the student's own answers, with a note that the right answers come after everyone has written the quiz.

1. To release the answers sooner, before or after returning the quiz, choose **Answers Wait for** at the top of the quiz.
2. Choose **Excuse** Hannah or **Mark** Hannah **Missing**.

The same list can take a student's day off and leave no status. The answers wait until no student with a day is left.
