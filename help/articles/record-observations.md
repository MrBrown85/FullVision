---
title: Record Observations
kind: job
section: Observations
order: 1
summary: An observation is a short dated record about one or more students, marked as a strength, growth, concern or note. It can carry tags and be linked to an assessment or a competency.
checked: 2026-12-29
pages:
  - /observations
demo: /observations
keywords:
  - anecdotal notes
  - sentence starter
  - follow up
labels:
  - Observations
  - Student
  - Strength
  - Growth
  - Concern
  - Note
  - What did you notice?
  - + Add Tag
  - Collaboration
  - Add
  - Private
  - Show
  - + Starter
  - Asked a great question in class
  - Link
  - + Assessment
  - Plant Growth Quick Check
  - + Competency
  - Follow Up
  - Spoke With Student
  - Resolved
  - Save
  - Open Concerns
  - Not Observed in 3+ Weeks
  - Filter
  - Clear Filters
  - Undo
next:
  - read-the-gradebook
walk:
  - do:
      - click role=link[name="Observations"]
    alt: The Dashboard, with Observations ringed in the bar at the top.
  - do:
      - click text=/^\+ Student$/
      - click role=option[name="Mateo Cruz"]
    alt: The list of students open under Student, with Mateo Cruz ringed.
    crop: main
  - do:
      - click role=button[name="Strength"]
    alt: Mateo Cruz chosen, with Strength ringed among the four types.
    crop: role=region[name="Add Observation"]
  - do:
      - fill [placeholder="What did you notice?"] | Mateo explained the control variable to a partner.
    alt: The empty box under What did you notice, ringed.
    crop: role=region[name="Add Observation"]
  - do:
      - click text="+ Add Tag"
      - scroll role=option[name="Collaboration"]
      - click role=option[name="Collaboration"]
    alt: The list of tags open, with Collaboration ringed.
    crop: main
  - do:
      - click text="Add"
    alt: The finished observation with its student, type and tag, and Add ringed.
    crop: role=region[name="Add Observation"]
    done:
      see: role=heading[name="Today"]
      alt: The new observation at the top of the list, under Today.
      crop: main
  - fresh: true
    do:
      - click text="+ Starter"
      - click text="Asked a great question in class"
    alt: The list of sentence starters, with Asked a great question in class ringed.
    crop: main
  - fresh: true
    do:
      - click role=button[name=/Link$/]
      - click role=option[name="+ Assessment"]
      - scroll role=option[name="Plant Growth Quick Check"]
      - click role=option[name="Plant Growth Quick Check"]
    alt: The list of assessments, with Plant Growth Quick Check ringed.
    crop: main
  - fresh: true
    do:
      - click role=article[name="Ethan Dubois"] >> nth=0 >> role=button[name=/Follow Up$/]
    alt: An observation about Ethan Dubois, with + Follow Up ringed.
    crop: role=article[name="Ethan Dubois"]
  - do:
      - click role=button[name="Spoke With Student"]
      - click text="Save"
    alt: The Follow Up window with Spoke With Student chosen and Save ringed.
    done:
      see: text=1 Follow-Up
      alt: The observation now showing one follow-up.
      crop: role=article[name="Ethan Dubois"]
  - fresh: true
    do:
      - click role=button[name=/^Not Observed in 3\+ Weeks/]
    alt: The student list, with Not Observed in 3+ Weeks ringed above it.
  - do:
      - click role=link[name=/^Amara Osei/]
    alt: The list cut to the students not observed lately, with Amara Osei ringed.
  - fresh: true
    do:
      - click role=button[name="Filter"]
      - click role=checkbox[name="Concern"]
    alt: The filter panel open, with Concern ringed under Type.
    crop: main
done:
  see: 'role=button[name="Remove Filter: Concern"]'
  alt: Concern ticked in the filter panel, with a Concern chip beside the search box.
---

1. Choose **Observations**.
2. Choose + **Student**, then a student, here Mateo Cruz. Shift-click picks more than one.
3. Choose a type: **Strength**, **Growth**, **Concern** or **Note**, here **Strength**.
4. Type the observation under **What did you notice?** Here: Mateo explained the control variable to a partner.
5. For a tag, choose **+ Add Tag**, then the tag, here **Collaboration**.
6. Choose **Add**.

A **Concern** or a **Note** is marked **Private**: never printed or sent home. Its text stays covered until **Show** is chosen, because others may see the screen.

After a concern, the app offers to flag the student. The flag shows beside the name in the student list.

To delete an observation, hold the pointer on it and choose the bin. The message that follows offers **Undo**. If the observation has follow-ups, a message asks first, because they are deleted too.

## Start From a Sentence Starter

1. Choose a student, as above. Choose **+ Starter**, then a starter, here **Asked a great question in class**. Finish with **Add**.

## Link an Assessment

1. Choose a student and type the observation, as above. Choose + **Link**, **+ Assessment**, then the assessment, here **Plant Growth Quick Check** (scroll or search the list). Finish with **Add**.

**+ Competency** links a competency the same way.

## Follow Up

1. On the observation, here the one about Ethan Dubois, choose + **Follow Up**.
2. Choose what happened, here **Spoke With Student**, then **Save**.

Follow-ups never print on a report.

**Open Concerns**, above the list, shows the concerns that have no **Resolved** follow-up.

## Find Who Has Not Been Observed

1. Choose **Not Observed in 3+ Weeks**, above the student list.
2. Choose a student, here Amara Osei, to start an observation about them.

The observations also narrow to that student. To show them all again, choose the × on the name beside the search box. For the whole student list, choose **Not Observed in 3+ Weeks** again.

## Filter the List

1. Choose **Filter**, at the end of the search box, then tick a choice, here **Concern**. **Clear Filters** in the same panel removes every choice.
