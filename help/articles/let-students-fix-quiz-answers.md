---
title: Let Students Fix Their Quiz Answers
kind: job
section: Assignments
order: 15
summary: With Corrections on, a student corrects the answers marked Not Right on a returned quiz and can say what went wrong. A correct answer can earn back half or all of the points missed.
checked: 2026-12-29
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
  - Assignments
  - Plant Growth Quick Check
  - Edit Assessment
  - Quiz Settings
  - Corrections
  - Allow Corrections
  - Points Back
  - None
  - Half
  - All
  - Save Changes
  - Right and Wrong
  - Not Right
  - Light and Growth Review
  - Sent Fixes
  - Show Answers to Everyone
  - Show Answers
  - Half Back
  - Fixed To
  - What Went Wrong
  - Fix Not Right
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
      - hover role=menuitem[name="Edit Assessment"]
      - click role=menuitem[name="Edit Assessment"]
    alt: The quiz's ⋯ menu, with Edit Assessment ringed.
    crop: main
  - do:
      - scroll role=region[name="Quiz Settings"]
      - click role=button[name=/^Corrections/]
    alt: Quiz Settings on the assessment form, with Corrections ringed.
    crop: role=region[name="Quiz Settings"]
  - do:
      - click role=switch[name="Allow Corrections"]
    alt: The Corrections row open, with the switch Allow Corrections ringed.
    crop: role=region[name="Quiz Settings"]
  - do:
      - scroll role=group[name="Points Back"]
      - click role=group[name="Points Back"] >> role=button[name="All"]
    alt: Points Back under Allow Corrections, with All ringed beside None and Half.
    crop: role=region[name="Quiz Settings"]
    done:
      see: role=button[name="Corrections On, All Points Back"]
      alt: Quiz Settings with Corrections on and all the points back, ready to save.
  - do:
      - click role=button[name="Save Changes"]
    alt: The assessment form, with Save Changes ringed.
  - do:
      - click role=link[name="Assignments"]
    fresh: true
    alt: The Assignments page, with Assignments ringed in the bar at the top.
  - do:
      - scroll main >> role=button[name="Light and Growth Review"]
      - click main >> role=button[name="Light and Growth Review"]
    alt: The list of assessments, with the quiz Light and Growth Review ringed.
  - do:
      - click role=link[name=/Sent Fixes$/]
    alt: The open quiz, with the line that reads 17 Answered and 3 Sent Fixes ringed.
    crop: role=article[name="Light and Growth Review"]
  - do:
      - click role=button[name=/^Marcus Lee/]
    alt: The three students who sent corrections, with Marcus Lee ringed.
    done:
      see: role=region[name="Marcus Lee"] >> text=Half Back
      alt: Marcus Lee's answers, with Half Back beside a corrected answer, what it was corrected to and what went wrong.
  - do:
      - click role=button[name="Show Answers to Everyone"]
    alt: The top of the quiz, with Show Answers to Everyone ringed.
  - do:
      - click role=alertdialog >> role=button[name="Show Answers"]
    alt: The message saying no one can send fixes after this, with Show Answers ringed.
video: let-students-fix-quiz-answers.mp4
length: 1:03
scenes:
  - say: 'After a quiz is returned, students can correct their wrong answers and earn points back. In Assignments, select the quiz, here Plant Growth Quick Check.'
    steps:
      - point role=link[name="Assignments"] @Assignments
      - scroll main >> role=button[name="Plant Growth Quick Check"] @select
      - click main >> role=button[name="Plant Growth Quick Check"] @Check
  - say: 'Open its menu, the three dots, and choose Edit Assessment.'
    steps:
      - click role=button[name=/^More for Plant Growth Quick Check/] @dots
      - click role=menuitem[name="Edit Assessment"]
  - say: 'Scroll down to Quiz Settings and choose Corrections. Then turn on Allow Corrections.'
    steps:
      - scroll role=region[name="Quiz Settings"] @down
      - click role=button[name=/^Corrections/]
      - click role=switch[name="Allow Corrections"]
  - say: 'Points Back sets what a correct answer earns: None, Half or All of the points missed. It starts as Half. Here, choose All.'
    steps:
      - scroll role=group[name="Points Back"] @Points
      - point role=group[name="Points Back"] @sets
      - click role=group[name="Points Back"] >> role=button[name="All"] @choose
  - say: 'Students can correct only what shows as wrong. So Right and Wrong, under Shown on Return, must be on.'
    steps:
      - point role=button[name=/^Shown on Return/] @only
  - say: 'Once the quiz is returned, the Student Page says how many answers to correct. The student gives a new answer, and can say what went wrong.'
    steps:
      - point role=button[name="Corrections On, All Points Back"] @returned
  - say: 'To finish, choose Save Changes. The list of assessments comes back, with no message.'
    steps:
      - click role=button[name="Save Changes"]
---

1. Choose **Assignments**.
2. Scroll to the quiz, here **Plant Growth Quick Check**, and select it.
3. Open the ⋯ menu of **Plant Growth Quick Check** and choose **Edit Assessment**.
4. In **Quiz Settings**, choose **Corrections**.
5. Turn on **Allow Corrections**.
6. Under **Points Back**, choose **None**, **Half** or **All**, here All. It starts as Half.
7. Choose **Save Changes**.

**Save Changes** goes back to the list of assessments, with no message. To check the setting, open **Edit Assessment** again: the Corrections row reads On, with the points back.

A student can correct only what shows as wrong. Turning on Corrections turns on **Right and Wrong** under Shown on Return, and turning Right and Wrong off turns Corrections off.

## See What the Student Sees

Demo Mode has a returned quiz with Corrections on. On the Dashboard, select Jas Gill and choose View as Student. Then choose My Learning, Light and Growth Review and View Quiz.

The Student Page says how many answers to correct and what a correct answer earns back. Each answer marked **Not Right** has a Correction and a What Went Wrong box, and an answer marked Partly Right has neither. No right answers are shown. The preview sends nothing, so Submit Corrections cannot be chosen.

## See the Corrections

The teacher's screens call a correction a fix: the two words mean the same thing. In Demo Mode, three students have already sent fixes on the same quiz.

1. Choose **Assignments**.
2. Select the quiz, here **Light and Growth Review**.
3. Under the quiz's name, select the blue line that ends in **Sent Fixes**.
4. Select a student, here Marcus Lee.

Under an answer, **Fixed To** gives the new answer and **What Went Wrong** gives what the student wrote. **Half Back** shows the points earned back. **Fix Not Right** means the new answer is also wrong.

## End Corrections for the Whole Class

1. With the returned quiz open, here **Light and Growth Review**, choose **Show Answers to Everyone**.
2. In the message, choose **Show Answers**.

After this no student can send fixes. Students see the right answers as the quiz shows them, and fixes already sent still count.
