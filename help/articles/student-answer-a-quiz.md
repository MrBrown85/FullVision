---
title: Answer a Quiz
kind: job
section: For Students
order: 7
summary: A quiz is answered from the Assignments tab, and can be retaken if the quiz allows it.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - test
  - quick check
  - start
  - submit
  - retake
  - try again
  - finish later
  - missed question
labels:
  - Assignments
  - Start Quiz
  - Next Unanswered
  - Submit Answers
  - Continue Quiz
  - Retake Quiz
  - Submit Anyway
  - Return to Quiz
  - View Quiz
next:
  - student-view-feedback
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=navigation >> role=button[name=/^Assignments/]
    alt: The student page, with the Assignments tab ringed at the bottom.
  - do:
      - scroll role=button[name="Start Quiz"]
      - click role=button[name="Start Quiz"]
    alt: The Data Patterns Quick Check card, with Start Quiz ringed.
    crop: body
  - do:
      - scroll [data-q="dq11"][data-value="false"]
      - click [data-q="dq11"][data-value="false"]
      - point role=button[name="Next Unanswered"]
    alt: The quiz, with Next Unanswered ringed above the questions.
    crop: body
  - do:
      - scroll [data-q="dq12"][data-value="dq12-a"]
      - click [data-q="dq12"][data-value="dq12-a"]
      - scroll [data-q="dq3"][data-value="false"]
      - click [data-q="dq3"][data-value="false"]
      - scroll [data-q="dq2"][data-value="dq2-a"]
      - click [data-q="dq2"][data-value="dq2-a"]
      - scroll [data-q="dq1"][data-value="dq1-a"]
      - click [data-q="dq1"][data-value="dq1-a"]
      - scroll [data-q="dq10"]
      - fill [data-q="dq10"] | 10
      - scroll [data-q="dq4"]
      - fill [data-q="dq4"] | 10
      - scroll [data-q="dq6"]
      - fill [data-q="dq6"] | Centimetres
      - scroll [data-b="dq7-a"]
      - fill [data-b="dq7-a"] | photosynthesis
      - scroll [data-b="dq7-b"]
      - fill [data-b="dq7-b"] | chloroplasts
      - scroll [data-i="dq8-i1"]
      - select [data-i="dq8-i1"] | Holds the cell’s instructions
      - scroll [data-i="dq8-i2"]
      - select [data-i="dq8-i2"] | Releases energy from food
      - scroll [data-i="dq8-i3"]
      - select [data-i="dq8-i3"] | Controls what enters and leaves
      - scroll [data-i="dq8-i4"]
      - select [data-i="dq8-i4"] | Makes food from light
      - scroll [data-act="quiz-move"][data-i="dq9-s3"][data-d="1"]
      - click [data-act="quiz-move"][data-i="dq9-s3"][data-d="1"]
      - scroll textarea[data-q="dq5"]
      - fill textarea[data-q="dq5"] | The plants with more light grew taller.
      - scroll textarea[data-q="dq13"]
      - fill textarea[data-q="dq13"] | Plants with more light grew faster.
      - wait 800
      - click role=button[name="Submit Answers"]
    alt: The bottom of the quiz, with Submit Answers ringed.
    crop: body
  - do:
      - click role=button[name="Submit Answers"]
    alt: The Ready to Submit screen, with Submit Answers ringed.
    crop: body
    done:
      see: role=heading[name="Submitted"]
      alt: The message Submitted, with the answers listed under Your Answers.
  - do:
      - click role=banner >> role=button[name="Assignments"]
      - scroll role=button[name="Retake Quiz"]
      - click role=button[name="Retake Quiz"]
    alt: The quiz card, with Retake Quiz ringed.
    crop: body
  - do:
      - click role=button[name=/^Retake Quiz/]
    alt: The submitted quiz, with Retake Quiz (1 Left) ringed at the bottom.
    crop: body
  - do:
      - scroll [data-q="dq11"][data-value="false"]
      - click [data-q="dq11"][data-value="false"]
      - wait 800
      - click role=button[name="Submit Answers"]
    alt: The bottom of the quiz, with Submit Answers ringed.
    crop: body
  - do:
      - click role=button[name="Submit Anyway"]
    alt: The question Submit Answers, with Submit Anyway ringed under Return to Quiz.
    crop: body
  - do:
      - click role=banner >> role=button[name="Assignments"]
      - scroll role=button[name="View Quiz"]
      - click role=button[name="View Quiz"]
    alt: The quiz card, with View Quiz ringed.
    crop: body
---

1. Choose **Assignments**.
2. On the quiz card, choose **Start Quiz**.
3. Answer each question. **Next Unanswered** finds what is left.
4. Choose **Submit Answers**.
5. Choose **Submit Answers** again.

Answers are saved automatically. To finish later, choose **Continue Quiz**.

## Retake the Quiz

1. In **Assignments**, choose **Retake Quiz**.
2. At the bottom, choose **Retake Quiz** (1 Left).

The submitted answers open first. The new try starts blank.

## Questions Not Answered

1. Choose **Submit Answers**.
2. Choose **Submit Anyway**, or **Return to Quiz** to keep answering.

## View Submitted Answers

1. In **Assignments**, choose **View Quiz**.

**View Quiz** appears after the last try. It does not show correct answers.
