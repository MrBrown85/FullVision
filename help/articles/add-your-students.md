---
title: Add Your Students
section: Getting Started
order: 2
summary: Students are added to a class from a class list, or typed in one at a time. Their details are edited in the student table.
keywords:
  - CSV
  - roster
  - import
  - class list
  - MyEducation BC
checked: 2026-12-29
pages:
  - /dashboard
  - /class-settings
demo: /dashboard
labels:
  - Class Settings
  - Humanities 8
  - Students
  - Add Your Students
  - Choose File
  - Add
  - Add Student
  - First name
  - Last name
  - Save
  - Save and Add Another
  - Import Roster
  - What This File Will Change
  - In Your Class, Not in This File
  - Save Changes
  - Preferred
  - Download Template
  - Check How Your File Was Read
  - Pronouns From Gender
  - Show Them
  - Undo This Import
next:
  - set-up-grading
  - create-your-first-assessment
setup:
  - click role=link[name="Class Settings"]
  - click role=button[name="+ New Class"]
  - click role=button[name="Grade 8"]
  - click role=checkbox[name=/^Humanities 8/]
  - click role=button[name="Next"]
  - click role=button[name="B"]
  - click role=button[name="Create Class"]
  - click role=navigation[name="Breadcrumb"] >> role=link[name="Dashboard"]
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard of a class with no students, with Class Settings ringed.
  - do:
      - click role=button[name=/^Humanities 8/]
      - click role=tab[name="Students"]
    alt: Class Settings with Humanities 8 chosen, and the Students tab ringed.
    crop: main
  - do:
      - upload input[type=file] | features/class-settings/web/roster-template.csv
    ring: role=button[name="Choose File"]
    alt: The Add Your Students panel, with Choose File ringed.
    crop: role=region[name="Humanities 8"]
  - do:
      - click role=checkbox[name="Add Liam Chen"]
      - click role=button[name=/^Add \d+ Students/]
    alt: The five students in the file, with Liam Chen unticked and the button Add 4 Students ringed.
    crop: role=region[name="Humanities 8"]
    done:
      see: role=heading[name=/4 Students Added to Humanities 8/]
      alt: The message 4 Students Added to Humanities 8, with the students in the table under it.
      crop: role=region[name="Humanities 8"]
  - do:
      - click role=button[name="Add Student"]
    alt: The top of the Students tab, with Add Student ringed.
    crop: role=region[name="Humanities 8"]
  - do:
      - fill role=form[name="Add Student"] >> role=textbox[name="Last name"] | Al-Rashid
      - fill role=form[name="Add Student"] >> role=textbox[name="First name"] | Noor
      - point role=form[name="Add Student"] >> role=textbox[name="First name"]
    alt: The Add Student form with Noor Al-Rashid typed in, and First name ringed.
    crop: role=form[name="Add Student"]
  - do:
      - click role=form[name="Add Student"] >> role=button[name="Save"]
    alt: The Add Student form with Noor Al-Rashid typed in, and Save ringed.
    crop: role=form[name="Add Student"]
    done:
      see: role=textbox[name="First name, Noor Al-Rashid"]
      alt: Noor Al-Rashid in the student table, in order of last name.
      crop: role=region[name="Humanities 8"]
  - do:
      - click role=button[name="Import Roster"]
      - upload input[type=file] | features/class-settings/web/roster-template.csv
    ring: role=button[name="Choose File"]
    alt: The Import Roster strip above the student table, with Choose File ringed.
    crop: role=region[name="Humanities 8"]
  - do:
      - click role=button[name="Save Changes"]
    alt: What This File Will Change, listing Liam Chen as new and Noor Al-Rashid as not in the file, with Save Changes ringed.
    crop: role=region[name="What This File Will Change"]
    done:
      see: role=heading[name=/1 Student Added to Humanities 8/]
      alt: The message 1 Student Added to Humanities 8, above the student table.
      crop: role=region[name="Humanities 8"]
  - do:
      - scroll role=textbox[name="Preferred name, Liam Chen"]
      - hover role=textbox[name="Preferred name, Liam Chen"]
      - fill role=textbox[name="Preferred name, Liam Chen"] | Li
      - press Enter
    ring: role=textbox[name="Preferred name, Liam Chen"]
    alt: The student table, with Li typed in the Preferred box in Liam Chen's row and the box ringed.
    crop: role=region[name="Humanities 8"]
    done:
      see: input[aria-label="Preferred name, Liam Chen"][value="Li"]
      alt: The student table with Li as Liam Chen's preferred name.
      crop: role=region[name="Humanities 8"]
video: add-your-students.mp4
length: 1:00
scenes:
  - say: 'Every class starts with no students. Open Class Settings, select Humanities 8, then choose the Students tab.'
    steps:
      - click role=link[name="Class Settings"]
      - click role=button[name=/^Humanities 8/]
      - click role=tab[name="Students"] @tab
  - say: 'For a whole class, drop the class list on Add Your Students, or use Choose File. A list from MyEducation BC goes in as it is.'
    steps:
      - point role=region[name="Add Your Students"] >> role=heading[name="Add Your Students"] @drop
      - point role=button[name="Choose File"]
      - point role=heading[name="Get the List From MyEducation BC"] @MyEducation
  - say: 'The names are shown first, so anyone not in the class can be unticked.'
  - say: 'To type in one student, choose Add Student.'
    steps:
      - click role=button[name="Add Student"] @choose
  - say: 'Type a last name and a first name. Only the first name is required.'
    steps:
      - fill role=form[name="Add Student"] >> role=textbox[name="Last name"] | Al-Rashid
      - fill role=form[name="Add Student"] >> role=textbox[name="First name"] | Noor
  - say: 'Save and Add Another starts the next student. For the last one, choose Save.'
    steps:
      - point role=form[name="Add Student"] >> role=button[name="Save and Add Another"] @Another
      - click role=form[name="Add Student"] >> role=button[name="Save"] @choose
  - say: 'The student is now in the table. To change a detail, select any box and type.'
    steps:
      - point role=textbox[name="First name, Noor Al-Rashid"] @now
      - point role=textbox[name="Preferred name, Noor Al-Rashid"] @detail
  - say: 'For a newer class list, choose Import Roster. Every change is shown before anything is saved.'
    steps:
      - click role=button[name="Import Roster"]
      - point role=region[name="Import Roster"] @change
---

This page follows [Create a Class](create-a-class), which makes the class used here, Humanities 8. A new class opens on its Students tab, so its steps start at step 3.

[Get a Class List From MyEducation BC](get-a-class-list-from-myeducation-bc) shows where to find the file. Any spreadsheet saved as CSV works too. To try the steps without one, use the file from **Download Template**: it holds five sample students.

1. On the Dashboard, choose **Class Settings**.
2. Select the class, here **Humanities 8**, then the **Students** tab.
3. Under **Add Your Students**, choose **Choose File**, or drop the file there.
4. Untick anyone not in the class, here Liam Chen. Then choose **Add**. The button gives the number of students.

The file is not uploaded. It is read on the computer, and only the students added are saved.

A student whose birthday in the file is not a real date is still added, with that box blank. **Show Them** lists these students.

**Undo This Import** takes the added students out again.

## Add One Student

1. On the **Students** tab, choose **Add Student**.
2. Type a **First name** and a **Last name**, here Noor Al-Rashid. Only the first name is required.
3. Choose **Save**. For several students, choose **Save and Add Another**, or press Enter.

## Bring In a Newer List

1. Choose **Import Roster**, then **Choose File**.
2. Check **What This File Will Change**, then choose **Save Changes**.

Students are matched by student number, then by name, so no one is added twice. Check any name change: a student whose number is in the file takes the name in the file, and keeps the scores.

Anyone under **In Your Class, Not in This File** stays unless ticked. A student who is withdrawn keeps their scores and can be re-enrolled: see [Withdraw a Student](withdraw-a-student).

## Edit a Student's Details

1. Select any box in the table and type, here **Preferred** for Liam Chen. Press Enter to finish and move down a row.

## When the File Is Not From MyEducation BC

**Download Template** gives a spreadsheet with every column FullVision keeps. Replace its sample students with the class. For other files, **Check How Your File Was Read** may open first: above each column is what it was read as, and it can be changed there.

A Gender column suggests pronouns, under **Pronouns From Gender**. Gender is not kept, and pronouns already entered stay as they are.
