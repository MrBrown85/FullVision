---
title: Edit Many Assessments at Once
kind: job
section: Assignments
order: 8
summary: Bulk Edit lists a class's assessments as rows, so dates, late work, modules, categories and factors can be changed for many at once, with Undo.
checked: 2026-12-29
pages:
  - /assignments
demo: /assignments
keywords:
  - bulk edit
  - late work
  - closed
  - due dates
labels:
  - Assignments
  - Bulk Edit
  - Light Refraction Lab
  - Plate Boundaries Explainer
  - Dates…
  - All Dates 1 Week Later
  - Set Due Date
  - Late Work…
  - Until End of Term
  - Closed
  - Reopen It, Marked Late
  - Reopen These
  - Undo
next:
  - use-the-assignments-calendar
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - click role=tab[name="Bulk Edit"]
    alt: The Assignments page, with Bulk Edit ringed at the top.
  - do:
      - click role=checkbox[name=/^Select Light Refraction Lab/]
      - click role=checkbox[name=/^Select Plate Boundaries Explainer/]
    alt: Bulk Edit, with Light Refraction Lab ticked and the box beside Plate Boundaries Explainer ringed.
  - do:
      - click role=button[name="Dates…"]
      - hover role=menuitem[name="All Dates 1 Week Later"]
      - click role=menuitem[name="All Dates 1 Week Later"]
    alt: The Dates menu open above the two ticked rows, with All Dates 1 Week Later ringed.
    crop: role=main
    done:
      see: text=Moved all dates 1 week later for 2 assessments.
      alt: The two rows with later dates, and a message offering Undo.
  - do:
      - click role=button[name="Late Work…"]
      - hover role=menuitem[name="Until End of Term"]
      - click role=menuitem[name="Until End of Term"]
    alt: The Late Work menu open, with Until End of Term ringed.
    crop: role=main
    done:
      see: role=row[name=/Plate Boundaries Explainer/] >> role=button[name=/Until End of Term|Until (Jan|Feb|Mar|Apr|May|Jun)/]
      alt: The two ticked rows with their new Late Work setting.
  - do:
      - click role=checkbox[name="Closed"]
    alt: Bulk Edit, with the Closed filter ringed above the list.
  - do:
      - click role=button[name="Reopen It, Marked Late"]
    alt: The one closed assessment listed, with Reopen It, Marked Late ringed.
    done:
      see: text=Reopened 1 assessment, Marked Late.
      alt: An empty list of closed assessments and a message that one assessment was reopened.
video: edit-many-assessments-at-once.mp4
length: 0:53
scenes:
  - say: 'In Assignments, the dates of several assessments can be changed at once. Choose Bulk Edit at the top.'
    steps:
      - point role=link[name="Assignments"] @Assignments
      - click role=tab[name="Bulk Edit"] @Edit
  - say: 'Each assessment is a row. Tick the rows to change. Here, they are Light Refraction Lab and Plate Boundaries Explainer.'
    steps:
      - click role=checkbox[name=/^Select Light Refraction Lab/] @Lab
      - click role=checkbox[name=/^Select Plate Boundaries Explainer/] @Explainer
  - say: 'Buttons for the ticked rows appear above the list. Choose Dates, then All Dates 1 Week Later.'
    steps:
      - click role=button[name="Dates…"] @Dates
      - click role=menuitem[name="All Dates 1 Week Later"] @Later
  - say: 'The date assigned, the due date and the last day for late work move together. The list is in date order, so these two rows are now at the top.'
    steps:
      - point role=row[name=/Light Refraction Lab/] @assigned
  - say: 'With the rows still ticked, choose Late Work, then Until End of Term. Students can now send this work until the term ends.'
    steps:
      - click role=button[name="Late Work…"] @Work
      - click role=menuitem[name="Until End of Term"] @Term
  - say: 'If a change is wrong, choose Undo.'
    steps:
      - point role=button[name="Undo"] @wrong
---

1. Choose **Assignments**.
2. Choose **Bulk Edit** at the top.
3. Tick the rows to change, here **Light Refraction Lab** and **Plate Boundaries Explainer**.
4. Choose **Dates…**, then **All Dates 1 Week Later**.

This moves the date assigned, the due date and the last day for late work together. Students see an assessment from its date assigned. **Set Due Date**, in the same menu, gives every ticked row one due date. The list is in date order, so changed rows can move, here to the top.

**Undo** puts a change back. A change made in one row saves at once.

The bar above the ticked rows also sets the category, module, factor and what students send.

## Set Late Work

1. With the rows still ticked, choose **Late Work…**, then what students may send after the due date, here **Until End of Term**.

## Reopen Closed Assessments

1. Tick **Closed** to list only the assessments students cannot send to today.
2. Choose **Reopen It, Marked Late**.

With several closed assessments, the button gives the number, such as **Reopen These** 2, Marked Late, and reopens them all.
