---
title: Answer a Reflection
kind: job
section: For Students
order: 11
summary: A reflection is answered and submitted from the Reflect tab.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - reflect
  - questionnaire
  - questions
  - goal
  - Core Competency
  - submit
labels:
  - Reflect
  - Open Now
  - Start
  - November Reflection
  - Next
  - A strength
  - Submit Reflection
  - Unit 2 Exit Reflection
  - Back
  - Back to Page
  - About Me
  - Done
  - Coming Up
next:
  - student-view-my-learning
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^Reflect/]
    alt: The student page, with the Reflect tab ringed at the bottom.
  - do:
      - click main >> text="November Reflection" >> xpath=.. >> role=button[name="Start"]
    alt: The Reflect tab, with Start ringed under November Reflection.
    crop: body
  - do:
      - fill role=textbox[name="A strength"] | Listening
      - click role=button[name=/^Next/]
    alt: The first page of questions, with one answer typed and Next ringed.
    crop: body
  - do:
      - click role=button[name="Submit Reflection"]
    alt: The last page of questions, with Submit Reflection ringed.
    crop: body
    done:
      see: role=heading[name="Submitted"]
      alt: The Submitted screen, with the Back to Page button.
---

1. Choose **Reflect**.
2. Under **Open Now**, choose **Start**, here for **November Reflection**.
3. Answer the questions, here **A strength**, then choose **Next**.
4. Choose **Submit Reflection**.

**Next** also names the next page, here "Next: My Goals". **Back** goes to the page before.

**Back to Page** closes the Submitted screen.

A red star shows a question that must be answered, as in **Unit 2 Exit Reflection**.

## Done and Coming Up

**Done** shows an earlier reflection and its date, here **About Me**. **Coming Up** shows when the next one opens.
