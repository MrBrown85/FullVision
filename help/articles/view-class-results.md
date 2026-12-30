---
title: View Class Results
kind: job
section: Gradebook
order: 3
summary: Class Results shows how the whole class did on one assessment, beside the Gradebook.
checked: 2026-12-29
pages:
  - /gradebook
labels:
  - Gradebook
  - Class Average
  - Mid-Year Lab Skills Check
  - Median
  - Range
  - Scored
  - Results
  - Average
  - Below Proficient
  - Developing
  - Unit Conversions
  - Clear
  - Record an Observation
  - What did you notice?
  - Add
  - Feedback Written
  - Without Comments
  - Mid-Year Comprehensive Exam
  - Lowest
  - Highest
  - Score Spread
  - '9'
  - Complete
  - Incomplete
  - Unmarked
  - Growth Journal Check-In
  - Grade This Assessment
  - Print Rubrics
  - Print Scores
next:
  - view-one-student-record
  - read-the-gradebook
walk:
  - do:
      - click role=link[name="Gradebook"]
    alt: The Dashboard, with Gradebook ringed in the bar at the top.
  - do:
      - scroll role=button[name=/^Class Results for Mid-Year Lab Skills Check/]
      - click role=button[name=/^Class Results for Mid-Year Lab Skills Check/]
    alt: The Gradebook, with the average under Mid-Year Lab Skills Check ringed in the Class Average row.
  - do:
      - point text="Median"
    ring: '[role=img][aria-label$="3 Extending"]'
    alt: Class Results, with the class average, median, range and number scored above a bar of the levels.
    crop: role=complementary[name="Mid-Year Lab Skills Check"]
  - do:
      - point role=table
    alt: The table of results, with the number of students at each level on each competency.
    crop: role=complementary[name="Mid-Year Lab Skills Check"]
  - do:
      - point role=heading[name=/^Below Proficient/]
    alt: The list headed Below Proficient, with six students and their scores.
    crop: role=complementary[name="Mid-Year Lab Skills Check"]
    done:
      see: role=heading[name=/^Below Proficient/]
      alt: Class Results for Mid-Year Lab Skills Check open beside the grid, with the six students below Proficient listed.
  - do:
      - click role=button[name=/^6 Developing on PC4 Unit Conversions/]
    alt: The table of results, with the 6 under Developing for Unit Conversions ringed.
    crop: role=complementary[name="Mid-Year Lab Skills Check"]
  - do:
      - click role=button[name="Clear"]
    alt: The list of six students at Developing, with Clear ringed.
    crop: role=complementary[name="Mid-Year Lab Skills Check"]
  - do:
      - scroll role=button[name=/^Record an Observation/]
      - click role=button[name=/^Record an Observation/]
    alt: The button Record an Observation for These 6, ringed under the list of students.
    crop: role=complementary[name="Mid-Year Lab Skills Check"]
  - do:
      - fill [placeholder="What did you notice?"] | Recheck units before the next lab.
      - click role=dialog >> text="Add"
    alt: The Add Observation form with six students chosen and a note typed, and Add ringed.
  - do:
      - scroll role=button[name=/Without Comments/]
      - click role=button[name=/Without Comments/]
    alt: Feedback Written, with Show the 26 Without Comments ringed.
    crop: role=complementary[name="Mid-Year Lab Skills Check"]
    done:
      see: role=button[name=/^Hide the 26/]
      alt: The names of the 26 students without a comment, listed under Feedback Written.
      crop: role=complementary[name="Mid-Year Lab Skills Check"]
  - fresh: true
    do:
      - click role=link[name="Gradebook"]
      - scroll role=button[name=/^Class Results for Mid-Year Comprehensive Exam/]
      - click role=button[name=/^Class Results for Mid-Year Comprehensive Exam/]
    alt: The Gradebook, with the average under Mid-Year Comprehensive Exam ringed.
  - do:
      - click role=complementary[name="Mid-Year Comprehensive Exam"] >> button:has-text("9")
    alt: Score Spread, a bar chart of the scores, with the bar for 64 to 71 ringed.
    crop: role=complementary[name="Mid-Year Comprehensive Exam"]
video: view-class-results.mp4
length: 0:57
scenes:
  - say: 'To see how the whole class did on one assessment, start in the Gradebook.'
    steps:
      - click role=link[name="Gradebook"] @Gradebook
  - say: 'Go to the Class Average row, at the foot of the grid. Select the average under an assessment, here Mid-Year Lab Skills Check. The results open beside the grid.'
    steps:
      - scroll role=button[name=/^Class Results for Mid-Year Lab Skills Check/] @row
      - point role=rowheader[name=/^Class Average/] @grid
      - click role=button[name=/^Class Results for Mid-Year Lab Skills Check/] @Check
  - say: 'At the top are the Class Average, the Median, the Range from lowest to highest, and how many students are Scored.'
    steps:
      - point role=complementary[name="Mid-Year Lab Skills Check"] >> text="Class Average" >> xpath=.. @Average
      - point text="Median" >> xpath=.. @Median
      - point text="Range" >> xpath=.. @Range
      - point text="Scored" >> xpath=.. @Scored
  - say: 'The bar counts the students at each level.'
    steps:
      - point [role=img][aria-label$="3 Extending"] @bar
  - say: 'Results has a row for each competency: how many students are at each level, and the Average.'
    steps:
      - point role=table @Results
  - say: "Below Proficient lists the students to follow up with, lowest first. Select a name to open that student's record."
    steps:
      - scroll role=heading[name=/^Below Proficient/] >> xpath=../.. @Below
      - point role=heading[name=/^Below Proficient/] >> xpath=../.. @students
      - point role=link[name="Caleb Firth"] @name
  - say: 'Every figure is for the whole class, even while the grid is searched or filtered.'
---

1. Choose **Gradebook**.
2. In the **Class Average** row at the foot of the grid, select the average under **Mid-Year Lab Skills Check**. Class Results opens beside the grid.
3. Read the top: the **Class Average**, the **Median**, the **Range** from lowest to highest, and how many are **Scored**. The bar counts the students at each level.
4. Read **Results**, by competency: how many students are at each level, and the **Average** for each competency.
5. Read **Below Proficient**: the students to follow up with, lowest first. A name opens [that student's record](view-one-student-record).

Every figure is for the whole class, even while the grid is searched or filtered.

## See Who Is at a Level

1. In **Results**, select a number, here 6 under **Developing** for **Unit Conversions**. Those students are listed.
2. Choose **Clear** to show the students below Proficient again.

## Record an Observation for Them

1. Choose **Record an Observation** for These 6, under the list. A form opens with the six students chosen.
2. Type the note in **What did you notice?**, then choose **Add**. Each student gets the note.

## See Who Has No Comment

1. Under **Feedback Written**, choose Show the 26 **Without Comments**. Their names are listed. The same link, now reading Hide, closes the list.

## Read a Points Assessment

1. In the **Class Average** row of the **Gradebook**, select the average under **Mid-Year Comprehensive Exam**. The top gives the **Class Average** in points and percent, the **Median**, the **Lowest** and the **Highest**.
2. In **Score Spread**, select a bar, here the **9** at 64–71, to list those students.

A **Complete**/**Incomplete** assessment, such as **Growth Journal Check-In**, shows a ring instead, and lists who is **Unmarked**.

**Grade This Assessment** opens the scoring. **Print Rubrics** or **Print Scores** prints sheets: see [Print Grades](print-grades).
