---
title: Build and Grade With a Rubric
section: Assignments
order: 2
summary: A rubric describes each level of the work, one row per criterion. A criterion linked to a competency scores that competency.
checked: 2026-12-02
pages:
  - /assignments
demo: /assignments
labels:
  - + New Assessment
  - + New
  - Scoring
  - Rubric
  - Blank Rubric
  - Name This Rubric
  - Standard
  - Advanced
  - Single-Point
  - + From Competency
  - + Add Criterion
  - + Competency
  - Save Rubric
  - Create Assessment
  - More
  - Rubrics
  - Rubric Bank
  - + New Rubric
  - Assignment Title
  - Category
  - Standard Rubric
  - Advanced Rubric
  - Single-Point Rubric
  - Use in New Assessment
  - Choose a Rubric
  - Set Everyone To
  - Comment
  - Same As
  - Line for One Student
  - Work On
  - Went Beyond
  - + Comments
  - + Overall Comments
  - Add to Bank
  - Last Time
next:
  - grade-an-assessment
  - read-the-gradebook
shots:
  - file: build-and-grade-with-a-rubric.jpg
    route: /assignments
    steps:
      - click role=button[name="+ New Assessment"]
      - fill main >> input[placeholder^="e.g. Persuasive"] | Density Lab
      - select main >> select:has(option:text("Choose a Category")) | Labs & Investigations
      - click role=button[name="+ Choose Competencies"]
      - click .af-comp-dialog >> text="Data Recording"
      - click role=button[name="Done"]
      - fill input[placeholder="Name This Rubric"] | Density Lab Rubric
      - click role=button[name="+ From Competency"]
      - click .af-ge-card >> text="Data Recording"
      - wait 500
      - click role=button[name="+ From Competency"]
      - click .af-ge-card >> text="Unit Conversions"
      - wait 500
      - scroll .af-ge-card
    clip: 252,170,1176,500
---

## Build a Rubric in the New Assessment Form

1. On the Assignments page, choose **+ New Assessment** (in a narrower window it reads **+ New**). Enter an **Assignment Title** and choose a **Category**; the assessment cannot be created without one. **Rubric** is selected under **Scoring**, with the **Blank Rubric** editor open.
2. Enter a name in **Name This Rubric**.
3. Choose a style: **Standard** (one descriptor per level), **Advanced** (checkboxes inside each level) or **Single-Point** (the Proficient standard only).
4. Choose **+ From Competency** and select a competency. The competency's wording fills a criterion's four levels. Repeat for each criterion.
5. To write a criterion, choose **+ Add Criterion**, enter its name and type each level's descriptor. **+ Competency** under the name links it to a competency.
6. Choose **Save Rubric**, then **Create Assessment**.

![The Blank Rubric editor with two criteria added from competencies](img/build-and-grade-with-a-rubric.jpg 'A Standard rubric with Data Recording and Unit Conversions added from competencies.')

## Build a Rubric in the Rubric Bank

1. On the Assignments page, open **More**, the three dots at the right of the toolbar, and choose **Rubrics**. The **Rubric Bank** lists the class's rubrics.
2. Choose **+ New Rubric**, then **Standard Rubric**, **Advanced Rubric** or **Single-Point Rubric**.
3. Enter the name. For each criterion, add its competencies with **+ Competency** and type the level descriptors. Add rows with **+ Add Criterion** or **+ From Competency**.
4. Choose **Save Rubric**.

To use a saved rubric, select it in the Rubric Bank and choose **Use in New Assessment**, or choose **Choose a Rubric** in the New Assessment form.

## Score With the Rubric

1. Open the assessment on the Assignments page. Each student has a line for each criterion.
2. Select a level on each line. On an Advanced rubric, tick the boxes the work shows; the highest level whose boxes are all ticked is suggested, and any level can be chosen instead. On a Single-Point rubric, type notes under **Work On** and **Went Beyond**.
3. To add a note to one criterion, choose **Comment** under its name and type the note in the box that opens under the levels. It saves as you type. Press Tab or Enter to go on to the next criterion, then to the overall comment; Shift+Enter starts a new line, and Escape closes the box. The note prints under that criterion on the rubric handout. On pair and group work the note is the group's; under **Line for One Student**, choose a member's name to add a line for them alone, which prints only on their sheet and shows only on their page. A note already written on that criterion for another student or group shows under **Same As**; choose it to use it again. To grade some criteria once for the group and others for each member, see [Grade Group Work Two Ways](grade-group-work-two-ways).
4. To score the whole class, choose a level in the **Set Everyone To** row and confirm. Only criteria not yet scored are set.

## Keep Comments With a Rubric

A rubric can hold comments to reuse: feedback written once, given to many students. They belong to that rubric and are never printed or shown to students. A student sees only a comment the teacher gives them.

1. In the rubric editor, choose **+ Comments** under a criterion. Each level gets a box; type a comment under the level it fits and add as many as you like. To keep comments about the whole piece of work, choose **+ Overall Comments** at the foot of the editor.
2. Type `[Name]` where the student's name belongs. It is filled with the student's first name when the comment is given.
3. While assessing, open a criterion's **Comment**. A Bank row under the box offers the comments kept for that criterion at the level the student has. Choose one to put it in the box, and edit it there if needed. Above the box, **Last Time** shows the student's earlier comment on the same competency.
4. To keep a comment you have just written, choose **Add to Bank**. Only a comment kept this way joins the bank; nothing is added on its own. A small count beside a comment shows how many students have had it.
