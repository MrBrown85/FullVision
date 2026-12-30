---
title: Sign In With a Card
kind: job
section: For Students
order: 1
summary: The student page opens when the code on a printed card is scanned or typed.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - log in
  - login
  - code
  - QR
  - password
  - birthday
  - student number
  - log out
  - locked
labels:
  - or type it
  - Continue
  - Student Number
  - 'Yes'
  - 'No'
  - Password
  - Use Different Code
  - Settings
  - Sign Out
  - This code was not recognized. Check the letters and numbers on your card.
  - The information does not match. Check your birthday or student number.
  - This card is locked after too many incorrect attempts. Ask your teacher to unlock it.
  - The student page is turned off for this class. Ask your teacher.
  - Too many attempts. Wait 15 minutes and try again.
next:
  - student-hand-in-work
walk:
  - do:
      - fill input[id=sp-code] | P3R8-WDK4
    alt: The first screen of the student page, with the box for the card code ringed.
  - do:
      - click role=button[name="Continue"]
    alt: The card code typed in, with Continue ringed at the bottom.
    crop: body
  - do:
      - fill role=textbox[name="Student Number"] | 1234567
    alt: The question Is this you, Cece, with the Student Number box ringed under the birthday menus.
    crop: body
  - do:
      - click role=button[name="Yes"]
    alt: A student number typed in, with Yes ringed.
    crop: body
    done:
      see: role=navigation[name="Your Page"]
      alt: The student page open on Bulletins, with four tabs along the bottom.
  - do:
      - click role=button[name="Settings"]
    alt: The student page, with the Settings gear ringed at the top right.
    crop: body
  - do:
      - click role=dialog[name="Settings"] >> role=button[name="Sign Out"]
      - wait 1000
    alt: Settings open, with Sign Out ringed at the bottom.
    crop: body
  - do:
      - click role=alertdialog >> role=button[name="Sign Out"]
    alt: The question Sign Out, with the red Sign Out button ringed.
    crop: body
    done:
      see: role=heading[name="Signed Out"]
      alt: The message Signed Out, with the Scan Card button under it.
  - fresh: true
    do:
      - click role=button[name="Continue"]
      - click role=button[name="No"]
    alt: The question Is this you, Cece, with No ringed.
    crop: body
    done:
      see: role=heading[name="Give This Card Back"]
      alt: The message Give This Card Back, with the Use Different Code button under it.
---

1. Scan the card, or type its code at fullvision.ca/s under **or type it**.
2. Choose **Continue**.
3. Select the birthday, or type the **Student Number**.
4. If the name is correct, choose **Yes**.

Some cards have a printed password. The page then asks for **Password** instead of the birthday or **Student Number**.

## Sign Out

1. Choose **Settings**, the gear at the top right.
2. Choose **Sign Out**.
3. Choose **Sign Out** again.

The card is needed to sign in again.

## The Card Is Someone Else's

1. After **Continue**, choose **No**.

Return the card to the teacher. To open the page with another card, choose **Use Different Code**.

## If the Page Says

- **This code was not recognized. Check the letters and numbers on your card.** Type the code again.
- **The information does not match. Check your birthday or student number.** Correct it, then choose **Yes**. Five wrong tries lock the card.
- **This card is locked after too many incorrect attempts. Ask your teacher to unlock it.** Only the teacher can unlock it.
- **The student page is turned off for this class. Ask your teacher.** Only the teacher can turn it on.
- **Too many attempts. Wait 15 minutes and try again.** Wait, then check each letter of the code.
