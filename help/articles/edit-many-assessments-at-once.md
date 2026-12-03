---
title: Edit Many Assessments at Once
section: Assignments
order: 4
summary: Bulk Edit lists a class's assessments as rows, so titles, modules, categories, dates, factors and what students may send can be changed for many at once, with Undo.
checked: 2026-12-02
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
  - Assess
  - Students Send
  - Late Work
  - Yes, Marked Late
  - Until End of Term
  - Until a Day…
  - Closed
  - Reopen It, Marked Late
  - Late Work…
  - Dates…
  - Set Due Date
  - All Dates 1 Day Later
  - All Dates 1 Week Later
  - All Dates 1 Day Earlier
  - All Dates 1 Week Earlier
  - No Due Date
next:
  - use-the-assignments-calendar
shots:
  - file: edit-many-assessments-at-once.jpg
    route: /assignments
    steps:
      - click role=tab[name="Bulk Edit"]
      - wait 400
    clip: 0,100,1440,520
---

Bulk Edit shows one row per assessment. A change in a row is saved at once; rows ticked together are changed together from the bar above the list, and the bar's Undo puts a change back.

![Bulk Edit, with the Students Send and Late Work columns](img/edit-many-assessments-at-once.jpg 'Bulk Edit in a class whose students send work.')

## Open Bulk Edit

On **Assignments**, choose **Bulk Edit** at the top. In a narrower window the views are one button for the view shown (named for it, or its icon alone); choose it, then **Bulk Edit**. **Assess** returns to the assessment cards. The student list is hidden while Bulk Edit is open and returns as it was. The class menu at the left of the top bar shows another class's assessments without leaving Bulk Edit.

## Late Work

In a class whose students send work, **Students Send** says what each piece takes, and **Late Work** says what students may send after its due date:

- **Yes, Marked Late**: work is taken after the due date and marked late.
- **Until End of Term**: work is taken until the last day of the reporting term that holds the due date. It is offered only when a term holds the due date.
- **Until a Day…**: work is taken until the day chosen, which cannot be before the due date.
- No: nothing is taken after the due date.

Late Work is empty for a piece that takes nothing or has no due date. **Closed** appears under it while students cannot send to that piece today.

## Find and Reopen Closed Pieces

The **Closed** filter above the list shows only the pieces students cannot send to today. Above them, **Reopen It, Marked Late** (or Reopen These, for several) sets them all to Yes, Marked Late. Undo puts them back.

## Change Many at Once

Tick the rows to change; the bar above the list shows what can be set for all of them.

- **Late Work…** sets the same Late Work on every ticked row.
- **Dates…** has **Set Due Date**, and **All Dates 1 Day Later**, **All Dates 1 Week Later**, **All Dates 1 Day Earlier** and **All Dates 1 Week Earlier**, which move each row's date assigned, due date and last day for late work together.

A change that moves a date assigned past the end of a reporting term asks first, because it changes which term's grade the work counts in.

The **No Due Date** filter lists the pieces without a due date. To see the same dates on a month, see [Use the Assignments Calendar](use-the-assignments-calendar).
