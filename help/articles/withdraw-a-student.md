---
title: Withdraw a Student
kind: job
section: Class Settings
order: 4
summary: A student who leaves a class is withdrawn on the Students tab in Class Settings. Their scores are kept, and they can be re-enrolled.
checked: 2026-12-29
pages:
  - /class-settings
demo: /dashboard
keywords:
  - remove a student
  - student left
  - re-enrol
  - delete a student
  - unenrol
labels:
  - Class Settings
  - Science 8
  - Students
  - Withdraw
  - Delete Permanently…
  - Delete Permanently
  - Cancel
  - Download Records
  - Re-enrol
next:
  - change-a-class-details
  - add-your-students
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=button[name=/^Science 8/]
      - click role=tab[name="Students"]
    alt: Class Settings for Science 8, with the Students tab ringed.
    crop: main
  - do:
      - click role=button[name="More for Cece Adeyemi"]
    alt: The Students tab, with the ⋯ button for Cece Adeyemi ringed.
    crop: main
  - do:
      - click role=menuitem[name="Withdraw"]
    alt: The menu for Cece Adeyemi, with Withdraw ringed.
    crop: main
  - do:
      - click role=alertdialog >> role=button[name="Withdraw"]
      - wait 12000
      - scroll xpath=//button[text()="Re-enrol"]
    alt: The message asking to withdraw Cece Adeyemi, with Withdraw ringed.
    done:
      see: role=region[name="Withdrawn (1)"]
      alt: Cece Adeyemi under Withdrawn, below the list of students.
      crop: role=region[name="Withdrawn (1)"]
  - do:
      - scroll role=button[name="Delete Permanently…"]
      - click role=button[name="Delete Permanently…"]
    alt: The Withdrawn list, with Delete Permanently ringed beside Cece Adeyemi.
    crop: role=region[name="Withdrawn (1)"]
  - do:
      - click role=dialog >> role=button[name="Cancel"]
    alt: The message about deleting Cece Adeyemi permanently, with Cancel ringed.
  - do:
      - scroll role=button[name="Re-enrol"]
      - click role=button[name="Re-enrol"]
    alt: The Withdrawn list, with Re-enrol ringed beside Cece Adeyemi.
    crop: role=region[name="Withdrawn (1)"]
video: withdraw-a-student.mp4
length: 0:55
scenes:
  - say: 'A student who leaves a class is withdrawn, and their scores are kept. Open Class Settings, select Science 8, then open the Students tab.'
    steps:
      - click role=link[name="Class Settings"]
      - click role=button[name=/^Science 8/]
      - click role=tab[name="Students"] @tab
  - say: 'Find the student in the list. Open the menu at the end of the row, and choose Withdraw.'
    steps:
      - point role=textbox[name="First name, Cece Adeyemi"] @student
      - click role=button[name="More for Cece Adeyemi"] @menu
      - click role=menuitem[name="Withdraw"]
  - say: 'A message says what will happen. The student leaves the roster, the Gradebook and reports. To go ahead, choose Withdraw.'
    steps:
      - point role=alertdialog @message
      - click role=alertdialog >> role=button[name="Withdraw"]
  - say: 'Below the class list is a second list, Withdrawn. The student is now there.'
    steps:
      - scroll role=region[name="Withdrawn (1)"] @Below
      - point role=region[name="Withdrawn (1)"] @second
  - say: 'If they come back, choose Re-enrol. Their scores, observations and reports come back with them.'
    steps:
      - point role=button[name="Re-enrol"] @come
  - say: 'Delete Permanently erases their work in this class, and cannot be undone. To keep a copy first, choose Download Records.'
    steps:
      - point role=button[name="Delete Permanently…"] @Permanently
      - point role=button[name="Download Records"] @copy
---

1. On the Dashboard, choose **Class Settings**.
2. Select the class, here **Science 8**, then the **Students** tab.
3. Open the ⋯ menu beside the student, here Cece Adeyemi.
4. Choose **Withdraw**.
5. Read the message, then choose **Withdraw**.

The student leaves the roster, the Gradebook and reports. Their scores, observations and reports are kept.

## Delete a Withdrawn Student

1. Under Withdrawn, choose **Delete Permanently…** beside the name.
2. Read the message, then choose **Cancel** to keep the student.

**Delete Permanently** deletes the student's scores, observations, goals, reflections, reports and photos of their work in this class. It cannot be undone. To keep a copy, choose **Download Records** first: a CSV file of their scores and observations, without the photos.

## Re-enrol a Student

1. Under Withdrawn, choose **Re-enrol** beside the name. The student returns to the class.

To archive or delete a whole class, see [Change a Class's Details](change-a-class-details).
