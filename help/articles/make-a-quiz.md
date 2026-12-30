---
title: Make a Quiz
section: Assignments
order: 10
summary: A quiz is an assessment that students answer on their Student Page. The questions are written on the assessment's own form.
checked: 2026-12-29
pages:
  - /assignments
  - /quizzes
  - /assignments/new
keywords:
  - quiz
  - test
  - questions
  - online
  - tries
  - shuffle
  - preview
labels:
  - Assignments
  - More Ways to Add
  - + New Assessment
  - New Quiz
  - Assignment Title
  - Category
  - Quizzes & Checks
  - Choose Competencies
  - Data Patterns
  - Done
  - Choice
  - Question
  - More hours of light, taller plants
  - No Competency
  - Points
  - Add Question
  - True or False
  - Right Answer
  - 'False'
  - Create Assessment
  - No Answers Yet
  - Date Assigned
  - Evidence by Competency
  - Save as Draft
  - Draft
  - Assign
  - Edit Assessment
  - Quiz Settings
  - Tries
  - Two
  - Save Changes
  - Question Order
  - Shown on Return
  - Corrections
  - After Due Date
  - Preview as a Student
  - Back to Questions
  - Duplicate
  - Type and Choices Locked
  - Undo
next:
  - choose-question-types
  - grade-a-quiz
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - click role=button[name="More Ways to Add"]
      - click role=menuitem[name="New Quiz"]
    alt: The menu under the arrow beside + New Assessment, with New Quiz ringed.
    crop: main
  - do:
      - scroll role=textbox[name="Assignment Title"]
      - fill role=textbox[name="Assignment Title"] | Plant Patterns Quiz
      - select role=combobox[name="Category"] | Quizzes & Checks
    alt: The New Assessment form with the title Plant Patterns Quiz typed, and Category ringed.
    crop: main
  - do:
      - scroll role=button[name=/Choose Competencies/]
      - click role=button[name=/Choose Competencies/]
      - scroll role=checkbox[name=/Data Patterns/]
      - click role=checkbox[name=/Data Patterns/]
      - click role=dialog >> role=button[name="Done"]
    alt: The list of competencies with Data Patterns ticked, and Done ringed.
  - do:
      - scroll role=group[name=/^Question/] >> role=textbox[name="Question"]
      - fill role=textbox[name="Question"] | Which pattern does the data show?
      - fill role=textbox[name=/^Choice A/] | More water, taller plants
      - fill role=textbox[name=/^Choice B/] | More hours of light, taller plants
      - click role=radio[name=/More hours of light, taller plants/]
    alt: Question 1 with its words and two choices typed, and the circle beside the second choice ringed.
    crop: role=region[name="Quiz"]
  - do:
      - scroll role=group[name=/^Question/] >> role=button[name=/No Competency/]
      - click role=group[name=/^Question/] >> role=button[name=/No Competency/]
      - click role=menuitemradio[name=/Data Patterns/]
      - click role=button[name="Done"]
    alt: Question 1 with Data Patterns as its competency and 1 point, and Done ringed.
    crop: role=group[name=/^Question/]
  - do:
      - click role=group[name="Add Question"] >> role=button[name="True or False"]
      - fill role=textbox[name="Question"] | The pattern held for every plant.
      - click role=button[name="False"]
      - click role=button[name="Done"]
    alt: Question 2, a True or False question with False chosen, and Done ringed.
    crop: role=region[name="Quiz"]
  - do:
      - click role=button[name="Create Assessment"]
      - scroll role=link[name="No Answers Yet"]
    alt: The quiz with its two questions listed, and Create Assessment ringed at the foot of the form.
    crop: main
    done:
      see: role=link[name="No Answers Yet"]
      alt: The new quiz at the foot of Assignments, with No Answers Yet beside its dates.
  - do:
      - hover role=link[name="No Answers Yet"]
      - click article:has(a:text-is("No Answers Yet")) >> [aria-haspopup="menu"]
    alt: The new quiz at the foot of the list, with the ⋯ at its right ringed.
    crop: main
  - do:
      - hover role=menuitem[name="Edit Assessment"]
      - click role=menuitem[name="Edit Assessment"]
      - scroll role=region[name="Quiz Settings"]
      - click role=region[name="Quiz Settings"] >> role=button[name=/^Tries/]
      - click role=button[name="Two"]
    alt: Quiz Settings with Tries open, and Two ringed beside One and Unlimited.
    crop: role=region[name="Quiz"]
  - do:
      - click role=button[name="Save Changes"]
      - scroll role=link[name="No Answers Yet"]
    alt: Quiz Settings with Tries set to Two, and Save Changes ringed at the foot of the form.
    crop: main
  - do:
      - click article:has(a:text-is("No Answers Yet")) >> [aria-haspopup="menu"]
      - hover role=menuitem[name="Edit Assessment"]
      - click role=menuitem[name="Edit Assessment"]
      - scroll role=button[name="Preview as a Student"]
      - click role=button[name="Preview as a Student"]
    alt: The quiz's questions on the form, with Preview as a Student ringed.
    crop: role=region[name="Quiz"]
done:
  see: role=button[name="Back to Questions"]
  alt: The preview, with both questions and their choices as students read them.
video: make-a-quiz.mp4
length: 1:19
# Narration and steps for the video: scripts/help-video/build.mjs
scenes:
  - say: 'A quiz is an assessment that students answer on their own page. Open Assignments, select the arrow beside New Assessment, and choose New Quiz.'
    steps:
      - click role=link[name="Assignments"]
      - click role=button[name="More Ways to Add"] @arrow
      - click role=menuitem[name="New Quiz"]
  - say: 'The form opens at its first question. Scroll up to type the title, then choose a category.'
    steps:
      - scroll role=textbox[name="Assignment Title"] @Scroll
      - fill role=textbox[name="Assignment Title"] | Plant Patterns Quiz @title
      - select role=combobox[name="Category"] | Quizzes & Checks @category
  - say: 'Under Choose Competencies, tick what the quiz assesses, here Data Patterns, and choose Done.'
    steps:
      - scroll role=button[name=/Choose Competencies/] @Under
      - click role=button[name=/Choose Competencies/] @Competencies
      - scroll role=checkbox[name=/Data Patterns/] @tick
      - click role=checkbox[name=/Data Patterns/] @Patterns
      - click role=dialog >> role=button[name="Done"] @Done
  - say: 'Now the first question. Type it in the box. Below it, type each choice that students can pick from. Then select the circle beside the right answer.'
    steps:
      - scroll role=group[name=/^Question/] >> role=textbox[name="Question"] @Now
      - fill role=textbox[name="Question"] | Which pattern does the data show? @question
      - fill role=textbox[name=/^Choice A/] | More water, taller plants @Below
      - fill role=textbox[name=/^Choice B/] | More hours of light, taller plants @choice
      - click role=radio[name=/More hours of light, taller plants/] @circle
  - say: 'Open the menu that reads No Competency and pick Data Patterns, so the answer counts toward it. Then choose Done.'
    steps:
      - scroll role=group[name=/^Question/] >> role=button[name=/No Competency/] @Open
      - click role=group[name=/^Question/] >> role=button[name=/No Competency/] @Competency
      - click role=menuitemradio[name=/Data Patterns/] @Patterns
      - click role=button[name="Done"] @Done
  - say: 'Under Add Question, pick another kind. For True or False, type a statement in the box, then choose the right answer below it. Choose Done again.'
    steps:
      - click role=group[name="Add Question"] >> role=button[name="True or False"] @False
      - fill role=textbox[name="Question"] | The pattern held for every plant. @type
      - click role=button[name="False"] @right
      - click role=button[name="Done"] @Done
  - say: 'Evidence by Competency counts the questions. A competency needs three before the quiz suggests a level.'
    steps:
      - point role=region[name="Evidence by Competency"] @Evidence
  - say: 'Choose Create Assessment. The quiz is at the foot of Assignments, ready for students to answer.'
    steps:
      - click role=button[name="Create Assessment"]
      - scroll role=link[name="No Answers Yet"] @foot
      - point role=link[name="No Answers Yet"] @ready
---

A class has quizzes once its Student Page is on: [Turn On the Student Page and Print Cards](turn-on-the-student-page-and-print-cards).

1. Choose **Assignments**.
2. Select **More Ways to Add**, the arrow beside **+ New Assessment**, then choose **New Quiz**.
3. The form opens at its first question. Scroll up. Replace Quiz in **Assignment Title** with a title, here Plant Patterns Quiz. Then choose a **Category**, here **Quizzes & Checks**.
4. Choose + **Choose Competencies**. Tick what the quiz assesses, here **Data Patterns**, then choose **Done**.
5. The first question is a **Choice** question. Type the **Question** and its choices. Then select the circle beside the right answer, here **More hours of light, taller plants**.
6. Open the menu that reads **No Competency** and choose **Data Patterns**. Set the **Points**, then choose **Done**.
7. Under **Add Question**, choose a type, here **True or False**. Type the **Question**, choose the **Right Answer**, here **False**, then choose **Done**.
8. Choose **Create Assessment**. Scroll to the foot of the list: the quiz reads **No Answers Yet**.

Students see the quiz on its **Date Assigned**. **Save as Draft** keeps it from them until **Assign** is chosen.

A competency needs three questions before the quiz suggests a level for it. **Evidence by Competency**, under the questions, counts them.

## Change the Settings

1. Point to the quiz, here the one that reads **No Answers Yet**. Open the ⋯ menu that appears at its right and choose **Edit Assessment**.
2. Scroll to **Quiz Settings**. Select a line, here **Tries**, then a choice, here **Two**.
3. Choose **Save Changes**.

- **Tries:** One, Two or Unlimited. With more than one, the best or the latest try counts.
- **Question Order:** questions and choices are shuffled unless this is changed.
- **Shown on Return:** what students see once the quiz is returned. The grade always shows. Right and wrong, and the right answers, can be turned off.
- **Corrections:** off at first. Students can be allowed to correct wrong answers: see [Let Students Fix Their Quiz Answers](let-students-fix-quiz-answers).
- **After Due Date:** the quiz closes on its due date unless this is changed.

## See It as Students Do

1. Point to the quiz that reads **No Answers Yet**, open its ⋯ menu and choose **Edit Assessment**. Scroll to the questions and choose **Preview as a Student**.

**Back to Questions** closes the preview.

## Change a Quiz Students Have Answered

**Edit Assessment** still opens the questions. An answered question reads **Type and Choices Locked**: its type and its number of choices stay. Its words, points and right answer can change. After **Done**, a line says how many scores change, with **Undo**.

**Duplicate**, in the ⋯ menu, copies a quiz with its dates and no answers. A copy of an assigned quiz is assigned at once. A copy of a **Draft** is a draft.
