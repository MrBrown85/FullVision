---
title: Grade an Assessment
kind: job
section: Assignments
order: 1
summary: An assessment is scored on the Assignments page, one student at a time or the whole class at once. Each score saves as it is entered.
checked: 2026-12-29
pages:
  - /assignments
labels:
  - Assignments
  - Plant Growth Quick Check
  - Data Representation
  - Data Patterns
  - Drawing Conclusions
  - Proficient
  - '+'
  - −
  - Help
  - All changes saved
  - Draft
  - Undo
  - Missing
  - Excused
  - Late
  - Add an overall comment for
  - Set Everyone To
  - Set
  - Measuring Growth Points Check
  - Growth Journal Check-In
  - Complete
  - Incomplete
next:
  - build-and-grade-with-a-rubric
  - return-grades
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - scroll main >> role=button[name="Plant Growth Quick Check"]
      - click main >> role=button[name="Plant Growth Quick Check"]
    alt: The list of assessments, with Plant Growth Quick Check ringed.
  - do:
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Data Representation"] >> role=button[name="Proficient"]
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Data Patterns"] >> role=button[name="Proficient"]
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Drawing Conclusions"] >> role=button[name="Proficient"]
    alt: Cece Adeyemi scored Proficient on two competencies, with Proficient ringed on the third, Drawing Conclusions.
    crop: role=article[name="Plant Growth Quick Check"]
  - do:
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Drawing Conclusions"] >> text="+"
    alt: Proficient chosen beside Drawing Conclusions, with the plus on it ringed.
    crop: role=article[name="Plant Growth Quick Check"]
  - do:
      - hover role=button[name="All changes saved"]
    alt: The top of the screen, with the green dot beside Help ringed.
    crop: role=navigation[name="Main navigation"]
    done:
      see: 'body:has([title="All changes saved"]) >> role=region[name="Cece Adeyemi"] >> role=group[name="Drawing Conclusions"] >> role=button[name="High Proficient"][pressed=true]'
      alt: The whole screen, with Cece Adeyemi scored on all three competencies and the green dot beside Help at the top right.
  - do:
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Drawing Conclusions"] >> role=button[name="Proficient"]
    alt: Proficient chosen beside Drawing Conclusions, ringed to be selected again.
    crop: role=region[name="Cece Adeyemi"]
  - do:
      - click role=button[name="Undo"]
    alt: The message Score cleared at the foot of the screen, with Undo ringed.
    crop: role=region[name="Cece Adeyemi"]
  - do:
      - scroll role=region[name="Noor Al-Rashid"]
      - click role=region[name="Noor Al-Rashid"] >> role=button[name="Missing"]
    alt: Missing, Excused and Late beside Noor Al-Rashid's name, with Missing ringed.
    crop: role=region[name="Noor Al-Rashid"]
  - do:
      - scroll [placeholder="Add an overall comment for Cece"]
      - fill [placeholder="Add an overall comment for Cece"] | Clear graphs. Label both axes next time.
    alt: The comment box under Cece Adeyemi's scores, ringed.
    crop: role=region[name="Cece Adeyemi"]
  - do:
      - click role=button[name=/^More for Plant Growth Quick Check/]
    alt: The top of Plant Growth Quick Check, with the ⋯ button at its right ringed.
    crop: role=article[name="Plant Growth Quick Check"]
  - do:
      - hover role=menuitem[name="Set Everyone To"]
      - click role=menuitem[name="Set Everyone To"]
      - click role=menuitem[name="Proficient"]
    alt: The ⋯ menu open at Set Everyone To, with Proficient ringed in the list of levels beside it.
    crop: main
  - do:
      - click role=alertdialog >> role=button[name=/^Set \d+ Competenc/]
      - wait 12000
    alt: A message giving the number of competencies and students to be scored, with its Set button ringed.
  - do:
      - scroll main >> role=button[name="Measuring Growth Points Check"]
      - click main >> role=button[name="Measuring Growth Points Check"]
      - fill role=group[name="Hannah Berg"] >> role=textbox[name=/^Score for Hannah Berg/] | 9
    alt: A points assessment with one row for each student, and the score box beside Hannah Berg ringed.
    crop: role=article[name="Measuring Growth Points Check"]
  - do:
      - scroll main >> role=button[name="Growth Journal Check-In"]
      - click main >> role=button[name="Growth Journal Check-In"]
      - click role=article[name="Growth Journal Check-In"] >> role=group[name="Cece Adeyemi"] >> role=button[name="Complete"]
    alt: A Complete/Incomplete assessment, with Complete ringed beside Cece Adeyemi.
    crop: role=article[name="Growth Journal Check-In"]
video: grade-an-assessment.mp4
length: 1:02
scenes:
  - say: 'Open Assignments, then select the assessment. This one is Plant Growth Quick Check.'
    steps:
      - click role=link[name="Assignments"] @Assignments
      - scroll main >> role=button[name="Plant Growth Quick Check"] @then
      - click main >> role=button[name="Plant Growth Quick Check"] @Check
  - say: 'Each student has a line for each competency. Select a level on every line. Here, Cece Adeyemi is Proficient on all three.'
    speak: 'Each student has a line for each competency. Select a level on every line. Here, Ceecee Adeh-yemmy is Proficient on all three.'
    steps:
      - point role=region[name="Cece Adeyemi"] >> role=group[name="Data Representation"] @line
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Data Representation"] >> role=button[name="Proficient"] @Here
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Data Patterns"] >> role=button[name="Proficient"] @Proficient
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Drawing Conclusions"] >> role=button[name="Proficient"] @three
  - say: 'For a high score, select the plus on the level. For a low one, select the minus.'
    steps:
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Drawing Conclusions"] >> text="+" @plus
      - point role=region[name="Cece Adeyemi"] >> role=group[name="Drawing Conclusions"] >> text="−" @low
  - say: 'There is no Save button. The green dot beside Help means every change is saved.'
    steps:
      - point role=button[name="All changes saved"] @green
  - say: 'If the work is not in, choose Missing beside the name. Excused and Late are there too.'
    steps:
      - scroll role=region[name="Noor Al-Rashid"]
      - click role=region[name="Noor Al-Rashid"] >> role=button[name="Missing"] @Missing
      - point role=region[name="Noor Al-Rashid"] >> role=group[name="Status"] @Excused
  - say: 'To score the whole class at once, open the menu at the top right of the assessment. Choose Set Everyone To, then a level.'
    steps:
      - scroll [placeholder="Add an overall comment for Cece"]
      - click role=button[name=/^More for Plant Growth Quick Check/] @menu
      - click role=menuitem[name="Set Everyone To"] @Everyone
      - click role=menuitem[name="Proficient"] @level
  - say: 'The message gives the number of competencies. Choose Set. Scores already entered stay as they are, and students marked Missing are left out.'
    steps:
      - click role=alertdialog >> role=button[name=/^Set \d+ Competenc/] @Set
---

1. Choose **Assignments**.
2. Scroll to the assessment, here **Plant Growth Quick Check**, and select it. It opens with every student listed.
3. Select a level for each competency. Here, Cece Adeyemi is **Proficient** in **Data Representation**, **Data Patterns** and **Drawing Conclusions**.
4. For a high or low score, select **+** or **−** on the chosen level. Select it again to remove it.
5. Look for the green dot beside **Help**. Pointing to it shows **All changes saved**. There is no Save button.

**Draft** beside a name means the score is not yet returned to the student.

## Clear a Score

1. Select the chosen level again, here **Proficient** in **Drawing Conclusions** for Cece Adeyemi. Any + or − on it is cleared too.
2. To bring the score back, choose **Undo**.

## Mark Missing, Excused or Late

1. Beside the name, here Noor Al-Rashid, choose **Missing**, **Excused** or **Late**. Choose it again to remove it.

Missing and Excused lock scoring for that student. Late does not.

In a proficiency class, Missing adds nothing to the level. In a class graded by letter and percent, it counts as zero.

## Add a Comment

1. Under the student's scores, type in **Add an overall comment for** Cece.

## Score the Whole Class

1. On **Plant Growth Quick Check**, open the ⋯ menu.
2. Choose **Set Everyone To**, then a level, here **Proficient**.
3. In the message, choose **Set**. The button gives the number of competencies.

Scores already entered stay as they are. Students marked Missing or Excused are left out.

## Score in Points

1. Select the assessment, here **Measuring Growth Points Check**. Type the score beside the name, here Hannah Berg.

## Score Complete or Incomplete

1. Select the assessment, here **Growth Journal Check-In**. Choose **Complete** or **Incomplete** beside the name, here Cece Adeyemi.
