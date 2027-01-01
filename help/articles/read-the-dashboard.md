---
title: Read the Dashboard
kind: job
section: Getting Started
order: 6
summary: The Dashboard is the first screen for a class. It shows the class average, the work waiting, the competencies assessed and a card for each student.
checked: 2026-12-29
pages:
  - /dashboard
keywords:
  - home
  - class at a glance
  - student cards
  - class average
labels:
  - Dashboard
  - Class Average
  - To Grade
  - Not Returned
  - Missing and Late
  - Next Report
  - Competencies
  - Hide Competencies
  - Sustained Inquiry
  - Students
  - Flagged
  - Year
  - Inbox
next:
  - work-through-the-inbox
  - view-one-student-record
walk:
  - do:
      - point main a >> text="Class Average"
    alt: The Dashboard, with the Class Average card ringed at the top.
  - do:
      - point main a >> text="To Grade"
    alt: The four cards at the top, with To Grade ringed.
    crop: role=region[name="Class at a Glance"]
  - do:
      - point main a >> text="Missing and Late"
    alt: The four cards at the top, with Missing and Late ringed.
    crop: role=region[name="Class at a Glance"]
  - do:
      - point main a >> text="Next Report"
    alt: The four cards at the top, with Next Report ringed.
    crop: role=region[name="Class at a Glance"]
  - do:
      - click role=region[name="Competencies"] >> role=group[name=/^Sustained Inquiry/] >> role=button[name="Cece Adeyemi, Proficient"]
    alt: The Competencies panel, with one square under Sustained Inquiry ringed.
    crop: role=region[name="Competencies"]
    done:
      see: role=dialog >> text="Shared next step:"
      alt: A list headed Sustained Inquiry, Proficient, with the students at that level and their shared next step.
  - do:
      - press Escape
      - scroll role=region[name="Students"] >> role=link[name="Cece Adeyemi"]
      - hover role=heading[name=/^Students/]
      - click role=region[name="Students"] >> role=link[name="Cece Adeyemi"]
    alt: The student cards, with the name Cece Adeyemi ringed.
    crop: role=region[name="Students"]
done:
  see: text="Your Grade Right Now"
  alt: The record for Cece Adeyemi, opened from the card, with the grade at the top.
video: read-the-dashboard.mp4
length: 1:03
scenes:
  - say: "The Dashboard is the first screen for a class. Class Average gives the class's level, and how many students are at each one."
    steps:
      - point role=region[name="Class at a Glance"] >> role=link[name=/^Class Average/] @Average
  - say: 'To Grade is the work waiting. Not Returned counts grades that students cannot see yet.'
    steps:
      - point role=region[name="Class at a Glance"] >> role=link[name=/to grade/] @Grade
  - say: 'Missing and Late counts the work marked that way. A blank past its due date is not counted.'
    steps:
      - point role=region[name="Class at a Glance"] >> role=link[name=/missing or late/] @Missing
      - point role=region[name="Class at a Glance"] >> role=link[name=/missing or late/] @blank
  - say: 'Next Report shows how many report comments are approved, and when the term ends.'
    steps:
      - point role=region[name="Class at a Glance"] >> role=link[name=/^Next report/] @Next
  - say: 'Under Competencies, each square is one student. Blue is Extending, green is Proficient, orange is Developing and red is Emerging.'
    steps:
      - point role=region[name="Competencies"] >> role=group[name=/^Sustained Inquiry/] @Competencies
      - point role=region[name="Competencies"] >> role=group[name=/^Sustained Inquiry/] @Blue
  - say: 'Select a square to list the students at that level, with a next step they share.'
    steps:
      - click role=region[name="Competencies"] >> role=group[name=/^Sustained Inquiry/] >> role=button[name="Cece Adeyemi, Proficient"] @square
      - 'point role=dialog >> text="Shared next step:" >> xpath=.. @step'
  - say: 'Further down, every student has a card with an overall grade. The arrow shows whether later work scores higher or lower.'
    steps:
      - press Escape @Further
      - scroll role=region[name="Students"] >> role=link[name="Cece Adeyemi"] @down
      - point role=region[name="Students"] >> role=img[name=/^Overall 3.1/] @overall
      - point role=region[name="Students"] >> role=img[name=/^Rising/] @arrow
  - say: "Select a name to open that student's record."
    steps:
      - click role=region[name="Students"] >> role=link[name="Cece Adeyemi"] @name
---

1. Open the **Dashboard**. Read **Class Average**: the class's level, and the number of students at each level.
2. Read **To Grade**: the work waiting. **Not Returned** counts grades that students cannot see yet.
3. Read **Missing and Late**: work marked Missing or Late. A blank past its due date is not counted.
4. Read **Next Report**: how many students' report comments are ready, meaning approved, and when the term ends.
5. Under **Competencies**, each square is a student. Select one under **Sustained Inquiry**, here Cece Adeyemi's green one, to list the students at that level.
6. Close the list. Scroll to **Students**, then select a name, here Cece Adeyemi.

Each of the four cards at the top opens the place its number comes from. **Class Average** opens the Gradebook, and **To Grade** the first work waiting. **Missing and Late** opens the Gradebook with only those students and assessments. **Next Report** opens the report comments.

## The Competencies Panel

The colour of a square is the student's level so far this year: blue Extending, green Proficient, orange Developing, red Emerging. In the list a square opens, each number is the level in that competency, not the overall grade.

The number beside a competency counts the assessments that include it in the current term. **Year** counts the whole year.

To give the Inbox and Bulletins more room, select the button in the panel's top right corner, **Hide Competencies**. **Competencies**, at the top right of the Dashboard, brings it back. It stays as you left it in every class.

## A Student Card

A card shows the student's overall grade and an arrow: up where later work scores higher than earlier work, down where it scores lower, and across where it is steady or there is too little to tell.

Each coloured tab is a group of competencies, such as QP for Questioning and Predicting.

At the foot, the flag marks a student, and **Flagged** above the cards lists only those. The dots are the three newest observations: green for a strength, blue for growth, orange for a concern, yellow for a note. Beside them are the days since the last one and how many there are in all. A warning sign with a number counts work marked Missing.

For the record a name opens, see [View One Student's Record](view-one-student-record).

## The Inbox

The **Inbox** holds handed-in work and questions from students. See [Work Through the Inbox](work-through-the-inbox).
