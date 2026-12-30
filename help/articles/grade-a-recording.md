---
title: Grade a Recording
kind: job
section: Assignments
order: 6
summary: A recording is spoken work that a student hands in. It is played and graded on one screen, beside the rubric.
checked: 2026-12-29
pages:
  - /assignments
demo: /dashboard
keywords:
  - audio
  - oral
  - presentation
  - podcast
  - playback speed
  - transcript
labels:
  - Assignments
  - Plate Boundaries Explainer
  - Grade Submissions
  - Play
  - Research Quality
  - Critical Analysis
  - Presentation
  - Proficient
  - Done
  - To Grade
  - Return
  - Draft
  - Comments on the Recording
  - 1.5×
  - 2×
  - Skip Silence
  - Voice Boost
  - Comment
  - No Criterion
  - Transcript
  - None Sent
  - Make a Transcript Here
  - Next Student
  - Listen to All
  - Next
next:
  - return-grades
  - comment-on-student-writing
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - scroll main >> role=button[name="Plate Boundaries Explainer"]
      - click main >> role=button[name="Plate Boundaries Explainer"]
    alt: The list of assessments, with Plate Boundaries Explainer ringed.
    crop: main
  - do:
      - click role=article[name="Plate Boundaries Explainer"] >> role=button[name=/^Grade Submissions/]
    alt: Plate Boundaries Explainer open, with Grade Submissions ringed.
    crop: main
  - do:
      - click role=dialog >> role=button[name="Play"]
    alt: Amara Osei's recording beside the rubric, with the play button ringed.
    crop: role=dialog
  - do:
      - click role=dialog >> role=group[name="Research Quality"] >> role=button[name="Proficient"]
      - click role=dialog >> role=group[name="Critical Analysis"] >> role=button[name="Proficient"]
      - scroll role=dialog >> role=group[name="Presentation"]
      - click role=dialog >> role=group[name="Presentation"] >> role=button[name="Proficient"]
    alt: The rubric, with Proficient chosen on two criteria and ringed on the third, Presentation.
    crop: role=dialog
    done:
      see: role=dialog >> role=group[name="Presentation"] >> role=button[name="Proficient"][pressed=true]
      alt: The recording with a level chosen for each criterion and the grade at the foot of the screen.
      crop: role=dialog
  - do:
      - click role=dialog >> role=button[name="Next Student"]
    alt: The top of the grading screen, with the arrow to the next student ringed.
    crop: role=dialog
  - do:
      - hover role=dialog >> role=button[name="Play"]
      - click role=dialog >> role=button[name="Done"]
    alt: The grading screen, with Done ringed at the top right.
    crop: role=dialog
  - do:
      - click role=article[name="Plate Boundaries Explainer"] >> role=button[name=/^Grade Submissions/]
      - click role=dialog >> role=button[name="1.5×"]
    alt: The bar above the recording, with 1.5× ringed beside Skip Silence and Voice Boost.
    crop: role=dialog
  - do:
      - click role=dialog >> role=button[name=/^Comment at/]
    alt: The recording, with the Comment at button ringed.
    crop: role=dialog
  - do:
      - click role=option[name="No Criterion"]
    alt: The list of criteria, ringed, ending with No Criterion.
    ring: role=listbox[name="Tag a Criterion"]
    crop: role=dialog
  - do:
      - fill role=dialog >> role=textbox[name=/^Comment at/] | Clear example of a boundary.
    alt: A new comment under the recording, with its box ringed.
    crop: role=dialog
  - do:
      - click role=dialog >> role=button[name="Transcript"]
    alt: The foot of the recording, with Transcript ringed.
    crop: role=dialog
  - do:
      - click role=dialog >> role=button[name="Done"]
      - scroll role=article[name="Plate Boundaries Explainer"] >> role=button[name="Listen to All"]
      - click role=article[name="Plate Boundaries Explainer"] >> role=button[name="Listen to All"]
    alt: Plate Boundaries Explainer, with Listen to All ringed.
    crop: main
    done:
      see: role=button[name="Next"]
      alt: A small player at the foot of the screen, giving the student's name and a Next button.
video: grade-a-recording.mp4
length: 1:01
scenes:
  - say: 'A recording is spoken work that a student hands in. To grade one, choose Assignments.'
    steps:
      - click role=link[name="Assignments"] @Assignments
  - say: 'Select the assessment, here Plate Boundaries Explainer. Then choose Grade Submissions.'
    steps:
      - scroll main >> role=button[name="Plate Boundaries Explainer"] @Select
      - click main >> role=button[name="Plate Boundaries Explainer"] @Explainer
      - click role=article[name="Plate Boundaries Explainer"] >> role=button[name=/^Grade Submissions/] @Submissions
  - say: 'The recordings still to be graded open one at a time, beside the rubric. Choose Play to listen.'
    steps:
      - click role=dialog >> role=button[name="Play"] @Play
  - say: 'Select a level for each criterion. Here it is Proficient for Research Quality, Critical Analysis and Presentation.'
    steps:
      - click role=dialog >> role=group[name="Research Quality"] >> role=button[name="Proficient"] @Proficient
      - click role=dialog >> role=group[name="Critical Analysis"] >> role=button[name="Proficient"] @Quality
      - scroll role=dialog >> role=group[name="Presentation"] @Analysis
      - click role=dialog >> role=group[name="Presentation"] >> role=button[name="Proficient"] @Presentation
  - say: 'Each level chosen while the recording plays is marked at that time, under Comments on the Recording.'
    steps:
      - point role=dialog >> text="Comments on the Recording" @time
  - say: 'The grade saves as a draft. Return & Next, at the foot of the screen, sends it to the student.'
    steps:
      - point role=dialog >> role=button[name=/^Return/] @Return
  - say: 'The arrow beside the name, Next Student, opens the next recording. When the grading is finished, choose Done to close the screen.'
    steps:
      - point role=dialog >> role=button[name="Next Student"] @beside
      - point role=dialog >> role=button[name="Done"] @finished
---

1. Choose **Assignments**.
2. Scroll to the assessment, here **Plate Boundaries Explainer**, and select it.
3. Choose **Grade Submissions**. The button also shows an estimated time. The recordings still to be graded open one at a time.
4. Choose **Play**. Any time over the length limit shows beside the clock.
5. Select a level for each criterion, here **Proficient** for **Research Quality**, **Critical Analysis** and **Presentation**.
6. Choose the arrow beside the name, **Next Student**, for the next recording.
7. Choose **Done** to close the screen.

The grade saves as **Draft**. **Return**, at the foot of the grading screen, sends it to the student.

A level chosen while the recording plays is marked at that time under **Comments on the Recording**. Words can be typed there, or the marker deleted.

## Change the Speed

1. On **Plate Boundaries Explainer**, choose **Grade Submissions**, then **1.5×** or **2×**. **Skip Silence** and **Voice Boost** are beside them.

## Comment at a Point in the Recording

1. At the right point in the recording, choose **Comment**. The button shows the time.
2. Choose a criterion, or **No Criterion**.
3. Type the **Comment**, here "Clear example of a boundary." The new box reads "Your comment at" and the time.

## Read the Transcript

1. Choose **Transcript**. **None Sent** means the student sent no transcript. **Make a Transcript Here** is under it.

## Listen to the Recordings Still to Grade

1. Choose **Done**, then **Listen to All** on **Plate Boundaries Explainer**. The recordings still to be graded play one after another. **Next** skips ahead.

After the steps above, only Tyler Rowe's recording is left to play.
