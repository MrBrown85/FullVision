---
title: Turn On the Student Page and Print Cards
kind: job
section: Student Page and Student Voice
order: 1
summary: The Student Page is where students see their assignments and returned grades, and hand in work. It is turned on for one class at a time, and each student signs in with a printed card.
checked: 2026-12-29
pages:
  - /dashboard
  - /class-settings
keywords:
  - student login
  - sign in
  - QR code
  - card code
  - lost card
  - student portal
labels:
  - Class Settings
  - Student Page
  - Send Work
  - Reflect on Feedback
  - Show Overall Grade
  - Make and Print
  - Preview as Student
  - Open Preview
  - Return Grades
  - When I Return Them
  - As Soon As I Save
  - Overall Grade
  - Hide
  - Paused
  - Close
  - Replace and Show
  - Make
  - Show
  - Replace and Print
  - Cards Work Until
  - Print Again
next:
  - collect-student-work
  - return-grades
walk:
  - do:
      - click role=link[name="Class Settings"]
    alt: The Dashboard, with Class Settings ringed.
  - do:
      - click role=tab[name="Student Page"]
    alt: Class Settings for Science 8, with the Student Page tab ringed.
    crop: role=region[name="Science 8"]
  - do:
      - point role=switch[name="Student Page"]
    alt: The Student Page tab, with the Student Page switch at the top ringed. It is on.
    crop: role=region[name="Science 8"]
  - do:
      - point role=switch[name="Send Work"]
    alt: The list of what students can do, with the Send Work switch ringed. It is on.
    crop: role=region[name="Student Page"]
  - do:
      - scroll role=button[name=/^Make and Print/]
      - point role=button[name=/^Make and Print/]
    alt: The Students list, with Make and Print 27 Cards ringed above it.
    crop: role=region[name="Students"]
  - do:
      - scroll role=region[name="Preview as Student"]
      - click role=button[name="Open Preview"]
      - wait 1000
    alt: The Preview as Student box, with Cece Adeyemi chosen and Open Preview ringed.
    crop: role=region[name="Science 8"]
    done:
      see: role=dialog[name="Previewing as Cece Adeyemi"]
      alt: Cece Adeyemi's Student Page on a phone, with five assignments to do.
  - do:
      - press Escape
      - scroll role=button[name="Liam Chen"]
      - click role=button[name="Liam Chen"]
    alt: The Students list, with the name Liam Chen ringed.
    crop: role=region[name="Students"]
  - do:
      - click role=complementary[name="Liam Chen"] >> role=group[name="Overall Grade"] >> role=button[name="Hide"]
      - wait 12000
    alt: The panel for Liam Chen, with Hide ringed under Overall Grade.
    crop: role=complementary[name="Liam Chen"]
    done:
      see: role=complementary[name="Liam Chen"] >> text=/overall grade stays off their page/
      alt: The panel for Liam Chen, with Hide chosen and a line saying the overall grade stays off the page.
      crop: role=complementary[name="Liam Chen"]
  - do:
      - click role=complementary[name="Liam Chen"] >> role=button[name="Close"]
      - wait 800
      - scroll role=checkbox[name="Select Liam Chen"]
      - click role=checkbox[name="Select Liam Chen"]
    alt: The Students list, with the box beside Liam Chen ringed.
    crop: role=region[name="Students"]
  - do:
      - scroll role=button[name="Replace and Show"]
      - click role=button[name="Replace and Show"]
    alt: The bar above the list, which reads 1 Selected, with Replace and Show ringed.
    crop: role=region[name="Students"]
  - do:
      - click role=alertdialog >> role=button[name=/^Make/]
      - wait 1000
    alt: The message Make a Card for 1 Student, with Make and Show ringed.
done:
  see: role=dialog[name=/^Liam Chen.s Card/]
  alt: Liam Chen's card, with a code to scan and the same code in letters and numbers to type.
video: turn-on-the-student-page-and-print-cards.mp4
length: 1:04
scenes:
  - say: 'Students see their work and returned grades on the student page. To turn it on, open Class Settings, then choose the Student Page tab.'
    steps:
      - click role=link[name="Class Settings"]
      - click role=tab[name="Student Page"] @tab
  - say: 'The switch at the top turns the page on for the whole class.'
    steps:
      - point role=switch[name="Student Page"] @switch
  - say: 'Below it, choose what students can do. Send Work lets them hand in work. Show Overall Grade puts their grade at the top of My Learning.'
    steps:
      - point role=switch[name="Send Work"] @Send
      - point role=switch[name="Show Overall Grade"] @Show
  - say: 'With When I Return Them chosen, a grade stays a draft until the teacher returns it.'
    steps:
      - point role=button[name="When I Return Them"] @With
  - say: 'Students sign in with a card, not an email address. Under Students, Make and Print makes one for each student.'
    steps:
      - scroll role=button[name=/^Make and Print/] @card
      - point role=button[name=/^Make and Print/] @Under
  - say: 'The list shows who has a card. A lost card can be replaced here, and the old one stops working.'
    steps:
      - point role=columnheader[name="Card"] @list
  - say: 'To check the page, go back up to Preview as Student, pick a name, and choose Open Preview.'
    steps:
      - scroll role=region[name="Preview as Student"] @back
      - point role=region[name="Preview as Student"] >> role=combobox[name="Student"] @pick
      - click role=button[name="Open Preview"]
  - say: 'This is what Cece Adeyemi sees. Nothing is sent.'
    speak: 'This is what Ceecee Adeh-yemmy sees. Nothing is sent.'
---

1. On the Dashboard, choose **Class Settings**.
2. Choose the **Student Page** tab.
3. Check that the **Student Page** switch is on, which shows as blue. If it is grey, select it.
4. Check the switches under it for what students can do: **Send Work**, **Reflect on Feedback** and **Show Overall Grade**. The line under each says what it does.
5. Under Students, choose **Make and Print**. The button gives the number of cards, and the browser's print window opens.
6. To see what a student sees, choose a name under **Preview as Student**, here Cece Adeyemi, then **Open Preview**. Nothing is sent.

In Demo Mode all four switches are already on. In a class that has not used the Student Page, they start off.

Each card has a code to scan with a phone, and the same code to type at fullvision.ca/s. No email address is used. At sign-in the student confirms with a birthday or student number.

**Print Again** prints the same cards until another tab or screen is opened. After that, printing makes new codes.

## Choose When Students See Grades

Under **Return Grades**, **When I Return Them** keeps each grade a draft until the teacher returns it: see [Return Grades](return-grades). **As Soon As I Save** shows each grade once it is saved. If grades are waiting as drafts, choosing it returns them all, and so does turning the Student Page off. A message asks first.

## Hide One Student's Overall Grade

1. If the preview is open, close it. In the list under Students, select the name, here Liam Chen.
2. Under **Overall Grade**, choose **Hide**. The student still sees the result of each piece of work.

In the same panel, **Paused** stops one student's card from opening the page. Nothing the student handed in is lost.

## Replace a Lost Card

1. If a student's panel is open, choose **Close**. In the list under Students, tick the box beside the student, here Liam Chen.
2. Choose **Replace and Show** to show the new card on screen, or **Replace and Print** to print it.
3. In the message, choose **Make** and **Show**. If the student already has a card, this button reads Replace and Show, and the old card stops working at once.

A card shown on screen counts as printed in the list, and **Make and Print** then leaves that student out.

## Choose When Cards Stop Working

Under Students, **Cards Work Until** sets the last day. It starts as the end of the course.
