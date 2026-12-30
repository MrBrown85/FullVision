---
title: Choose a Class's Competencies
kind: job
section: Class Settings
order: 2
summary: A class assesses the curricular competencies listed on the Competencies tab in Class Settings, each with its I Can statements, grouped in folders.
checked: 2026-12-29
pages:
  - /class-settings
demo: /dashboard
keywords:
  - remove competency
  - I Can
  - folders
  - curriculum
  - Re-link
  - CSV
labels:
  - Class Settings
  - Science 8
  - Competencies
  - Unit Conversions
  - Remove from Class…
  - Remove
  - Re-link Curriculum
  - Next
  - Apply Changes
  - Add Back
  - Add a statement, then press Enter
  - Add Competency
  - New Competency
  - Add Folder
  - Select
  - Sharing Findings
  - Move to Folder
  - Applying and Innovating
  - Change
  - Done
  - Import / Export
  - Export Competencies
  - Import From CSV…
  - Counts as One
next:
  - set-up-grading
  - copy-a-class-setup
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=button[name=/^Science 8/]
      - click role=tab[name="Competencies"]
    alt: Class Settings for Science 8, with the Competencies tab ringed.
    crop: main
  - do:
      - scroll role=button[name=/^More actions for Unit Conversions$/]
      - click role=button[name=/^More actions for Unit Conversions$/]
    alt: The list of competencies, with the ⋯ button beside Unit Conversions ringed.
    crop: role=group[name="Planning and Conducting"]
  - do:
      - click role=menuitem[name="Remove from Class…"]
    alt: The menu for Unit Conversions, with Remove from Class ringed.
    crop: role=group[name="Planning and Conducting"]
  - do:
      - click role=alertdialog >> role=button[name="Remove"]
    alt: A message asking to remove Unit Conversions and saying its scores are kept, with Remove ringed.
    done:
      see: text=/· 26 Competencies/
      alt: Science 8 with 26 Competencies under its name, and Unit Conversions gone from the list.
  - do:
      - scroll role=button[name="Re-link Curriculum"]
      - click role=button[name="Re-link Curriculum"]
    alt: The BC Curriculum Link panel, with Re-link Curriculum ringed.
    crop: main
  - do:
      - click role=button[name="Next"]
    alt: The courses for Grade 8 with Science 8 ticked, and Next ringed.
    crop: main
  - do:
      - click role=button[name="Apply Changes"]
      - scroll role=button[name=/^More actions for Unit Conversions$/]
    alt: The review showing Unit Conversions ticked to Add Back, with Apply Changes ringed.
    crop: main
    done:
      see: xpath=//button[@aria-label="More actions for Safety & Ethics"]/following::button[@aria-label="More actions for Unit Conversions"]
      alt: Unit Conversions back at the end of its folder.
      crop: role=group[name="Planning and Conducting"]
  - do:
      - scroll role=button[name=/^PC4 Unit Conversions/]
      - click role=button[name=/^PC4 Unit Conversions/]
    alt: The list of competencies, with Unit Conversions ringed.
    crop: role=group[name="Planning and Conducting"]
  - do:
      - scroll [placeholder="Add a statement, then press Enter"]
      - fill [placeholder="Add a statement, then press Enter"] | I can choose a unit that suits what I measure.
      - press Enter
    alt: Unit Conversions open, with the box for a new I Can statement ringed.
    crop: role=group[name="Planning and Conducting"]
    done:
      see: role=textbox[name="I Can Statements 3"]
      alt: Three I Can statements under Unit Conversions.
      crop: role=group[name="Planning and Conducting"]
  - do:
      - scroll role=button[name="Add Competency"]
      - click role=button[name="Add Competency"]
    alt: The buttons above the list, with Add Competency ringed.
    crop: main
  - do:
      - fill input:focus | Lab Notebook
      - press Tab
    alt: A new competency at the foot of the list, with its Title box ringed.
    crop: main
    done:
      see: role=button[name=/Lab Notebook .*/]
      alt: The new competency, named Lab Notebook.
      crop: main
  - do:
      - scroll role=button[name="Add Folder"]
      - click role=button[name="Add Folder"]
      - fill input:focus | Lab Skills
      - press Enter
    alt: A new folder at the foot of the list, with its name box ringed.
    crop: main
  - do:
      - scroll role=button[name="Select"]
      - click role=button[name="Select"]
    alt: The buttons above the list, with Select ringed.
    crop: main
  - do:
      - scroll role=checkbox[name=/Sharing Findings/]
      - click role=checkbox[name=/Sharing Findings/]
    alt: A box beside each competency, with the one for Sharing Findings ringed.
    crop: main
  - do:
      - scroll role=button[name="Move to Folder"]
      - click role=button[name="Move to Folder"]
      - click role=menuitem[name="Applying and Innovating"]
    alt: The list of folders under Move to Folder, with Applying and Innovating ringed.
    crop: main
  - do:
      - click role=alertdialog >> role=button[name="Change"]
    alt: A message saying how many students' grades would change, with Change ringed.
  - do:
      - click role=button[name="Done"]
      - scroll role=group[name="Applying and Innovating"] >> text="Sharing Findings"
    alt: The list of competencies with one ticked, and Done ringed.
    done:
      see: role=group[name="Applying and Innovating"] >> text="Sharing Findings"
      alt: Sharing Findings now in the folder Applying and Innovating.
      crop: role=group[name="Applying and Innovating"]
  - do:
      - scroll role=button[name="Import / Export"]
      - click role=button[name="Import / Export"]
      - click text="Export Competencies"
    ring: role=menuitem[name=/^Export Competencies/]
    alt: The Import / Export menu, with Export Competencies ringed.
    crop: main
video: choose-a-class-competencies.mp4
length: 0:58
scenes:
  - say: 'A class assesses the competencies listed in its settings. To change the list, open Class Settings.'
    steps:
      - click role=link[name="Class Settings"] @open
  - say: 'Choose Science 8, then the Competencies tab. They come from the BC curriculum, grouped in folders.'
    steps:
      - click role=button[name=/^Science 8/] @8
      - click role=tab[name="Competencies"] @tab
      - point role=group[name="Questioning and Predicting"] @grouped
  - say: 'To remove one, here Unit Conversions, open the three-dot menu beside it.'
    steps:
      - scroll role=button[name=/^More actions for Unit Conversions$/] @To
      - point role=button[name=/^PC4 Unit Conversions/] @Conversions
      - click role=button[name=/^More actions for Unit Conversions$/] @beside
  - say: 'Choose Remove from Class.'
    steps:
      - click role=menuitem[name="Remove from Class…"] @Class
  - say: "A message says that the scores are kept. If grades would change, it also says how many students' grades."
    steps:
      - point role=alertdialog @message
  - say: 'Read it, then choose Remove. The class now has one competency fewer.'
    steps:
      - click role=alertdialog >> role=button[name="Remove"] @Remove
      - scroll text=/· 26 Competencies/ @class
      - point text=/· 26 Competencies/ @one
  - say: 'To add it back, choose Re-link Curriculum. Every change is shown for review before it is applied.'
    steps:
      - point role=button[name="Re-link Curriculum"] @back
  - say: "Add Competency makes one of the class's own. Add Folder makes a new folder."
    steps:
      - point role=button[name="Add Competency"] @Competency
      - point role=button[name="Add Folder"] @Folder
---

This page changes what the class assesses. For how scores become a grade, see [Set Up Grading](set-up-grading).

## Remove a Competency

1. On the Dashboard, choose **Class Settings**.
2. Select the class, here **Science 8**, then the **Competencies** tab.
3. Open the ⋯ menu beside the competency, here **Unit Conversions**.
4. Choose **Remove from Class…**.
5. Read the message, then choose **Remove**.

The message says that the scores are kept. If grades would change, it also says how many students' grades and gives one example.

## Add a Competency Back

1. Choose **Re-link Curriculum**.
2. With the class's course ticked, here **Science 8**, choose **Next**.
3. Check that **Unit Conversions** is ticked to **Add Back**, then choose **Apply Changes**.

It returns at the end of its folder.

## Add an I Can Statement

1. Select the competency, here **Unit Conversions**, to open it.
2. Type a statement in **Add a statement, then press Enter**.

A printed report shows a competency's first statement. A competency with no statement prints nothing on a report.

## Add a Competency of the Class's Own

1. Choose **Add Competency**. It opens at the foot of the list, in no folder.
2. Type its name in the box that reads **New Competency**, here Lab Notebook.

The smaller box beside the name holds its code. Once the name is typed, the code matches it, and can then be changed.

## Make a Folder

1. Choose **Add Folder**, type a name, here Lab Skills, and press Enter.

**Counts as One** on a folder makes it count once in the overall. See [Set Up Grading](set-up-grading). The ✕ on a folder deletes it after a message: its competencies stay in the class and their scores are kept.

## Move Competencies to a Folder

1. Choose **Select**.
2. Tick each competency to move, here **Sharing Findings**.
3. Choose **Move to Folder**, then the folder, here **Applying and Innovating**.
4. If a message says grades would change, choose **Change**.
5. Choose **Done**.

## Export or Import

1. Choose **Import / Export**, then **Export Competencies**. A CSV file is saved.

**Import From CSV…**, in the same menu, takes a file with the same columns. A review lists what is new, unticked, and nothing changes until **Apply Changes**.
