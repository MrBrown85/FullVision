---
title: Hand In a Recording
kind: job
section: For Students
order: 5
summary: A recording is handed in from the assignment that asks for it, as an audio file or a link.
checked: 2027-01-01
pages:
  - /s
window: 390x844
open: /s/#demo-card-rec
keywords:
  - audio
  - voice
  - podcast
  - speaking
  - sound file
  - link
  - YouTube
  - delete
  - withdraw
labels:
  - Assignments
  - To Do
  - Coming Up
  - Hand In Work
  - The Conscription Crisis
  - Choose Audio File
  - Record Here
  - Microphone In Use
  - Try Again
  - Back to Work
  - Continue Recording
  - Your Recording
  - Hand In Recording
  - Add Audio File
  - Withdraw
  - Part 1
  - Delete Part
  - Add Link
  - Recording Link
  - Hand In Link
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
      - scroll role=article[name="The Conscription Crisis"] >> role=button[name="Hand In Work"]
      - click role=article[name="The Conscription Crisis"] >> role=button[name="Hand In Work"]
      - wait 1000
    alt: The Conscription Crisis card, with Hand In Work ringed.
    crop: body
  - do:
      - upload main >> label:has-text("Choose Audio File") >> input | assets/sample-audio/part-1.wav
      - wait 4000
    ring: main >> label:has-text("Choose Audio File")
    alt: The Check and Hand In screen, with Choose Audio File ringed.
    crop: body
  - do:
      - click role=button[name="Hand In Recording"]
      - wait 1500
    alt: Your Recording with one part, with Hand In Recording ringed.
    crop: body
    done:
      see: role=heading[name="Handed In"]
      alt: The Handed In screen for The Conscription Crisis, with the length of the recording.
  - do:
      - click role=button[name="Back to Work"]
      - wait 1500
    alt: The Handed In screen, with Back to Work ringed.
    crop: body
  - do:
      - scroll role=button[name="Withdraw"]
      - click role=button[name="Withdraw"]
      - click role=alertdialog >> role=button[name="Withdraw"]
      - wait 2000
    ring: role=button[name="Withdraw"] >> nth=0
    alt: The Conscription Crisis card handed in, with Withdraw ringed.
    crop: body
  - do:
      - scroll role=button[name="Continue Recording"]
      - click role=button[name="Continue Recording"]
      - wait 1000
    alt: The Conscription Crisis card, with Continue Recording ringed.
    crop: body
  - do:
      - click main >> role=list >> text="Part 1"
      - wait 1000
    ring: role=button[name="Open Part 1"]
    alt: Your Recording, with Part 1 ringed.
    crop: body
  - do:
      - click role=dialog >> role=button[name="Delete Part"]
      - wait 1200
    alt: The choices for Part 1, with Delete Part ringed.
    crop: body
  - do:
      - click role=dialog >> role=button[name="Delete Part"]
      - wait 2000
    alt: The question Delete this part, with Delete Part ringed.
    crop: body
  - do:
      - click [data-act="rec-back"]
      - wait 1000
    alt: Your Recording with no parts, with the arrow at the top left ringed.
    crop: body
  - do:
      - scroll role=article[name="The Conscription Crisis"] >> role=button[name="Hand In Work"]
      - click role=article[name="The Conscription Crisis"] >> role=button[name="Hand In Work"]
      - wait 1000
    alt: The Conscription Crisis card with no recording, with Hand In Work ringed.
    crop: body
  - do:
      - click role=button[name="Add Link"]
      - wait 1000
    alt: The Check and Hand In screen, with Add Link ringed.
    crop: body
  - do:
      - fill role=textbox[name="Recording Link"] | https://youtu.be/abc123def45
      - wait 800
    alt: The Add Link screen, with the Recording Link box ringed.
    crop: body
  - do:
      - click role=button[name="Hand In Link"]
      - wait 2000
    alt: A link typed in, with Hand In Link ringed.
    crop: body
---

1. Choose **Assignments**.
2. If the work is not under **To Do**, choose **Coming Up**.
3. Choose **Hand In Work**, here for **The Conscription Crisis**.
4. Select **Choose Audio File**, then the recording.
5. Choose **Hand In Recording**.

Before handing in, **Add Audio File** adds another part.

The screen also has **Record Here**. If it shows **Microphone In Use**, close other apps using the microphone, then choose **Try Again**.

## Withdraw a Recording

1. After handing in, choose **Back to Work**.
2. On the card, choose **Withdraw**, then **Withdraw** again.

The recording is kept, and can be handed in again.

## Delete a Part

A handed-in recording must be withdrawn first.

1. On the card, choose **Continue Recording**.
2. Choose the part, here **Part 1**.
3. Choose **Delete Part**.
4. Choose **Delete Part** again.

A deleted part cannot be restored.

## Hand In a Link

**Add Link** appears only when no part is added.

1. On **Your Recording**, with no parts, choose the arrow at the top left.
2. Choose **Hand In Work**, here for **The Conscription Crisis**.
3. Choose **Add Link**.
4. Under **Recording Link**, paste the link.
5. Choose **Hand In Link**.

The link must open for anyone who has it.
