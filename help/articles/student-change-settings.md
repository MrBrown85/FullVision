---
title: Change Settings
kind: job
section: For Students
order: 14
summary: Settings changes the text size, adds a card for another class and switches between classes.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - text size
  - bigger
  - font
  - gear
  - second class
  - another class
  - add card
  - switch
labels:
  - Settings
  - Text Size
  - Large
  - Larger
  - Done
  - Add Card
  - Card Code
  - Continue
  - Student Number
  - 'Yes'
  - Switch Class
  - Science 8
next:
  - student-sign-in
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - click role=button[name="Settings"]
    alt: The student page, with the Settings gear ringed at the top right.
  - do:
      - click role=radio[name="Larger"]
    alt: Settings open, with Larger ringed under Text Size.
    crop: body
  - do:
      - click role=dialog[name="Settings"] >> role=button[name="Done"]
    alt: Settings with larger text, with Done ringed at the top.
    crop: body
    done:
      see: html.sp-size-larger main
      alt: The student page with larger text.
  - do:
      - click role=button[name="Settings"]
      - click role=dialog[name="Settings"] >> role=button[name="Add Card"]
    alt: Settings open, with Add Card ringed.
    crop: body
  - do:
      - fill role=textbox[name="Card Code"] | H4KM-2PQX
      - click role=button[name="Continue"]
    alt: The Add Card screen with a code typed and Continue ringed.
    crop: body
  - do:
      - fill role=textbox[name="Student Number"] | 1234567
      - scroll role=button[name="Yes"]
      - click role=button[name="Yes"]
    alt: The birthday menus and the Student Number box filled in, with Yes ringed.
    crop: body
    done:
      see: text="Humanities 8"
      alt: The page for the added class, Humanities 8.
  - do:
      - wait 1000
      - click role=button[name="Settings"]
      - click role=list[name="Switch Class"] >> role=button[name=/^Science 8/]
    alt: Settings open, with Science 8 ringed under Switch Class.
    crop: body
---

1. Choose **Settings**, the gear at the top right.
2. Under **Text Size**, choose **Large** or **Larger**.
3. Choose **Done**.

## Add a Card for Another Class

1. Choose **Settings**, then **Add Card**.
2. Type the new card's **Card Code**, then choose **Continue**.
3. Select the birthday, or type the **Student Number**, then choose **Yes**.

## Switch Class

1. Choose **Settings**, then a class under **Switch Class**, here **Science 8**.
