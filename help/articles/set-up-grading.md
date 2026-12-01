---
title: Set Up Grading
section: Getting Started
order: 4
summary: Grading settings decide how scores become a grade, shown as a proficiency level, a letter grade and percent, or both.
checked: 2026-11-27
pages:
  - /dashboard
demo: /dashboard
labels:
  - Class Settings
  - Missing Counts as 0
  - Undo
  - Grading
  - Grading System
  - Proficiency
  - Letter
  - Both
  - Competency Proficiency
  - Calculation Method
  - Change Method
  - Folders Count as One
  - Course Percentage
  - Categories
  - + Add Category
  - Copy Grading Setup…
  - Points and Proficiency
  - Edit
  - Cancel
  - Save
  - BC Letter Bands
  - Use in Other Classes…
  - Check With a Student
next:
  - create-your-first-assessment
shots:
  - file: set-up-grading.jpg
    route: /dashboard
    steps:
      - click role=button[name="Class Settings"]
      - click main >> text="Grading" >> nth=0
    height: 1100
    clip: 252,256,1176,764
---

## Steps

1. Open **Class Settings** from the Dashboard, select the class, then open the **Grading** tab.
2. Under **Grading System**, choose **Proficiency**, **Letter** or **Both**. Proficiency shows a level from Emerging to Extending. Letter shows a letter grade and percent. Both shows proficiency day to day and the letter grade and percent on reports.
3. Under **Competency Proficiency**, choose a **Calculation Method**. Each method shows its result for the same example scores. If the change moves any student's grade, choose **Change Method** to confirm it.
4. **Folders Count as One** is on for a one-course class and off for a combined class. When it is on, each folder is averaged first and counts as one competency in the overall proficiency. Turn it off to count every competency separately.
5. For a Letter or Both class, choose **Edit**, add **Categories** under **Course Percentage** with **+ Add Category**, set weights that total 100%, then choose **Save**.

![The Grading tab with Proficiency selected and the Calculation Method list](img/set-up-grading.jpg 'The Grading tab.')

**Check With a Student** shows one student's grade with the settings as they stand. It updates when a setting changes. While you edit **Points and Proficiency**, it shows the grade with your changes and what it was before.

**Points and Proficiency** sets what each score counts as in the course % and where each proficiency starts on a points score. It and **Course Percentage** stay locked so a stray drag changes nothing: one **Edit** opens both, to move a marker or a % tab, drag a weight, or change a category or Show the % As, then **Save**, or **Cancel** to leave everything as it was. A dashed mark stays where a marker was saved; click it to put the marker back. If the change moves any student's course %, FullVision asks first and lists what moved. **BC Letter Bands** puts every marker on the BC letter scale.

**Missing Counts as 0**, under Course Percentage, is on unless you turn it off. On, work you mark Missing counts as 0 in the course % until it is handed in. Off, the work still shows as Missing everywhere, on reports and on the student's page, but it leaves the % alone, as work you haven't marked yet does. Turn it off if you don't give zeros. If the change moves any student's course %, FullVision says how many first, and **Undo** puts it back.

To use the settings of another class, choose **Copy Grading Setup…** at the top of the tab. To copy only the markers, choose **Use in Other Classes…** beside **Edit**.
