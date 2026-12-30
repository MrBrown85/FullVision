---
title: Create Your First Assessment
section: Getting Started
order: 5
summary: An assessment is one piece of student work, scored against the competencies it shows. Its scores appear in the Gradebook and on reports.
checked: 2026-12-29
pages:
  - /assignments
  - /assignments/new
labels:
  - Assignments
  - New Assessment
  - Assignment Title
  - Category
  - Labs & Investigations
  - Scoring
  - Rubric
  - Points
  - Complete/Incomplete
  - Competencies
  - Choose Competencies
  - Variable Control
  - Data Recording
  - Done
  - Create Assessment
  - Students
  - Choose Students
  - Search…
  - Date Assigned
  - Due Date (Optional)
  - Save as Draft
  - Draft
  - Assign
  - Handouts and Links
  - + Add a File
  - + Add a Link
next:
  - grade-an-assessment
  - build-and-grade-with-a-rubric
walk:
  - do:
      - click role=link[name="Assignments"]
      - click role=link[name="New Assessment"]
    alt: The Assignments page, with + New Assessment ringed at the top right.
  - do:
      - fill role=textbox[name="Assignment Title"] | Density Lab
      - select role=combobox[name="Category"] | Labs & Investigations
    alt: The New Assessment form with the title Density Lab typed in, and Category ringed.
    crop: role=region[name="New Assessment"]
  - do:
      - scroll role=group[name="Scoring"]
      - click role=group[name="Scoring"] >> role=button[name="Competencies"]
    alt: Rubric, Points, Complete/Incomplete and Competencies beside Scoring, with Competencies ringed.
    crop: role=region[name="New Assessment"]
  - do:
      - scroll role=button[name=/Choose Competencies/]
      - click role=button[name=/Choose Competencies/]
    alt: The Competencies card, below Scoring, with + Choose Competencies ringed.
    crop: role=region[name="New Assessment"]
  - do:
      - scroll role=checkbox[name=/^PC2 Variable Control/]
      - click role=checkbox[name=/^PC2 Variable Control/]
      - click role=checkbox[name=/^PC3 Data Recording/]
      - click role=button[name="Done"]
    alt: The list of competencies with Variable Control and Data Recording ticked, and Done ringed.
  - do:
      - click role=button[name="Create Assessment"]
    alt: The foot of the form, saying what the assessment counts toward, with Create Assessment ringed.
    crop: role=region[name="New Assessment"]
  - do:
      - fill main >> [placeholder="Search…"] | Density
    alt: The Assignments page, with the Search box ringed.
    crop: main
    done:
      see: role=article[name="Density Lab"]
      alt: Density Lab on the Assignments page, found by its name.
      crop: main
  - do:
      - click role=link[name="New Assessment"]
      - click role=group[name="Students"] >> role=button[name=/^All \d+ Students/]
    alt: The New Assessment form, with the All 27 Students button ringed under Students.
    crop: role=region[name="New Assessment"]
  - do:
      - click role=region[name="Choose Students"] >> role=button[name="Cece Adeyemi"]
      - click role=region[name="Choose Students"] >> role=button[name="Done"]
    alt: The list of students with Cece Adeyemi left out, and Done ringed.
    crop: role=region[name="New Assessment"]
    done:
      see: 'role=group[name="Students"] >> role=button[name="26 Students"][expanded=false]'
      alt: The form with 26 Students under Students, and the names of those who have the assessment.
      crop: role=region[name="New Assessment"]
video: create-your-first-assessment.mp4
length: 1:03
scenes:
  - say: 'An assessment is one piece of student work. Choose Assignments, then New Assessment.'
    steps:
      - click role=link[name="Assignments"]
      - click role=link[name="New Assessment"]
  - say: 'Type an Assignment Title, then choose a Category.'
    steps:
      - fill role=textbox[name="Assignment Title"] | Density Lab @Title
      - select role=combobox[name="Category"] | Labs & Investigations
  - say: 'With the Student Page on, students see the work on its Date Assigned. That starts as today, and the Due Date a week later.'
    steps:
      - point role=textbox[name="Date Assigned"] @Assigned
      - point role=textbox[name="Due Date (Optional)"] @Due
  - say: 'Beside Scoring, choose how the work is scored: Rubric, Points, Complete/Incomplete or Competencies. Here, each competency gets its own level.'
    steps:
      - scroll role=group[name="Scoring"] @Beside
      - point role=group[name="Scoring"] @scored
      - click role=group[name="Scoring"] >> role=button[name="Competencies"] @Competencies
  - say: 'Open Choose Competencies and tick what the work shows, here Variable Control and Data Recording. Then choose Done.'
    steps:
      - scroll role=button[name=/Choose Competencies/] @Open
      - click role=button[name=/Choose Competencies/]
      - scroll role=checkbox[name=/^PC2 Variable Control/] @tick
      - click role=checkbox[name=/^PC2 Variable Control/] @Control
      - click role=checkbox[name=/^PC3 Data Recording/] @Recording
      - click role=button[name="Done"]
  - say: 'The line at the foot of the form says what the assessment counts toward. Choose Create Assessment.'
    steps:
      - point text="Counts toward" @line
      - click role=button[name="Create Assessment"]
  - say: 'It is added at the end of the list, ready to score. To find it, type its name in Search.'
    steps:
      - fill main >> [placeholder="Search…"] | Density @Search
      - point role=article[name="Density Lab"]
---

1. Choose **Assignments**, then **New Assessment**.
2. Type an **Assignment Title**, here Density Lab. Then choose a **Category**, here **Labs & Investigations**.
3. Beside **Scoring**, choose how the work is scored, here **Competencies**. The others are **Rubric**, **Points** and **Complete/Incomplete**.
4. Under **Competencies**, below Scoring, open **Choose Competencies**.
5. Scroll to what the work shows and tick it, here **Variable Control** and **Data Recording**, then choose **Done**.
6. Choose **Create Assessment**. The list opens at the top, and the new assessment is at the very end of it.
7. To find it, type its name in **Search…**. It is ready to score.

The line at the foot of the form says what the assessment counts toward. If the class has categories, one must be chosen. Without a competency it counts toward no proficiency.

If the Student Page is on, students see the assessment on its **Date Assigned**, which starts as today. **Due Date (Optional)** starts a week later.

For a rubric, see [Build and Grade With a Rubric](build-and-grade-with-a-rubric).

## Leave Out Some Students

1. On the **New Assessment** form, under **Students**, open the button that gives the number of students.
2. In **Choose Students**, select each name to leave out, here Cece Adeyemi. Then choose **Done**.

## Keep It From Students for Now

**Save as Draft**, in place of Create Assessment, saves it for the teacher only. It is marked **Draft** in the list, and **Assign** gives it to students. Assign shows when the pointer is on its row.

## Give Students a Handout

Under **Handouts and Links**, **+ Add a File** takes a PDF of up to 20 pages, and **+ Add a Link** takes a web address. Students see them on their page.
