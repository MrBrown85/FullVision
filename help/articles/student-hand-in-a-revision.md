---
title: Hand In a Revision
kind: job
section: For Students
order: 10
summary: Work returned for revision is handed in again from the Assignments tab.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card-revise
keywords:
  - redo
  - resubmit
  - needs revision
  - revise
  - again
  - compare
  - first version
labels:
  - Assignments
  - Revise by
  - Hand In Revision
  - Use Camera
  - Choose File
  - Write in FullVision
  - Hand In
  - View Feedback
  - My Learning
  - How Vaccines Work
  - Compare Versions
next:
  - student-hand-in-work
  - student-view-feedback
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^Assignments/]
    alt: The student page, with the Assignments tab ringed at the bottom.
  - do:
      - click role=button[name="Hand In Revision"]
    alt: The Cell Microscope Lab card with the teacher's request and Hand In Revision ringed.
    crop: body
  - do:
      - upload main >> input[type=file]:not([capture]) | assets/sample-work/cell-lab-cece-1.jpg
      - wait 1000
    ring: main >> label:has-text("Choose File")
    alt: The Check and Hand In screen, with Choose File ringed under Use Camera.
    crop: body
  - do:
      - click role=button[name="Hand In"]
    alt: One page added, with Hand In ringed at the bottom.
    crop: body
    done:
      see: role=heading[name="Handed In"]
      alt: The Handed In screen, with a small picture of the page and the date and time.
  - do:
      - click main [data-act="send-done"]
      - click role=navigation >> role=button[name=/^My Learning/]
      - scroll role=button[name=/^How Vaccines Work/]
      - click role=button[name=/^How Vaccines Work/]
    alt: The list of work, with How Vaccines Work ringed.
    crop: body
  - do:
      - scroll role=button[name="Compare Versions"]
      - click role=button[name="Compare Versions"]
    alt: The returned work, with Compare Versions ringed.
    crop: body
    done:
      see: role=heading[name="Compare Versions"]
      alt: The first version and the revision side by side, with the levels before and after.
---

1. Choose **Assignments**.
2. On the **Revise by** card, choose **Hand In Revision**.
3. Choose **Use Camera** or **Choose File**.
4. Choose **Hand In**.

**Hand In** stays grey until a page is added. Typed work is revised with **Write in FullVision** instead.

The card says what to fix. **View Feedback** shows the result so far.

## Compare Versions

Versions can be compared after the revision is returned.

1. In **My Learning**, choose the work, here **How Vaccines Work**.
2. Choose **Compare Versions**.
