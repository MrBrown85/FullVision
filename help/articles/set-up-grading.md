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
video: set-up-grading.mp4
# Narration and steps for the video: scripts/help-video/build.mjs
scenes:
  - say: 'Grading settings decide how scores become a grade. On the Dashboard, open Class Settings, then choose the Grading tab.'
    steps:
      - click role=button[name="Class Settings"]
      - click role=tab[name="Grading"] @tab
  - say: 'Under Grading System, choose what students and families see as the grade. Proficiency shows a level from Emerging to Extending.'
    steps:
      - point .cm-section:has(h2:text-is("Grading System")) @System
      - point role=radio[name=/^Proficiency/] @Extending
  - say: 'Letter shows a letter grade and percent. Both shows proficiency day to day, and the letter grade and percent on reports.'
    steps:
      - point role=radio[name=/^Letter/] @percent
      - point role=radio[name=/^Both/] @reports
  - say: "Check With a Student shows one student's grade with the settings as they stand. Choose Sam Blackwood. The Overall Grade shows 2.6."
    steps:
      - select role=combobox[name="Student"] | Sam Blackwood @Blackwood
      - point .cm-check-overall @2.6
  - say: 'Under Competency Proficiency, choose a Calculation Method. Each one shows its result for the same example scores.'
    steps:
      - point .cm-method-head @scores
  - say: "Choose Decaying Average. If the change moves any student's grade, FullVision asks first. Choose Change Method to confirm it."
    steps:
      - click role=radio[name=/^Decaying Average/]
      - click role=button[name="Change Method"]
  - say: 'Check With a Student updates right away. Sam Blackwood now shows 2.7.'
    steps:
      - point .cm-check-overall @2.7
  - say: "To use another class's settings instead, choose Copy Grading Setup at the top of the tab."
    steps:
      - point role=button[name="Copy Grading Setup…"] @Setup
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

To use the settings of another class, choose **Copy Grading Setup…** at the top of the tab. To copy only the markers, choose **Use in Other Classes…** beside **Edit**.
