---
title: Where Your Data Lives
section: Privacy and Your Data
order: 1
summary: FullVision stores teacher and student information in a database in Canada. Each device keeps a working copy of the teacher's classes in the browser until sign-out.
checked: 2026-11-29
pages:
  - /dashboard
demo: /dashboard
labels:
  - Sign Out
  - Download All My Data
  - Class Settings
  - Open Gradebook
  - Class Actions
  - Download Class Backup
  - Restore from Backup
  - Backup File
  - Class Name
  - Restore
  - Replace Card
next:
  - create-a-class
  - glossary
shots:
  - file: where-your-data-lives.jpg
    route: /dashboard
    steps:
      - click role=button[name="Class Settings"]
      - click role=button[name=/Class Actions/]
    clip: 252,104,1176,300
---

## The Database

All teacher and student information is stored by Supabase in its Montreal data centre (AWS ca-central-1). Each teacher sees only their own classes and students; the database enforces this on every request. Web pages are delivered by Netlify, which does not receive the information in the gradebook.

## This Device

FullVision keeps a copy of the teacher's classes in the browser so it works offline, along with changes waiting to be saved. Choosing **Sign Out** removes this copy, saved printed report copies and the sign-in from this device. If some changes have not reached the server yet, FullVision asks before signing out. Signing out of one device leaves other devices signed in.

Demo Mode keeps everything on the device it runs on. Nothing in Demo Mode is sent to an account.

## A Student's Device

The Student Page keeps one thing on a student's phone or laptop: the sign-in from their card, with no name, code or grade. It stays signed in until the student taps Log Out on that device, or another card is scanned on it. A student who loses a device that is still signed in should tell you: **Replace Card** stops the old card, and the lost device is signed out the next time it opens the page.

## Error Reports

When an error occurs, it sends a report to Sentry, which stores reports in Germany. A report holds the error message, where in the code it happened, the page and the browser type. Before it is sent, FullVision removes log messages, form contents and the part of the page address that identifies a student, and masks email addresses, ids, dates and student numbers. FullVision adds no IP address to a report, but Sentry sees the address of the device that sends it, as any website does. The Student Page sends no error reports.

## Download All My Data

Choose **Download All My Data** from the account menu at the top right. FullVision loads every class and saves one Excel file: a Summary of every student's course grade, a gradebook sheet for each class, and sheets for rubric levels, feedback, observations, report comments, questionnaire answers, goals and reflections. Grades read exactly as FullVision shows them. The file is for reading and keeping; it cannot be loaded back in. To restore a class, use a class backup.

## Download a Class Backup

A class backup is a file that holds one class's students, competencies, assessments, scores, comments and observations. Reflections are not included. It is saved on the computer, not in FullVision.

1. Open **Class Settings** from the Dashboard and select the class.
2. Choose the ⋯ button beside **Open Gradebook** (its name is **Class Actions**), then **Download Class Backup**. The browser saves the class as a .json file.

![The Class Actions menu in Class Settings with Download Class Backup](img/where-your-data-lives.jpg 'Class Actions in Class Settings. Download Class Backup saves the class as a file.')

## Restore a Class From a Backup

1. In **Class Settings**, choose **Restore from Backup** at the foot of the class list.
2. Under **Backup File**, choose the saved file. The window shows how many students and assessments it holds and when it was saved.
3. Check the **Class Name**, then choose **Restore**. The backup becomes a new class. Other classes do not change.

The full [Privacy Policy](/privacy.html) covers what FullVision stores, who can see it and how long it is kept.
