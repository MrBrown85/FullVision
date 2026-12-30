---
title: Create a Class
section: Getting Started
order: 1
summary: A class is built from one or more BC curriculum courses. FullVision adds each course's curricular competencies to the class.
checked: 2026-12-29
pages:
  - /dashboard
  - /class-settings
demo: /dashboard
labels:
  - Class Settings
  - + New Class
  - Grade 8
  - Humanities 8
  - English Language Arts 8
  - Social Studies 8
  - Your Class
  - Next
  - Block
  - B
  - Class Name
  - This Class Runs
  - Grades Show As
  - Create Class
  - Students
  - Already Set for You
  - Change
  - Competencies
  - Calculation
  - Reporting Terms
  - Find a course
  - Details
  - Late Work Policy
next:
  - add-your-students
  - set-up-grading
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=button[name="+ New Class"]
    alt: Class Settings, with + New Class ringed above the list of classes.
    crop: main
  - do:
      - click role=button[name="Grade 8"]
      - click role=checkbox[name=/^Humanities 8/]
    alt: Grade 8 chosen and its courses listed, with Humanities 8 ringed.
    crop: main
  - do:
      - click role=button[name="Next"]
    alt: English Language Arts 8 and Social Studies 8 listed under Your Class, with Next ringed.
    crop: main
  - do:
      - click role=button[name="B"]
    alt: The Name Your Class form with the name Humanities 8 filled in, and Block B ringed.
    crop: main
  - do:
      - scroll role=region[name="Already Set for You"]
      - click role=button[name="Create Class"]
    alt: The foot of the form, with Grades Show As, Already Set for You and its three lines, and Create Class ringed.
    crop: main
done:
  see: role=button[name=/^Humanities 8 Block B/]
  alt: Humanities 8, Block B, open on its Students tab, with the new class in the list at the left.
video: create-a-class.mp4
length: 1:05
# Narration and steps for the video: scripts/help-video/build.mjs
scenes:
  - say: 'Every class in FullVision is built from the BC curriculum. On the Dashboard, open Class Settings, then choose New Class.'
    steps:
      - click role=link[name="Class Settings"]
      - click role=button[name="+ New Class"] @New
  - say: 'Pick the grade, Grade 8 here, then tick each course the class covers. Humanities 8 ticks English Language Arts 8 and Social Studies 8 together.'
    steps:
      - click role=button[name="Grade 8"]
      - click role=checkbox[name=/^Humanities 8/]
  - say: 'Your Class, on the right, shows the class as it is made. When it looks right, choose Next.'
    steps:
      - point role=region[name="Your Class"] @right
      - click role=button[name="Next"]
  - say: 'The class name comes from the courses, and can be changed. Then pick the block, and when the class runs.'
    steps:
      - point role=textbox[name="Class Name"] @comes
      - click role=button[name="B"] @block
      - point role=group[name="This Class Runs"] @runs
  - say: 'Grades Show As sets whether grades appear as proficiency levels, letters, or both.'
    steps:
      - point role=region[name="Grades Show As"] @sets
  - say: 'Already Set for You lists the competencies, how scores are combined, and the reporting terms, which start empty. Choose Change beside any of them to adjust it.'
    steps:
      - scroll role=region[name="Already Set for You"] @Set
      - point role=region[name="Already Set for You"] @competencies
      - point role=button[name="Change: Reporting Terms"] @Change
  - say: 'Choose Create Class. The new class opens on its Students tab, ready for your class list.'
    steps:
      - click role=button[name="Create Class"]
      - point role=tab[name="Students"]
---

1. On the Dashboard, choose **Class Settings**.
2. Choose **+ New Class**.
3. Choose the grade, here **Grade 8**, to see its courses. Then tick each course the class covers, here **Humanities 8**.
4. Check the courses under **Your Class**, then choose **Next**.
5. Choose the **Block**, here **B**. **Class Name** and **This Class Runs** can be changed here too.
6. Check **Grades Show As** and **Already Set for You**, then choose **Create Class**.

The new class opens on its **Students** tab, ready for a class list.

## Courses

Humanities 8 is **English Language Arts 8** and **Social Studies 8** together. Ticking two or more courses makes one combined class. Each of the two counts for half of the overall. Grades 10 to 12 have a **Find a course** box.

## What Is Already Set

**Already Set for You** lists what the class starts with. **Change** beside a line opens it:

- **Competencies:** all of them, from the BC curriculum. Those that won't be assessed can be unticked.
- **Calculation:** how scores are combined.
- **Reporting Terms:** none yet. See [Reporting Terms](reporting-terms).

All of these can be changed later in Class Settings. A **Late Work Policy** goes on the **Details** tab there.
