---
title: Write in FullVision
kind: job
section: For Students
order: 4
summary: Work is typed on the student page, or brought in from a Word file, then handed in.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - type
  - typing
  - essay
  - paragraph
  - document
  - Word
  - docx
  - text editor
labels:
  - Assignments
  - To Do
  - Coming Up
  - Hand In Work
  - Write in FullVision
  - Science Fair Proposal
  - Done
  - Saved
  - Hand In
  - Hand In Late
  - Edit
  - Disease Research Poster
  - Choose File
  - Check Writing
next:
  - student-hand-in-work
  - student-check-what-is-due
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^Assignments/]
    alt: The student page, with the Assignments tab ringed at the bottom.
  - do:
      - click role=button[name=/^Coming Up/]
    alt: The Assignments tab under To Do, with Coming Up ringed.
    crop: body
  - do:
      - scroll role=article[name="Science Fair Proposal"] >> role=button[name="Hand In Work"]
      - click role=article[name="Science Fair Proposal"] >> role=button[name="Hand In Work"]
    alt: The Science Fair Proposal card, with Hand In Work ringed.
    crop: body
  - do:
      - click role=button[name="Write in FullVision"]
      - wait 1500
    alt: The Check and Hand In screen, with Write in FullVision ringed.
    crop: body
  - do:
      - fill main >> [contenteditable] | My question is whether light changes how fast a bean plant grows.
      - wait 1500
      - click role=button[name="Done"]
      - wait 1500
    alt: A sentence typed on the writing screen, with Done ringed at the top.
    crop: body
  - do:
      - click role=button[name="Hand In"]
    alt: The writing above the Note for Your Teacher box, with Hand In ringed.
    crop: body
    done:
      see: role=heading[name="Handed In"]
      alt: The Handed In screen for Science Fair Proposal, with the date and time.
  - do:
      - click main >> role=button[name=/Assignments$/]
      - click role=button[name=/^To Do/]
      - scroll role=article[name="Disease Research Poster"] >> role=button[name="Hand In Work"]
      - click role=article[name="Disease Research Poster"] >> role=button[name="Hand In Work"]
    alt: The Disease Research Poster card, with Hand In Work ringed.
    crop: body
  - do:
      - upload main >> input[type=file]:not([capture]) | ios/StudentAppTests/lab.docx
      - wait 4000
    ring: main >> label:has-text("Choose File")
    alt: The Check and Hand In screen, with Choose File ringed.
    crop: body
  - do:
      - scroll role=button[name="Hand In Late"]
      - click role=button[name="Hand In Late"]
    alt: The Check Writing screen showing the words from the Word file, with Hand In Late ringed.
    crop: body
---

1. Choose **Assignments**.
2. If the work is not under **To Do**, choose **Coming Up**.
3. Choose **Hand In Work**, here for **Science Fair Proposal**.
4. Choose **Write in FullVision**.
5. Type the work, then choose **Done**.
6. Choose **Hand In**.

The writing screen shows **Saved** at the top. Before **Hand In**, **Edit** opens the writing again.

## Bring In a Word File

1. In **Assignments**, under **To Do**, choose **Hand In Work**, here for **Disease Research Poster**.
2. Select **Choose File**, then the Word file.
3. On **Check Writing**, read the words, then choose **Hand In Late**.

Before the due date, the button is **Hand In**.
