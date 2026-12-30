---
title: Print Sticker Sheets
kind: job
section: Student Page and Student Voice
order: 2
summary: A sticker sheet gives each student 80 small stickers with a code. A student sticks one on each paper, and a scanned pile is then sorted by student.
checked: 2026-12-29
pages:
  - /class-settings
keywords:
  - labels
  - Avery
  - scan
  - QR code
  - paper
labels:
  - Class Settings
  - Student Page
  - Print Sticker Sheets
  - Pick Students
  - All Students
  - Sticker Sheets
  - Plain Paper
  - Print
  - Next Sheet
  - Split a Scan…
  - New Code for
  - Make New Code
next:
  - add-work-done-on-paper
  - turn-on-the-student-page-and-print-cards
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=tab[name="Student Page"]
      - scroll role=button[name="Print Sticker Sheets"]
      - click role=button[name="Print Sticker Sheets"]
      - wait 1000
    alt: The Students part of the Student Page tab, with Print Sticker Sheets ringed.
    crop: role=region[name="Students"]
  - do:
      - point role=dialog >> role=button[name="Sticker Sheets"]
    alt: The Print Sticker Sheets window, with Cece Adeyemi's sheet pictured and Sticker Sheets ringed. It is chosen.
  - do:
      - point role=dialog >> role=button[name=/^Print \d/]
    alt: The Print Sticker Sheets window, with Print 27 Pages ringed.
    done:
      see: role=dialog >> text="27 sheets · 80 stickers each"
      alt: Cece Adeyemi's sheet of 80 stickers, with 27 sheets ready to print.
      crop: role=dialog[name="Print Sticker Sheets"]
  - do:
      - select role=dialog >> role=combobox | Pick Students
      - click role=dialog >> role=checkbox[name="Liam Chen"]
    alt: Pick Students chosen, with the box beside Liam Chen ringed in the list of names.
  - do:
      - point role=dialog >> role=button[name=/^Print \d/]
    alt: Liam Chen ticked in the list of names, with Print 1 Page ringed.
  - do:
      - select role=dialog >> role=combobox | All Students · 27
      - click role=dialog >> role=button[name="Next Sheet"]
      - click role=dialog >> role=button[name=/^New Code for/]
      - wait 600
    alt: Noor Al-Rashid's sheet pictured, with New Code for Noor ringed under it.
  - do:
      - click role=alertdialog >> role=button[name="Make New Code"]
      - wait 1000
    alt: The message New Code for Noor, with Make New Code ringed.
  - do:
      - point role=dialog >> role=button[name=/^Print Noor/]
    alt: The line saying Noor has a new code, with Print Noor's Sheet ringed under the picture.
video: print-sticker-sheets.mp4
length: 1:05
scenes:
  - say: 'With a sticker on each paper, a scanned pile can be sorted by student. To print the stickers, open Class Settings and choose the Student Page tab.'
    steps:
      - click role=link[name="Class Settings"]
      - click role=tab[name="Student Page"] @tab
  - say: 'Scroll down to the students, and choose Print Sticker Sheets.'
    steps:
      - scroll role=button[name="Print Sticker Sheets"] @down
      - click role=button[name="Print Sticker Sheets"]
  - say: 'Each student gets one sheet of eighty stickers. It works for every assessment in the class.'
    steps:
      - point role=dialog >> text="27 sheets · 80 stickers each" @sheet
  - say: 'For letter-size label sheets, leave Sticker Sheets chosen. The labels are four across and twenty down.'
    steps:
      - point role=dialog >> role=button[name="Sticker Sheets"] @leave
  - say: 'Plain Paper is for ordinary paper. It adds lines to cut along.'
    steps:
      - point role=dialog >> role=button[name="Plain Paper"] @Plain
  - say: 'The list at the top is set to All Students. To print for only a few, change it to Pick Students and tick their names.'
    steps:
      - point role=dialog >> role=combobox @list
  - say: 'Then choose Print. The button gives the number of pages.'
    steps:
      - point role=dialog >> role=button[name=/^Print \d/] @choose
  - say: 'In the print window that opens, print at 100%, not Fit to Page. Otherwise the stickers will not line up with the labels.'
    speak: 'In the print window that opens, print at one hundred percent, not Fit to Page. Otherwise the stickers will not line up with the labels.'
    steps:
      - point role=dialog >> text=/^Print at 100%/ @print
---

1. On the Dashboard, choose **Class Settings**.
2. Choose the **Student Page** tab. Scroll down and choose **Print Sticker Sheets**.
3. Leave **Sticker Sheets** chosen for letter-size sheets of 80 labels, 4 across and 20 down.
4. Choose **Print**. The button gives the number of pages, one for each student. In the browser's print window, print at 100%, not Fit to Page.

For ordinary paper, choose **Plain Paper** in step 3. It adds lines to cut along.

Sticker sheets print even if the Student Page is off. The code on a sticker does not open the Student Page: that takes a [student card](turn-on-the-student-page-and-print-cards).

One sheet works for every assessment in the class, since the sticker names only the student and the class. The assessment is chosen when the scan is added: see [Add Work Done on Paper](add-work-done-on-paper). In **Split a Scan…**, a page with a readable sticker is named By Sticker. Any other page is named by typing.

## Print for Some Students

1. In the list at the top of the window, choose **Pick Students** in place of **All Students**. Then tick each name, here Liam Chen.
2. Choose **Print**.

## Replace Lost Stickers

1. If the list at the top reads **Pick Students**, choose **All Students**. Under the picture, choose the right arrow, **Next Sheet**, until the student's sheet shows, here Noor Al-Rashid. Then choose **New Code for** Noor.
2. Choose **Make New Code**. The student's old stickers stop working at once.
3. Under the picture, choose **Print** Noor's Sheet. The Print button at the foot of the window prints the whole list.
