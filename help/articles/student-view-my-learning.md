---
title: View My Learning
kind: job
section: For Students
order: 12
summary: The My Learning tab shows the grade so far and the work the teacher has returned.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - grade
  - mark
  - level
  - feedback
  - returned
  - percent
  - letter
  - missing
labels:
  - My Learning
  - You’re at
  - Your Work
  - Cell Microscope Lab
  - What Makes Up Your Grade
  - Waiting for Feedback
  - Missing
next:
  - student-view-feedback
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^My Learning/]
    alt: The student page, with the My Learning tab ringed at the bottom.
    done:
      see: text="You’re at"
      alt: My Learning, with the You’re at card above Your Work.
  - do:
      - click role=button[name=/^Cell Microscope Lab/]
    alt: The Your Work list, with Cell Microscope Lab ringed.
    crop: body
    done:
      see: role=heading[name="Cell Microscope Lab"]
      alt: Cell Microscope Lab open, showing the result and the teacher’s comment.
---

1. Choose **My Learning**. The level is shown under **You’re at**.
2. Under **Your Work**, choose the work, here **Cell Microscope Lab**.

A blue dot shows work that is new.

No grade at the top: the teacher has turned it off for the class. **Your Work** is still listed.

## Letter Grades

Some classes show a letter and percent at the top. **What Makes Up Your Grade** lists each category and how much it counts.

## Work Without a Result

Handed-in work shows **Waiting for Feedback**. Work that was not handed in can show **Missing**.
