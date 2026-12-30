---
title: Work in a Group
kind: job
section: For Students
order: 6
summary: A group is created or joined from the assignment, then approved by the teacher.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card-team
keywords:
  - team
  - partner
  - pair
  - group code
  - join
  - leave
  - approval
  - share
labels:
  - Assignments
  - To Do
  - Coming Up
  - Hand In Work
  - Science Fair Proposal
  - Work Together
  - Create Group
  - Group Code
  - Waiting for Teacher Approval
  - You Can Start Now
  - Add Work
  - Your Group
  - Leave Group
  - Join Group
  - Check and Hand In
  - Remove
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
      - click role=button[name=/^Coming Up/]
    alt: The Assignments tab under To Do, with Coming Up ringed.
    crop: body
  - do:
      - scroll role=article[name="Science Fair Proposal"] >> role=button[name="Hand In Work"]
      - click role=article[name="Science Fair Proposal"] >> role=button[name="Hand In Work"]
      - wait 800
    alt: The Science Fair Proposal card, with Hand In Work ringed.
    crop: body
  - do:
      - scroll role=button[name="Create Group"]
      - click role=button[name="Create Group"]
      - wait 2000
    alt: The Check and Hand In screen, with Create Group ringed under Work Together.
    crop: body
    done:
      see: role=heading[name="Group Code"]
      alt: The Work Together screen with a four letter Group Code and Waiting for Teacher Approval.
  - do:
      - scroll role=button[name="Leave Group"]
      - click role=button[name="Leave Group"]
      - wait 1200
    alt: The group screen, with Leave Group ringed.
    crop: body
  - do:
      - scroll role=button[name="Join Group"]
      - click role=button[name="Join Group"]
      - wait 1000
    alt: The Check and Hand In screen, with Join Group ringed.
    crop: body
  - do:
      - fill role=textbox[name="Group Code"] | KTVM
      - wait 800
    alt: The Join Group screen, with the Group Code box ringed.
    crop: body
  - do:
      - click role=button[name="Join Group"]
      - wait 2000
    alt: The code typed in, with Join Group ringed.
    crop: body
    done:
      see: role=button[name="Remove Noor Al-Rashid from the group"]
      alt: The group screen listing Noor Al-Rashid, Sam Blackwood and You, waiting for approval.
---

1. Choose **Assignments**.
2. If the work is not under **To Do**, choose **Coming Up**.
3. Choose **Hand In Work**, here for **Science Fair Proposal**.
4. Under **Work Together**, choose **Create Group**.

The others in the group need the **Group Code** on the screen.

## Leave a Group

1. Choose **Leave Group**.

The student leaves the group at once, with no question. The page returns to **Check and Hand In**.

## Join a Group

1. Choose **Join Group**.
2. Under **Group Code**, type the group's code.
3. Choose **Join Group**.

**Remove** beside a name takes that person out of the group at once.

## Waiting for Approval

The page shows **Waiting for Teacher Approval**. Under **You Can Start Now**, **Add Work** adds work before the teacher approves the group. Work added there is shared with the group.

After approval, the message goes away. If the teacher does not approve the group, each member keeps a copy.

To return to the group screen, choose **Your Group** under **Work Together**.
