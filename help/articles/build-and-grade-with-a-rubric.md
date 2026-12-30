---
title: Build and Grade With a Rubric
kind: job
section: Assignments
order: 4
summary: A rubric describes each level of the work, one row for each criterion. A criterion linked to a competency scores that competency.
checked: 2026-12-29
pages:
  - /assignments
  - /assignments/new
keywords:
  - criteria
  - descriptors
  - single-point rubric
  - comment bank
  - checklist
labels:
  - Assignments
  - New Assessment
  - Assignment Title
  - Module
  - Cells & Body Systems
  - Category
  - Labs & Investigations
  - Scoring
  - Rubric
  - Name This Rubric
  - '+ From Competency'
  - Data Recording
  - '+ Add Criterion'
  - Save Rubric
  - Create Assessment
  - Plate Boundaries Explainer
  - Research Quality
  - Critical Analysis
  - Presentation
  - Proficient
  - Comment
  - Add to Bank
  - Bank
  - Standard
  - Advanced
  - Single-Point
  - Work On
  - Went Beyond
  - More
  - Rubrics
  - Experimental Design Rubric
  - Use in New Assessment
  - Edit Rubric
next:
  - grade-an-assessment
  - return-grades
walk:
  - do:
      - click role=link[name="Assignments"]
      - click role=link[name="New Assessment"]
    alt: The Assignments page, with New Assessment ringed at the top right.
  - do:
      - fill role=textbox[name="Assignment Title"] | Density Lab
      - select role=combobox[name="Module"] | Cells & Body Systems
      - select role=combobox[name="Category"] | Labs & Investigations
    alt: The New Assessment form with the title Density Lab typed and a module chosen, and Category ringed.
    crop: main
  - do:
      - click role=group[name="Scoring"] >> role=button[name="Rubric"]
      - scroll [placeholder="Name This Rubric"]
      - fill [placeholder="Name This Rubric"] | Density Lab Rubric
    alt: An empty rubric with four levels, and the box for its name ringed.
    crop: role=region[name="Scoring"]
  - do:
      - scroll role=button[name="+ From Competency"]
      - click role=button[name="+ From Competency"]
      - scroll role=option[name=/Data Recording/]
      - click role=option[name=/Data Recording/]
      - wait 500
    alt: The list of competencies open under the rubric, with Data Recording ringed.
    crop: main
  - do:
      - scroll role=button[name="Save Rubric"]
      - click role=button[name="Save Rubric"]
      - wait 800
    alt: The rubric with one criterion, Data Recording, described at each level, and Save Rubric ringed.
    crop: role=region[name="Scoring"]
  - do:
      - click role=button[name="Create Assessment"]
      - wait 1500
    alt: The finished form, with Create Assessment ringed at the bottom right.
    crop: main
    done:
      see: role=article[name="Density Lab"]
      alt: Density Lab at the end of the module Cells & Body Systems, with its rubric named under it.
      crop: main
  - do:
      - scroll main >> role=button[name="Plate Boundaries Explainer"]
      - click main >> role=button[name="Plate Boundaries Explainer"]
    alt: The list of assessments, with Plate Boundaries Explainer ringed.
    crop: main
  - do:
      - scroll role=region[name="Cece Adeyemi"]
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Research Quality"] >> role=button[name="Proficient"]
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Critical Analysis"] >> role=button[name="Proficient"]
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Presentation"] >> role=button[name="Proficient"]
    alt: Cece Adeyemi scored Proficient on two criteria, with Proficient ringed on the third, Presentation.
    crop: role=article[name="Plate Boundaries Explainer"]
  - do:
      - click role=region[name="Cece Adeyemi"] >> role=button[name=/^Comment on Research Quality/]
      - fill role=region[name="Cece Adeyemi"] >> role=textbox[name=/^Comment on Research Quality/] | Three strong sources.
    ring: role=region[name="Cece Adeyemi"] >> role=button[name=/^Comment on Research Quality/]
    alt: Comment ringed under Research Quality, with an empty comment box beside it.
    crop: role=region[name="Cece Adeyemi"]
    done:
      see: role=region[name="Cece Adeyemi"] >> text="Three strong sources."
      alt: Cece Adeyemi scored on all three criteria, with a comment on Research Quality and Draft beside the name.
      crop: role=region[name="Cece Adeyemi"]
  - do:
      - click role=region[name="Cece Adeyemi"] >> role=button[name="Add to Bank"]
    alt: Cece Adeyemi's comment on Research Quality, with Add to Bank ringed under it.
    crop: role=region[name="Cece Adeyemi"]
  - do:
      - scroll role=region[name="Noor Al-Rashid"]
      - click role=region[name="Noor Al-Rashid"] >> role=group[name="Research Quality"] >> role=button[name="Proficient"]
      - click role=region[name="Noor Al-Rashid"] >> role=button[name=/^Comment on Research Quality/]
      - wait 500
      - click role=region[name="Noor Al-Rashid"] >> role=group[name="Bank"] >> role=button >> nth=1
      - wait 800
    alt: Noor Al-Rashid scored Proficient on Research Quality, with the kept comment ringed beside Bank.
    crop: role=region[name="Noor Al-Rashid"]
    done:
      see: 'role=region[name="Noor Al-Rashid"] >> textarea[aria-label^="Comment on"]:not(:placeholder-shown)'
      alt: The kept comment in Noor Al-Rashid's comment box.
      crop: role=region[name="Noor Al-Rashid"]
  - do:
      - click main >> role=button[name="More"]
      - click role=menuitem[name="Rubrics"]
      - wait 800
    alt: The ⋯ menu at the top of the Assignments page, with Rubrics ringed.
    crop: main
  - do:
      - click role=dialog >> role=button[name=/^Experimental Design Rubric/]
      - click role=dialog >> role=button[name="Use in New Assessment"]
      - wait 1500
    alt: The Rubric Bank with Experimental Design Rubric open, and Use in New Assessment ringed.
done:
  see: 'role=region[name="Scoring"] >> text=/^3 criteria/'
  alt: The New Assessment form, with Experimental Design Rubric already in it.
video: build-and-grade-with-a-rubric.mp4
length: 1:13
scenes:
  - say: 'A rubric describes each level of the work. To build one, choose Assignments, then New Assessment.'
    steps:
      - click role=link[name="Assignments"] @Assignments
      - click role=link[name="New Assessment"] @Assessment
  - say: 'Type an Assignment Title, then choose a Category.'
    steps:
      - fill role=textbox[name="Assignment Title"] | Density Lab @Title
      - select role=combobox[name="Category"] | Labs & Investigations @Category
  - say: 'Beside Scoring, choose Rubric. Give the new one a name.'
    steps:
      - scroll [placeholder="Name This Rubric"] @Beside
      - click role=group[name="Scoring"] >> role=button[name="Rubric"] @Rubric
      - fill [placeholder="Name This Rubric"] | Density Lab Rubric @name
  - say: 'Choose From Competency, then select one, here Data Recording. The wording of the competency fills all four levels. Repeat for each criterion.'
    steps:
      - scroll role=button[name="+ From Competency"] @Choose
      - click role=button[name="+ From Competency"] @Competency
      - scroll role=option[name=/Data Recording/] @select
      - click role=option[name=/Data Recording/] @Recording
      - scroll [placeholder="Name This Rubric"] @The
      - point role=row[name=/^Data Recording/] @competency
  - say: 'Choose Save Rubric, then Create Assessment.'
    steps:
      - click role=button[name="Save Rubric"] @Rubric
      - click role=button[name="Create Assessment"] @Assessment
  - say: 'To score with a rubric, open the assessment. This one is Plate Boundaries Explainer.'
    steps:
      - scroll main >> role=button[name="Plate Boundaries Explainer"] @score
      - click main >> role=button[name="Plate Boundaries Explainer"] @Explainer
  - say: 'Each criterion has its own line. Select a level on every one. Here, Cece Adeyemi is Proficient on all three.'
    speak: 'Each criterion has its own line. Select a level on every one. Here, Ceecee Adeh-yemmy is Proficient on all three.'
    steps:
      - scroll role=region[name="Cece Adeyemi"] @criterion
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Research Quality"] >> role=button[name="Proficient"] @Here
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Critical Analysis"] >> role=button[name="Proficient"] @Proficient
      - click role=region[name="Cece Adeyemi"] >> role=group[name="Presentation"] >> role=button[name="Proficient"] @three
  - say: 'To explain a level, choose Comment under the criterion, and type.'
    steps:
      - click role=region[name="Cece Adeyemi"] >> role=button[name=/^Comment on Research Quality/] @Comment
      - fill role=region[name="Cece Adeyemi"] >> role=textbox[name=/^Comment on Research Quality/] | Three strong sources. @type
  - say: 'Add to Bank keeps that comment. For the next student at the same level, choose Comment, then select it beside Bank.'
    steps:
      - click role=region[name="Cece Adeyemi"] >> role=button[name="Add to Bank"] @Bank
      - scroll role=region[name="Noor Al-Rashid"] @next
      - click role=region[name="Noor Al-Rashid"] >> role=group[name="Research Quality"] >> role=button[name="Proficient"] @level
      - click role=region[name="Noor Al-Rashid"] >> role=button[name=/^Comment on Research Quality/] @Comment
      - click role=region[name="Noor Al-Rashid"] >> role=group[name="Bank"] >> role=button >> nth=1 @beside
---

1. Choose **Assignments**, then **New Assessment**.
2. Type an **Assignment Title**, here Density Lab. Choose a **Module**, here **Cells & Body Systems**, and a **Category**, here **Labs & Investigations**.
3. Beside **Scoring**, choose **Rubric**. In **Name This Rubric**, type a name, here Density Lab Rubric.
4. Choose **+ From Competency** and select one, here **Data Recording**. Its wording fills the four levels. Repeat for each criterion.
5. Choose **Save Rubric**.
6. Choose **Create Assessment**. It is added at the end of its module.

Any wording can be typed over. For a criterion that is not a competency, choose **+ Add Criterion**.

## Score With the Rubric

Every assessment with a rubric is scored this way. The one here is from Demo Mode.

1. Select the assessment, here **Plate Boundaries Explainer**, under Ungrouped Assignments.
2. Select a level for each criterion. Here, Cece Adeyemi is **Proficient** in **Research Quality**, **Critical Analysis** and **Presentation**.
3. To explain a level, choose **Comment** under the criterion, here **Research Quality**, and type.

## Use a Comment Again

1. Under the comment, here for Cece Adeyemi, choose **Add to Bank**.
2. Give another student the same level, here Noor Al-Rashid, **Proficient** in **Research Quality**. Choose **Comment**, then the comment beside **Bank**.

## Three Styles of Rubric

- **Standard:** one description for each level.
- **Advanced:** checkboxes in each level. Ticking every box in a level selects that level. Another level can be chosen instead.
- **Single-Point:** only Proficient is described. While scoring, notes go under **Work On** and **Went Beyond**.

## Use a Saved Rubric

1. On **Assignments**, open the ⋯ menu, **More**, beside **New Assessment**. Choose **Rubrics**.
2. Select a rubric, here **Experimental Design Rubric**, then choose **Use in New Assessment**.

The new assessment still needs a title and a category. Add them, then choose **Create Assessment**.

To change a saved rubric, select it in the same list, then choose **Edit Rubric**.
