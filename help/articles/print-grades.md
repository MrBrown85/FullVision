---
title: Print Grades
kind: job
section: Gradebook
order: 5
summary: Print Grades prints a class grade sheet laid out like a paper record book, with a row for each student and a column for each assessment. The same window prints a blank gradebook or a blank attendance sheet.
checked: 2026-12-29
pages:
  - /gradebook
keywords:
  - blank gradebook
  - attendance sheet
  - print rubrics
labels:
  - Gradebook
  - More
  - Print Grades
  - Print
  - Term
  - Sheet
  - Assessments
  - Pick Assessments
  - Cell Structure Quiz
  - Scores
  - Percentages
  - Show As
  - Name Only
  - Sort By
  - Paper
  - Legal
  - Text Size
  - Compact
  - Class Average Row
  - Final Grade
  - Late Marks
  - Blank Gradebook
  - Blank Attendance
  - Class Average
  - Mid-Year Lab Skills Check
  - Print Rubrics
  - Custom Dates
  - Shown in the Gradebook
next:
  - read-the-gradebook
  - print-report-cards
walk:
  - do:
      - click role=link[name="Gradebook"]
    alt: The Dashboard, with Gradebook ringed in the bar at the top.
  - do:
      - click role=button[name="More"]
      - click role=menuitem[name="Print Grades"]
    alt: The ⋯ menu open in the Gradebook, with Print Grades ringed.
    crop: main
    done:
      see: role=dialog[name="Print Grades"]
      alt: The Print Grades window, with the first page pictured beside the choices.
      crop: role=dialog[name="Print Grades"]
  - do:
      - point role=button[name=/^Print \d+ Pages/]
    alt: The Print Grades window with the Print button ringed.
  - do:
      - select role=combobox[name="Term"] | Term 1 Year to Date
    alt: The Term menu ringed.
  - do:
      - select role=combobox[name="Assessments"] | Pick Assessments
      - click role=checkbox[name=/^Cell Structure Quiz/]
    alt: The list of assessments to tick, with Cell Structure Quiz ringed.
  - do:
      - select role=combobox[name="Scores"] | Percentages
    alt: The Scores menu ringed.
  - do:
      - select role=combobox[name="Show As"] | Name Only
    alt: The Show As menu ringed, under Students.
  - do:
      - click role=button[name="Compact"]
    alt: Compact ringed beside Text Size.
  - do:
      - scroll role=dialog >> text="Class Average Row"
      - click role=dialog >> text="Class Average Row"
    alt: The switch for Class Average Row ringed.
  - do:
      - scroll role=button[name="Blank Gradebook"]
      - click role=button[name="Blank Gradebook"]
    alt: Blank Gradebook ringed beside Sheet.
    done:
      see: text=/· Blank Gradebook ·/
      alt: The blank gradebook pictured, ready to print.
      crop: role=dialog[name="Print Grades"]
  - fresh: true
    do:
      - click role=link[name="Gradebook"]
      - scroll role=button[name=/^Class Results for Mid-Year Lab Skills Check/]
      - click role=button[name=/^Class Results for Mid-Year Lab Skills Check/]
    alt: The average under Mid-Year Lab Skills Check, ringed in the Class Average row.
  - do:
      - click role=link[name="Print Rubrics"]
    alt: The results for Mid-Year Lab Skills Check, with Print Rubrics ringed.
done:
  see: role=dialog[name="Print Rubrics"]
  alt: The Print Rubrics window, with the first student's rubric pictured.
video: print-grades.mp4
length: 0:59
scenes:
  - say: 'Here is how to print a class grade sheet, laid out like a paper record book. Open the Gradebook, then More, the three dots at the right, and choose Print Grades.'
    steps:
      - click role=link[name="Gradebook"] @Gradebook
      - click role=button[name="More"] @More
      - click role=menuitem[name="Print Grades"] @Grades
  - say: 'The picture at the left shows each page as it will print. Make any choices before printing.'
  - say: 'Under Term, choose the dates, such as Term 1 Year to Date.'
    steps:
      - select role=combobox[name="Term"] | Term 1 Year to Date @dates
  - say: 'Every assessment in the term prints. To print only some work, choose Pick Assessments under Assessments.'
    steps:
      - point role=combobox[name="Assessments"] @assessment
  - say: 'Under Scores, choose how scores print, such as Percentages.'
    steps:
      - select role=combobox[name="Scores"] | Percentages @choose
  - say: 'Under Show As, choose how students are listed, such as Name Only.'
    steps:
      - select role=combobox[name="Show As"] | Name Only @choose
  - say: 'Beside Text Size, choose Compact for smaller print.'
    steps:
      - click role=button[name="Compact"] @Compact
  - say: 'When the picture looks right, choose Print. The button gives the number of pages. The print window of the browser opens next.'
    steps:
      - point role=button[name=/^Print \d+ Page/] @choose
---

1. Choose **Gradebook**.
2. Open **More**, the ⋯ button at the right, and choose **Print Grades**.
3. To print only part of the record, make the choices under the next heading first. Then choose **Print**, which gives the number of pages.

The browser's print window opens. The sheet holds grades unless a blank one is chosen. The picture at the left of the Print Grades window shows each page as it will print.

## Choose What Goes on the Sheet

1. Under **Term**, choose the dates, such as Term 1 Year to Date.
2. To print only some work, choose **Pick Assessments** under **Assessments**, then tick each one, here **Cell Structure Quiz**.
3. Under **Scores**, choose how scores print, such as **Percentages**.
4. Under **Show As**, choose how students are listed, such as **Name Only**. **Sort By** sets their order.
5. Beside **Text Size**, choose **Compact** for smaller print. **Paper** offers **Legal**.
6. Turn **Class Average Row** off to leave out the averages. **Final Grade** and **Late Marks** have switches too.

Under **Term**, **Custom Dates** takes a From and a To date. That sheet has no **Final Grade**.

While a filter is on in the Gradebook, **Assessments** also offers **Shown in the Gradebook**.

## Print a Blank Sheet

1. Beside **Sheet**, choose **Blank Gradebook**, with empty score boxes, or **Blank Attendance**, with a column for each school day.

## Print Rubrics for One Assessment

1. In the **Gradebook**, in the **Class Average** row, select the average under the assessment, here **Mid-Year Lab Skills Check**.
2. Choose **Print Rubrics**. A sheet for each student is ready to print.

The Print Rubrics window opens over the Assignments page. To go back afterwards, choose **Gradebook**.
