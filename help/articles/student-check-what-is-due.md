---
title: Check What Is Due
kind: job
section: For Students
order: 2
summary: The Assignments tab lists work to do and work coming up, with due dates, handouts and rubrics.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - due date
  - homework
  - to do
  - missing
  - closed
  - late
  - handout
  - print
  - rubric
labels:
  - Assignments
  - To Do
  - Coming Up
  - Proposal Planner
  - Save or Print
  - Save to Phone
  - Print
  - Cancel
  - View Rubric
  - In 4 Days
  - Due Today
  - Not Handed In Yet
  - Handed In
  - Missing
  - Closed
  - Hand In on Paper
next:
  - student-hand-in-work
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^Assignments/]
    alt: The student page, with the Assignments tab ringed at the bottom.
  - do:
      - point role=button[name=/^To Do/]
    alt: The Assignments tab, with To Do ringed above the cards.
    crop: body
  - do:
      - click role=button[name=/^Coming Up/]
    alt: The Assignments tab, with Coming Up ringed at the top.
    crop: body
    done:
      see: role=article[name="Science Fair Proposal"]
      alt: Coming Up, with the Science Fair Proposal card marked In 4 Days.
  - do:
      - click role=button[name=/^To Do/]
      - click role=button[name=/^Coming Up/]
    alt: The Assignments tab, with Coming Up ringed for the handout.
    crop: body
  - do:
      - click role=button[name=/^Proposal Planner, page 1/]
    alt: The Science Fair Proposal card, with the first page of Proposal Planner ringed.
    crop: body
  - do:
      - click role=button[name="Save or Print"]
      - wait 1200
    alt: The first page of Proposal Planner, with Save or Print ringed.
    crop: body
  - do:
      - click role=dialog >> role=button[name="Cancel"]
      - wait 1000
    alt: The Save or Print panel with Save to Phone, Print and Cancel, and Cancel ringed.
    crop: body
  - do:
      - click [data-act="handout-close"]
    alt: The first page of Proposal Planner, with the arrow at the top left ringed.
    crop: body
  - do:
      - click role=button[name=/^To Do/]
      - click role=button[name=/^Coming Up/]
    alt: The Assignments tab, with Coming Up ringed for the rubric.
    crop: body
  - do:
      - scroll role=button[name="View Rubric"]
      - click role=button[name="View Rubric"]
    alt: The Science Fair Proposal card, with View Rubric ringed.
    crop: body
    done:
      see: role=heading[name="Rubric"]
      alt: The rubric for Science Fair Proposal, with the four levels for Testable Question and Plan.
  - do:
      - click main >> role=button[name="Assignments"]
    alt: The rubric, with Assignments ringed at the top left.
    crop: body
---

1. Choose **Assignments**.
2. Under **To Do**, read the top of each card.
3. For work due later, choose **Coming Up**.

## Open a Handout

1. If the work is not under **To Do**, choose **Coming Up**.
2. On the card, choose a page, here **Proposal Planner**.
3. To keep a copy, choose **Save or Print**.
4. Choose **Save to Phone** or **Print**, or **Cancel**.
5. To go back to **Assignments**, choose the arrow at the top left.

**Save or Print** opens a panel. While it is open, the arrow does not work.

## View a Rubric

1. If the work is not under **To Do**, choose **Coming Up**.
2. On the card, choose **View Rubric**.
3. To go back, choose **Assignments**, the arrow at the top left.

## What a Card Says

- **In 4 Days**: the work is due in 4 days.
- **Due Today**: the work is due today.
- **Not Handed In Yet**: the due date has passed.
- **Handed In**: the work is handed in.
- **Missing**: the teacher has marked the work missing.
- **Closed**: the work can no longer be handed in here.

The card of a closed assignment can say **Hand In on Paper**.
