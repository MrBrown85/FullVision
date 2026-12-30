---
title: Post Bulletins
kind: job
section: Student Page and Student Voice
order: 1
summary: Bulletins is a one-way feed of announcements and reminders for a class. Students read them on their Student Page, and the teacher sees who has seen each one.
checked: 2026-12-29
pages:
  - /bulletins
  - /dashboard
demo: /dashboard
keywords:
  - announcement
  - reminder
  - feed
  - seen
  - reaction
labels:
  - Bulletins
  - Write to
  - Announcement
  - Reminder
  - Post
  - Not Seen Yet
  - Add a Link
  - Link Address
  - Link Name
  - Cancel
  - Add a File
  - Stays Pinned Until
  - Linked To
  - Let Students React
  - Seen by
  - Remind All
  - Edit
  - Unpin
  - Delete
  - Save
  - View as Student
  - Open Bulletins →
  - Class Settings
next:
  - set-up-a-reflection
walk:
  - do:
      - click role=link[name="Bulletins"]
    alt: The Dashboard, with Bulletins ringed in the bar at the top.
  - do:
      - click role=button[name=/^Write to Block A/]
    alt: The Bulletins page, with the box to write to Block A ringed.
    crop: main
  - do:
      - click role=button[name="Announcement"]
      - fill [placeholder="Write to Block A · Science 8"] | Bring safety goggles on Thursday.
    alt: The open bulletin, with Announcement chosen and the box for the words ringed.
    crop: role=form
  - do:
      - click role=button[name="Post"]
    alt: A message about safety goggles typed, with Post ringed.
    crop: role=form
    done:
      see: text="Not Seen Yet"
      alt: The new announcement under Today, marked Not Seen Yet.
  - do:
      - click role=button[name="Add a Link"]
      - fill role=textbox[name="Link Address"] | https://www.khanacademy.org
    alt: The boxes for a link, with Link Address ringed.
    crop: role=form
  - do:
      - point role=form >> role=button[name="Add a File"]
    alt: The open bulletin, with Add a File ringed.
    crop: role=form
  - do:
      - click role=button[name="Cancel"]
      - wait 12000
      - click role=button[name=/^Write to Block A/]
      - click role=button[name="Reminder"]
    alt: The open bulletin, with Reminder ringed.
    crop: role=form
  - do:
      - point role=textbox[name="Stays Pinned Until"]
    alt: A reminder, with the Stays Pinned Until date ringed.
    crop: role=form
  - do:
      - select role=combobox[name="Linked To"] | Plate Boundaries Explainer
    alt: A reminder, with the Linked To list ringed.
    crop: role=form
  - do:
      - click role=switch[name="Let Students React"]
    alt: The open bulletin, with the Let Students React switch ringed.
    crop: role=form
  - do:
      - click role=button[name="Cancel"]
      - wait 12000
      - scroll role=button[name=/^Seen by 19 of 27/]
      - click role=button[name=/^Seen by 19 of 27/]
    alt: The Cell Theory announcement, with its Seen by line ringed.
    crop: main
  - do:
      - scroll role=button[name=/^Remind All/]
      - point role=button[name=/^Remind All/]
    alt: The students who have not seen the bulletin, with Remind All 8 ringed.
    crop: main
  - do:
      - scroll role=article[name=/^Reminder/] >> button[class*="more"]
      - click role=article[name=/^Reminder/] >> button[class*="more"]
    alt: The pinned reminder, with its ⋯ button ringed.
    crop: role=article[name=/^Reminder/]
  - do:
      - point role=menuitem[name="Edit"]
    alt: The ⋯ menu open, with Edit ringed above Share, Unpin and Delete.
    crop: main
  - do:
      - press Escape
      - scroll role=button[name="View as Student"]
      - click role=button[name="View as Student"]
    alt: The Bulletins page, with View as Student ringed at the top right.
    crop: main
    done:
      see: text=/Previewing as/
      alt: A preview of the student page on a phone, showing the class's bulletins.
---

## Post a Bulletin

1. Choose **Bulletins** in the bar at the top.
2. Select the **Write to** box, here for Block A.
3. Choose **Announcement** or **Reminder**, then type the message in the box that reads **Write to** Block A. Here: Bring safety goggles on Thursday.
4. Choose **Post**.

Students read bulletins on their page. Only the teacher writes them. **Open Bulletins →** on the Dashboard also opens the page. Until the Student Page is on, the page says so, with a link to **Class Settings**.

## Add a Link or a File

1. In an open bulletin, choose **Add a Link** and fill in **Link Address**, here https://www.khanacademy.org. The **Link Name** box is optional.
2. To add a photo or a PDF, choose **Add a File**.

## Set Up a Reminder

1. If a bulletin is already open, choose **Cancel**. Select the **Write to** box and choose **Reminder**.
2. Set **Stays Pinned Until** to keep it at the top until that day.
3. To tie it to a piece of work, choose the assessment under **Linked To**, here Plate Boundaries Explainer.

## Let Students React

1. Turn on **Let Students React** to let students answer with an emoji. It is off for a new bulletin.

## See Who Has Seen It

1. Choose **Cancel** to close an open bulletin, then select a **Seen by** line, here on the Cell Theory announcement.
2. **Remind All** puts the bulletin back at the top of the page for those who have not seen it.

The list also names who reacted and with what.

## Edit, Pin or Delete

1. Open the ⋯ menu on a bulletin, here the **Reminder** under Pinned.
2. Choose **Edit**, **Unpin** or **Delete**. A bulletin that is not pinned offers Pin instead. A reminder also has Share.

**Edit** opens the bulletin again; **Save** keeps the changes. **Delete** asks first. Students no longer see the bulletin, the record of who has seen it is deleted, and its files cannot come back.

## See What Students See

1. Choose **View as Student**.
