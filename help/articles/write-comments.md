---
title: Write Comments
kind: job
section: Reporting
order: 1
summary: A report comment is written in Reporting, one student at a time. It can be drafted from the student's grades and work habits, or typed.
checked: 2026-12-30
pages:
  - /reports
aliases:
  - fill-in-the-term-questionnaire
  - generate-report-comments
keywords:
  - questionnaire
  - report card comment
  - comment bank
  - generate
  - attendance
labels:
  - Reporting
  - Write Comments
  - Term 2
  - Work Habits
  - Completes Work
  - Works With Others
  - Uses Feedback
  - Consistently
  - Usually
  - Generate Comment
  - Generate Again
  - Approve and Next
  - Needs Approval
  - Needs a Look
  - Teacher Comment
  - Best Piece
  - Other Ways
  - Use
  - Remove From Comment
  - Say This
  - Explaining Plant Growth
  - Attendance
  - Classes Absent
  - Times Late
  - For the Class
  - + Closing Sentence for the Class
  - Save for Class
next:
  - print-report-cards
  - getting-ready-for-report-cards
setup:
  - click role=link[name="Reporting"]
  - click role=textbox[name=/^Teacher comment/i]
  - 'fill role=textbox[name=/^Teacher comment/i] | '
  - click role=heading[name="Cece Adeyemi"]
  - wait 11000
  - click role=link[name="Dashboard"]
walk:
  - do:
      - click role=link[name="Reporting"]
    alt: The Dashboard, with Reporting ringed in the bar at the top.
  - do:
      - click role=link[name=/^Cece Adeyemi/]
    alt: Write Comments open at Term 2, with Cece Adeyemi ringed in the class list at the left.
    crop: main >> xpath=..
  - do:
      - click role=slider[name="Works With Others"] >> span >> nth=2
      - click role=slider[name="Uses Feedback"] >> span >> nth=2
      - click role=slider[name="Completes Work"] >> span >> nth=3
      - point role=slider[name="Completes Work"]
    alt: Three of the six work habits rated, with the four bars beside Completes Work ringed.
    crop: role=region[name="Work Habits"]
  - do:
      - click role=button[name="Generate Comment"]
    alt: The empty Teacher Comment box, with Generate Comment ringed above it.
    crop: main
  - do:
      - click role=button[name=/^Approve and Next/]
    alt: A drafted comment for Cece Adeyemi in the Teacher Comment box, with Approve and Next ringed at the top.
    crop: main
    done:
      see: role=link[name="Cece Adeyemi Ready"]
      alt: Cece Adeyemi ticked in the class list, 1 of 27 Ready at the top, and Noor Al-Rashid open.
  - do:
      - click role=region[name="Teacher Comment"] >> role=textbox
      - fill role=region[name="Teacher Comment"] >> role=textbox | Noor explains her results clearly and helps her lab group stay on task.
      - point role=region[name="Teacher Comment"] >> role=textbox
    alt: A typed comment for Noor Al-Rashid, with the Teacher Comment box ringed.
    crop: role=region[name="Teacher Comment"]
  - do:
      - click role=link[name=/^Cece Adeyemi/]
      - click role=button[name=/^Best Piece/]
    alt: The parts of Cece Adeyemi's comment, with Best Piece ringed.
    crop: main
  - do:
      - click role=region[name="Best Piece"] >> role=button[name=/^Other Ways/]
      - click role=region[name="Best Piece"] >> role=button[name="Use"] >> nth=0
    alt: Other wordings of the Best Piece sentence, with Use ringed beside the first.
    crop: role=region[name="Best Piece"]
  - do:
      - click role=region[name="Best Piece"] >> role=button[name="Remove From Comment"]
      - wait 12000
    alt: The Best Piece sentence, with the ✕ at its right ringed.
    crop: role=region[name="Best Piece"]
  - do:
      - click role=region[name="Best Piece"] >> [data-list]:has-text("Explaining Plant Growth") >> role=button[name="Say This"]
    alt: The student's strongest assessments, with Say This ringed beside the first.
    crop: role=region[name="Best Piece"]
  - do:
      - scroll role=button[name=/^Attendance/]
      - click role=button[name=/^Attendance/]
      - fill role=textbox[name="Classes Absent"] | 4
      - fill role=textbox[name="Times Late"] | 2
      - point role=textbox[name="Times Late"]
    alt: The Attendance part open, with both numbers typed and the Times Late box ringed.
    crop: role=region[name="Attendance"]
  - do:
      - scroll role=button[name=/^For the Class/]
      - click role=button[name=/^For the Class/]
      - scroll role=button[name="+ Closing Sentence for the Class"]
      - click role=button[name="+ Closing Sentence for the Class"]
    alt: The For the Class part open, with + Closing Sentence for the Class ringed.
    crop: role=region[name="For the Class"]
  - do:
      - fill role=region[name="For the Class"] >> role=textbox | Thank you for your support at home.
      - click role=button[name="Save for Class"]
    alt: A closing sentence typed, with Save for Class ringed.
    crop: role=region[name="For the Class"]
video: write-comments.mp4
length: 0:54
scenes:
  - say: 'Report comments are written in Reporting. It opens at Write Comments. Select a student in the class list. Here it is Cece.'
    speak: 'Report comments are written in Reporting. It opens at Write Comments. Select a student in the class list. Here it is Ceecee.'
    steps:
      - click role=link[name="Reporting"] @Reporting
      - click role=link[name=/^Cece Adeyemi/] @student
  - say: 'Start with Work Habits. Select a bar for each habit. The further right the bar, the more often. A habit left blank stays out of the comment.'
    steps:
      - point role=region[name="Work Habits"] @with
      - click role=slider[name="Works With Others"] >> span >> nth=2 @Select
      - click role=slider[name="Uses Feedback"] >> span >> nth=2 @habit
      - click role=slider[name="Completes Work"] >> span >> nth=3 @right
  - say: 'Then choose Generate Comment. The draft names the grade, the best piece of work, a strength, the work habits and a next step.'
    steps:
      - click role=button[name="Generate Comment"] @Comment
      - point role=region[name="Teacher Comment"] >> role=textbox @draft
  - say: 'Read it through. To change the text, select it and type.'
    steps:
      - point role=region[name="Teacher Comment"] >> role=textbox @Read
  - say: 'When the comment is right, choose Approve and Next. The student is ticked in the list, and the next one opens.'
    steps:
      - click role=button[name=/^Approve and Next/] @Next
      - point role=link[name="Cece Adeyemi Ready"] @ticked
  - say: 'Attendance has its own part. Once absences are entered, a generated comment gains a sentence about them.'
    steps:
      - point role=region[name="Attendance"] @Attendance
---

1. Choose **Reporting**. It opens at **Write Comments**.
2. Check the report in the list at the top, here **Term 2**. Select the student, here Cece Adeyemi.
3. Under **Work Habits**, select a bar for each habit, from Rarely (the first) to Consistently (the fourth). Here, **Completes Work** is **Consistently**, and **Works With Others** and **Uses Feedback** are **Usually**.
4. Choose **Generate Comment**. If the student has a comment, as everyone does in Demo Mode, the button reads **Generate Again**. To start over, delete the old text first.
5. Read the comment, then choose **Approve and Next**. The student is ticked and the next one opens.

The draft uses sentences from the app's own bank that fit the student's grades and work habits. No AI writes them. A habit left blank is left out. **Generate Again** keeps sentences the teacher typed.

**Needs Approval** under a name means the comment is not approved. **Needs a Look** lists approved comments with a sentence that is out of date.

## Type a Comment

1. Select the box under **Teacher Comment** and type. The comment saves when another part of the page is selected.

## Change a Sentence

1. Select the student, here Cece Adeyemi. Open the part the sentence belongs to, here **Best Piece**.
2. Choose **Other Ways** beside the sentence, then **Use** beside another wording, here the first.
3. To take the sentence out, choose ✕, **Remove From Comment**.
4. To add a sentence, choose **Say This** beside what it should mention, here **Explaining Plant Growth**.

A changed comment needs approval again. Each report keeps its own comments and attendance.

## Add Attendance

1. Open **Attendance**. Type the **Classes Absent** and **Times Late**, so far this year. A generated comment gains a sentence about them.

## Add a Closing Sentence for the Class

1. Open **For the Class** and choose **+ Closing Sentence for the Class**.
2. Type the sentence, then choose **Save for Class**.

Generated comments end with this sentence. Typed comments stay as they are.
