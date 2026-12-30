---
title: Reporting Terms
kind: job
section: Class Settings
order: 1
summary: Reporting terms divide the school year into report periods. Each term ends on a report date, and a report shows the year to date as of that date.
checked: 2026-12-30
pages:
  - /class-settings
demo: /dashboard
labels:
  - Class Settings
  - Reporting Terms
  - Dates From
  - Create New
  - Start With
  - 3 Terms
  - Replace With This School’s Dates
  - Use This School’s Dates
  - Save Terms
  - Change
  - Edit Dates
  - + Add Term
next:
  - print-report-cards
  - getting-ready-for-report-cards
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed above the class's figures.
  - do:
      - click role=tab[name="Reporting Terms"]
    alt: Class Settings for Science 8, with the Reporting Terms tab ringed.
  - do:
      - click role=button[name="Create New"]
    alt: The Reporting Terms tab, with Create New ringed beside Dates From.
    crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - click role=button[name="3 Terms"]
    alt: The class's own dates open to change, with 3 Terms ringed beside Start With.
    crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - click role=button[name="Save Terms"]
    alt: Three terms with their dates filled in, and Save Terms ringed.
    crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - click role=button[name="Change"]
    alt: The message Change the Terms, saying how many students' grades would change, with Change ringed.
    done:
      see: strong:text-is("Term 3")
      alt: The Reporting Terms tab with the three terms saved.
      crop: role=tabpanel[name="Reporting Terms"]
  - fresh: true
    do:
      - click role=link[name="Class Settings"]
      - click role=tab[name="Reporting Terms"]
      - select role=combobox[name="Dates From"] | Salish Secondary
    alt: The Reporting Terms tab, with the Dates From menu ringed.
    crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - click role=button[name="Replace With This School’s Dates"]
    alt: Salish Secondary chosen, with Replace With This School’s Dates ringed.
    crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - click role=button[name="Save Terms"]
    alt: The school's four terms filled in, with Save Terms ringed.
    crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - click role=button[name="Change"]
    alt: The message Change the Terms, saying how many students' grades would change, with Change ringed.
    done:
      see: role=tabpanel[name="Reporting Terms"] >> strong:text-is("Term 4")
      alt: The Reporting Terms tab with the school's four terms saved.
      crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - click role=button[name="Edit Dates"]
    alt: The saved terms, with Edit Dates ringed at the bottom right.
    crop: role=tabpanel[name="Reporting Terms"]
  - do:
      - fill role=tabpanel[name="Reporting Terms"] >> role=textbox >> nth=0 | Fall Term
      - click role=button[name="Save Terms"]
    alt: The first term renamed Fall Term, with Save Terms ringed.
    crop: role=tabpanel[name="Reporting Terms"]
video: reporting-terms.mp4
length: 1:02
scenes:
  - say: "A class's terms end on its report dates. To set them, open Class Settings, then the Reporting Terms tab."
    steps:
      - click role=link[name="Class Settings"]
      - click role=tab[name="Reporting Terms"] @tab
  - say: 'Dates From lists schools. If your school is there, choose it to use its dates. If not, choose Create New.'
    steps:
      - point role=combobox[name="Dates From"] @From
      - click role=button[name="Create New"]
  - say: 'Beside Start With, choose the closest match. Here it is 3 Terms.'
    steps:
      - click role=button[name="3 Terms"]
  - say: "Each term has a name, a start date and an end date. Correct any that differ from your school's. Then choose Save Terms."
    steps:
      - point role=tabpanel[name="Reporting Terms"] >> role=textbox >> nth=0 @name
      - point role=tabpanel[name="Reporting Terms"] >> input[type="date"] >> nth=0 @start
      - point role=tabpanel[name="Reporting Terms"] >> input[type="date"] >> nth=1 @end
      - click role=button[name="Save Terms"]
  - say: 'A report shows the year to date, up to the last day of its term. So new dates can move a grade. This message says how many students that affects. The scores themselves stay the same. To go ahead, choose Change.'
    steps:
      - point role=alertdialog @message
      - click role=button[name="Change"]
  - say: 'The three terms are saved, and Reporting has a report for each one. To correct a date later, choose Edit Dates.'
    steps:
      - point role=tabpanel[name="Reporting Terms"] >> strong:text-is("Term 1") >> xpath=../.. @three
      - point role=button[name="Edit Dates"] @correct
---

1. On the Dashboard, choose **Class Settings**.
2. Open the **Reporting Terms** tab.
3. Choose **Create New**.
4. Beside **Start With**, choose the closest match, here **3 Terms**.
5. Correct any name or date that differs from the school's. Then choose **Save Terms**.
6. If grades would change, a message gives the number of students. Choose **Change**.

The message counts students whose grade on a report changes because the report now ends on another date. No score changes.

In a class with letter grades, a grade under 50% shows IE (Insufficient Evidence) until the last day of the last term, then F. Check that date before saving.

A class has up to six terms. **+ Add Term** adds one.

## Use a School's Dates

1. Open **Class Settings**, then **Reporting Terms**. Choose the school under **Dates From**.
2. Choose **Replace With This School’s Dates**.
3. Choose **Save Terms**.
4. In the message, choose **Change**.

In a class with no terms, the button reads **Use This School’s Dates**. If the school is not in the list, make the dates with **Create New**.

Reporting then lists each report under the school's name for it, not the term's name.

## Change a Term Later

1. Open the **Reporting Terms** tab and choose **Edit Dates**.
2. Change the name or date, then choose **Save Terms**.

Comments stay with their report: the first term's stay with the first term when its dates change.
