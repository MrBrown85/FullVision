---
title: View One Student's Record
kind: job
section: Gradebook
order: 4
summary: A student's record gathers their grade, competency levels, work and observations for one class.
checked: 2026-12-29
pages:
  - /student
  - /dashboard
labels:
  - Dashboard
  - Cece Adeyemi
  - Your Grade Right Now
  - Over the Year
  - Missing
  - Strongest
  - Focus On Next
  - Competencies
  - Level
  - Since the Start
  - Evidence
  - Sustained Inquiry
  - Observations
  - Grades
  - Mid-Year Lab Skills Check
  - Work
  - Add an observation…
  - Add
  - View as Student
  - Write Comments
  - Gradebook
  - Open Student Page
  - Overview
next:
  - record-observations
  - write-comments
walk:
  - do:
      - click role=link[name=/^Cece Adeyemi PRF/]
    alt: The Dashboard, with Cece Adeyemi ringed in the list of students at the left.
  - do:
      - point text="Your Grade Right Now"
    alt: The Overview for Cece Adeyemi, with the grade, a line over the year, missing work and competencies.
    crop: main
  - do:
      - click role=tab[name=/^Competencies/]
    alt: The record for Cece Adeyemi, with the Competencies tab ringed.
    crop: main
  - do:
      - click role=button[name=/^Sustained Inquiry/]
    alt: The table of competencies, with Sustained Inquiry ringed.
    crop: main
  - do:
      - click role=tab[name=/^Observations/]
    alt: Sustained Inquiry open over its two scores, with the Observations tab ringed.
    crop: main
    done:
      see: role=heading[name="All Time"]
      alt: The Observations tab for Cece Adeyemi, with a box for a new note above a timeline of earlier ones.
  - do:
      - click role=tab[name=/^Grades/]
    alt: The record for Cece Adeyemi, with the Grades tab ringed.
    crop: main
  - do:
      - click role=button[name=/^Mid-Year Lab Skills Check/]
    alt: The list of assessments by category, with Mid-Year Lab Skills Check ringed.
    crop: main
  - do:
      - click role=tab[name=/^Work/]
    alt: An assessment open with the level on each competency, and the Work tab ringed.
    crop: main
  - do:
      - click role=tab[name=/^Observations/]
      - fill [placeholder="Add an observation…"] | Explained the control variable clearly.
      - click role=button[name=/^Add observation/]
    alt: A note typed in the box on the Observations tab, with Add ringed.
    crop: main
  - do:
      - click role=button[name="View as Student"]
    alt: The top of the record, with View as Student ringed.
    crop: main
    done:
      see: role=dialog
      alt: A preview of the Student Page for Cece Adeyemi, shown as a phone shows it.
  - fresh: true
    do:
      - click role=link[name=/^Cece Adeyemi PRF/]
      - click role=link[name="Write Comments"]
    alt: The record for Cece Adeyemi, with Write Comments ringed.
    crop: main
video: view-one-student-record.mp4
length: 0:59
scenes:
  - say: "To see one student's grades, work and notes, select the name in the list at the left. The record opens, with the course grade at the top."
    steps:
      - click role=link[name=/^Cece Adeyemi PRF/] @name
      - point main p:has-text("3.1 Proficient") @course
  - say: 'Your Grade Right Now is the grade today. Over the Year shows how it has moved.'
    steps:
      - point text="Your Grade Right Now" >> xpath=.. @Grade
      - point role=group[name="Your grade over the year"] @Year
  - say: 'Further down are the Strongest competencies, and the ones to Focus On Next.'
    steps:
      - scroll text="Strongest" @Further
      - point text="Strongest" >> xpath=.. @Strongest
      - point text="Focus On Next" >> xpath=.. @Focus
  - say: 'For the full list, choose Competencies. Each one has a Level, its change Since the Start, and a count of scores under Evidence.'
    steps:
      - scroll role=tab[name=/^Competencies/] @For
      - click role=tab[name=/^Competencies/] @Competencies
      - point main >> text="Level" @Level
      - point main >> text="Since the Start" @Start
      - point main >> text="Evidence" @Evidence
  - say: 'Select a competency to see the scores behind its level, and the assessment each came from.'
    steps:
      - click role=button[name=/^Sustained Inquiry/] @competency
      - point role=list[name=/^Evidence for Sustained Inquiry/] @scores
  - say: 'Grades lists the assessments by category, and Work holds what the student handed in.'
    steps:
      - point role=tab[name=/^Grades/] @Grades
      - point role=tab[name=/^Work/] @Work
  - say: 'Choose Observations to read the notes on this student. New ones are typed in the box, and earlier ones are on the timeline.'
    steps:
      - click role=tab[name=/^Observations/] @Observations
      - point role=region[name="Add Observation"] @typed
      - point role=group[name=/^Observations timeline/] @earlier
---

1. On the **Dashboard**, select a student in the list at the left, here **Cece Adeyemi**. Their record opens, with the course grade at the top.
2. Read **Your Grade Right Now**, the line **Over the Year**, the **Missing** work, and the **Strongest** and **Focus On Next** competencies.
3. Choose **Competencies**. Each competency has a **Level**, its change **Since the Start** and a count of scores under **Evidence**.
4. Select a competency, here **Sustained Inquiry**, to see the scores behind its level and the assessment for each.
5. Choose **Observations** to read the notes on this student.

**Since the Start** compares the first four weeks with the last four. Levels compare the student to the competency, not to classmates.

The record's **Overview** tab shows grades, feedback and missing work only: no notes, observations, designations or other students.

In the **Gradebook**, selecting a name and then **Open Student Page** opens the same record. Despite its name, it is the teacher's record, not the Student Page.

## Check Grades and Work

1. Choose **Grades** for the course grade and each category's share of it.
2. Select an assessment, here **Mid-Year Lab Skills Check**, for the level on each competency.
3. Choose **Work** to see what the student handed in.

## Add an Observation

1. Choose **Observations**, type the note in **Add an observation…**, then choose **Add**.

## See What the Student Sees

1. Choose **View as Student**. A preview of the Student Page opens, shown as on a phone or a Chromebook.

## Write the Report Comment

1. On the record, here for **Cece Adeyemi**, choose **Write Comments** to open this student's report comment.
