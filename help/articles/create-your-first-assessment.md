---
title: Create Your First Assessment
section: Getting Started
order: 5
summary: An assessment is one piece of student work, scored against the competencies it shows. Its scores appear in the gradebook and on reports.
checked: 2026-12-02
pages:
  - /assignments
demo: /assignments
labels:
  - Assignments
  - + New Assessment
  - + New
  - Assignment Title
  - Category
  - Date Assigned
  - Due Date (optional)
  - Competencies
  - + Choose Competencies
  - Done
  - Scoring
  - Rubric
  - Points
  - Complete/Incomplete
  - Use This Rubric
  - Students
  - Choose Students
  - Create Assessment
  - Handouts and Links
  - + Add a File
video: create-your-first-assessment.mp4
length: 1:21
# Narration and steps for the video: scripts/help-video/build.mjs
scenes:
  - say: 'An assessment is one piece of student work, scored against the competencies it shows. On Assignments, choose New Assessment.'
    steps:
      - point role=link[name="Assignments"]
      - click role=button[name="+ New Assessment"] @New
  - say: 'Type an Assignment Title, then choose a Category. Without a category, the assessment does not count toward the grade.'
    steps:
      - fill role=textbox[name="Assignment Title"] | Density Lab
      - select main >> select:has(option:text("Choose a Category")) | Labs & Investigations @Category
  - say: 'Date Assigned starts as today, and Due Date a week later. Change either one if you need to.'
    steps:
      - point .af-field:has(#af-date-assigned) @today
      - point .af-field:has(#af-due) @later
  - say: 'Under Competencies, open Choose Competencies and tick each competency the work shows. Then choose Done.'
    steps:
      - click role=button[name="+ Choose Competencies"] @open
      - click role=checkbox[name=/^PC2 Variable Control/] @tick
      - click role=checkbox[name=/^PC3 Data Recording/] @shows
      - click role=button[name="Done"]
  - say: 'Under Scoring, choose how the work is marked: Rubric, Points, Complete/Incomplete, or Competencies.'
    steps:
      - scroll role=radiogroup[name="Scoring"]
      - point role=radiogroup[name="Scoring"] @marked
  - say: 'With Rubric, a rubric is drafted from the competencies you chose. Choose Use This Rubric to keep it as a named rubric you can use again.'
    steps:
      - point .af-tag-rubric-card @drafted
      - click role=button[name="Use This Rubric"]
  - say: 'Under Students, every student in the class is included. To choose only some, open the list, untick anyone who is not doing this work, then choose Done.'
    steps:
      - scroll role=button[name="All 27 Students"]
      - click role=button[name="All 27 Students"] @open
      - click role=button[name="Done"]
  - say: 'Choose Create Assessment. The form closes, and the assessment is saved in Assignments.'
    steps:
      - click role=button[name="Create Assessment"]
  - say: 'To find it, type its name in Search. It is ready to score.'
    steps:
      - fill role=textbox[name="Search assessments"] | Density @Search
      - point text="Density Lab" @score
next:
  - set-up-grading
shots:
  - file: create-your-first-assessment.jpg
    route: /assignments
    steps:
      - click role=button[name="+ New Assessment"]
      - fill main >> input[placeholder^="e.g. Persuasive"] | Density Lab
      - select main >> select:has(option:text("Choose a Category")) | Labs & Investigations
      - click role=button[name="+ Choose Competencies"]
      - click .af-comp-dialog >> text="Data Recording"
      - click role=button[name="Done"]
    clip: 264,120,1152,662
---

## Steps

1. Open **Assignments** and choose **+ New Assessment** (in a narrower window it reads **+ New**).
2. Enter an **Assignment Title**. If the class has categories, choose a **Category**; without one, the assessment does not count toward the grade. **Date Assigned** starts as today and **Due Date (optional)** a week later. Change either if needed.
3. Under **Competencies**, open **+ Choose Competencies**, tick the competencies the work shows, then choose **Done**.
4. Under **Scoring**, choose **Rubric**, **Points**, **Complete/Incomplete** or **Competencies**. With **Rubric**, a rubric is drafted from the chosen competencies. Choose **Use This Rubric** to save it as a named rubric. Without it, the assessment is scored by competency.

![The New Assessment form with a title, a category and one competency chosen](img/create-your-first-assessment.jpg 'A new assessment with one competency chosen and its rubric drafted.')

5. Under **Students**, every student in the class is included, and its button reads, for example, All 27 Students. To include only some, choose that button to open **Choose Students**, untick anyone who is not doing this work, then choose **Done**.
6. Choose **Create Assessment**. The form closes, and the assessment is saved in **Assignments**, ready to score. To find it, type its name in the search box.

To give students a handout, open **Handouts and Links** on the form and choose **+ Add a File**. A PDF you add is shown to students as pictures, and it is also kept as the PDF itself, so they can save it and print it.
