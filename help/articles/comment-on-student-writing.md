---
title: Comment on Student Writing
kind: job
section: Student Page and Student Voice
order: 2
summary: Writing a student hands in on the student page opens beside its rubric. Each comment is pinned to the words it is about.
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
  - Fatima Hassan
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
      - scroll role=button[name=/^See the Work, Fatima/]
      - click role=button[name=/^See the Work, Fatima/]
      - wait 1000
    alt: Fatima Hassan's row, with the tray button beside the name ringed.
    crop: role=region[name="Fatima Hassan"]
  - do:
      - click role=dialog >> role=toolbar >> role=button[name="Comment"]
    alt: Fatima Hassan's writing at the left and its rubric at the right, with Comment ringed above the writing.
  - do:
      - scroll [data-sheet="writing"] p > span[data-at]:has(+ strong)
      - wait 500
      - click [data-sheet="writing"] p > span[data-at]:has(+ strong)
    alt: The end of the writing, with the sentence that starts The energy was going into ringed.
  - do:
      - scroll [data-pin="new"]
      - fill [data-pin="new"] >> textarea | You explained why the temperature stays the same.
      - click [data-pin="new"] >> role=button[name="Comment"]
      - wait 1500
    alt: The sentence marked with a 3, and a comment typed in a card beside it, with Comment ringed.
    done:
      see: role=button[name=/^Comment 3. You explained/]
      alt: The new comment beside its sentence, with Draft beside the grade at the foot of the rubric.
  - do:
      - scroll [data-pin="demo-c2"]
      - click [data-pin="demo-c2"] >> button
    alt: The comments beside the writing, with comment 2 ringed.
  - do:
      - click [data-pin="demo-c2"] >> button:has(+ button)
    alt: Comment 2 lit, with the pencil at its foot ringed.
  - do:
      - wait 600
      - click [data-pin="demo-c2"] >> role=button[name="From the Bank"]
    alt: Comment 2 open to change, with From the Bank ringed under the words.
  - do:
      - fill input[aria-label="Search comments…"] | surprised
      - click role=listbox >> role=option
      - click [data-pin="demo-c2"] >> role=button[name="Comment"]
      - wait 1500
    alt: The words from the bank in comment 2, with Comment ringed.
    done:
      see: role=button[name=/^Comment 2. You explained why one result/]
      alt: Comment 2 with its new words, beside the same sentence.
  - do:
      - click role=dialog >> role=button[name="Return & Next"]
      - wait 1500
    alt: The word Draft at the foot of the rubric, with Return & Next ringed.
done:
  see: text="Add Work for Tessa"
  alt: The next student in the class, Tessa Ironside, open in the same window.
---

1. Choose **Assignments**.
2. Select the assessment, here **KMT & States of Matter Lab**.
3. Beside the student's name, here Fatima Hassan, choose the tray button, **See the Work**.
4. Above the writing, choose **Comment**.
5. Select a sentence, here "The energy was going into breaking the attractions between the particles". It is marked with the next number: Fatima Hassan's writing has two comments already.
6. Type the comment in the card beside it, then choose **Comment**. The grade is now a **Draft**.

To comment on a few words, drag over them first. A Comment button appears above them.

A selected comment also has **Add to Bank**, which keeps its words to use again, unless the bank has them already.

Students hand in writing on any assessment with **Text Editor** ticked: see [Collect Student Work](collect-student-work).

## Change a Comment

1. Select the comment, here number 2 on Fatima Hassan's writing.
2. At the foot of the comment on Fatima Hassan's writing, choose the pencil. The bin deletes the comment instead.
3. Type the change, or choose **From the Bank** to use a kept comment.
4. Type a word in **Search comments…**, here surprised, and select the comment. It replaces the words in the card. Then choose **Comment**.

## Return the Comments

1. Choose **Return & Next**. The next student opens.

A comment stays a draft until then: see [Return Grades](return-grades).
