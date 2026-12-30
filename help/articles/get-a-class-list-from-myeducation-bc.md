---
title: Get a Class List From MyEducation BC
kind: job
section: Getting Started
order: 3
summary: A class list is downloaded from MyEducation BC (MyEd) as a CSV file, one class at a time, then added to a class on its Students tab. A FullVision field set, made once in MyEd, puts the right columns in every file.
checked: 2026-12-29
pages:
  - /dashboard
  - /class-settings
demo: /dashboard
keywords:
  - MyEd
  - MyEdBC
  - MyEducation BC
  - Aspen
  - CSV
  - class list
  - roster
  - export
  - download
  - field set
  - Pupil #
labels:
  - Class Settings
  - Humanities 8
  - Students
  - Add Your Students
  - Choose File
  - Add
  - Pronouns From Gender
  - Import Roster
  - What This File Will Change
  - Save Changes
next:
  - add-your-students
  - set-up-grading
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
      - upload input[type=file] | roster-template.csv
    ring: role=button[name="Choose File"]
    alt: The Add Your Students panel, with Choose File ringed.
    crop: role=region[name="Humanities 8"]
  - do:
      - click role=button[name=/^Add \d+ Students/]
    alt: The students read from the file, ticked, with the button that adds them ringed.
    crop: role=region[name="Humanities 8"]
done:
  see: role=heading[name=/Students Added to Humanities 8/]
  alt: A message giving the number of students added to Humanities 8, with the students in the table under it.
  crop: role=region[name="Humanities 8"]
---

Labels in _italics_ are MyEd's. Labels in bold are FullVision's. Only the columns on the MyEd screen go into the file, so a field set is made once, then used for every class. The last part, Add the File to a Class, follows [Create a Class](create-a-class).

## Make a FullVision Field Set in MyEd, Once

- Sign in to MyEd. Open the _Gradebook_ tab at the top of the page, click a class's name, then choose _Roster_ on the left.
- Select the field set icon above the list (the grid, beside _a-z_), then choose _Manage Field Sets_.
- Choose _New_, then type FullVision in _Name_.
- Leave _Student_ selected above _Available Fields_. Select each of these fields, then choose _Add >>_: _Legal last name_, _Legal first name_, _Usual Name_, _Pupil #_, _Date of birth (mm/dd/yyyy)_, _Gender_ and _Primary email_. The _A-Z_ button sorts the list, which makes them easier to find.
- Choose _Save_.
- Close the _Manage Field Sets_ window. Its list shows the new field set only when it is opened again.
- To make FullVision the field set every roster opens with, open _Manage Field Sets..._ again, select only _FullVision [User]_, choose _Up_ until it is first, then choose _Save_.

## Download Each Class List From MyEd

- Open _Gradebook_, click the class's name, then choose _Roster_.
- If the list does not show the FullVision columns, select the field set icon and choose _FullVision_.
- Select the printer icon above the list, then choose _CSV_. Choose CSV, not Excel.
- The file is saved to the computer's Downloads folder.

A list that holds students from other classes came from the _Student_ tab. Download it again from _Gradebook_, then _Roster_.

## Add the File to a Class

The class here is new and has no students: **Humanities 8**, made as in [Create a Class](create-a-class).

1. On the Dashboard, choose **Class Settings**.
2. Select the class, here **Humanities 8**, then the **Students** tab.
3. Under **Add Your Students**, choose **Choose File** and select the file from the Downloads folder.
4. Check the list, then choose **Add**. The button gives the number of students.

The pictures show a sample spreadsheet, roster-template.csv, so the columns left out differ from those of a MyEd list.

The file does not need to be opened in Excel first. MyEd's column names are read as they are. Primary email, Grade and Homeroom are left out: FullVision does not keep them.

With a MyEd list, Gender suggests pronouns, in a column headed **Pronouns From Gender**: M he/him, F she/her, X they/them. Gender is a legal record, not a student's pronouns, so each suggestion should be checked, and changed where wrong, before the students are added. A suggestion never replaces pronouns already in FullVision, and Gender itself is not kept.

In a class that already has students, choose **Import Roster**, then **Choose File**. Check **What This File Will Change**, then choose **Save Changes**. Students already there are matched by student number, then by name, so no one is added twice.

Designations that are missing from the file may be hidden from the teacher's roster by the district. The school office or learning support team can supply them, to be typed into the student table.
