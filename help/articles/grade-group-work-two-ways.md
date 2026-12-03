---
title: Grade Group Work Two Ways
section: Assignments
order: 6
summary: On pair or group work, each criterion of a rubric is graded either once for the group or for each student on their own. A group project can give every member the group's mark on the shared part and each student their own mark on their own part.
checked: 2026-12-02
pages:
  - /assignments
  - /gradebook
demo: /assignments
keywords:
  - pair
  - group project
  - jigsaw
  - individual mark
  - Graded Individually
labels:
  - More
  - Edit Assessment
  - + New Assessment
  - + New
  - Students
  - Pair
  - Group
  - Scoring
  - Rubric
  - Competencies
  - Grade Individually
  - Save Changes
  - Create Assessment
  - Undo
  - Grade Submissions
  - Comment
  - Students in This Group
  - Overall Comment
  - Back to Group Grade
  - Grade Separately
  - Missing
  - Excused
  - The Group
next:
  - build-and-grade-with-a-rubric
  - grade-an-assessment
shots:
  - file: grade-group-work-two-ways.jpg
    route: /assignments
    steps:
      - click main >> text="Light Refraction Lab"
      - click role=button[name="More for Light Refraction Lab"]
      - click text="Hide Checklists"
      - click role=button[name="More for Light Refraction Lab"]
      - click text="Edit Assessment"
      - click role=checkbox[name="Grade Individually: Data & Analysis"]
      - click role=button[name="Save Changes"]
      - wait 800
      - click role=link[name="Gradebook"]
      - wait 800
      - click role=gridcell[name^="Aiden Singh, Light Refraction Lab"]
      - wait 800
      - click .grdt-crit[aria-label="Scientific Inquiry"] >> role=button[name="Proficient"]
      - click role=button[name="Aiden Singh, Proficient"]
      - click role=button[name="Olivia Tam, Developing"]
      - click .grdt-crit[aria-label="Communication"] >> role=button[name="Extending"]
      - click role=button[name="More for Communication"]
      - click role=menuitem[name="Grade Olivia Tam Separately on Communication"]
      - click .grdt-crit[aria-label="Communication"] >> role=button[name="Olivia Tam, Developing"]
      - click .grdt-crit[aria-label="Communication"] >> [data-gr="apart-menu"]
    clip: 836,64,592,620
---

In a jigsaw project, for example, each student keeps their own notes and the group builds one simulation together. The notes criterion is graded for each student and the simulation criterion once for the group. Each student's grade on the assessment comes from both.

## Set Which Criteria Are Graded Individually

1. On the Assignments page, choose **+ New Assessment** (in a narrower window it reads **+ New**), or open an assessment's **More** menu (the three dots) and choose **Edit Assessment**.
2. Under **Students**, choose **Pair** or **Group** and set up the pairs or groups.
3. Under **Scoring**, choose **Rubric** or **Competencies**. Each criterion, or each competency, has a **Grade Individually** tick under its name.
4. Tick **Grade Individually** on each criterion graded for each student. Leave the others unticked: they are graded once for the group.
5. Choose **Save Changes**, or **Create Assessment** on a new one.

Ticking a criterion changes no mark. Unticking one that members have already marked makes their mark the group's when they all hold the same one; a member with nothing on it then takes the group's mark, and Save asks first. Members whose marks differ keep their own, and the message after Save says so, with **Undo**.

The tick belongs to the assessment, not the rubric, so other assessments that use the same rubric are unchanged. It appears only on pair and group work scored with a rubric or competencies.

## Grade the Criteria

1. Open the assessment in the grader: choose **Grade Submissions** on the Assignments page, or select a member's score in the Gradebook. The grader opens on the pair or group.
2. A criterion graded for the group has one row of levels. The level chosen there is given to every member.
3. A criterion graded individually has a line for each member. Choose a level on each line. Choosing a member's name shows the work that member sent.
4. On a criterion graded individually, **Comment** opens a box for each member. Each note is that member's alone.
5. **Students in This Group** shows each member's own grade on the assessment. The **Overall Comment** is the group's and is given to every member.

![The grader on a pair's lab report, with one criterion graded for each student and one student apart on another](img/grade-group-work-two-ways.jpg 'Scientific Inquiry is graded for the group and Data & Analysis for each student. Olivia Tam is apart on Communication.')

## Take One Student Apart on One Criterion

A member who did not take part in one shared piece, such as a student away for the simulation, can be graded on their own on that criterion and stay with the group on the rest.

1. Choose the three dots beside the criterion's name, then the line with the student's name, such as Grade Olivia Tam Separately on Communication.
2. The student's own line appears under the criterion's levels. They keep the group's level, comment and ticks until these are changed; from then on a change reaches only them. A criterion left blank for them is left out of their grade.
3. To put them back, choose the three dots at the end of their line, then **Back to Group Grade**. When this would change their mark, it asks first and names what changes. The message after it offers **Undo**.

## Grade Separately Is Different

**Grade Separately**, in the menu beside a member under **Students in This Group**, takes that student out of the group's grade on the whole assessment: every criterion is then graded for them alone. **Grade Individually** applies to one criterion for every member, and each student stays with the group on the other criteria. **Back to Group Grade** returns a student graded separately to the group's mark on the group's criteria; their marks on criteria graded individually stay their own.

## Missing, Excused and Sent Work

**Missing** and **Excused** apply to the whole assessment. A member with a mark or comment of their own on a criterion must have it cleared before either can be set.

Any member of a pair or group can send the work from their student page; it is not a setting. When the work is returned, each criterion on the student's page says "You" when it was graded for that student alone, or "Your Group" when it was the group's. A student never sees a group-mate's own marks.

## On the Phone

In the phone app, a pair or group's card shows **The Group** with the group's criteria, then each member with their own criteria and grade. The three dots beside a criterion offer the same choices as on the desktop. See [Use FullVision on Your Phone](use-fullvision-on-your-phone).
