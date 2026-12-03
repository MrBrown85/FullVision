---
title: Use the Assignments Calendar
section: Assignments
order: 5
summary: The Assignments calendar shows every assessment as a bar from its date assigned to its due date, with the days late work is taken after it. Dates and Late Work can be changed there by dragging or typing.
checked: 2026-12-02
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
  - Assess
  - Bulk Edit
  - Today
  - Assigned to Due
  - Late Work
  - No Due Date
  - Assigned
  - Due
  - Open
  - Undo
  - Reopen, Marked Late
  - Duplicate
  - Module
  - 1 Week Later
  - 1 Week Earlier
  - Remove Due Date
  - Hide From Calendar
  - Delete…
  - No School This Day
  - School Is On This Day
  - New Assessment on This Day
  - Show All
  - Show Less
next:
  - edit-many-assessments-at-once
shots:
  - file: use-the-assignments-calendar.jpg
    route: /assignments
    steps:
      - click role=tab[name="Calendar"]
      - click [data-acal="undated"]
      - scroll .acal-top
      - wait 400
    clip: 0,100,1440,800
---

The Assignments calendar shows a month at a time. Each assessment is a bar from its date assigned to its due date, in its module's colour. It shows nothing about students or their work.

![The Assignments calendar for a month, with pieces in their module colours and late work striped after the due dates, fading after one day where it runs longer than a week](img/use-the-assignments-calendar.jpg 'The calendar, with the pieces that have no due date hidden.')

## Open the Calendar

1. On **Assignments**, choose **Calendar** at the top. In a narrower window the views are one button for the view shown (named for it, or its icon alone); choose it, then **Calendar**.
2. The arrows beside the month's name show the month before or after. **Today** returns to the month holding today.
3. **Assess** returns to the assessment cards, and **Bulk Edit** lists the same assessments as rows. The student list is hidden while the calendar is open and returns as it was.
4. The class menu at the left of the top bar shows another class's calendar, on the same month.

## Read the Bars

- The solid part of a bar runs from the date assigned to the due date (**Assigned to Due** in the key).
- The striped part after it is **Late Work**: the days students may still send work. When late work ends within a week of the due date, the stripe ends on its last day. When it runs longer (Yes, Marked Late, Until End of Term, or an Until day further out), the stripe shows for one day after the due date and fades out across it, and the day late work ends is marked on its own with a rounded end. Yes, Marked Late has no last day to mark. Point to a bar to see its last day. A piece that takes no late work has no stripe.
- A selected bar shows all of its late work as a dashed line along its row: to the Until day, to the term's last day, or to the last day shown for Yes, Marked Late. Selecting a bar moves no other bar.
- A bar with no due date runs on from its date assigned with a dashed end.
- A week shows three rows of bars. When it holds more, the number left out appears under it; select it to open the week, and **Show Less** to close it.
- A line at the end of a day, labelled with the term's name, marks the last day of a reporting term.

## Change Dates

1. Select a bar. It is outlined in every week it crosses, and the row with the month's name shows its title, its **Assigned** and **Due** dates and its **Late Work**. In a narrow window they take a second line under the month's name.
2. Drag the handle at the start of the bar to change the date assigned, the handle at the due date to change the due date, or the handle at the end of the stripe to change the last day for late work. Drag the middle of the bar to move every date together.
3. Or type a date in **Assigned** or **Due**, or choose a setting under **Late Work**. That row stays in sight while the month scrolls, and the dates go when you press Escape or select an empty day. Left and Right arrow keys move a selected handle one day.

A due date moved past the last day for late work makes Late Work Yes, Marked Late. The last day moved back onto the due date makes it No. A change that moves the date assigned past the end of a reporting term asks first, because it changes which term's grade the work counts in.

**Open** opens the assessment's form. Each change is named beside the month's buttons; **Undo** steps back one change at a time. While a bar is selected, **Undo** is the arrow beside **Today**: point to it to see the change it undoes.

## The Bar Menu

Right-click a bar, or press Shift+F10 on a selected bar, for its menu: **Reopen, Marked Late** (only while students cannot send to it), **Open**, **Duplicate**, **Late Work**, **Module**, **1 Week Later**, **1 Week Earlier**, **Remove Due Date**, **Hide From Calendar** and **Delete…**. Items that do not apply to the piece are left out.

## No School Days

Select a weekday's number, or right-click an empty part of the day, and choose **No School This Day**. The day is shaded and labelled No School, and anything due or closing that day moves to the next school day. **School Is On This Day** removes the shading and moves those pieces back, unless one has been changed since. No School days are kept on this computer only.

## Draw a New Assessment

Drag across empty days. The new assessment form opens with the first day as its date assigned and the last as its due date. A day's menu also has **New Assessment on This Day**.

## Hide Pieces

**Hide From Calendar** hides one piece. The foot of the calendar lists the class's modules: select one to hide or show its bars. **No Due Date** hides or shows every piece without a due date. While pieces are hidden, the foot shows how many; its menu lists them (select one to show it again) and **Show All**. What is hidden is kept on this computer only.
