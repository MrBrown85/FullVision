---
title: Read the Gradebook
kind: job
section: Gradebook
order: 1
summary: The Gradebook shows one class's scores as a grid, with a row for each student and a column for each assessment. Each student's overall grade sits beside their name.
checked: 2026-12-29
pages:
  - /gradebook
labels:
  - Gradebook
  - Overall
  - Science Fair Proposal
  - Measuring Growth Points Check
  - 'Draft: graded, not returned'
  - Class Average
  - Proficient
  - Open Student Page
  - Show Only This Student
  - Add Observation
  - Mid-Year Lab Skills Check
  - Grade This Assessment
  - To Grade
  - To Return
  - Questions
  - All
  - Competencies
  - Scores
  - Complete
  - Incomplete
  - Graded Separately
  - Letter
  - Missing
  - Excused
  - If Handed In
  - Mark Missing
  - Undo
next:
  - view-class-results
  - print-grades
walk:
  - do:
      - click role=link[name="Gradebook"]
    alt: The Dashboard, with Gradebook ringed in the bar at the top.
    done:
      see: role=grid[name="Scores"]
      alt: The Gradebook for Science 8, a row for each student and a column for each assessment.
  - do:
      - point role=rowheader[name=/^Cece Adeyemi/]
    alt: The Gradebook, with the row name Cece Adeyemi and the overall grade 3.1 Proficient ringed.
  - do:
      - point role=columnheader >> text="Measuring Growth Points Check"
    ring: text=/· Out of 12/
    alt: The date and total under Measuring Growth Points Check, ringed.
  - do:
      - point role=gridcell[name=/^Cece Adeyemi, Science Fair Proposal/]
    alt: The cell where Cece Adeyemi's row meets Science Fair Proposal, ringed.
  - do:
      - point text="Draft:\ graded, not returned"
    alt: The key under the grid, with Draft ringed.
  - do:
      - scroll role=rowheader[name=/^Class Average/]
      - point role=rowheader[name=/^Class Average/]
    alt: The foot of the grid, with the Class Average row ringed.
  - fresh: true
    do:
      - click role=link[name="Gradebook"]
      - hover role=link[name="Cece Adeyemi"]
      - wait 800
      - point text=/Proficient \(3\.1\)/
    alt: The card for Cece Adeyemi, with the course grade ringed above each category's grade.
    crop: main
  - do:
      - click role=link[name="Cece Adeyemi"]
    alt: The name Cece Adeyemi ringed, to open the menu.
    crop: main
    done:
      see: role=menuitem[name="Open Student Page"]
      alt: The menu for Cece Adeyemi.
      crop: main
  - do:
      - press Escape
      - scroll role=button[name=/^Class Results for Mid-Year Lab Skills Check/]
      - click role=button[name=/^Class Results for Mid-Year Lab Skills Check/]
    alt: The average under Mid-Year Lab Skills Check, ringed.
    done:
      see: role=button[name="Grade This Assessment"]
      alt: The results for Mid-Year Lab Skills Check open beside the grid.
  - do:
      - press Escape
      - hover role=button[name="Overall"]
      - click role=button[name="Overall"]
    alt: The Overall heading ringed, above the overall grades.
    crop: main
  - fresh: true
    do:
      - click role=link[name="Gradebook"]
      - click role=button[name=/^To Grade/]
      - wait 800
      - point role=gridcell[name=/^Priya Kaur, The Conscription Crisis/]
    alt: The grid cut to the work waiting to be graded, with the To Grade mark for Priya Kaur ringed.
  - fresh: true
    do:
      - click role=link[name="Gradebook"]
      - click role=tab[name="Competencies"]
      - wait 800
      - point role=columnheader >> text="Science Fair Proposal"
    alt: The Competencies view, with the columns for Science Fair Proposal under its title.
video: read-the-gradebook.mp4
length: 0:52
scenes:
  - say: 'Choose Gradebook to see one class as a grid. Each row is a student, and each column is an assessment.'
    steps:
      - click role=link[name="Gradebook"] @Gradebook
      - point role=rowheader[name=/^Cece Adeyemi/] @row
      - point role=columnheader >> text="Science Fair Proposal" @column
  - say: 'Beside each name is the Overall grade so far this year. The first student here is at 3.1, Proficient.'
    steps:
      - point role=button[name="Overall"] @name
      - point role=rowheader[name=/^Cece Adeyemi/] @first
  - say: 'Over each column are the title and the date. Points work also shows its total, here out of 12.'
    steps:
      - point role=columnheader >> text="Measuring Growth Points Check" @title
      - point text=/· Out of 12/ @total
  - say: 'The score is where a row and a column meet. It is a level from 1 to 4, or the points earned. A dash means no score yet.'
    steps:
      - point role=gridcell[name=/^Cece Adeyemi, Science Fair Proposal/] @where
      - point role=gridcell[name=/^Cece Adeyemi, Measuring Growth Points Check/] @points
      - point role=gridcell[name=/^Cece Adeyemi, Reading a Plant Trial/] @dash
  - say: 'The key under the grid explains the colours and marks. A dashed outline is a Draft: graded, not returned.'
    steps:
      - point text="Draft:\ graded, not returned" >> xpath=.. @key
      - point text="Draft:\ graded, not returned" @outline
  - say: 'At the foot of the grid is the Class Average. It averages each column.'
    steps:
      - scroll role=rowheader[name=/^Class Average/] @foot
      - point role=rowheader[name=/^Class Average/] >> xpath=.. @Average
---

1. Choose **Gradebook**.
2. Read across a row: a student's name, then the **Overall** grade so far this year. Here, Cece Adeyemi is at 3.1 Proficient.
3. Read the title over a column: the assessment and its date. Points work also shows its total, as on **Measuring Growth Points Check**.
4. Read the cell where a row and a column meet, here Cece Adeyemi on Science Fair Proposal. It shows a level from 1.0 to 4.0, or points earned.
5. Check the key under the grid for colours and marks, such as **Draft: graded, not returned**.
6. Read the **Class Average** row at the foot. It averages each column.

In a cell, a dash means no score yet, ✓ is **Complete** and ✗ is **Incomplete**. An S beside a score means a group member was **Graded Separately**.

A **Letter** class shows a letter grade and % in place of the level. Under 50% shows IE (Insufficient Evidence) until the course ends, then F. In a proficiency class, Missing adds nothing to the level. In a class graded by letter and percent, it counts as zero. **Excused** work is not counted.

## Look at One Student

1. In the **Gradebook**, hold the pointer on a name, here Cece Adeyemi. A card shows the course grade, here **Proficient** (3.1), and the grade in each category.
2. Select the name, here Cece Adeyemi. The menu has **Open Student Page**, **Show Only This Student** and **Add Observation**.

In a **Letter** class, the card also shows **If Handed In**: what each missing piece would add to the %.

**Mark Missing**, in the menu, marks the student's blank cells, all at once or for one category. **Undo** on the message that follows puts them back.

## See How the Class Did

1. In the **Class Average** row, select an average, here under **Mid-Year Lab Skills Check**. The results open beside the grid, with **Grade This Assessment**.

## Sort by Grade

1. Choose **Overall** to put the lowest grades first. Choose it again for the highest first.

## Show Work Waiting

1. In the **Gradebook**, in the **Scores** view, choose **To Grade**, **To Return** or **Questions** to see only that work. Here the grid shows a **To Grade** mark for Priya Kaur. Choose **All** to see everything.

## See Each Competency

1. In the **Gradebook**, choose **Competencies**, beside **Scores**. Each assessment, such as **Science Fair Proposal**, splits into a column for each competency. Choose **Scores** to go back.
