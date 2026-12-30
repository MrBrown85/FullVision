---
title: Let Students Make Groups
kind: job
section: Student Page and Student Voice
order: 5
summary: On group or pair work that students send in FullVision, the students can form their own groups. The teacher approves, changes or refuses them.
checked: 2026-12-29
pages:
  - /assignments
  - /dashboard
  - /assignments/new
demo: /dashboard
keywords:
  - work together
  - pairs
  - group work
  - permission
labels:
  - Assignments
  - New Assessment
  - Assignment Title
  - Category
  - Group
  - Pair
  - Do Students Send You Their Work?
  - 'Yes'
  - Students Make Their Own Groups
  - Students Make Their Own Pairs
  - With My Permission
  - How Many in a Group?
  - Group Students
  - Complete/Incomplete
  - Create Assessment
  - Send Work
  - Class Settings
  - Dashboard
  - See 3 Groups
  - OK
  - OK All 3
  - Say No
  - Later
  - Change
  - Change Groups
  - Made by Students
  - Save Groups
  - New Group
  - Not in a Group
next:
  - grade-group-work-two-ways
walk:
  - do:
      - click role=link[name="Assignments"]
    alt: The Dashboard, with Assignments ringed in the bar at the top.
  - do:
      - click role=link[name="New Assessment"]
    alt: The Assignments page, with New Assessment ringed.
  - do:
      - fill role=textbox[name="Assignment Title"] | Plate Boundary Skit
      - select role=combobox[name="Category"] | Projects & Communication
    alt: A new assessment with its title typed and the Category list ringed.
    crop: main
  - do:
      - click role=button[name="Group"]
    alt: The Students line, with Group ringed beside Individual and Pair.
    crop: main
  - do:
      - scroll role=group[name="Do Students Send You Their Work?"]
      - click role=group[name="Do Students Send You Their Work?"] >> role=button[name="Yes"]
    alt: The question Do Students Send You Their Work?, with Yes ringed.
    crop: role=region[name="Student Work"]
  - do:
      - scroll role=switch[name="Students Make Their Own Groups"]
      - click role=switch[name="Students Make Their Own Groups"]
    alt: The Students section, with the Students Make Their Own Groups switch ringed.
    crop: main
  - do:
      - scroll role=button[name="Complete/Incomplete"]
      - click role=button[name="Complete/Incomplete"]
    alt: The Scoring line, with Complete/Incomplete ringed.
    crop: main
  - do:
      - click role=button[name="Create Assessment"]
      - wait 1500
      - scroll main >> article:has-text("Group"):has-text("Complete/Incomplete")
      - wait 800
    alt: The finished form, with Create Assessment ringed at the bottom.
    done:
      see: role=article[name="Plate Boundary Skit"]
      alt: Plate Boundary Skit in the list of assessments, marked Group.
  - do:
      - click role=link[name="Dashboard"]
    alt: The bar at the top, with Dashboard ringed.
  - do:
      - click role=link[name="See 3 Groups"]
    alt: The Dashboard Inbox, with See 3 Groups ringed.
  - do:
      - click role=listitem[name="Noor Al-Rashid, Sam Blackwood"] >> role=button[name="OK"]
    alt: Three groups asking to work together, with OK ringed beside Noor Al-Rashid and Sam Blackwood.
    done:
      see: role=dialog[name="2 Groups Asking to Work Together"]
      alt: Two groups left to answer.
  - do:
      - click role=listitem[name=/^Priya Kaur/] >> role=button[name="Change"]
    alt: A group of three, with Change ringed.
  - do:
      - click role=button[name=/^Move Liam Chen/]
      - click role=menuitem[name="Not in a Group"]
    alt: Change Groups, with Not in a Group ringed in the menu beside Liam Chen.
    crop: role=dialog[name="Change Groups"]
  - do:
      - click role=button[name="Save Groups"]
    alt: Change Groups, with Save Groups ringed.
    done:
      see: role=dialog[name="1 Group Asking to Work Together"]
      alt: One group left to answer.
video: let-students-make-groups.mp4
length: 1:04
scenes:
  - say: 'For group work, students can form their own groups, and the teacher approves them. Start in Assignments, and choose New Assessment.'
    steps:
      - click role=link[name="Assignments"] @Assignments
      - click role=link[name="New Assessment"] @Assessment
  - say: 'Type the Assignment Title, and choose a Category.'
    steps:
      - fill role=textbox[name="Assignment Title"] | Plate Boundary Skit @Title
      - select role=combobox[name="Category"] | Projects & Communication @Category
  - say: 'Beside the students, choose Group. Pair works the same way.'
    steps:
      - click role=button[name="Group"] @Group
  - say: 'Further down is Do Students Send You Their Work? Choose Yes.'
    steps:
      - scroll role=group[name="Do Students Send You Their Work?"] @Further
      - click role=group[name="Do Students Send You Their Work?"] >> role=button[name="Yes"] @Yes
  - say: 'Now a new switch appears, back up with the students. Turn on Students Make Their Own Groups.'
    steps:
      - scroll role=switch[name="Students Make Their Own Groups"] @back
      - click role=switch[name="Students Make Their Own Groups"] @Groups
  - say: 'With My Permission is already on, so each group waits for an answer. Below it, a limit can be set on the size.'
    steps:
      - point text="With My Permission" >> xpath=../.. @Permission
      - point text="How Many in a Group?" >> xpath=.. @limit
  - say: 'Beside Scoring, choose how the work is scored, here Complete/Incomplete. Then choose Create Assessment.'
    speak: 'Beside Scoring, choose how the work is scored, here Complete or Incomplete. Then choose Create Assessment.'
    steps:
      - scroll role=button[name="Complete/Incomplete"] @Scoring
      - click role=button[name="Complete/Incomplete"] @Incomplete
      - click role=button[name="Create Assessment"] @Create
  - say: 'The new assessment goes to the foot of the list, marked Group. When students form a group, the request comes to the Inbox on the Dashboard.'
    steps:
      - scroll main >> article:has-text("Group"):has-text("Complete/Incomplete") @new
      - point role=article[name="Plate Boundary Skit"] @marked
---

The class needs **Send Work** on, under Student Page in **Class Settings**: see [Turn On the Student Page and Print Cards](turn-on-the-student-page-and-print-cards).

1. Choose **Assignments**.
2. Choose **New Assessment**.
3. Type the **Assignment Title**, here Plate Boundary Skit, and choose a **Category**, here Projects & Communication.
4. Choose **Group**. For pairs, choose **Pair**.
5. Under **Do Students Send You Their Work?**, choose **Yes**.
6. Scroll back up to Students. Under Group, turn on **Students Make Their Own Groups**. It appears only after Yes is chosen.
7. Beside Scoring, choose how it is scored, here **Complete/Incomplete**.
8. Choose **Create Assessment**.

With pairs, the switch reads **Students Make Their Own Pairs**. **With My Permission** is on at first, so the groups wait for an answer. **How Many in a Group?** limits the size of a group. The **Group Students** box can be left as it is.

## Answer the Groups That Ask

A group that students make is on the assessment as soon as it is made. Demo Mode has three asking on Light Refraction Lab.

1. Choose **Dashboard**.
2. In the Inbox, choose **See 3 Groups**. The Assignments page opens, with the groups listed over Light Refraction Lab.
3. Choose **OK** beside a group, here Noor Al-Rashid and Sam Blackwood.

**Say No** takes a group off the assessment. **OK All 3** approves every group, and **Later** leaves them waiting.

## Change a Group

1. Choose **Change** beside a group, here the one with Priya Kaur. That group is outlined on the next screen.
2. Choose the ⋯ beside a name, here Liam Chen, and choose a group or **Not in a Group**.
3. Choose **Save Groups**. This also answers each group that was changed.

**Change Groups**, in the ⋯ menu of any group assessment, opens the same screen. Groups the students formed are marked **Made by Students**. **New Group** adds one. Students who are already graded stay where they are.
