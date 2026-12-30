---
title: Hand In Work
kind: job
section: For Students
order: 3
summary: Work is handed in from the Assignments tab, as photos or files, and can be replaced or withdrawn until grading starts.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - submit
  - upload
  - photo
  - camera
  - file
  - PDF
  - late
  - replace
  - undo
  - withdraw
  - note
labels:
  - Assignments
  - To Do
  - Coming Up
  - Hand In Work
  - Science Fair Proposal
  - Use Camera
  - Choose File
  - Add Page or File
  - Hand In
  - Hand In Late
  - Hand In on Paper
  - Back to Assignments
  - Check and Hand In
  - View or Change Work
  - Replace Photos
  - Withdraw
  - Note for Your Teacher
next:
  - student-check-what-is-due
  - student-view-feedback
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^Assignments/]
    alt: The student page, with the Assignments tab ringed at the bottom.
  - do:
      - click role=button[name=/^Coming Up/]
    alt: The Assignments tab, with Coming Up ringed at the top.
    crop: body
  - do:
      - scroll role=article[name="Science Fair Proposal"] >> role=button[name="Hand In Work"]
      - click role=article[name="Science Fair Proposal"] >> role=button[name="Hand In Work"]
    alt: The Science Fair Proposal card, with Hand In Work ringed.
    crop: body
  - do:
      - upload main >> input[type=file]:not([capture]) | assets/sample-work/energy-lab-cece-1.jpg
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
      alt: The Handed In screen, with a blue tick, a small picture of the page, and the date and time.
  - do:
      - click main >> role=button[name=/Assignments$/]
      - click role=button[name="View or Change Work"]
    alt: The Science Fair Proposal card marked Handed In, with View or Change Work ringed.
    crop: body
  - do:
      - click role=button[name="Replace Photos"]
      - wait 800
      - click role=alertdialog >> role=button[name="Replace Photos"]
      - wait 800
    alt: The question Replace Photos, with Replace Photos ringed.
    crop: body
  - do:
      - upload main >> input[type=file]:not([capture]) | assets/sample-work/cell-lab-cece-1.jpg
      - wait 1000
      - click role=button[name="Hand In"]
    alt: The new page added, with Hand In ringed at the bottom.
    crop: body
  - do:
      - click main >> role=button[name=/Assignments$/]
      - click role=button[name="Assignments"]
      - click role=button[name="View or Change Work"]
      - click role=button[name="Withdraw"]
      - wait 800
    alt: The handed-in Science Fair Proposal, with Withdraw ringed beside Replace Photos.
    crop: body
  - do:
      - click role=alertdialog >> role=button[name="Withdraw"]
      - wait 800
    alt: The question Withdraw Work, with Withdraw ringed.
    crop: body
  - do:
      - scroll role=button[name="Hand In Work"]
      - click role=button[name="Hand In Work"]
      - fill role=textbox[name="Note for Your Teacher"] | Page 2 is on paper.
    alt: The Check and Hand In screen, with the Note for Your Teacher box ringed.
    crop: body
  - do:
      - upload main >> input[type=file]:not([capture]) | assets/sample-work/energy-lab-cece-1.jpg
      - wait 1000
      - click role=button[name="Hand In"]
    alt: A note typed and one page added, with Hand In ringed at the bottom.
    crop: body
---

1. Choose **Assignments**.
2. If the work is not under **To Do**, choose **Coming Up**.
3. Choose **Hand In Work**, here for **Science Fair Proposal**.
4. Choose **Use Camera** or **Choose File**. **Add Page or File** adds more.
5. Choose **Hand In**.

**Back to Assignments** closes the Handed In screen.

After the due date, the button on **Check and Hand In** is **Hand In Late**. The card still says **Hand In Work**.

No **Hand In Work** button: the assignment is closed. The card says **Hand In on Paper**.

## Replace Work

The handed-in card stays in **Assignments**, here under **Coming Up**. The number beside **Coming Up** counts only work not handed in yet.

1. On the card, choose **View or Change Work**.
2. Choose **Replace Photos**, then **Replace Photos** again.
3. Add the new photo or file, then choose **Hand In**.

The old photos are deleted when the new ones are handed in. After grading starts, ask the teacher instead.

## Withdraw Work

The handed-in card stays in **Assignments**, here under **Coming Up**.

1. On the card, choose **View or Change Work**, then **Withdraw**.
2. Choose **Withdraw** again.

The photos are deleted and cannot be restored. The assignment can be handed in again.

## Add a Note for the Teacher

1. Choose **Hand In Work**, then type under **Note for Your Teacher**.
2. Add the photo or file, then choose **Hand In**.
