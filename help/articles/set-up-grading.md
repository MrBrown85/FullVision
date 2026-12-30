---
title: Set Up Grading
section: Getting Started
order: 4
summary: Grading settings decide how scores become a grade, shown as a proficiency level, a letter grade and percent, or both.
checked: 2026-12-29
pages:
  - /class-settings
demo: /dashboard
labels:
  - Class Settings
  - Science 8
  - Grading
  - Grading System
  - Proficiency
  - Letter
  - Both
  - Calculation Method
  - Decaying Average
  - Change Method
  - Check With a Student
  - Student
  - Course Percentage
  - Edit
  - + Add Category
  - Category name
  - Categories
  - Total
  - Save
  - Cancel
  - Competencies
  - Questioning and Predicting
  - Counts as One
  - Change
  - Points and Proficiency
  - Copy Grading Setup…
next:
  - create-your-first-assessment
  - grade-an-assessment
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=button[name=/^Science 8/]
      - click role=tab[name="Grading"]
    alt: Class Settings with Science 8 chosen, and the Grading tab ringed.
    crop: main
  - do:
      - click role=radio[name=/^Both/]
    ring: role=group[name="Grading System"] >> label:has-text("Both")
    alt: Proficiency, Letter and Both under Grading System, with Both ringed.
    crop: role=tabpanel[name="Grading"]
  - do:
      - scroll role=radio[name=/^Decaying Average/]
      - click role=radio[name=/^Decaying Average/]
    ring: role=group[name="Calculation Method"] >> label:has-text("Decaying Average")
    alt: Six calculation methods, each with its result for the same scores, and Decaying Average ringed.
    crop: role=region[name="Competency Proficiency"]
  - do:
      - click role=button[name="Change Method"]
    alt: A message saying how many students' proficiency would change, with Change Method ringed.
    done:
      see: text="Exactly How Decaying Average Works"
      alt: Decaying Average chosen, with Check With a Student showing the grade it gives beside it.
      crop: role=tabpanel[name="Grading"]
  - do:
      - scroll role=region[name="Course Percentage"]
      - click role=region[name="Course Percentage"] >> role=button[name="Edit"]
    alt: Course Percentage with its three categories and their weights, and Edit ringed.
    crop: role=region[name="Course Percentage"]
  - do:
      - scroll role=button[name="+ Add Category"]
      - click role=button[name="+ Add Category"]
      - fill input[placeholder="Category name"]:placeholder-shown | Tests
      - fill role=region[name="Course Percentage"] >> input[value="0"] | 10
    alt: A new category named Tests at the foot of the list, with its weight box ringed.
    crop: role=region[name="Course Percentage"]
  - do:
      - fill role=region[name="Course Percentage"] >> input[value="25"] | 15
      - click role=region[name="Course Percentage"] >> role=button[name="Save"]
    alt: Four categories with a total of 100%, and Save ringed.
    crop: role=region[name="Course Percentage"]
  - do:
      - click role=alertdialog >> role=button[name="Save"]
    alt: A message saying 27 students' grades would change, with Save ringed.
done:
  see: section:has(> * h2:text-is("Course Percentage"), > h2:text-is("Course Percentage")):has(button:text-is("Edit")) >> text=/^Tests/
  alt: Course Percentage saved, with Tests at 10% beside the other categories.
  crop: role=region[name="Course Percentage"]
video: set-up-grading.mp4
length: 1:15
scenes:
  - say: 'Grading settings decide how scores become a grade. Open Class Settings, then choose the Grading tab.'
    steps:
      - click role=link[name="Class Settings"]
      - click role=tab[name="Grading"] @tab
  - say: 'Under Grading System, choose what students and families see. Proficiency is a level from Emerging to Extending.'
    steps:
      - point role=group[name="Grading System"] @System
  - say: 'Letter is a letter grade and percent. Both shows proficiency day to day, with the letter and percent on reports.'
    steps:
      - point role=group[name="Grading System"] >> label:has-text("Letter grade and %") @letter
      - click role=radio[name=/^Both/]
  - say: 'Next is the Calculation Method. Each shows its result for the same scores.'
    steps:
      - scroll role=radio[name=/^Decaying Average/] @Next
      - point role=group[name="Calculation Method"] @Each
  - say: 'Decaying Average counts newer scores more. If grades would change, a message says how many. Choose Change Method.'
    steps:
      - click role=radio[name=/^Decaying Average/]
      - point role=alertdialog @message
      - click role=button[name="Change Method"]
  - say: 'Check With a Student shows the grade one student gets with these settings.'
    steps:
      - point role=region[name="Check With a Student"] >> role=combobox[name="Student"]
      - point role=region[name="Check With a Student"] >> text="Overall Grade" @grade
  - say: 'In a Letter or Both class, categories have weights. Under Course Percentage, choose Edit.'
    steps:
      - scroll role=region[name="Course Percentage"] @Both
      - click role=region[name="Course Percentage"] >> role=button[name="Edit"]
  - say: 'Choose Add Category at the foot of the list. Type its name, and a weight beside it.'
    steps:
      - scroll role=button[name="+ Add Category"] @Choose
      - click role=button[name="+ Add Category"] @list
      - fill input[placeholder="Category name"]:placeholder-shown | Tests @name
      - fill role=region[name="Course Percentage"] >> input[value="0"] | 10 @weight
  - say: 'Adjust the other weights until the total is one hundred percent, then choose Save. A message asks first, because the whole year changes.'
    steps:
      - fill role=region[name="Course Percentage"] >> input[value="25"] | 15 @weights
      - click role=region[name="Course Percentage"] >> role=button[name="Save"]
      - click role=alertdialog >> role=button[name="Save"] @first
---

1. On the Dashboard, choose **Class Settings**.
2. Select the class, here **Science 8**, then the **Grading** tab.
3. Under **Grading System**, choose what students and families see, here **Both**. The others are **Proficiency** and **Letter**.
4. Choose a **Calculation Method**, here **Decaying Average**. Each shows its result for the same example scores.
5. If grades would change, a message says how many. Choose **Change Method**.

**Check With a Student** shows the grade one student gets with these settings.

## Weigh Categories

This is for a class set to **Letter** or **Both** in step 3 above. A Proficiency class shows no percent, so the weights are not used.

1. Under **Course Percentage**, choose **Edit**.
2. Choose **+ Add Category**. Type a name in **Category name**, here Tests, then its weight, here 10.
3. Change the other weights until the **Total** is 100%, here Quizzes & Checks from 25 to 15. Then choose **Save**.
4. If grades would change, a message says how many. Choose **Save** again.

**Edit** also opens **Points and Proficiency**, above. Either **Save** saves both, and either **Cancel** leaves both as they were.

Once a class has categories, work with no category, or in one weighted 0%, is left out of the grade and of each competency's level.

## Good to Know

- A change to grading applies to the whole year, including terms that have ended. Report cards already printed, and marks already copied to MyEducation BC, stay as they were.
- On the **Competencies** tab, **Counts as One** makes a folder count once in the overall. With it off, each competency in the folder counts on its own.
- **Points and Proficiency** sets the percent each level counts as, and where each level starts on a points score.
- **Copy Grading Setup…** brings in the settings of another class, or sends these to one. See [Copy a Class's Setup](copy-a-class-setup).
