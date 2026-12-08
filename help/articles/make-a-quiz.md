---
title: Make a Quiz
section: Assignments
order: 3
summary: A quiz is a way students do an assessment. The teacher writes the questions on the assessment, students answer on their Student Page, and the teacher confirms the suggested levels before anything counts.
checked: 2026-12-08
pages:
  - /assignments
demo: /assignments
keywords:
  - quiz
  - questions
  - answers
  - confirm
  - tries
  - short answer
  - fill in the blanks
  - cloze
  - matching
  - ordering
  - sequencing
  - units
  - fractions
  - reading passage
  - picture
  - image
  - diagram
  - level
  - descriptors
labels:
  - + New Assessment
  - + New
  - More Ways to Add
  - New Quiz
  - Student Work
  - Remove Quiz
  - Add Question
  - Choice
  - True or False
  - Number
  - Text
  - Single Answer
  - Multiple Answers
  - Right Answer
  - Explanation
  - Points
  - Competency
  - Counts Toward No Competency
  - Done
  - Evidence by Competency
  - Quiz Settings
  - Shuffle Questions
  - Shuffle Choices
  - Tries
  - Try Counted
  - Question Order
  - Shown on Return
  - Total Points
  - Right and Wrong
  - Right Answers
  - After Due Date
  - Within
  - One
  - Two
  - Unlimited
  - Best
  - Latest
  - Preview as a Student
  - By Competency
  - By Question
  - By Student
  - Suggested Levels
  - Short Answer to Assess
  - Too Few Questions
  - Reopen
  - Confirm
  - Undo
  - Assign
  - Download All My Data
  - Corrections
  - Results Screen
  - Short Answer
  - Fill in the Blanks
  - Matching
  - Ordering
  - Passage
  - Type and Choices Locked
  - Accepted Answers
  - Spelling
  - Ignore Capitals
  - Ignore Extra Spaces
  - Ignore Accents
  - Other Answers
  - Wrong
  - To Assess
  - Test an Answer
  - Sentence
  - Blanks
  - Also Accept
  - Word Bank
  - Prompt
  - Match
  - Add Pair
  - Extra Matches
  - Add Extra Match
  - Matches Can Repeat
  - Scoring
  - Each Pair
  - All or Nothing
  - Right Order
  - Partial Credit
  - Unit
  - Fractions Accepted
  - Unit Required
  - Missing Unit
  - Questions Under This Passage
  - Long Answer
  - Assessed By
  - Level
  - Descriptors
  - Paste, Drop or Choose a Picture
  - Description for Screen Readers
  - Description Needed
  - Replace
  - Remove
next:
  - grade-a-quiz
  - where-your-data-lives
shots:
  - file: make-a-quiz.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-data-patterns'
    steps:
      - wait 800
    selector: '#quiz-mount'
  - file: make-a-quiz-results.jpg
    route: /assignments
    steps:
      - click [data-action="openQuizResults"][data-aid="sci8-quiz-plant-growth"]
      - wait 800
      - click role=button[name="Results Screen"]
      - wait 800
    selector: '.quiz-results-overlay'
  - file: make-a-quiz-student.jpg
    route: '/s/#demo-card'
    width: 390
    height: 844
    steps:
      - click role=button[name="Continue"]
      - 'fill #sp-ident | 1234567'
      - click role=button[name="Yes, That’s Me"]
      - click .sp-tabs-bottom [data-tab="assignments"]
      - wait 600
    selector: '.sp-piece[data-piece="demo-quiz-check"]'
  - file: make-a-quiz-short-answer.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-plant-words'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="open"][aria-label^="Question 2:"]
      - scroll .qz-item.is-open .qz-edit-foot
      - scroll .qz-item.is-open
    selector: '.qz-item.is-open'
  - file: make-a-quiz-fill-in-the-blanks.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-plant-cells'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="open"][aria-label^="Question 1:"]
      - scroll .qz-item.is-open .qz-edit-foot
      - scroll .qz-item.is-open
    selector: '.qz-item.is-open'
  - file: make-a-quiz-matching.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-cell-parts'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="open"][aria-label^="Question 1:"]
      - scroll .qz-item.is-open .qz-edit-foot
      - scroll .qz-item.is-open
    clip: 294,105,748,671
  - file: make-a-quiz-ordering.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-how-we-see'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="open"][aria-label^="Question 1:"]
      - scroll .qz-item.is-open .qz-edit-foot
      - scroll .qz-item.is-open
    selector: '.qz-item.is-open'
  - file: make-a-quiz-number-with-a-unit.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-measuring'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="open"][aria-label^="Question 1:"]
      - scroll .qz-item.is-open .qz-edit-foot
      - scroll .qz-item.is-open
    selector: '.qz-item.is-open'
  - file: make-a-quiz-passage.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-bean-trial'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="psOpen"]
      - scroll .qz-ps-edit .qz-edit-foot
      - scroll .qz-ps-edit
    selector: '.qz-ps-edit'
  - file: make-a-quiz-by-level.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-growth-explain'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="open"][aria-label^="Question 4:"]
      - scroll .qz-item.is-open .qz-edit-foot
      - scroll .qz-item.is-open
    selector: '.qz-item.is-open'
  - file: make-a-quiz-picture.jpg
    route: '/assignments?course=sci8&edit=sci8-quiz-bean-trial'
    flags:
      - quizTypes
    steps:
      - wait 800
      - click [data-qc="open"][aria-label^="Question 2:"]
      - scroll .qz-item.is-open .qz-edit-foot
      - scroll .qz-item.is-open
    clip: 326,105,716,659
---

A quiz is a way students do an assessment, not a new kind of grade. The assessment keeps its competencies, its category and its scoring. Students answer the questions on their Student Page, and the teacher sees the answers by student, by question and by competency. A suggested level counts nowhere until the teacher confirms it.

A quiz needs the class's Student Page to be on in Class Settings.

## Write the Questions

1. On the Assignments page, open **More Ways to Add**, the arrow joined to **+ New Assessment** (**+ New** in a narrower window), and choose **New Quiz**. The assessment form opens with the Quiz card open and the title set to Quiz. **New Quiz** is the only way to make a quiz, and it shows once the class's Student Page is on. **Remove Quiz** on the Quiz card makes the form an ordinary assessment again.
2. Choose **Add Question**. Choose the kind: **Choice**, **True or False**, **Number**, **Text**, **Short Answer**, **Fill in the Blanks**, **Matching** or **Ordering**, or a **Passage** to set questions under. Type the question. Each kind is described under Question Types below.
3. Set the **Right Answer**. For a choice question, press the button beside each right choice; choose **Multiple Answers** instead of **Single Answer** when several are right, and a student then gets the points only by choosing every right answer and no other. For a number, **Within** is how far off an answer may be and still be right. A **Text** question has no right answer: the teacher assesses each one.
4. Add an **Explanation** if students are to read it once the quiz comes back.
5. Set the **Competency** the question counts toward, or choose none, and step the **Points**. Then choose **Done**. A question stays open while it is being written; **Done** closes it.
6. Choose **Preview as a Student** to see the questions as students see them. Nothing in the preview is saved or sent.

![The Quiz card on the assessment form, with its questions, the competency each counts toward and the quiz's settings beside them](img/make-a-quiz.jpg 'A quiz is written on the assessment form. Evidence by Competency counts the questions toward each competency.')

A competency needs at least three questions before a level is suggested for it. **Evidence by Competency** beside the questions shows how many questions and points each competency has, and a competency short of three questions says how many more it needs. Select a row to show only its questions. Points on a question are whole numbers.

When students have answered a question, changing its right answer or its points waits for **Done**. The bar below the questions then says how many students' scores change, and **Undo** puts the question back.

## Question Types

Every kind is written in the same editor and ends with **Competency**, **Points** and **Done**. A Number can carry a unit, a Text question can be assessed by level, and any question can have a picture. Once a student has answered a question, it reads **Type and Choices Locked**: its kind, choices, blanks, pairs and items stay, and its words, points and key can still change.

### Short Answer

A Short Answer takes a word or a short phrase, typed.

1. Type each answer that counts as right under **Accepted Answers**. Add Accepted Answer adds another, such as CO2 beside carbon dioxide.
2. Set **Spelling**: **Ignore Capitals**, **Ignore Extra Spaces** and **Ignore Accents**.
3. Set **Other Answers** to **Wrong**, or to **To Assess** to give points by hand to any answer the key does not take.
4. Type into **Test an Answer** to see how an answer would be marked.

How it is scored: an answer that matches one of the Accepted Answers, as Spelling reads it, earns full points, and any other answer is Wrong or waits To Assess, as Other Answers says.

![A Short Answer question with two accepted answers](img/make-a-quiz-short-answer.jpg 'Carbon dioxide and CO2 both count, whatever their capitals and spaces.')

### Fill in the Blanks

A Fill in the Blanks question is a sentence with words left out for students to type.

1. Type the sentence under **Sentence**, with each blank's answer in square brackets: Plants make food through [photosynthesis]. Make a Blank puts brackets round the selected word, or the word the cursor is in.
2. Under **Blanks**, **Also Accept** takes more answers for a blank, separated by commas.
3. Set **Spelling** as for a Short Answer. **Word Bank** shows students the blanks' answers as a list of words to use.

How it is scored: the points are shared equally among the blanks, and each blank filled with one of its answers earns its share, such as 1 Point per Blank on a 2-point question with two blanks; a blank left empty earns nothing.

![A Fill in the Blanks question with two blanks and the Word Bank on](img/make-a-quiz-fill-in-the-blanks.jpg 'Each blank is a word in brackets, with more answers it accepts beside it.')

### Matching

A Matching question pairs each prompt with its match. Students choose each prompt's match from a list.

1. Type each **Prompt** and its **Match**. **Add Pair** adds another.
2. **Add Extra Match** adds a match that belongs to no prompt, listed under **Extra Matches**, so the last pair cannot be worked out by elimination.
3. Turn on **Matches Can Repeat** when one match answers more than one prompt.
4. Set **Scoring** to **Each Pair** or **All or Nothing**.

How it is scored: Each Pair shares the points equally among the prompts and each prompt matched right earns its share, and All or Nothing gives the points only when every prompt is matched right.

![A Matching question with four pairs and one extra match](img/make-a-quiz-matching.jpg 'Under Each Pair, every prompt matched right earns its share of the points.')

### Ordering

An Ordering question is a list of items that students put in order. Students see the items mixed and move them into place.

1. Type the items under **Right Order**, in the right order. The arrows beside an item move it up or down.
2. Set **Scoring** to **Partial Credit** or **All or Nothing**.

How it is scored: Partial Credit shares the points among the pairs of items that sit next to each other in the right order (five items make four pairs) and each pair the student keeps together, in that order, earns its share, and All or Nothing gives the points only for the whole right order.

![An Ordering question with five steps in the right order](img/make-a-quiz-ordering.jpg 'The steps are typed in the right order; students see them mixed.')

### Number With a Unit

A **Number** question takes a unit, such as cm, in **Unit**, beside **Right Answer** and **Within**.

- **Unit Required** makes students type the unit with the number. **Missing Unit** then sets whether a right number with no unit, or with another unit, is **Wrong** or waits **To Assess**.
- **Fractions Accepted**, offered when the right answer can be written as a simple fraction and Within is empty, lets students type 9/4 or 2 1/4 for 2.25.
- The line beside the unit, such as Accepts 2.25, 9/4 or 2 1/4, names every answer the key takes.

How it is scored: a number equal to the Right Answer, or within Within of it, earns full points, and with Unit Required it must also carry the unit, or it is Wrong or waits To Assess, as Missing Unit says.

![A Number question with a unit, Fractions Accepted and Unit Required](img/make-a-quiz-number-with-a-unit.jpg '2.25 cm, 9/4 cm and 2 1/4 cm are all right.')

### Passage

A passage is a reading, such as a short report or a set of results, with questions under it. Students read it above its questions and can hide it with Hide Passage while they answer.

1. Choose **Passage** in Add Question. Type its title and its text.
2. Choose Add a Question Under This Passage for each question, and write each one as usual. They are listed under **Questions Under This Passage**.

When questions are shuffled, a passage's questions stay together and in their order.

How it is scored: a passage earns no points, and each question under it is scored as its own kind.

![A passage with its title, its text and the questions under it](img/make-a-quiz-passage.jpg 'The questions under a passage stay with it.')

### Text Assessed by Level

A **Text** question can be assessed with a level in place of points. It is offered on a quiz scored by competencies, outside a Letter class.

1. Set **Assessed By** to **Level**. The Points stepper goes.
2. Check the four **Descriptors**. They are filled from the competency's wording, and each can be changed.
3. **Long Answer** gives students a tall box; turned off, one line.

In the quiz's card, each answer shows the four levels to pick from, with the descriptor of the one given.

How it is scored: it is worth no points, and each level given is one piece of evidence for the question's competency, whose suggested level is the average of its pieces, a half rounding up.

![A Text question assessed by level, with its four descriptors](img/make-a-quiz-by-level.jpg 'Each level has a descriptor, filled from the competency’s wording.')

### Picture on a Question

Any question can have one picture, such as a graph, a diagram or a map. Do not put pictures of students on quiz questions.

1. With the question open, choose Add Picture.
2. Paste a picture, drop it on **Paste, Drop or Choose a Picture**, or choose it to pick a file: JPEG, PNG or WebP, and HEIC where the browser opens it, as Safari does.
3. Write the **Description for Screen Readers**: what the picture shows, for a student who cannot see it. **Description Needed** shows until it is written, and the assessment does not save without it.

**Replace** and **Remove** change or take away the picture. Before it is saved, the picture is made smaller on the device, to 1600 pixels on its long side and 2 MB at most, and the camera and location details in a photo are left out. It is kept in Canada. Students see it under the question's words, with View Full Size, only while they can open the quiz or once it is returned to them.

How it is scored: a picture changes nothing in how the question is scored.

![A question with a bar graph and its description for screen readers](img/make-a-quiz-picture.jpg 'Every picture needs a description for screen readers.')

## Settings

**Quiz Settings** has these choices.

- **Question Order** has **Shuffle Questions** and **Shuffle Choices**, on to start. Each try is shuffled again.
- **Tries** is **One**, **Two** or **Unlimited**. With more than one, **Try Counted** sets whether the **Best** try or the **Latest** one counts. Only one try counts, never a mix of two.
- **Shown on Return** is what students see once the quiz comes back. The grade always shows. **Total Points** adds the points beside it, such as 7 of 10. **Right and Wrong** shows which answers were right, and **Right Answers** shows the answers too.
- **After Due Date** sets whether a quiz can still be answered after it.
- **Corrections** lets students fix the answers marked Not Right once the quiz comes back, for none, half or all of the points back: [Let Students Fix Their Quiz Answers](let-students-fix-quiz-answers).

Students do not see a quiz until the assessment is assigned. Choose **Assign** when it is ready. A quiz with answers in keeps its questions' kinds and choices; the words, the points, the competency and the key can still be changed.

## How Students Answer

On the Student Page, a quiz piece on Assignments has a Start the Quiz button. Each answer saves as the student goes, so the quiz can be left and finished on another phone; the button then reads Carry On with the Quiz. Send Answers sends the quiz. With more than one try, Try Again starts the next one after a try is sent. A quiz past its last day reads Closed. A student given their own day to write it reads Opens and that day until then ([Let a Student Write a Quiz Later](let-a-student-write-a-quiz-later)).

![A quiz on the Student Page's Assignments list, with its Start the Quiz button](img/make-a-quiz-student.jpg 'On a phone, the quiz is a card on Assignments.')

The right answers never reach a student's phone before the quiz is returned to that student, and then only if the quiz shows answers. FullVision does not time a quiz or watch what a student does on their phone.

## Results and Confirm

When students have sent answers, the assessment's card shows a line such as 18 Answered · Confirm Levels. Selecting it opens the quiz's grading in its card, described in [Grade a Quiz](grade-a-quiz). **Results Screen** there opens the results described here.

- **By Competency** shows the suggested level for each competency, as a dashed level until it is confirmed, with the figures behind it. Pick a level, then step it up or down.
- **By Question** lists each question with every student's answer to it.
- **By Student** shows each student's tries and answers.

A **Text** answer waits as a **Short Answer to Assess** until the teacher gives it points; the level it feeds waits too. A competency with fewer than three questions reads **Too Few Questions**. With more than one try, the results show which try counts, and both.

**Reopen** gives one student one more try, even after the quiz closes. It asks first.

Choose **Confirm** to write the levels, or the scores on a quiz scored in points. It asks first, naming what moves, and the scores it writes are ordinary scores, as if each had been entered by hand. **Undo** puts back exactly what was there. A suggestion never counts without Confirm, in any class, including one that saves grades as soon as they are entered. Grades then follow the class's Return Grades setting, as any other grade does.

![The results of a quiz, with the suggested level for each competency and the Confirm button](img/make-a-quiz-results.jpg 'Suggested levels are dashed until Confirm writes them.')

## What Students See When It Comes Back

A returned quiz shows the grade in the class's style and the teacher's comment. Depending on the setting, it also shows which questions were right, the right answers and the reason for each. A question reads Right, Partly Right, Not Right or Not Assessed Yet. A student sees only their own answers.

## Copying, Backups and Downloads

Copy Assessment, Copy to Another Class and Duplicate carry the quiz's questions, key and settings, never any student's answers. A class backup does not hold quizzes, and says so; Restore Class from Backup says the same. **Download All My Data** has two quiz sheets, Quizzes and Quiz Answers, with the questions, the right answers and each student's answers. The file is the teacher's own, so it holds the right answers.
