---
title: Print Report Cards
kind: job
section: Reporting
order: 2
summary: A class's report cards are printed from Reporting, all at once or one student at a time. The page shows each report as it will print.
checked: 2026-12-30
pages:
  - /reports
keywords:
  - report card
  - PDF
  - interim
  - conference
  - parent response
labels:
  - Reporting
  - Print Reports
  - Term 2
  - Setup
  - Report Card
  - Which Students
  - All Students
  - Print
  - Before You Print
  - Print Without Them
  - Return Them, Then Print
  - Saved as Printed
  - Live
  - On the Report
  - Feedback Pages
  - Add a Part
  - Rubrics
  - Changes Apply To
  - Class
  - Cece
  - Attendance
  - Off for
  - Teacher Comment
  - Save
next:
  - write-comments
  - getting-ready-for-report-cards
walk:
  - do:
      - click role=link[name="Reporting"]
    alt: The Dashboard, with Reporting ringed in the bar at the top.
  - do:
      - click role=tab[name="Print Reports"]
    alt: Reporting, with the Print Reports tab ringed at the top left.
    crop: main
  - do:
      - click role=button[name=/^Setup/]
      - hover role=menuitem[name="Report Card"]
      - click role=menuitem[name="Report Card"]
      - wait 12000
    alt: The Setup menu open, with Report Card ringed.
    crop: main
  - do:
      - click main >> role=button[name="Print Reports"]
    alt: Cece Adeyemi's report card at the right, its parts at the left, and the Print Reports button ringed at the top.
    crop: main
  - do:
      - 'select role=combobox[name="Which Students"] | All Students · 27'
      - wait 2000
      - click role=button[name=/^Print \d+ Pages/]
    alt: The Print Reports window with All Students chosen, and the Print button ringed.
  - do:
      - click role=button[name="Print Without Them"]
      - wait 1500
    alt: A message naming two grades not returned yet, with Print Without Them ringed.
    done:
      see: role=region[name="Saved as Printed"]
      alt: The report cards printed, with the message Saved as Printed.
  - do:
      - click role=switch[name="Rubrics"] >> xpath=../..
      - wait 12000
    ring: role=switch[name="Rubrics"] >> xpath=../..
    alt: The parts of the report, each with a switch, and the switch beside Rubrics ringed.
    crop: main
  - do:
      - click role=group[name="Changes Apply To"] >> role=button[name="Cece"]
    alt: Changes Apply To at the top of the parts, with Cece ringed beside Class.
    crop: main
  - do:
      - click role=switch[name="Attendance"] >> xpath=../..
      - wait 12000
    alt: Changes applying to Cece only, with the switch beside Attendance ringed.
    crop: main
  - do:
      - click role=group[name="Changes Apply To"] >> role=button[name="Class"]
    alt: Attendance gone from Cece's report, with Class ringed beside Changes Apply To.
    crop: main
    done:
      see: text="Off for Cece"
      alt: Changes applying to the class again, with Off for Cece under Attendance and its switch on.
      crop: main
  - do:
      - scroll role=group[name="Teacher Comment"] >> role=button >> nth=1
      - click role=group[name="Teacher Comment"] >> role=button >> nth=1
      - fill main >> textarea | Cece explains her results clearly. Her next step is to label both axes on every graph.
      - point main >> textarea
    alt: The Teacher Comment open for typing on the report card, ringed.
    crop: main
  - do:
      - scroll role=heading[name="Cece Adeyemi"]
      - click role=heading[name="Cece Adeyemi"]
      - scroll role=group[name=/^Save your changes/]
      - click role=group[name=/^Save your changes/] >> role=button[name="Save"]
    alt: The message Save your changes to Cece's comment, with Save ringed.
    crop: main
video: print-report-cards.mp4
length: 0:53
scenes:
  - say: 'Report cards are printed from Reporting. Open the Print Reports tab.'
    steps:
      - click role=link[name="Reporting"] @Reporting
      - click role=tab[name="Print Reports"] @tab
  - say: 'Open Setup, and choose Report Card. The page shows each report as it will print.'
    steps:
      - click role=button[name=/^Setup/] @Setup
      - click role=menuitem[name="Report Card"] @Card
  - say: 'The switches at the left take a part off, or put it back. The line above the pages counts the sheets for the class.'
    steps:
      - point role=switch[name="Rubrics"] >> xpath=../.. @switches
      - point text=/sheets for the class/ @line
  - say: 'When the pages look right, choose Print Reports. Under Which Students, choose All Students.'
    steps:
      - click main >> role=button[name="Print Reports"] @Reports
      - 'select role=combobox[name="Which Students"] | All Students · 27 @All'
  - say: 'Before You Print names what is missing, such as attendance. Then choose Print.'
    steps:
      - point text="Before You Print" @Before
      - click role=button[name=/^Print \d+ Pages/] @choose
  - say: 'If some grades are not returned, a message lists them. Choose Print Without Them to leave them out.'
    steps:
      - point role=list[name="Drafts"] @message
      - click role=button[name="Print Without Them"] @Them
  - say: 'The print window opens in the browser, and FullVision saves a copy of what was printed.'
    steps:
      - point role=region[name="Saved as Printed"] @window
---

1. Choose **Reporting**.
2. Open the **Print Reports** tab. Check the report in the list beside it, here **Term 2**.
3. Open **Setup** and choose **Report Card**. The pages at the right show what prints.
4. Choose **Print Reports** at the top right.
5. Under **Which Students**, choose **All Students**, or leave it on one student. Then choose **Print**, which gives the number of pages.
6. If some grades are not returned, choose **Print Without Them** to leave them out. **Return Them, Then Print** also shows them to the students.

The browser's print window opens, and **Saved as Printed** shows on the page. The list that reads **Live** opens each printed copy as it went home.

**Before You Print**, in the same window as **Which Students**, names what is missing, such as attendance. A comment prints whether or not it is approved.

## Choose What Prints

1. Turn a part off with its switch, here **Rubrics** under **Feedback Pages**. The line above the pages counts the sheets.

**On the Report** lists the parts that print. **Add a Part** lists the rest. Leaving a part or an assessment off changes the page, not the grade. Observations marked Concern or Note never print.

## Change One Student's Report

1. Under **Changes Apply To**, choose the student's name, here **Cece**.
2. Turn the part off, here **Attendance**.
3. Choose **Class** again. The switch is on again, because the class still has the part. **Off for** Cece shows under the part's name.

## Correct a Comment on the Page

1. Select the comment under **Teacher Comment**, here on Cece Adeyemi's report, and type.
2. Select another part of the page, then choose **Save**. The comment changes in Reporting too.

Reports cannot be printed until the change is saved or discarded.
