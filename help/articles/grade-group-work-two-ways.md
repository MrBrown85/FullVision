---
title: Grade Group Work Two Ways
kind: job
section: Assignments
order: 5
summary: On pair or group work, each criterion of a rubric is graded once for the group or once for each student. One assessment can use both ways.
checked: 2026-12-29
pages:
  - /assignments
  - /gradebook
demo: /assignments
keywords:
  - pair
  - group project
  - jigsaw
  - individual mark
  - Graded Individually
labels:
  - Assignments
  - Light Refraction Lab
  - Edit Assessment
  - Grade Individually
  - Data & Analysis
  - Save Changes
  - Grade Submissions
  - Scientific Inquiry
  - Communication
  - Proficient
  - Developing
  - Students in This Group
  - Previous
  - Aiden Singh
  - Olivia Tam
  - Emerging
  - Missing
  - Excused
  - Back to Group Grade
  - Grade Separately
  - Comment
  - Overall Comment
next:
  - build-and-grade-with-a-rubric
  - grade-an-assessment
walk:
  - do:
      - click role=link[name="Assignments"]
      - scroll role=button[name="Light Refraction Lab"]
      - click role=button[name="Light Refraction Lab"]
      - click role=button[name=/^More for Light Refraction Lab/]
      - hover role=menuitem[name="Edit Assessment"]
      - click role=menuitem[name="Edit Assessment"]
    alt: The menu of Light Refraction Lab open, with Edit Assessment ringed.
  - do:
      - scroll role=checkbox[name=/^Grade Individually. Data & Analysis/]
      - click role=checkbox[name=/^Grade Individually. Data & Analysis/]
    alt: The rubric in the assessment's form, with Grade Individually ringed under Data & Analysis.
    crop: role=region[name="Scoring"]
  - do:
      - click role=button[name="Save Changes"]
    alt: Data & Analysis ticked, and Save Changes ringed.
  - do:
      - click role=article[name="Light Refraction Lab"] >> role=button[name="Grade Submissions"]
      - click role=dialog >> role=button[name="Previous"]
    alt: The grader for Group 4, with the arrow to the previous group ringed.
    crop: role=dialog
  - do:
      - click role=dialog >> role=group[name="Scientific Inquiry"] >> role=button[name="Proficient"]
      - click role=dialog >> role=button[name=/^Aiden Singh, Proficient/]
      - scroll role=dialog >> role=group[name="Communication"]
      - click role=dialog >> role=group[name="Communication"] >> role=button[name="Proficient"]
      - scroll role=dialog >> role=button[name=/^Olivia Tam, Developing/]
      - click role=dialog >> role=button[name=/^Olivia Tam, Developing/]
    alt: Group 1's work beside the rubric, with a line for each student under Data & Analysis and Developing ringed on Olivia Tam's line.
    crop: role=dialog
    done:
      see: role=dialog >> [aria-label="Olivia Tam, Developing"][aria-pressed="true"]
      alt: Data & Analysis with Aiden Singh at Proficient and Olivia Tam at Developing, marked Draft below.
      crop: role=dialog
  - do:
      - scroll role=dialog >> role=button[name=/^More. Communication/]
      - click role=dialog >> role=button[name=/^More. Communication/]
      - click role=menuitem[name=/Olivia Tam Separately/]
    alt: The menu beside Communication, with the line for Olivia Tam ringed.
    crop: role=dialog
  - do:
      - click role=dialog >> role=table[name=/^Communication/] >> role=button[name=/^Olivia Tam, Developing/]
    alt: Olivia Tam's own line under Communication, with Developing ringed.
    crop: role=dialog
    done:
      see: role=dialog >> role=table[name=/^Communication/] >> [aria-label="Olivia Tam, Developing"][aria-pressed="true"]
      alt: Communication with the group at Proficient and Olivia Tam at Developing.
      crop: role=dialog
---

1. Choose **Assignments**, then select **Light Refraction Lab**. Open its ⋯ menu and choose **Edit Assessment**.
2. Tick **Grade Individually** under **Data & Analysis**, the criterion each student is graded on alone.
3. Choose **Save Changes**.
4. Choose **Grade Submissions**. It opens on Group 4 here. Choose the **Previous** arrow to reach Group 1.
5. Select **Proficient** once for the group on **Scientific Inquiry** and **Communication**. Under **Data & Analysis**, select **Proficient** for Aiden Singh and **Developing** for Olivia Tam.

Scores save as they are entered.

**Students in This Group** shows each student's own grade, with **Missing** and **Excused** for one student. A level already entered is kept under **Missing**. **Comment** on an individual criterion has a box for each student. The **Overall Comment** is the group's.

## Grade One Student Apart on One Criterion

1. Open the ⋯ menu beside **Communication** and choose the line for **Olivia Tam**.
2. On Olivia Tam's own line, select **Developing**.

The student keeps the group's level until it is changed. To put the student back, open the ⋯ menu at the end of that line and choose **Back to Group Grade** on Communication. If the level would change, a message says how. Choose **Back to Group Grade** again.

**Grade Separately**, in the ⋯ menu beside a student under **Students in This Group**, takes that student out of the group's grade on the whole assessment.
