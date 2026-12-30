---
title: Edit Many Assessments at Once
kind: job
section: Assignments
order: 4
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
      alt: An empty list of closed pieces and a message that one assessment was reopened.
---

1. On the Dashboard, choose **Assignments**.
2. Choose **Bulk Edit** at the top.
3. Tick the rows to change, here **Light Refraction Lab** and **Plate Boundaries Explainer**.
4. Choose **Dates…**, then **All Dates 1 Week Later**.

The list is in date order, so the changed rows can move, here to the top.

This moves the date assigned, the due date and the last day for late work together. Students see an assessment from its date assigned. **Set Due Date**, in the same menu, gives every ticked row one due date.

**Undo** puts a change back. A change typed or chosen in one row saves at once. The bar above the ticked rows also sets the category, module, factor and what students send.

## Set Late Work

1. With the rows still ticked, choose **Late Work…**, then what students may send after the due date, here **Until End of Term**.

## Reopen Closed Pieces

1. Tick **Closed** to list only the pieces students cannot send to today.
2. Choose **Reopen It, Marked Late**.

With several closed pieces the button gives the number, such as **Reopen These** 2, Marked Late, and reopens them all.
