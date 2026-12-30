---
title: Score a Student From the Gradebook
kind: job
section: Gradebook
order: 2
summary: A cell in the Gradebook opens the grader for one student on one assessment, where a score is entered or changed. Some scores can also be typed straight into the cell.
checked: 2026-12-29
pages:
  - /gradebook
demo: /gradebook
window: 1440x1200
labels:
  - Gradebook
  - Cece Adeyemi
  - Proficient
  - Research Quality
  - Critical Analysis
  - Presentation
  - Plate Boundaries Explainer
  - Done
  - Draft
  - Comment
  - Overall Comment
  - Note for the Report
  - Score
  - Mid-Year Lab Skills Check
  - Missing
  - Excused
  - Late
  - Mark Missing
  - Excuse
  - Mark Late
  - Undo Missing
next:
  - return-grades
  - read-the-gradebook
walk:
  - do:
      - click role=link[name="Gradebook"]
    fresh: true
    alt: The Dashboard, with Gradebook ringed in the bar at the top.
  - do:
      - click role=gridcell[name=/^Cece Adeyemi, Plate Boundaries Explainer/]
    alt: The Gradebook, with the cell for Cece Adeyemi on Plate Boundaries Explainer ringed.
  - do:
      - click role=group[name="Research Quality"] >> role=button[name="Proficient"]
      - click role=group[name="Critical Analysis"] >> role=button[name="Proficient"]
      - click role=group[name="Presentation"] >> role=button[name="Proficient"]
    alt: The grader for Cece Adeyemi, with Proficient chosen on two criteria and ringed on the third.
  - do:
      - click role=button[name="Done"]
    alt: The grader with a level chosen on each criterion, and Done ringed at the top right.
    done:
      see: body:not(:has([role=dialog])) [aria-label^='Cece Adeyemi, Plate Boundaries Explainer'][aria-label$='Draft, not returned yet']
      alt: The Gradebook, with 3.0 in Cece Adeyemi's cell inside a dashed outline.
  - fresh: true
    do:
      - click role=link[name="Gradebook"]
      - click role=gridcell[name=/^Cece Adeyemi, Mid-Year Lab Skills Check/]
      - click role=button[name="Done"]
    alt: The grader for Mid-Year Lab Skills Check, with Done ringed.
  - do:
      - press 2
      - press Enter
    ring: role=gridcell[name=/^Cece Adeyemi, Mid-Year Lab Skills Check/]
    alt: The Gradebook, with 2 typed into Cece Adeyemi's cell for Mid-Year Lab Skills Check.
    done:
      see: role=gridcell[name=/^Cece Adeyemi, Mid-Year Lab Skills Check. 2.0, Developing, Draft/]
      alt: Cece Adeyemi's cell reading 2.0, and the next student's cell open for typing.
  - fresh: true
    do:
      - click role=link[name="Gradebook"]
      - click role=gridcell[name=/^Cece Adeyemi, Plate Boundaries Explainer/]
      - click role=button[name="Missing"]
    alt: The grader, with Missing ringed above the rubric.
  - do:
      - click role=button[name="Done"]
    alt: The grader with Missing chosen, and Done ringed.
    done:
      see: body:not(:has([role=dialog])) [aria-label$='Plate Boundaries Explainer: Missing']
      alt: The Gradebook, with the Missing mark in Cece Adeyemi's cell.
video: score-a-student-from-the-gradebook.mp4
length: 0:58
scenes:
  - say: 'One student can be scored on one assessment without leaving the Gradebook.'
    steps:
      - click role=link[name="Gradebook"] @Gradebook
  - say: 'Find the student''s row and the assessment''s column, then select the cell where they meet. Here it is the first student, under Plate Boundaries Explainer.'
    steps:
      - point role=rowheader[name=/^Cece Adeyemi/] @row
      - point role=columnheader >> text="Plate Boundaries Explainer" @column
      - click role=gridcell[name=/^Cece Adeyemi, Plate Boundaries Explainer/] @Explainer
  - say: 'The grader opens, with the rubric at the right. Select a level for each criterion. Here it is Proficient for Research Quality, for Critical Analysis and for Presentation.'
    steps:
      - click role=group[name="Research Quality"] >> role=button[name="Proficient"] @Quality
      - click role=group[name="Critical Analysis"] >> role=button[name="Proficient"] @Analysis
      - click role=group[name="Presentation"] >> role=button[name="Proficient"] @Presentation
  - say: 'The minus and plus on a chosen level adjust it. Overall Comment, at the foot, takes a comment on the whole piece.'
    steps:
      - point role=group[name="Presentation"] >> role=button[name="Proficient"] >> xpath=.. @minus
      - point role=textbox[name=/overall comment/i] >> xpath=../.. @Comment
  - say: 'Each choice is saved as it is made. When the levels are right, choose Done.'
    steps:
      - click role=button[name="Done"] @Done
  - say: 'The score is now in the cell. The dashed outline means Draft: graded, but not returned.'
    steps:
      - point role=gridcell[name=/^Cece Adeyemi, Plate Boundaries Explainer/] @score
      - point role=gridcell[name=/^Cece Adeyemi, Plate Boundaries Explainer/] @outline
---

1. Choose **Gradebook**.
2. Select the cell where the student's row meets the assessment, here **Cece Adeyemi** on **Plate Boundaries Explainer**.
3. Select a level for each criterion, here **Proficient** for **Research Quality**, **Critical Analysis** and **Presentation**.
4. Choose **Done**.

The dashed outline means **Draft**: graded, not returned. See [Return Grades](return-grades).

The − and + on a chosen level add a minus or a plus. **Comment**, **Note for the Report** and **Overall Comment** are in the same grader.

On a points assessment, a **Score** box takes the place of the levels. Points above the total, up to twice the total, are extra credit. A higher number is not saved.

## Type a Score Into a Cell

1. In the **Gradebook**, select a cell, here Cece Adeyemi on **Mid-Year Lab Skills Check**. In the grader that opens, choose **Done**. The cell stays selected for typing.
2. Type a level from 1 to 4, here 2 for Cece Adeyemi, then press Enter.

Enter saves and moves to the next student. Esc cancels. On a points assessment, type the points. A level typed on an assessment with several competencies goes to each of them. A rubric cell cannot be typed into.

## Mark Missing, Excused or Late

1. In the **Gradebook**, open the cell for Cece Adeyemi on **Plate Boundaries Explainer**. Choose **Missing**, **Excused** or **Late**.
2. Choose **Done**.

Right-clicking a cell also offers **Mark Missing**, **Excuse** and **Mark Late**. A score already entered is kept. **Undo Missing** in the same menu brings it back.

**Late** shows as L beside a score. A cell with no score shows no L, though the mark is kept.
