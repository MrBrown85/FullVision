---
title: Work Through the Inbox
kind: job
section: Assignments
order: 2
summary: The Inbox on the Dashboard holds handed-in work to grade and questions from students. Work is graded and returned there, one student after another.
checked: 2026-12-29
pages:
  - /dashboard
  - /assignments
keywords:
  - submissions
  - handed in
  - turn in
  - to grade
  - not in
labels:
  - Inbox
  - Light Refraction Lab
  - Start Grading
  - Scientific Inquiry
  - Data & Analysis
  - Communication
  - Proficient
  - Return & Next
  - Done
  - To Grade
  - Answer
  - Your answer to
  - Send Answer
  - Roll Call
  - Not In
  - Handed In on Paper
  - Submitted
  - To Return
next:
  - return-grades
  - add-work-done-on-paper
walk:
  - do:
      - click role=button[name=/^Light Refraction Lab, 4 to grade/]
    alt: The Dashboard, with the Light Refraction Lab stack ringed in the Inbox.
  - do:
      - click role=button[name=/^Ines Larsen\. Open in the grader/]
    alt: The Light Refraction Lab stack open in the Inbox, with Ines Larsen's work ringed.
    crop: role=region[name="Inbox"]
  - do:
      - click role=group[name="Scientific Inquiry"] >> role=button[name="Proficient"]
      - click role=group[name="Data & Analysis"] >> role=button[name="Proficient"]
      - scroll role=group[name="Communication"]
      - click role=group[name="Communication"] >> role=button[name="Proficient"]
    alt: Ines Larsen's lab at the left and its rubric at the right, with Proficient ringed beside Communication.
  - do:
      - click role=button[name="Return & Next"]
      - wait 1500
    alt: The grade Proficient and the word Draft at the foot of the rubric, with Return & Next ringed.
  - do:
      - click role=dialog[name="Light Refraction Lab"] >> role=button[name="Done"]
      - wait 1500
    alt: The next work in the stack open, with Done ringed at the top right.
    done:
      see: 'body:not(:has([role=dialog])) >> role=link[name=/^32 to grade, 2 not returned/]'
      alt: The Dashboard, with 32 to grade and 3 left on the Light Refraction Lab stack.
  - do:
      - click role=button[name=/^Jordan Kim asked on/]
      - wait 1000
    ring: role=region[name="Inbox"] >> text="Answer"
    alt: Jordan Kim's question at the top of the Inbox, with Answer ringed beside it.
    crop: role=region[name="Inbox"]
  - do:
      - fill role=textbox[name=/^Your answer to/] | The onion cells have straight walls. The cheek cells are round.
      - click role=button[name="Send Answer"]
      - wait 2000
    alt: Jordan Kim's work, with the question and a typed answer beside it, and Send Answer ringed.
    done:
      see: text=/^You answered/
      alt: Jordan Kim's question with the answer and its date under it.
  - do:
      - click role=dialog >> role=button[name="Done"]
      - click role=button[name="Roll Call"]
    alt: The Inbox, with Roll Call ringed beside To Grade.
    crop: role=region[name="Inbox"]
  - do:
      - click role=button[name=/^\d+ Not In/]
    alt: Every student in the class as a card, with 16 Not In ringed above them.
    crop: role=region[name="Inbox"]
  - do:
      - click role=button[name=/^Cece Adeyemi. Not In Yet/]
      - click role=menuitem[name="Handed In on Paper"]
      - wait 1000
    alt: The menu on Cece Adeyemi's card, with Handed In on Paper ringed.
    crop: role=region[name="Inbox"]
done:
  see: role=button[name=/^Cece Adeyemi. To Grade, On Paper/]
  alt: Cece Adeyemi's card, now shown as work to grade, and 15 Not In.
  crop: role=region[name="Inbox"]
video: work-through-the-inbox.mp4
length: 0:58
scenes:
  - say: 'Work that students hand in waits in the Inbox, on the Dashboard. Each stack is one assessment. The number on it is how many are waiting.'
    steps:
      - point role=region[name="Inbox"] @Inbox
      - point role=button[name=/^Light Refraction Lab, 4 to grade/] @stack
  - say: 'Select a stack, here Light Refraction Lab. Then select the work of one student.'
    steps:
      - click role=button[name=/^Light Refraction Lab, 4 to grade/] @Lab
      - click role=button[name=/^Ines Larsen\. Open in the grader/] @student
  - say: 'It opens beside the rubric. Select a level for each criterion. Here it is Proficient for Scientific Inquiry, and for Data & Analysis.'
    speak: 'It opens beside the rubric. Select a level for each criterion. Here it is Proficient for Scientific Inquiry, and for Data and Analysis.'
    steps:
      - click role=group[name="Scientific Inquiry"] >> role=button[name="Proficient"] @Inquiry
      - click role=group[name="Data & Analysis"] >> role=button[name="Proficient"] @Analysis
  - say: 'Scroll down to reach the rest. Communication is Proficient too.'
    steps:
      - scroll role=group[name="Communication"] @Scroll
      - click role=group[name="Communication"] >> role=button[name="Proficient"] @Proficient
  - say: 'The grade is a draft until it is returned. Choose Return & Next. The student can now see the grade, and the next work in the stack opens.'
    speak: 'The grade is a draft until it is returned. Choose Return and Next. The student can now see the grade, and the next work in the stack opens.'
    steps:
      - click role=button[name="Return & Next"]
  - say: 'Keep going, one student after another. To stop, choose Done. On the Dashboard, the number To Grade has gone down.'
    steps:
      - click role=dialog[name="Light Refraction Lab"] >> role=button[name="Done"]
      - point role=link[name=/^32 to grade, 2 not returned/] @number
---

1. In the **Inbox** on the Dashboard, select a stack of work, here **Light Refraction Lab** with the number 4. The number is how many are waiting.
2. Select the work, here from Ines Larsen. It opens beside the rubric.
3. Select a level for each criterion, here **Proficient** for **Scientific Inquiry**, **Data & Analysis** and **Communication**. Scroll the rubric to reach them all.
4. Choose **Return & Next**. The student sees the grade, and the next work opens.
5. To stop, choose **Done**. The number **To Grade** goes down as work is graded.

**Start Grading** opens the first stack at once. A card that reads Asking to Work Together is a request for groups, not work.

## Answer a Question

1. In the **Inbox**, choose **Answer** beside the question, here from Jordan Kim.
2. Type in **Your answer to** Jordan, then choose **Send Answer**. Only that student sees it.

## See Who Has Not Handed In

1. If a student's work is open, choose **Done**. In the **Inbox**, choose **Roll Call**.
2. Choose **Not In**. The button gives the number of students. Their names stay dark while the rest fade.
3. If the work came in on paper, select the student, here Cece Adeyemi, and choose **Handed In on Paper**.

## See All the Work

The Inbox shows the first few assessments. The rest are on the Assignments page, where **Submitted**, **To Grade**, **To Return** and **Not In** at the top each narrow the list.
