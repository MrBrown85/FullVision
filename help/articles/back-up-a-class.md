---
title: Back Up a Class
kind: job
section: Privacy and Your Data
order: 2
summary: A class backup is a file that holds one class, saved on the computer. Restoring it makes a new class.
checked: 2026-12-29
pages:
  - /dashboard
  - /class-settings
demo: /dashboard
labels:
  - Class Settings
  - Class Actions
  - Open Gradebook
  - Download Class Backup
  - Restore from Backup
  - Backup File
  - Class Name
  - Restore
next:
  - where-your-data-lives
  - create-a-class
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=button[name="Class Actions"]
    alt: The top of Class Settings for Science 8, with the ⋯ button beside Open Gradebook ringed.
    crop: role=region[name="Science 8"]
  - do:
      - click role=menuitem[name="Download Class Backup"]
    alt: The Class Actions menu, with Download Class Backup ringed.
    crop: role=region[name="Science 8"]
  - do:
      - click role=button[name="Restore from Backup"]
    alt: Class Settings, with Restore from Backup at the foot of the class list ringed.
    crop: role=complementary[name="Classes"]
done:
  see: role=dialog[name="Restore Class from Backup"]
  alt: The Restore Class from Backup window, with Backup File waiting for a file.
---

1. Choose **Class Settings**. With more than one class, select the class in the list.
2. Open the ⋯ menu, **Class Actions**, beside **Open Gradebook**.
3. Choose **Download Class Backup**. The browser saves a file ending in .json. Keep it somewhere safe.

## What the File Holds

A backup holds the class's students, competencies, assessments, scores, comments, observations and report comments. It does not hold bulletins, quizzes, reflections, or work students sent and the comments marked on it.

## Restore a Class

1. In **Class Settings**, choose **Restore from Backup** at the foot of the class list.

Under **Backup File**, choose the saved file. The window then shows how many students and assessments the file holds, and when it was saved. Check the **Class Name**, then choose **Restore**. The backup becomes a new class. Other classes are not changed.

Demo Mode cannot restore a backup.
