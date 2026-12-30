---
title: View Feedback
kind: job
section: For Students
order: 9
summary: Returned work is viewed from the My Learning tab, with the result, the comment and any marked pages.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card-reflect
keywords:
  - marks
  - grade
  - result
  - comment
  - rubric
  - returned
  - reflect
  - reflection
labels:
  - My Learning
  - Cell Microscope Lab
  - Your Rubric
  - Your Work
  - Show Marks
  - Reflect on Feedback
  - 'Yes'
  - Not Sure
  - What Will You Do Next Time?
  - Submit Reflection
  - Submit Question
  - Done
  - Reflection Submitted
  - View Teacher Response
  - Energy Transfer Investigation
  - View Work
next:
  - student-view-my-learning
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^My Learning/]
    alt: The student page, with the My Learning tab ringed at the bottom.
  - do:
      - scroll role=button[name=/^Cell Microscope Lab/]
      - click role=button[name=/^Cell Microscope Lab/]
    alt: The list of work, with Cell Microscope Lab ringed.
    crop: body
    done:
      see: role=region[name="Your Result"]
      alt: The Cell Microscope Lab, with Your Result and the teacher's comment.
  - do:
      - scroll role=button[name="Your Rubric"]
      - click role=button[name="Your Rubric"]
    alt: Returned work, with Your Rubric ringed beside Your Work.
    crop: body
  - do:
      - scroll role=button[name="Your Work"]
      - click role=button[name="Your Work"]
      - scroll role=switch[name="Show Marks"]
      - click role=switch[name="Show Marks"]
    alt: A marked page, with the Show Marks switch ringed under it.
    crop: body
  - do:
      - scroll role=button[name="Reflect on Feedback"]
      - click role=button[name="Reflect on Feedback"]
    alt: The bottom of the returned work, with Reflect on Feedback ringed.
    crop: body
  - do:
      - scroll role=radio[name="Yes"]
      - click role=radio[name="Yes"]
    alt: The question Does the Feedback Make Sense, with Yes ringed.
    crop: body
  - do:
      - scroll textarea#sp-reflect-plan
      - fill textarea#sp-reflect-plan | Label every part.
    alt: The box under What Will You Do Next Time, ringed.
    crop: body
  - do:
      - scroll role=button[name="Submit Reflection"]
      - click role=button[name="Submit Reflection"]
    alt: A plan typed in, with Submit Reflection ringed.
    crop: body
    done:
      see: role=heading[name="Reflection Submitted"]
      alt: The message Reflection Submitted, with Your Plan under it.
  - do:
      - click .sp-reflect-foot [data-act="reflect-back"]
      - wait 800
      - scroll role=button[name="My Learning"]
      - click role=button[name="My Learning"]
      - scroll role=button[name=/^Energy Transfer Investigation/]
      - click role=button[name=/^Energy Transfer Investigation/]
      - scroll role=button[name=/^View Work/]
      - click role=button[name=/^View Work/]
    alt: The Energy Transfer Investigation, with View Work ringed.
    crop: body
    done:
      see: role=button[name="Back"]
      alt: The page of work, full width, with Back at the top.
---

1. Choose **My Learning**.
2. Choose the returned work, here **Cell Microscope Lab**.

## View the Rubric

1. Choose **Your Rubric**.

## View the Marks

1. From the rubric, choose **Your Work**, then scroll to **Show Marks**.

**Show Marks** hides or shows the marks.

## Reflect on Feedback

1. At the bottom, choose **Reflect on Feedback**.
2. If the feedback makes sense, choose **Yes**.
3. Type under **What Will You Do Next Time?**
4. Choose **Submit Reflection**.

**Reflection Submitted** appears. **Done** goes back to the feedback.

If the feedback is unclear, choose **Not Sure**. Type a question, then choose **Submit Question**. **View Teacher Response** shows the teacher's answer.

No **Reflect on Feedback** button: the class does not use it.

## View Work

1. In **My Learning**, choose the work, here **Energy Transfer Investigation**, then **View Work**.
