---
title: Comment on Student Writing
kind: job
section: Student Page and Student Voice
order: 4
summary: Writing a student hands in on the Student Page opens beside its rubric. Each comment is pinned to the words it is about.
checked: 2026-12-29
pages:
  - /assignments
  - /gradebook
keywords:
  - typed work
  - essay
  - paragraph
  - feedback
  - annotate
  - pinned comment
labels:
  - Assignments
  - KMT & States of Matter Lab
  - Ines Larsen
  - See the Work
  - Comment
  - Draft
  - Return & Next
  - From the Bank
  - Add to Bank
  - Search comments…
  - Text Editor
next:
  - return-grades
  - collect-student-work
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - scroll main >> role=button[name="KMT & States of Matter Lab"]
      - click main >> role=button[name="KMT & States of Matter Lab"]
    alt: The Assignments page, with KMT & States of Matter Lab ringed.
    crop: main
  - do:
      - scroll role=button[name=/^See the Work, Ines/]
      - click role=button[name=/^See the Work, Ines/]
      - wait 1000
    alt: Ines Larsen's row, with the tray button beside the name ringed.
    crop: role=region[name="Ines Larsen"]
  - do:
      - click role=dialog >> role=toolbar >> role=button[name="Comment"]
    alt: Ines Larsen's writing at the left and its rubric at the right, with Comment ringed above the writing.
  - do:
      - click [data-sheet="writing"] li + li:has(+ li) span[data-at]
    alt: Comment lit above the writing, and the sentence It stayed at 0 °C until it all melted ringed.
    crop: role=region[name="Student Work"]
  - do:
      - fill [data-pin="new"] >> textarea | Say how many minutes this took.
      - click [data-pin="new"] >> role=button[name="Comment"]
      - wait 1500
    alt: The sentence marked with a 1, and a comment typed in the card beside it, with Comment ringed.
    done:
      see: role=button[name=/^Comment 1. Say how many/]
      alt: The new comment beside its sentence, with Draft beside the grade at the foot of the rubric.
  - do:
      - click [data-pin] >> button:has(svg):has(+ button)
    alt: Comment 1 selected, with the pencil at its foot ringed.
  - do:
      - wait 600
      - click [data-pin] >> role=button[name="From the Bank"]
    alt: Comment 1 open to change, with From the Bank ringed under the words.
  - do:
      - fill input[aria-label="Search comments…"] | full sentence
      - click role=listbox >> role=option
      - click [data-pin] >> role=button[name="Comment"]
      - wait 1500
    alt: The words from the bank in comment 1, with Comment ringed.
    done:
      see: role=button[name=/^Comment 1. State your result/]
      alt: Comment 1 with its new words, beside the same sentence.
  - do:
      - click role=dialog >> role=button[name="Return & Next"]
      - wait 1500
    alt: The word Draft at the foot of the rubric, with Return & Next ringed.
done:
  see: role=dialog >> text="Marcus Lee"
  alt: The next student in the class, Marcus Lee, open in the same window.
video: comment-on-student-writing.mp4
length: 0:53
scenes:
  - say: 'Writing that students hand in opens beside its rubric, ready for comments. Choose Assignments, then select the assessment.'
    steps:
      - click role=link[name="Assignments"] @Assignments
      - scroll main >> role=button[name="KMT & States of Matter Lab"]
      - click main >> role=button[name="KMT & States of Matter Lab"] @assessment
  - say: 'Beside the student, choose the tray button, See the Work.'
    steps:
      - scroll role=button[name=/^See the Work, Ines/] @student
      - click role=button[name=/^See the Work, Ines/] @Work
  - say: 'Above the writing, choose Comment. Then select a sentence. It is lit and numbered, and a card opens beside it.'
    steps:
      - click role=dialog >> role=toolbar >> role=button[name="Comment"]
      - click [data-sheet="writing"] li + li:has(+ li) span[data-at] @sentence
  - say: 'Type what you want to say about it. Then choose Comment.'
    steps:
      - fill [data-pin="new"] >> textarea | Say how many minutes this took. @Type
      - click [data-pin="new"] >> role=button[name="Comment"]
  - say: 'The comment stays beside its sentence. To comment on a few words instead, drag over them.'
    steps:
      - point role=dialog >> [data-pin] @stays
      - point role=dialog >> [data-sheet="writing"] @words
  - say: 'The student does not see the comment yet, as it is a draft. When you are ready to send it, choose Return & Next. The student can read it, and the next student in the class opens.'
    speak: 'The student does not see the comment yet, as it is a draft. When you are ready to send it, choose Return and Next. The student can read it, and the next student in the class opens.'
    steps:
      - point role=dialog >> text="Draft" @draft
      - click role=dialog >> role=button[name="Return & Next"]
---

1. Choose **Assignments**.
2. Select the assessment, here **KMT & States of Matter Lab**.
3. Beside the student's name, here Ines Larsen, choose the tray button, **See the Work**.
4. Above the writing, choose **Comment**.
5. Select a sentence, here "It stayed at 0 °C until it all melted" in Ines Larsen's writing. It is lit and numbered.
6. Type the comment in the card beside the writing, here "Say how many minutes this took." Then choose **Comment**. The grade is now a **Draft**.

To comment on a few words instead, drag over them. A Comment button appears above them.

A selected comment also has **Add to Bank**, which keeps its words to use again, unless the bank has them already.

Students hand in writing on any assessment with **Text Editor** ticked: see [Collect Student Work](collect-student-work).

## Change a Comment

1. At the foot of the comment on Ines Larsen's writing, choose the pencil. If it does not show, select the comment first. The bin deletes the comment.
2. Type the change, or choose **From the Bank** to use a kept comment.
3. Type a few words in **Search comments…**, here "full sentence", and select the comment. It replaces the words in the card. Then choose **Comment**.

## Return the Comments

1. Choose **Return & Next**. The next student in the class opens, here Marcus Lee, whether or not work was handed in.

A comment stays a draft until then: see [Return Grades](return-grades).
