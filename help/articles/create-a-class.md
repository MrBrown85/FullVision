---
title: Create a Class From the BC Curriculum
section: Getting Started
order: 1
summary: A class is built from one or more BC curriculum courses. FullVision adds each course's curricular competencies to the class.
checked: 2026-11-25
pages:
  - /dashboard
demo: /dashboard
labels:
  - Create a Class
  - Class Settings
  - New Class
  - Choose Courses
  - Grade
  - Your Class
  - Next
  - Name Your Class
  - Class Name
  - Block
  - This Class Runs
  - Grades Show As
  - Already Set for You
  - Change
  - Competencies
  - Calculation
  - Reporting Terms
  - Create Class
  - Students
video: create-a-class.mp4
length: 1:08
# Narration and steps for the video: scripts/help-video/build.mjs
scenes:
  - say: 'Every class in FullVision is built from the BC curriculum. On the Dashboard, open Class Settings, then choose New Class.'
    steps:
      - click role=button[name="Class Settings"]
      - click role=button[name=/New Class/]
  - say: 'Pick the grade, Grade 8 here, then tick each course the class covers. Humanities 8 ticks English Language Arts 8 and Social Studies 8 together.'
    steps:
      - click role=radio[name="Grade 8"]
      - click role=checkbox[name=/^Humanities 8/]
  - say: 'Your Class, on the right, shows the class as it is made. When it looks right, choose Next.'
    steps:
      - point .cw-rail @made
      - click role=button[name="Next"]
  - say: 'The class name comes from the courses. Change it if you need to, then pick the block and when the class runs.'
    steps:
      - point role=textbox[name="Class Name"] @courses
      - click role=radio[name="B"] @block
      - point role=radio[name="Full Year"] @runs
  - say: 'Grades Show As sets whether grades appear as proficiency levels, letters, or both.'
    steps:
      - point .cm-section:has(h2:text-is("Grades Show As")) @both
  - say: 'Already Set for You lists what the class starts with: its competencies, how scores are combined, and the reporting terms. Choose Change beside any of them to adjust it.'
    steps:
      - point .cm-section:has(h2:text-is("Already Set for You")) @terms
  - say: 'Choose Create Class. The new class opens on its Students tab, ready for your class list.'
    steps:
      - click role=button[name="Create Class"]
      - point role=tab[name="Students"]
next:
  - add-your-students
  - set-up-grading
shots:
  - file: create-a-class.jpg
    route: /dashboard
    steps:
      - click role=button[name="Class Settings"]
      - click role=button[name=/New Class/]
      - click role=radio[name="Grade 8"]
      - click role=checkbox[name=/^Humanities 8/]
    clip: 252,112,1176,700
---

## Steps

1. Choose **Create a Class**. If a class already exists, open **Class Settings** from the Dashboard and choose **New Class**.
2. **Choose Courses:** pick the **Grade**, then tick every course taught in this class. Ticking more than one makes a combined class; Humanities 8 ticks English Language Arts 8 and Social Studies 8 together. Grades 10 to 12 have a box to find a course by name. **Your Class**, beside the list, shows the class as it is made. Choose **Next**.

![Choose Courses with Grade 8 and Humanities 8 ticked, and Your Class beside the list](img/create-a-class.jpg 'Choose Courses with Humanities 8 ticked.')

3. **Name Your Class:** the **Class Name** comes from the courses. Change it if needed, and pick the **Block**, when **This Class Runs** and how **Grades Show As**.
4. **Already Set for You** lists what the class starts with. Choose **Change** beside **Competencies** to untick any you won't assess, or beside **Calculation** to change how scores are combined. How courses and folders count toward the overall is set on the Grading tab once the class is made. **Reporting Terms** start empty; choose **Change** beside them to take your school's dates, another class's, or your own. You can also set them later on the Reporting Terms tab in Class Settings. Without them, reports cover the whole year, with no terms.
5. Choose **Create Class**.

The new class opens on its **Students** tab. See [Add Your Students](add-your-students). A class's description and late work policy are on its Details tab in Class Settings.
