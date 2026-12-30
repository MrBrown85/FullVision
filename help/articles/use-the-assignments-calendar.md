---
title: Use the Assignments Calendar
kind: job
section: Assignments
order: 5
summary: The Assignments calendar shows a class's assessments as bars on a month, from the date assigned to the due date. Dates and Late Work can be changed there.
checked: 2026-12-29
pages:
  - /assignments
demo: /assignments
keywords:
  - calendar
  - month
  - due dates
  - late work
  - no school
  - pro-d day
labels:
  - Assignments
  - Calendar
  - Light Refraction Lab
  - Due
  - Assigned
  - Late Work
  - Today
  - 1 Week Later
  - No School
  - No School This Day
  - School Is On This Day
  - New Assessment on This Day
  - '28'
  - No Due Date
  - Hide From Calendar
  - Hidden
  - Show All
  - Undo
next:
  - edit-many-assessments-at-once
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - click role=tab[name="Calendar"]
    alt: The Assignments page, with Calendar ringed at the top.
  - do:
      - scroll role=button[name="No Due Date"]
      - click role=button[name="No Due Date"]
    alt: The calendar for December, with No Due Date ringed at the foot.
  - do:
      - click role=button[name=/^Light Refraction Lab, Dec 24/]
    alt: A month of assessments as bars, with the bar of Light Refraction Lab ringed.
  - do:
      - fill role=textbox[name="Due"] | 2027-01-05
      - press Enter
    alt: The dates of Light Refraction Lab above the month, with a new date typed in Due and ringed.
    done:
      see: role=button[name=/^Light Refraction Lab, Dec 24 to Jan 5/] >> nth=0
      alt: The month with the bar of Light Refraction Lab running on into the week of January 3, and the Undo arrow beside Today.
  - do:
      - click role=button[name=/^More for Light Refraction Lab/]
      - hover role=menuitem[name=/^1 Week Later/]
      - click role=menuitem[name=/^1 Week Later/]
    alt: The menu of the selected bar, with 1 Week Later ringed.
    crop: role=main
    done:
      see: role=button[name=/^Light Refraction Lab, Dec 31 to Jan 12/] >> nth=0
      alt: The bar of Light Refraction Lab one week later.
  - do:
      - click main >> role=button >> text="28"
      - hover role=menuitem[name="No School This Day"]
      - click role=menuitem[name="No School This Day"]
    alt: The menu of December 28, with No School This Day ringed.
    crop: role=main
    done:
      see: role=button[name="Mon, Dec 28, No School"]
      alt: December 28 shaded and labelled No School.
---

1. On the Dashboard, choose **Assignments**.
2. Choose **Calendar** at the top.
3. To hide pieces without a due date, scroll to the foot and choose **No Due Date**.
4. Select a bar, here **Light Refraction Lab**.
5. Type a new date under **Due**, here January 5, then press Enter.

A bar runs from the date assigned to the due date. The striped part after it is **Late Work**. Dragging a bar moves all of its dates, and dragging the handle at its due date changes that date alone. A dashed line under a selected bar shows all of its late work. While a bar is selected, **Undo** is the arrow button beside **Today**. **Today** returns to this month. The calendar shows nothing about students.

## Move a Piece by a Week

1. With the bar of **Light Refraction Lab** selected, open its ⋯ menu and choose **1 Week Later**.

## Mark a No School Day

1. Choose a day's number, here **28** in December, then **No School This Day**.

Due dates on that day move to the next school day. **School Is On This Day**, in the same menu, moves them back. The menu also has **New Assessment on This Day**.

## Hide Pieces

**Hide From Calendar**, in a bar's menu, hides one piece. A module's name at the foot hides or shows its bars. To bring a hidden piece back, choose the **Hidden** button at the foot (here 1 Hidden), then the piece or **Show All**.
