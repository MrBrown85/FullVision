---
title: Read Bulletins
kind: job
section: For Students
order: 13
summary: The Bulletins tab shows messages, photos, pages and links from the teacher.
checked: 2026-12-30
pages:
  - /s
window: 390x844
open: /s/#demo-card
keywords:
  - message
  - announcement
  - reminder
  - photo
  - link
  - video
  - react
  - emoji
labels:
  - Bulletins
  - Cell Theory Reading
  - Back
  - Inside a Cell (video)
  - Thumbs Up
  - Hide Reminder
  - New
next:
  - student-check-what-is-due
setup:
  - click role=button[name="Continue"]
  - click role=button[name="Yes"]
walk:
  - do:
      - scroll role=button[name=/^Cell Theory Reading/] >> nth=0
      - click role=button[name=/^Cell Theory Reading/] >> nth=0
    alt: The Bulletins tab scrolled down, with the first page of Cell Theory Reading ringed.
    crop: body
    done:
      see: role=heading[name="Cell Theory Reading"]
      alt: The first page of Cell Theory Reading at full size, with Back above it.
  - do:
      - click main >> role=button[name="Back"]
    alt: The page at full size, with Back ringed.
    crop: body
  - do:
      - scroll main >> text="Inside a Cell (video)"
      - point main >> text="Inside a Cell (video)"
    ring: role=button[name=/Inside a Cell/]
    alt: A bulletin with a link, with Inside a Cell (video) ringed.
    crop: body
  - do:
      - scroll role=button[name="Thumbs Up"]
      - click role=button[name="Thumbs Up"]
    alt: The row of faces and signs under a bulletin, with Thumbs Up ringed.
    crop: body
  - do:
      - click role=button[name="Hide Reminder"]
    alt: The yellow reminder at the top, with the circle on it ringed.
    crop: body
---

1. In **Bulletins**, scroll down and choose a page, here **Cell Theory Reading**.
2. Choose **Back**, the arrow at the top left.

The student page opens on **Bulletins**. New ones are under the **New** line.

## Open a Link

1. Choose the link, here **Inside a Cell (video)**.

A website opens.

## React to a Bulletin

1. Under the bulletin, choose a reaction, here **Thumbs Up**.

Choosing it again removes it. Only some bulletins have reactions.

## Hide a Reminder

1. Choose **Hide Reminder**, the circle on the yellow reminder.

The reminder message stays in **Bulletins**, under the day it was posted.
