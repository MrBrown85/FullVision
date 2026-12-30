---
title: Return Grades
kind: job
section: Assignments
order: 1.2
summary: A grade stays a Draft, seen only by the teacher, until it is returned. Returning it shows the student the grade and its comments.
checked: 2026-12-29
pages:
  - /assignments
keywords:
  - give back
  - publish
  - release
  - hide grades
  - unreturn
labels:
  - Draft
  - Assignments
  - To Return
  - Light Refraction Lab
  - Return
  - Graded
  - Scientific Inquiry
  - Data & Analysis
  - Communication
  - Proficient
  - Returned
  - Undo
  - View as Student
  - See the Work
  - Take Back
  - Take Back Returned Work…
next:
  - grade-an-assessment
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - click role=button[name=/^To Return/]
    alt: The top of the Assignments page, with To Return ringed among the filters.
    crop: main
  - do:
      - click main >> role=button[name="Light Refraction Lab"]
    alt: The one assessment with grades to return, Light Refraction Lab, ringed.
    crop: main
  - do:
      - click role=button[name=/^Return \d+ Graded, Light Refraction Lab/]
    alt: Light Refraction Lab open, with Return 2 Graded ringed at its top right.
    crop: main
  - do:
      - click role=alertdialog >> role=button[name=/^Return \d+ Graded/]
      - wait 1500
      - scroll main >> role=button[name="Light Refraction Lab"]
      - wait 9000
    alt: The message Return 2 Grades Now, naming Liv and Maya, with Return 2 Graded ringed.
    done:
      see: 'role=article[name="Light Refraction Lab"] >> text="2 Returned"'
      alt: Light Refraction Lab, which now reads 2 Returned.
      crop: main
  - do:
      - scroll role=region[name="Ines Larsen"]
      - click role=region[name="Ines Larsen"] >> role=group[name="Scientific Inquiry"] >> role=button[name="Proficient"]
      - click role=region[name="Ines Larsen"] >> role=group[name="Data & Analysis"] >> role=button[name="Proficient"]
      - click role=region[name="Ines Larsen"] >> role=group[name="Communication"] >> role=button[name="Proficient"]
    alt: Ines Larsen scored on two criteria, with Proficient ringed on the third, Communication.
    crop: role=region[name="Ines Larsen"]
  - do:
      - scroll role=region[name="Ines Larsen"]
      - click role=region[name="Ines Larsen"] >> role=button[name=/^Return, /]
      - wait 12000
    alt: Draft beside Ines Larsen's name, and Return ringed beside the comment box.
    crop: role=region[name="Ines Larsen"]
    done:
      see: 'role=region[name="Ines Larsen"] >> text=/^Returned/'
      alt: Ines Larsen's scores, with Returned and the date beside the name.
      crop: role=region[name="Ines Larsen"]
  - do:
      - scroll role=region[name="Ines Larsen"]
      - click role=region[name="Ines Larsen"] >> role=button[name=/^See the Work/]
    alt: Ines Larsen's row, with the tray button beside the name ringed.
    crop: role=region[name="Ines Larsen"]
  - do:
      - click role=contentinfo >> role=button[name=/^Returned/]
    alt: The work open beside its rubric, with Returned and the date ringed at the foot.
  - do:
      - click role=menuitem[name="Take Back"]
      - wait 1000
    alt: The menu on Returned, with Take Back ringed.
    crop: role=dialog[name="Light Refraction Lab"]
done:
  see: role=contentinfo >> text="Draft"
  alt: The work still open, with Draft beside the grade again.
---

1. Choose **Assignments**.
2. Choose **To Return**. The number counts grades not yet returned.
3. Select the assessment, here **Light Refraction Lab**.
4. At the top right, choose **Return** 2 **Graded**. The number is how many are waiting.
5. A box names the students. Choose **Return** 2 **Graded** again.

The list goes back to the top. Further down, the assessment now reads 2 Returned.

The student sees the grade and comments under My Learning on the student page. Before the return, the same line reads Waiting for Feedback. To check, select the student on the Dashboard, choose **View as Student**, then My Learning.

A comment with no level is a draft too, and is returned with the rest. In Demo Mode, the two drafts on Light Refraction Lab are comments only.

## Return to One Student

1. In the same assessment, **Light Refraction Lab**, score the work. Here, Ines Larsen is **Proficient** in **Scientific Inquiry**, **Data & Analysis** and **Communication**. **Draft** appears beside the name.
2. Choose **Return** beside the comment box. For a few seconds, **Undo** stops it. Then the name reads **Returned** and the date.

If **To Return** was chosen before, the list can narrow to it again while scoring. The assessment stays open.

If a returned score is changed, it is a **Draft** again. The student still sees the grade returned before, until the new one is returned.

## Take Back a Grade

1. Beside the name of a student with a returned grade, here Ines Larsen from the section above, choose the tray button, **See the Work**.
2. Beside the grade, choose **Returned**.
3. Choose **Take Back**. The grade is a **Draft** again, and the student no longer sees it. **Undo** is offered for a few seconds first.

To take back every returned grade on an assessment, open its ⋯ menu and choose **Take Back Returned Work…**.
