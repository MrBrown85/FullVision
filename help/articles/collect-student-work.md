---
title: Collect Student Work
kind: job
section: Student Page and Student Voice
order: 3
summary: An assessment can take work from students on the Student Page, as photos, files, writing, recordings or links. The work then appears for the teacher in the Inbox and on the assessment.
checked: 2026-12-29
pages:
  - /assignments
  - /assignments/new
keywords:
  - submit
  - hand in
  - turn in
  - upload
  - submissions
  - due date
  - late work
labels:
  - Assignments
  - New Assessment
  - Assignment Title
  - Category
  - Labs & Investigations
  - Complete/Incomplete
  - Scoring
  - Do Students Send You Their Work?
  - Yes
  - What Can They Send?
  - Photos
  - Files
  - Text Editor
  - Recording
  - Link
  - Can Students Send It Late?
  - Assignment Close Date (Optional)
  - Create Assessment
  - Search…
  - View as Student
  - Edit Assessment
  - Save Changes
  - Light Refraction Lab
  - Work Wall
  - To Grade
  - Send Work
next:
  - work-through-the-inbox
  - comment-on-student-writing
walk:
  - do:
      - click role=link[name="Assignments"]
      - click role=link[name="New Assessment"]
    alt: The Assignments page, with + New Assessment ringed at the top right.
  - do:
      - fill role=textbox[name="Assignment Title"] | Density Lab
      - select role=combobox[name="Category"] | Labs & Investigations
      - scroll role=combobox[name="Category"]
      - click role=group[name="Scoring"] >> role=button[name="Complete/Incomplete"]
    alt: The New Assessment form with the title Density Lab and a category filled in, and Complete/Incomplete ringed beside Scoring.
    crop: role=region[name="New Assessment"]
  - do:
      - scroll role=group[name="Do Students Send You Their Work?"]
      - click role=group[name="Do Students Send You Their Work?"] >> role=button[name="Yes"]
    alt: Student Work at the foot of the form, with Yes ringed.
    crop: role=region[name="Student Work"]
  - do:
      - scroll role=group[name="What Can They Send?"]
      - click role=checkbox[name="Recording"]
    alt: Photos, Files and Text Editor ticked under What Can They Send, with the Recording box ringed.
    crop: role=region[name="Student Work"]
  - do:
      - click role=button[name="Create Assessment"]
      - wait 1000
    alt: The foot of the form, with Create Assessment ringed.
    crop: role=region[name="Student Work"]
  - do:
      - fill main >> [placeholder="Search…"] | Density Lab
      - click main >> article >> button[aria-expanded]:not([data-more])
      - click main >> article >> button[data-more]
      - hover role=menuitem[name="View as Student"]
      - click role=menuitem[name="View as Student"]
      - wait 1000
    alt: The menu for Density Lab, with View as Student ringed.
    crop: main
    done:
      see: role=dialog >> role=article[name="Density Lab"] >> role=button[name="Hand In Work"]
      alt: Density Lab on Cece Adeyemi's Student Page, with a Hand In Work button under it.
  - do:
      - press Escape
      - wait 800
      - fill main >> [placeholder="Search…"] | Light Refraction Lab
      - click main >> role=button[name="Light Refraction Lab"]
      - scroll main >> role=button[name="Light Refraction Lab"]
      - click role=button[name=/^More for Light Refraction Lab/]
    alt: Light Refraction Lab open, with the ⋯ button at its top right ringed.
    crop: main
  - do:
      - hover role=menuitem[name="Work Wall"]
      - click role=menuitem[name="Work Wall"]
      - wait 1000
    alt: The menu for Light Refraction Lab, with Work Wall ringed.
    crop: main
  - do:
      - hover role=dialog[name="Work Wall"] >> role=heading[name="Work Wall"]
      - wait 600
      - click role=dialog[name="Work Wall"] >> role=button[name=/^To Grade \d/]
      - wait 1000
    alt: The Work Wall, with a card for each student and To Grade 4 ringed above them.
done:
  see: role=dialog[name="Work Wall"] >> role=button[name=/^To Grade \d/][pressed=true]
  alt: The Work Wall for Light Refraction Lab, showing only the work waiting to be graded.
---

1. Choose **Assignments**, then **New Assessment**.
2. Type an **Assignment Title**, here Density Lab, and choose a **Category**, here **Labs & Investigations**. Beside **Scoring**, choose how it is scored, here **Complete/Incomplete**.
3. At the foot of the form, under **Do Students Send You Their Work?**, choose **Yes**.
4. Under **What Can They Send?**, tick each kind of work to take, here **Recording**. **Photos**, **Files** and **Text Editor** start ticked.
5. Choose **Create Assessment**.
6. To check it, type its title in **Search…** at the top of the page, then select it. In its ⋯ menu, choose **View as Student**. The Student Page has a Hand In Work button.

The question in step 3 shows only if **Send Work** is on for the class: see [Turn On the Student Page and Print Cards](turn-on-the-student-page-and-print-cards).

For more about the form, see [Create Your First Assessment](create-your-first-assessment).

## See the Work

Handed-in work appears in the Inbox on the Dashboard: see [Work Through the Inbox](work-through-the-inbox). To see one assessment's work from the whole class at once:

1. If the preview is open, close it. In the same **Search…** box, type the title, here **Light Refraction Lab**. Select it, then open its ⋯ menu.
2. Choose **Work Wall**. It shows the first page from each student, or Not In for a student with none.
3. To show only what is waiting, choose **To Grade**.

On group work, No work sent marks a member whose group handed in through someone else.

## Set Late Work and a Close Date

After **Yes** is chosen, **Can Students Send It Late?** starts as Yes. **Assignment Close Date (Optional)** sets the last day for late work.

## Take Work on an Assessment Already Made

Select the assessment, open its ⋯ menu and choose **Edit Assessment**. Under **Do Students Send You Their Work?**, choose **Yes**, then **Save Changes**.
