---
title: Where Your Data Lives
kind: reference
section: Privacy and Your Data
order: 1
summary: FullVision stores teacher and student information in a database in Canada. A teacher's browser keeps a copy of the classes so that FullVision works offline.
checked: 2026-12-29
pages:
  - /dashboard
demo: /dashboard
labels:
  - Sign Out
  - Download All My Data
next:
  - back-up-a-class
---

## The Database

All teacher and student information is stored by Supabase in its Montreal data centre (AWS ca-central-1). Only teachers have accounts. Each teacher sees only their own classes and students, and the database enforces this on every request. FullVision's operator has administrator access, used only to keep FullVision running, fix problems and answer teachers' requests.

Web pages are delivered by Netlify, from data centres around the world, some outside Canada. Netlify sees each device's IP address and the page it asks for, but does not receive the information in the gradebook.

Supabase, Netlify and Sentry are U.S. companies. U.S. law could, in rare cases, require them to hand over information they hold, including information stored in Canada.

FullVision does not send student information to artificial-intelligence services.

## A Teacher's Device

The browser keeps a copy of the classes so that FullVision works offline, along with changes waiting to be saved. **Sign Out** removes this copy. On a shared computer, always sign out.

Demo Mode is a sample class. Nothing in it is saved to an account.

## A Student's Device

A student opens their page with a printed card, without an account. The device stays signed in until the student taps Log Out, another card is used to sign in on it, or the card stops working. If a signed-in device is lost, replacing the card signs it out the next time it opens the page.

Pieces of a recording that the server has not yet received can stay on the device for up to 24 hours. A quiz answer with no connection waits in the browser tab until it saves.

## Error Reports

When the app hits an error on a teacher's page, it sends a report to Sentry, which stores it in Germany. A report holds the error message, where in the code it happened, the page and the browser type. Before it is sent, FullVision removes its log messages, form contents and the part of the page address that identifies a student, and masks email addresses, ids, dates and numbers. Sentry sees the address of the device that sends it, as any website does. The Student Page sends no error reports.

## Downloaded Files

**Download All My Data**, in the account menu at the top right, saves one Excel file of every class. A class backup saves one class in a file that can be restored: see [Back Up a Class](back-up-a-class).

These files are outside FullVision's protection. Keep them only where the school district allows student records, and delete them when they are no longer needed.

The full [Privacy Policy](/privacy.html) covers what FullVision stores, who can see it and how long it is kept.
