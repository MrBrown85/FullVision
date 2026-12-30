---
title: Choose Question Types
section: Assignments
order: 11
summary: A quiz can mix eight types of question, and a passage with questions under it. Each type has its own way of setting the right answer.
checked: 2026-12-29
pages:
  - /assignments
  - /assignments/new
keywords:
  - quiz
  - multiple choice
  - short answer
  - true or false
  - number
  - unit
  - fractions
  - written answer
  - essay
  - cloze
  - matching
  - ordering
  - sequencing
  - reading passage
  - picture
  - graph
  - descriptors
labels:
  - Assignments
  - More Ways to Add
  - + New Assessment
  - New Quiz
  - Choose Competencies
  - Data Patterns
  - Done
  - No Competency
  - Add Question
  - Cancel
  - Discard
  - Choice
  - Question
  - Centimetres
  - Add Choice
  - Multiple Answers
  - Short Answer
  - Accepted Answers
  - Add Accepted Answer
  - Test an Answer
  - Right
  - Other Answers
  - Wrong
  - To Assess
  - Spelling
  - True or False
  - Right Answer
  - 'False'
  - Number
  - Unit
  - Within
  - Unit Required
  - Fractions Accepted
  - Text
  - Assessed By
  - Level
  - Points
  - Descriptors
  - Long Answer
  - Fill in the Blanks
  - Sentence
  - Blanks
  - Word Bank
  - Matching
  - Prompt
  - Match
  - Add Pair
  - Add Extra Match
  - Extra Matches
  - Matches Can Repeat
  - Each Pair
  - All or Nothing
  - Ordering
  - Right Order
  - Add Item
  - Partial Credit
  - Passage
  - Title
  - Add a Question Under This Passage
  - Questions Under This Passage
  - Add Picture
  - Choose Picture
  - Description for Screen Readers
next:
  - make-a-quiz
  - grade-a-quiz
walk:
  - do:
      - click role=link[name="Assignments"]
      - click role=button[name="More Ways to Add"]
      - click role=menuitem[name="New Quiz"]
    alt: Assignments, with New Quiz ringed in the menu under the arrow beside + New Assessment.
  - do:
      - scroll role=button[name=/Choose Competencies/]
      - click role=button[name=/Choose Competencies/]
      - scroll role=checkbox[name=/Data Patterns/]
      - click role=checkbox[name=/Data Patterns/]
      - click role=dialog >> role=button[name="Done"]
    alt: The list of competencies with Data Patterns ticked, and Done ringed.
  - do:
      - scroll role=group[name=/^Question/] >> role=textbox[name="Question"]
      - fill role=textbox[name="Question"] | Which unit is plant height measured in?
      - fill role=textbox[name=/^Choice A/] | Grams
      - fill role=textbox[name=/^Choice B/] | Centimetres
      - click role=radio[name=/Centimetres/]
    alt: A Choice question with two choices typed, and the circle beside Centimetres ringed.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="Short Answer"]
      - click role=group[name="Add Question"] >> role=button[name="Short Answer"]
      - scroll role=group[name="Accepted Answers"]
      - fill role=textbox[name="Question"] | What is the green pigment in leaves called?
      - fill role=group[name="Accepted Answers"] >> role=textbox | chlorophyll
      - point role=group[name="Accepted Answers"] >> role=textbox
    alt: A Short Answer question, with chlorophyll typed and ringed under Accepted Answers.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=textbox[name="Test an Answer"]
      - fill role=textbox[name="Test an Answer"] | Chlorophyll
      - point role=textbox[name="Test an Answer"]
    alt: Chlorophyll typed in Test an Answer, with Right beside it.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="True or False"]
      - click role=group[name="Add Question"] >> role=button[name="True or False"]
      - scroll role=button[name="False"]
      - fill role=textbox[name="Question"] | The pattern held for every plant.
      - click role=button[name="False"]
    alt: A True or False question, with False ringed under Right Answer.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="Number"]
      - click role=group[name="Add Question"] >> role=button[name="Number"]
      - scroll role=textbox[name="Right Answer"]
      - fill role=textbox[name="Question"] | A seedling grows 3/4 cm each day. How much does it grow in 3 days?
      - fill role=textbox[name="Right Answer"] | 2.25
      - fill role=textbox[name="Unit"] | cm
      - point role=textbox[name="Unit"]
    alt: A Number question with 2.25 as its Right Answer, and the unit cm ringed.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="Text"]
      - click role=group[name="Add Question"] >> role=button[name="Text"]
      - scroll role=button[name="Level"]
      - fill role=textbox[name="Question"] | What would you test next to be more sure?
      - click role=button[name="Level"]
    alt: A Text question, with Level ringed beside Points under Assessed By.
    crop: role=group[name=/^Question/]
    done:
      see: role=group[name="Descriptors"]
      alt: The Text question assessed by level, with a descriptor for each of the four levels.
      crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="Fill in the Blanks"]
      - click role=group[name="Add Question"] >> role=button[name="Fill in the Blanks"]
      - scroll role=textbox[name="Sentence"]
      - fill role=textbox[name="Question"] | Fill in the blanks about how plants make food.
      - fill role=textbox[name="Sentence"] | Plants make food through [photosynthesis] in the [chloroplasts].
      - point role=textbox[name="Sentence"]
    alt: A sentence with photosynthesis and chloroplasts in square brackets, and the two blanks listed under it.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="Matching"]
      - click role=group[name="Add Question"] >> role=button[name="Matching"]
      - scroll role=button[name=/Add Pair/]
      - fill role=textbox[name="Question"] | Match each tool to what it measures.
      - fill role=textbox[name=/^Prompt 1/] | Ruler
      - fill role=textbox[name=/^Match for prompt 1/] | Length
      - fill role=textbox[name=/^Prompt 2/] | Balance
      - fill role=textbox[name=/^Match for prompt 2/] | Mass
      - point role=textbox[name=/^Match for prompt 2/]
    alt: A Matching question that pairs Ruler with Length and Balance with Mass, the last match ringed.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=button[name=/Add Extra Match/]
      - click role=button[name=/Add Extra Match/]
      - fill role=group[name="Extra Matches"] >> role=textbox | Volume
      - point role=group[name="Extra Matches"] >> role=textbox
    alt: The Matching question with Volume ringed under Extra Matches.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="Ordering"]
      - click role=group[name="Add Question"] >> role=button[name="Ordering"]
      - scroll role=group[name="Right Order"]
      - fill role=textbox[name="Question"] | Put these in order from the shortest wavelength to the longest.
      - fill role=group[name="Right Order"] >> li:nth-child(1) input | X-rays
      - fill role=group[name="Right Order"] >> li:nth-child(2) input | Radio waves
      - point role=group[name="Right Order"]
    alt: An Ordering question with X-rays first and Radio waves second, the list ringed.
    crop: role=group[name=/^Question/]
  - do:
      - scroll role=group[name="Add Question"] >> role=button[name="Passage"]
      - click role=group[name="Add Question"] >> role=button[name="Passage"]
      - scroll role=group[name="Passage"] >> role=textbox[name="Text"]
      - fill role=textbox[name="Title"] | The Bean Plant Trial
      - fill role=group[name="Passage"] >> role=textbox[name="Text"] | A class grew bean plants in two trays for three weeks. Tray A sat by the window and Tray B sat in a dark corner.
      - click role=button[name=/Add a Question Under This Passage/]
    alt: A passage with its title and text typed, and + Add a Question Under This Passage ringed.
    crop: role=group[name="Passage"]
  - do:
      - scroll role=button[name="Add Picture"]
      - click role=button[name="Add Picture"]
    alt: An open question, with Add Picture ringed at its top.
    crop: role=group[name=/^Question/]
done:
  see: role=group[name="Add Picture"]
  alt: The box for a picture on the question, with Choose Picture in it.
  crop: role=group[name=/^Question/]
video: choose-question-types.mp4
length: 1:07
scenes:
  - say: 'A quiz can mix eight types of question. In Assignments, select the arrow beside New Assessment, then choose New Quiz.'
    steps:
      - click role=link[name="Assignments"]
      - click role=button[name="More Ways to Add"] @arrow
      - click role=menuitem[name="New Quiz"]
  - say: 'The first question is a Choice question. Type the question, then the choices.'
    steps:
      - scroll role=group[name=/^Question/] >> role=textbox[name="Question"] @first
      - fill role=textbox[name="Question"] | Which unit is plant height measured in? @Type
      - fill role=textbox[name=/^Choice A/] | Grams @choices
      - fill role=textbox[name=/^Choice B/] | Centimetres @choices
  - say: 'Select the circle beside the right answer.'
    steps:
      - click role=radio[name=/Centimetres/] @circle
  - say: 'The other types are under Add Question. Here, choose Short Answer.'
    steps:
      - scroll role=group[name="Add Question"] @other
      - point role=group[name="Add Question"] @under
      - click role=group[name="Add Question"] >> role=button[name="Short Answer"] @Answer
  - say: 'Type the question, then the answer under Accepted Answers.'
    steps:
      - scroll role=group[name="Accepted Answers"] @Type
      - fill role=textbox[name="Question"] | What is the green pigment in leaves called? @question
      - fill role=group[name="Accepted Answers"] >> role=textbox | chlorophyll @Answers
  - say: 'To see how an answer would be scored, type it in Test an Answer. This one has a capital letter, and it is still Right.'
    steps:
      - scroll role=textbox[name="Test an Answer"] @see
      - fill role=textbox[name="Test an Answer"] | Chlorophyll @Test
      - point role=textbox[name="Test an Answer"] @still
  - say: "For an answer in the student's own words, choose Text. The teacher scores every Text answer."
    steps:
      - scroll role=group[name="Add Question"] >> role=button[name="Text"] @For
      - click role=group[name="Add Question"] >> role=button[name="Text"] @Text
      - scroll role=textbox[name="Question"] @teacher
      - fill role=textbox[name="Question"] | What would you test next to be more sure? @teacher
  - say: 'Passage is for a reading with questions under it. Those questions can be any type.'
    steps:
      - scroll role=group[name="Add Question"] @Passage
      - point role=group[name="Add Question"] >> role=button[name="Passage"] @reading
  - say: 'The steps on this page show how to set the right answer for every type.'
    steps:
      - point role=group[name="Add Question"] @right
---

Each type is added while a quiz is being made. For the rest of the form, see [Make a Quiz](make-a-quiz). All the types can be tried in one new quiz, in the order below. To close it without saving, choose **Cancel**, then **Discard**.

1. Choose **Assignments**. Select **More Ways to Add**, the arrow beside **+ New Assessment**, then choose **New Quiz**.
2. Scroll up and choose + **Choose Competencies**. Tick what the quiz assesses, here **Data Patterns**, then choose **Done**.

The first question is open. The other types are under **Add Question**, below it.

## Choice

1. The first question is a **Choice** question. Type the **Question** and its choices, then select the circle beside the right answer, here **Centimetres**.

**Add Choice** adds another. For more than one right answer, choose **Multiple Answers**. A student then gets the points only for every right choice and no wrong one.

## Short Answer

1. Under **Add Question**, choose **Short Answer**. Type the **Question**, then the answer under **Accepted Answers**.
2. Type an answer in **Test an Answer** to see how it would be scored, here **Right**.

**Add Accepted Answer** adds another way to say it, such as CO2 for carbon dioxide. **Other Answers** sets what happens to the rest: **Wrong**, or **To Assess** to score them by hand. **Spelling** sets whether capitals, extra spaces and accents matter.

## True or False

1. Under **Add Question**, choose **True or False**. Type the **Question**, then choose the **Right Answer**, here **False**.

## Number

1. Under **Add Question**, choose **Number**. Type the **Question**, the **Right Answer** and, if there is one, the **Unit**.

**Within** is how far off an answer can be and still be right. **Unit Required** makes the unit part of the answer. **Fractions Accepted** takes 9/4 for 2.25.

## Text

1. Under **Add Question**, choose **Text**. Type the **Question**. Under **Assessed By**, keep **Points** or choose **Level**.

The teacher scores every Text answer. Level is offered when the assessment is scored by competencies. With Level, the question needs a competency, chosen in the menu that reads **No Competency**, and each of the four **Descriptors** can be changed. **Long Answer** gives students a bigger box.

## Fill in the Blanks

1. Under **Add Question**, choose **Fill in the Blanks**. Type the **Question**. Then type the **Sentence**, with each missing word in square brackets.

The box beside each word under **Blanks** takes other answers for it. **Word Bank** shows students the missing words. The points are shared equally among the blanks.

## Matching

1. Under **Add Question**, choose **Matching**. Type the **Question**, then each **Prompt** and its **Match**. **Add Pair** adds another.
2. Choose **Add Extra Match** and type a match that fits no prompt, under **Extra Matches**.

**Each Pair** shares the points among the pairs. **All or Nothing** gives them only when every pair is right. **Matches Can Repeat** lets one match answer several prompts.

## Ordering

1. Under **Add Question**, choose **Ordering**. Type the **Question**, then the items under **Right Order**, first to last. **Add Item** adds another.

**Partial Credit** gives points for each two neighbours kept in order. **All or Nothing** gives them only for the whole order.

## Passage

1. Under **Add Question**, choose **Passage**. Type its **Title** and **Text**, then choose **Add a Question Under This Passage**.

A question opens under the passage. It can be any type.

## Add a Picture to a Question

1. On an open question, choose **Add Picture**.

**Choose Picture** opens a picture file. A picture can also be pasted or dropped in the box. Then fill in **Description for Screen Readers**: the quiz does not save without it. Do not use pictures of students.
