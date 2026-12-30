---
title: Set Up a Reflection
kind: job
section: Student Page and Student Voice
order: 6
summary: A reflection is a short set of questions that students answer on the Reflect tab of their Student Page. It is set up in Class Settings, where the answers also appear.
checked: 2026-12-29
pages:
  - /class-settings
  - /dashboard
demo: /dashboard
keywords:
  - self-assessment
  - exit slip
  - questions
  - student voice
labels:
  - Class Settings
  - Reflect
  - New Reflection
  - Title
  - Question
  - Text
  - Add a Question
  - Choice
  - Rating
  - Date
  - Ranking
  - Likert
  - Heading
  - Preview as a Student
  - Save and Turn On
  - Save, Keep Off
  - 'On'
  - 'Off'
  - See Answers
  - By Student
  - Set a Closing Date
  - Unit 2 Exit Reflection
  - About Me
next:
  - post-bulletins
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=tab[name="Reflect"]
    alt: Class Settings, with the Reflect tab ringed.
    crop: main
  - do:
      - click role=button[name="New Reflection"]
    alt: The list of reflections, with New Reflection ringed.
    crop: role=tabpanel[name="Reflect"]
  - do:
      - fill role=textbox[name="Title"] | Lab Week Reflection
    alt: A new reflection, with the Title box ringed.
    crop: role=tabpanel[name="Reflect"]
  - do:
      - fill role=textbox[name=/^Question/] | What went well in the lab?
    alt: The first question, with the Question 1 box ringed.
    crop: role=tabpanel[name="Reflect"]
  - do:
      - select role=combobox[name=/^Question/] | Text
    alt: The first question typed, with its list of question kinds ringed.
    crop: role=tabpanel[name="Reflect"]
  - do:
      - scroll role=button[name="Save and Turn On"]
      - click role=button[name="Save and Turn On"]
      - wait 800
      - press End
      - wait 800
    alt: The finished question, with Save and Turn On ringed below it.
    crop: role=tabpanel[name="Reflect"]
    done:
      see: role=article[name="Lab Week Reflection"] >> role=button[name="On"][pressed=true]
      alt: The list of reflections, with Lab Week Reflection turned on and no answers yet.
      crop: main
  - do:
      - scroll role=article[name="Unit 2 Exit Reflection"] >> role=button[name="See Answers"]
      - click role=article[name="Unit 2 Exit Reflection"] >> role=button[name="See Answers"]
    alt: The Unit 2 Exit Reflection card, with See Answers ringed.
    crop: role=article[name="Unit 2 Exit Reflection"]
  - do:
      - scroll role=tab[name="By Student"]
      - click role=tab[name="By Student"]
    alt: The answers as a summary, with By Student ringed.
    crop: role=tabpanel[name="Reflect"]
    done:
      see: role=combobox[name="Student"]
      alt: One student's answers, with a list for choosing another student.
      crop: main
video: set-up-a-reflection.mp4
length: 1:00
scenes:
  - say: 'A reflection is a short set of questions for students. To make one, open Class Settings, then choose the Reflect tab.'
    steps:
      - click role=link[name="Class Settings"]
      - click role=tab[name="Reflect"] @tab
  - say: 'Choose New Reflection, and type a name in Title.'
    steps:
      - click role=button[name="New Reflection"]
      - fill role=textbox[name="Title"] | Lab Week Reflection
  - say: 'Type the first question in the Question box. In the list beside it, choose the kind of answer. For a written answer, choose Text.'
    steps:
      - fill role=textbox[name=/^Question/] | What went well in the lab? @first
      - point role=combobox[name=/^Question/] @list
      - select role=combobox[name=/^Question/] | Text @Text
  - say: 'For another question, choose its kind beside Add a Question. Preview as a Student shows how it will look.'
    steps:
      - point text="Add a Question" @kind
      - point role=button[name="Preview as a Student"] @Preview
  - say: 'When it is ready, choose Save and Turn On. Students now see it on the Reflect tab of their Student Page.'
    steps:
      - scroll role=button[name="Save and Turn On"] @When
      - click role=button[name="Save and Turn On"]
      - scroll role=article[name="Lab Week Reflection"] @see
      - point role=article[name="Lab Week Reflection"] >> role=button[name="On"] @Reflect
  - say: 'To read what students wrote, choose See Answers. This reflection has nineteen answers. Anyone who has not answered is named at the top.'
    steps:
      - scroll role=article[name="Unit 2 Exit Reflection"] >> role=button[name="See Answers"] @To
      - click role=article[name="Unit 2 Exit Reflection"] >> role=button[name="See Answers"] @Answers
      - scroll role=tab[name="By Student"] @reflection
      - point text=/^Not Answered/ @Anyone
  - say: 'Choose By Student to read one student at a time.'
    steps:
      - click role=tab[name="By Student"]
---

Students see a reflection only while it is **On**.

1. On the Dashboard, choose **Class Settings**.
2. Choose the **Reflect** tab.
3. Choose **New Reflection**.
4. Type a name in **Title**, here Lab Week Reflection.
5. Type the question in the first **Question** box, here "What went well in the lab?"
6. Beside the **Question** box, in the list that reads **Choice**, choose a kind, here **Text**.
7. Choose **Save and Turn On**.

**Add a Question** adds another: **Choice**, **Text**, **Rating**, **Date**, **Ranking**, **Likert** or **Heading**. **Preview as a Student** shows the reflection before it is saved. **Save, Keep Off** saves it without showing it to students.

The list of reflections also has ready-made ones, such as **About Me**. Choose **On** to show one, or **Off** to take it away from students. A reflection that has been answered cannot be deleted. **Set a Closing Date** ends it on a chosen day.

## See the Answers

1. On a reflection, here **Unit 2 Exit Reflection**, choose **See Answers**. A summary opens, with those who have not answered at the top.
2. Choose **By Student** to read one student's answers at a time.
