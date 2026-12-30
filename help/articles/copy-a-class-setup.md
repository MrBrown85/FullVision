---
title: Copy a Class's Setup
kind: job
section: Class Settings
order: 5
summary: A new class can start as a copy of an existing one, with the same competencies, categories and grading settings, and no students or assessments.
checked: 2026-12-29
pages:
  - /class-settings
demo: /dashboard
keywords:
  - duplicate
  - copy class
  - same course
  - second block
labels:
  - Class Settings
  - Science 8
  - Open Gradebook
  - Duplicate Class
  - Block for the New Class
  - B
  - None
  - Duplicate
  - Late Work Policy
  - Description
  - Reporting Terms
  - Student Page
  - Grading
  - Copy Grading Setup…
  - Review Changes
  - Copy Setup
  - What to Copy
next:
  - reporting-terms
  - add-your-students
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=region[name="Science 8"] >> button[aria-haspopup]
    alt: Class Settings for Science 8, with the ⋯ button beside Open Gradebook ringed.
    crop: main
  - do:
      - click role=menuitem[name="Duplicate Class"]
    alt: The ⋯ menu open, with Duplicate Class ringed.
    crop: main
  - do:
      - click role=dialog >> role=button[name="B"]
      - click role=dialog >> role=button[name="Duplicate"]
    alt: The Duplicate form with Block B chosen, and Duplicate ringed.
    done:
      see: role=button[name=/^Science 8 Block B/]
      alt: The new class, Science 8 Block B, with 0 students and 0 assessments, listed under Science 8 Block A.
  - do:
      - click role=button[name=/^Science 8 Block A/]
      - click role=tab[name="Grading"]
      - click role=button[name="Copy Grading Setup…"]
    alt: The Grading tab of Science 8 Block A, with Copy Grading Setup ringed.
    crop: main
  - do:
      - click role=dialog >> role=switch[name=/Science 8$/]
    alt: The Copy Grading Setup form, with the switch beside Block B, Science 8 ringed.
  - do:
      - click role=dialog >> role=switch[name="Reporting Terms"]
    alt: The same form with the new class switched on, and the Reporting Terms switch ringed.
  - do:
      - click role=dialog >> role=button[name="Review Changes"]
      - click role=dialog >> role=button[name="Copy Setup"]
    alt: Check Before Copying, listing the two terms to be copied, with Copy Setup ringed.
done:
  see: text=/^Copied the grading setup to/
  alt: A message saying the grading setup was copied to Block B, Science 8.
video: copy-a-class-setup.mp4
length: 0:54
scenes:
  - say: 'A second block of the same course can start as a copy of the first. Open Class Settings, and select the class to copy, here Science 8.'
    steps:
      - click role=link[name="Class Settings"]
      - point role=button[name=/^Science 8/] @select
  - say: 'Open the menu beside Open Gradebook. It has three dots. Then choose Duplicate Class.'
    steps:
      - click role=region[name="Science 8"] >> button[aria-haspopup] @menu
      - click role=menuitem[name="Duplicate Class"]
  - say: 'Under Block for the New Class, choose its block, here B. Then choose Duplicate.'
    steps:
      - click role=dialog >> role=button[name="B"]
      - click role=dialog >> role=button[name="Duplicate"]
  - say: 'The new class opens. It has the same competencies, categories and grading settings as the first one. It has no students, assessments or rubrics.'
    steps:
      - point role=button[name=/^Science 8 Block B/] @new
  - say: 'Reporting Terms are not copied, so set them on that tab. The Student Page starts switched off.'
    steps:
      - point role=tab[name="Reporting Terms"] @Terms
      - point role=tab[name="Student Page"] @Page
  - say: "Then add the new block's students on the Students tab. The first class stays as it was."
    steps:
      - point role=tab[name="Students"] @add
      - point role=button[name=/^Science 8 Block A/] @first
---

1. On the Dashboard, choose **Class Settings**.
2. Select the class to copy, here **Science 8**. Open the ⋯ menu beside **Open Gradebook**.
3. Choose **Duplicate Class**.
4. Under **Block for the New Class**, choose the block, here **B**. Then choose **Duplicate**.

The new class has the competencies, categories and grading settings of the first one, with its **Late Work Policy** and **Description**. It has no students, assessments or rubrics.

**Reporting Terms**, and reflections written for the first class, are not copied. The **Student Page** is off in the new class.

With **None** chosen as the block, the new class is named Science 8 (Copy).

## Copy the Reporting Terms

1. Select the first class, **Science 8** Block A. On the **Grading** tab, choose **Copy Grading Setup…**.
2. Switch on the new class, listed as Block B · **Science 8**.
3. Under **What to Copy**, switch on **Reporting Terms**.
4. Choose **Review Changes**, check the list, then choose **Copy Setup**.

The same steps copy a setup into any class that already exists. **What to Copy** lists each part, and **Reporting Terms** starts switched off. Grades in that class then follow the new setup. Scores are not changed.
