---
title: Change a Class's Details
kind: job
section: Class Settings
order: 3
summary: A class's name, block, description and late work policy are on the Details tab in Class Settings. A class can also be archived, and an archived class deleted.
checked: 2026-12-29
pages:
  - /class-settings
demo: /dashboard
keywords:
  - rename a class
  - block
  - archive
  - delete a class
labels:
  - Class Settings
  - Science 8
  - Open Gradebook
  - Details
  - Description
  - Block
  - B
  - Class Name
  - Late Work Policy
  - Score Distribution
  - Archive Class
  - Archived
  - Delete Class
  - Cancel
  - Unarchive Class
  - Duplicate Class
  - Download Class Backup
next:
  - withdraw-a-student
  - copy-a-class-setup
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=button[name=/^Science 8/]
      - click role=tab[name="Details"]
    alt: Class Settings for Science 8, with the Details tab ringed.
    crop: main
  - do:
      - fill role=textbox[name="Description"] | Grade 8 science, semester one.
      - press Tab
    alt: The Class Details form with a description typed in, and the Description box ringed.
    crop: role=region[name="Class Details"]
  - do:
      - click role=heading[name="Science 8"]
      - click role=group[name="Block"] >> role=button[name="B"]
    alt: The Class Details form, with B ringed among the blocks.
    crop: main
    done:
      see: role=button[name=/^Science 8 Block B/]
      alt: Science 8 shown as Block B in the list of classes.
  - do:
      - click role=region[name="Science 8"] >> button[aria-haspopup]
      - click role=menuitem[name="Archive Class"]
    alt: The ⋯ menu beside Open Gradebook open, with Archive Class ringed.
    done:
      see: role=heading[name="Archived"]
      alt: Science 8 listed under Archived, with the word Archived beside its counts.
  - do:
      - click role=region[name="Science 8"] >> button[aria-haspopup]
      - click role=menuitem[name="Delete Class"]
    alt: The ⋯ menu of the archived class, with Delete Class ringed.
  - do:
      - click role=alertdialog >> role=button[name="Cancel"]
    alt: The message asking to delete Science 8, with Cancel ringed.
  - do:
      - click role=region[name="Science 8"] >> button[aria-haspopup]
      - click role=menuitem[name="Unarchive Class"]
    alt: The ⋯ menu of the archived class, with Unarchive Class ringed.
video: change-a-class-details.mp4
length: 0:57
scenes:
  - say: "A class's name, block and description can be changed at any time. Open Class Settings, select the class, here Science 8, then open the Details tab."
    steps:
      - click role=link[name="Class Settings"]
      - click role=button[name=/^Science 8/]
      - click role=tab[name="Details"] @Details
  - say: 'To rename the class, type in Class Name. For a line about the course, type in Description.'
    steps:
      - point role=textbox[name="Class Name"] @rename
      - fill role=textbox[name="Description"] | Grade 8 science, semester one.
      - press Tab
  - say: 'Late Work Policy is the place for your rules on late work. Printed reports show it if they have a Score Distribution block.'
    steps:
      - point role=textbox[name="Late Work Policy"] @Policy
  - say: 'Under Block, choose the letter. Here it is B. The list of classes shows the new block at once.'
    steps:
      - click role=group[name="Block"] >> role=button[name="B"] @B
      - point role=button[name=/^Science 8 Block B/] @list
  - say: 'There is no Save button. Each change is saved as it is made.'
  - say: 'When the course is over, the class can be archived. Archive Class is in the menu beside Open Gradebook. An archived class keeps its students and scores.'
    steps:
      - point role=region[name="Science 8"] >> button[aria-haspopup] @menu
---

## Change the Details

1. On the Dashboard, choose **Class Settings**.
2. Select the class, here **Science 8**, then the **Details** tab.
3. Type in **Description**, or in **Class Name** or **Late Work Policy**.
4. Choose the **Block**, here **B**. There is no Save button.

The **Late Work Policy** is shown on printed reports that have a **Score Distribution** block.

## Archive a Class

1. Open the ⋯ menu beside **Open Gradebook** on **Science 8**, then choose **Archive Class**. It is archived at once, with no message first.

The class moves under **Archived** at the foot of the list of classes. It stays open until another class is chosen.

## Delete a Class

**Delete Class** is offered only for an archived class.

1. On **Science 8**, open the ⋯ menu, then choose **Delete Class**.
2. Read the message, then choose **Cancel** to keep the class.

Choosing **Delete Class** there deletes the class with all its students, assessments, scores and photos of student work. It disappears at once and is erased for good after 30 days. Deleted photos cannot come back.

## Unarchive a Class

1. On **Science 8**, open the ⋯ menu, then choose **Unarchive Class**.

**Duplicate Class** and **Download Class Backup** are in the same ⋯ menu: see [Copy a Class's Setup](copy-a-class-setup) and [Back Up a Class](back-up-a-class). To remove one student from a class, see [Withdraw a Student](withdraw-a-student).
