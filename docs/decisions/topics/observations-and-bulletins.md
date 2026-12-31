# Observations and Bulletins

What holds now. It replaces 26 older entries; `DECISIONS.md` lists them. **(waits on Colin)** marks a point built before he answered it.

An observation is a teacher's note about a student. A bulletin is a post to a class. They are in four places: the computer app (`features/`), the phone page (`teacher-mobile/`), the student page (`s/`) and the iPhone apps (`ios/`). A point that names none holds in all of them that have the feature.

## Who Can See an Observation

1. No student ever sees an observation, on the student page or in the students' iPhone app. Nothing a student can reach may read one (`database/functions/student-reads.sql`).
2. A Concern, a Note, and any observation made from a reflection are private: never printed or sent home. One from a reflection stays out of reports whatever its type, and an edit can't change that. (The reflection part was the orchestrator's ruling, which Colin can reverse.)
3. As the app stands, any other observation reaches a family only in Print Reports, when the teacher turns on Observations, which starts off. One linked to an assessment doesn't print (`door/reportFeedback.ts`). Write Comments shows observations to read, and puts none in the comment, until Colin decides. A comment from before may still quote one.
4. The words of a Concern or a Note are hidden until Show, everywhere, "on the phone too". The computer app does this, and for one made from a reflection too. **The app differs:** the phone page and the iPhone app show them in full, "as the teacher holds the phone" (`teacher-mobile/observe-notes.ts`, `features/observations/model/phoneFeed.ts`).
5. A search may match hidden words, which stay hidden until Show. That was the lead's call, made for Write Comments and resting on how the old Observations page searched. Write Comments still matches them (`features/reporting/model/panels.ts`). The Observations page and the Student page look in a private observation's words only while they show (`features/observations/model/feed.ts`, `features/student/model/notes.ts`). The teacher's iPhone app searches them in full.
6. Follow-ups are for the teacher only. They never print, count toward a grade, or reach students or Generate.

## What an Observation Holds

1. Four types, as words and never emoji: Strength, Growth, Concern and Note. Note is yellow and neutral: never a strength.
2. It can carry tags and a context, and link to an assessment or a competency.
3. It has no level, on any screen, and none shows on a card or in a competency's evidence list. A level saved before stays stored. It is never a grade, and nothing is deleted.
4. One written about several students is saved as one for each. Save and Delete change only the one opened. Still open: whether one capture should be one server row.
5. One written up later is filed under the day it was observed. The phone page files it under the day it was written (`teacher-mobile/tab-observe.ts`).
6. A Concern offers to flag the student.
7. No photos on an observation, and no dictation, for now. Speak in the teacher's iPhone app is the exception.

## Writing One

1. On the computer, writing starts with the student. One strip of chips is the same everywhere a note is written. `@` names a student, `#` a tag, `!` a type and `/` a starter. Enter sends.
2. After Add, the box empties, students and links included. "After writing a comment, it should reset."
3. **+ Add Observation** starts with the students picked in the class list.
4. A half-written one keeps everything: type, tags, students, links and words. (The lead's call.)
5. On the computer's Student page, the box's hint is "Add an observation…". Elsewhere it is "What did you notice?" (The lead's call.)
6. The edit window is the same white card. Nothing is written until Save. Esc and Cancel leave the observation as it was.
7. The phone page has one form: a student's sheet with one-tap starters and Write Your Own…. **+ Observe** on a student's profile opens that sheet, with no quote of the student's words. The student's answers stay on the profile, under About Me.

## Sentence Starters

1. One list for each teacher, used in every class: My Sentence Starters, under Observations. Duplicate Class doesn't copy starters.
2. A starter can carry dispositions and Core Competencies, never a class's custom tags. There is one row for each wording.
3. The menus put the most used first, by Times Used. My Sentence Starters keeps the teacher's own order.
4. Save as Starter keeps what is in the box as a new starter. The observation still waits for Add.

## Follow-Ups and Deleting

1. A follow-up is a dated entry under one observation: Called Home, Spoke With Student, Still Happening, Resolved, or words alone. Each is edited or deleted on its own.
2. It never has a card of its own. The observation's card shows the count and opens the list in place.
3. A Concern is open until it has a Resolved follow-up.
4. Deleting an observation shows Undo. One with follow-ups asks first, because they are deleted with it. In the teacher's iPhone app, the Observe tab asks before every delete; a student's profile asks only when there are follow-ups.
5. When a deleted one goes for good: `docs/decisions/topics/data-and-saving.md`.

## The Observations Page on the Computer

1. The feed is a list of cards, one column under day headings. There is no sticky-note view.
2. A card shows its type as a solid word block, and the time; the day is in the heading. One used in a report says "Quoted in Report N".
3. A day's count takes a capital: "8 Observations".
4. The class list shows the days since each student was last observed, in place of grades: amber from 21 days, "None" if never.
5. **Not Observed in 3+ Weeks** keeps only those students and counts them. A student being written about stays in the list.
6. The Dashboard has no Observations card or grid. "Toss the grid, keep the signal." Its student cards keep "Last observed N days ago", amber from 21 days.
7. On the Student page, a student's observations are together in one Observations tab, filtered by type or competency. The ruling was one Evidence panel (All, By Competency, Assessments, Concerns). No ruling names the change.

### Search, Show and Filter

1. Search carries Filter in its right end. A space at either end of a search doesn't count; spaces between words do.
2. Show has All and Open Concerns. Resting on Open Concerns fades the other cards.
3. Filter is one panel of three columns: Tag, Type, and Date over Context. Tag, Type and Context take several at once; Date takes one.
4. A student is picked in the class list, not in the panel. There is no Assessment or Quoted filter.
5. Each filter that is on has a chip.
6. Clear Filters lets go of the panel's filters and the students picked. The search and Open Concerns stay.
7. A card's type and tags filter when pressed, and don't open the card. This is on the Observations page only, not on the Student page's cards.
8. With nothing matching: "No Matching Observations" and "Try adjusting your search or filters."
9. There is no count of observations at the right of the bar. Its controls are the standard toolbar height.

## What a Bulletin Is

1. A bulletin is one way. The teacher posts; students read, and react if the teacher lets them. Students can't post or reply. The one exception ever ruled is a Whiteboard sentence the teacher approves (Polls and Whiteboards).
2. It is the class's own content, not a discussion.
3. The name is Bulletins everywhere. One post is a bulletin. Post is the verb.
4. There are two kinds. A reminder is pinned, can have Stays Pinned Until, and can be linked to an assessment. An announcement has neither.
5. A link is a card, never an embedded player. No outside site sees a student who hasn't opened the link.
6. Privacy, retention and exports cover bulletins:
   - The privacy page describes them. A change to what is kept about students goes there, and teachers are emailed before it is turned on, at least 14 days ahead, as that page promises, unless a change is needed sooner to protect information. **The page is out of date:** it still names the old reactions, "Got It, Done or I Have a Question", which the six emoji replaced.
   - Download All My Data has a Bulletins sheet and a Bulletins Seen sheet, with who saw each one and their reaction, but not when.
   - A class backup holds none, and says "Bulletins are not in this file."
7. Not built: posting to another class (it needs a board first), and replies.

## What Students See and Can Do

1. Bulletins is the first tab. A class with a bulletin opens on it.
2. A student sees only their own reaction. Who has seen a bulletin, who reacted, and how many did are for the teacher only.
3. A bulletin shows only once its files are all there. A file added later shows once it is finished. A changed bulletin says Edited.
4. A student's device reaches bulletins only for the classes it may open, by the same rule as the rest of the page.
5. On the web student page, Bulletins opens at the top: the reminder's bar, then the oldest bulletin. In the students' iPhone app it opens at the bottom, on the newest. "It should default to the bottom. the most recent message." The web page stays as it is until Colin says otherwise.
6. In both, the reminder's bar stays at the top, and the red New line and the tab's red count mark what is new.
7. On the web page, a bulletin brought into view stops below the header and the reminder's bar, at any Text Size. Nothing new is hidden under the bar.
8. The student can tick the reminder's bar away, on that device only. The reminder stays in the feed.

### Reactions

1. Let Students React is a switch on each bulletin, off by default.
2. A student gives one of the six Messages has: ❤️ 👍 👎 😂 ‼️ ❓. There are no word buttons. I Have a Question is gone because nothing lets a student ask the question.
3. The teacher asks for what they want in the words: "thumbs up when it's signed".
4. A Got It or Done from before, or from a page not yet updated, is kept as 👍.
5. The web student page shows the six as one small bar under the bulletin.
6. In the students' iPhone app it works as in Messages. "They know that interface and reaction style intuitively."
   - Holding a bulletin down, or tapping it twice, lifts it off the page and blurs the rest. The six float over it, with Copy under it. A tap anywhere else puts it back.
   - The one chosen sits on the bubble's corner.
   - With reactions off, only Copy shows. A bulletin with no words and reactions off doesn't lift.
   - Holding a photo, a link or an assignment lifts the bulletin too. A tap still opens it.
   - The page holds still as it scrolls, as the teacher's does.

## Who Has Seen It

1. Seen is always recorded. Seen and reactions are for the teacher only.
2. "Seen by N of M" counts only students who can open the page. A paused page or no card leaves a student out. (The plan's pick, as the one that shows the least about a student.)
3. On the phone, names are only in the Seen sheet, never on a bubble. With reactions on, the sheet names who gave each one.

## Writing and Changing a Bulletin

These hold on the computer and the phone.

1. Edit can change everything: the kind, words, link, last day, linked assessment, reactions and files.
2. Made an announcement, a reminder is unpinned and links no assessment. Made a reminder, an announcement is pinned.
3. Remove takes a file off only at Save; Cancel puts it back. A swap never leaves a bulletin empty between the two.
4. Who has seen it, and their reactions, are kept through an edit.
5. Delete asks first, and has no Undo. The bulletin's files go with it, and so does who saw it and who reacted. A file taken off at Save is deleted the same way. Changing what is deleted needs Colin's review. When it goes for good: `docs/decisions/topics/data-and-saving.md`.
6. A reminder can be unpinned, which takes the bar off every student's page at once. Pin puts it back and drops an old last day.
7. Share hands a reminder's words and link to the device's share sheet, or copies them. FullVision sends nothing.
8. The ruling was that a change of files needs a connection, and that with none Save says so and keeps the edit. On the live data layer the app keeps the files on the device and sends them later instead (`door/bulletinPosts.ts`).

## Bulletins on the Computer

1. It has its own page, a top tab after Assignments.
2. The closed box has **Add a File** and **Add a Link**. The open box has Announcement and Reminder.
3. Let Students React is a row of its own, its switch at the right. While on, it shows the six reactions.
4. Beside the title are only notes that need the teacher: Student Page off, students with no card, pages paused. There is no count of who can see it.
5. Cancel empties the box at once, with Undo. The lead chose "Draft cleared." for the line beside Undo; the app shows no words there (`features/bulletins/web/Composer.tsx`).
6. **View as Student** opens as the student whose page was open last in that class, shown selected in the class list; with none, the first by last name. (The lead's call.)
7. On an iPad the box's controls are 44 px tall.

### The Dashboard's Tile

1. A full tile shows the latest few, with their Seen counts.
2. **Write a Bulletin** is a solid pale-blue blank note. Not dashed, which means a drop target, and not grey, which reads as off.
3. A note grows to show its whole message, up to the room the tile has. Notes in a row share the tallest height. Too long even then, it ends in "…". Short notes don't grow, and the row's split doesn't change.

## Bulletins on the Teacher's Phone

These hold on the phone page and in the teacher's iPhone app, unless one is named.

1. The feed is the students' bubbles, so the teacher sees what students see. The phone page draws them with the student page's own code, so the two can't drift apart. Students' reaction buttons aren't shown there. The iPhone app draws them as the teacher's own, blue and on the right, as Messages does.
2. The oldest is at the top under day headings, and the feed opens at the newest. One already scrolled is left where it is.
3. The active reminder's amber bar stays on top. The teacher's tick clears it from that phone only.
4. Under each bubble is who hasn't seen it: "8 Not Seen", or "All Seen". The ruling also put reaction counts there. The app leaves them to the Seen sheet, and the code credits Colin (`teacher-mobile/bulletins-bubbles.ts`).
5. One not sent yet says Not Sent Yet, with Take It Back, and has no ⋯.
6. ⋯ under a sent one has Edit, then Delete This Bulletin in red. A reminder's also has Pin or Unpin, and Share. An announcement has neither, because pinning one changes nothing students see. Delete is in the Seen sheet too.
7. Save closes the sheet at once and waits its turn with no connection. The ruling was that a refused edit puts the old words back and says "Your edit was not saved." with its reason. On the live data layer, one the server refuses later puts the old words back, but the teacher's edit is gone and only the sync dot shows it (`layer/changes.ts`). The same holds on the computer.
8. A page of a file opens full size. A link opens the site.
9. The teacher can post a photo taken on the spot.
10. Phone page only: **Post a Photo** and **Write a Bulletin** stay just above the tab bar, wherever the feed is scrolled and however few bubbles there are.
11. Phone page only: it follows the phone's dark mode. The student page is always light.

## The Teacher's iPhone App

"It should look and behave the same as iMessage."

### Search and Compose

1. At rest, Observe and Bulletins both end in Search, with a microphone, and a round compose button beside it. The tabs stay below. When scrolling shrinks the tabs to one icon, the bar moves down beside it.
2. Search looks through everything in the class, not only what is on screen: a bulletin's words, link and file names; an observation's words, student, type, context, assessment and tags. While it looks, the compose button is an ✕ that ends it.
3. Compose opens a card that rides on the keyboard, not a sheet. A tap on the list behind puts the keyboard away. An empty card closes; one holding something waits above the tabs.

### The Bulletin Card

1. What is attached is above the words. The tools are below them, with Post at the end: Take a Photo (Apple's document camera), Add a Photo, Add a File, Add a Link, Reminder and Let Students React.
2. A reminder's Stays Pinned Until and Linked To are on its chip. A photo is attached like any other file, with the words as its caption.
3. Edit puts the sent bulletin in the same card, marked Editing Bulletin, with an ✕ to stop and a check to save.
4. Writing shows the newest bulletin just above the card, or the one being edited.
5. A half-written one is kept when the app closes, with its photos, on that phone only. Signing out removes it.
6. Posting gives a small tap, not a sound, because teachers post in class.
7. A bulletin held down shows its menu, with Copy first. The ⋯ stays.

### The Observation Card

1. Above the words is who it is about, as chips, with **+ Student**. **+ Observe** on the Students tab puts that student in the card.
2. Below the words is one row: the four types as coloured dots (the chosen one shows its word above the text), Starters, Tags, Speak, ⋯ and send. Context, Assessment, Competency and Also Save as Starter are behind ⋯. Each one set shows as a chip with an ✕.
3. Edit puts the saved observation in the same card, marked with whose it is, with a red bin (which asks first), an ✕ to stop and a check to save. Its student can't be changed, and one from a reflection keeps its context.
4. The students' circles run to both edges of the screen. A tap shows only that student's observations and marks the circle; a second tap shows everyone's. While writing, a tap adds that student.
5. Holding a circle offers that student's starters **(waits on Colin)**.

## Polls and Whiteboards

Ruled on but not built. The plan is `docs/plans/bulletins-plan.md`.

1. A Quick Poll is a bulletin. The teacher sees names. The TV shows totals only.
2. A Whiteboard's sentences are anonymous on the TV by default. Names on Screen is a switch on each bulletin.
3. Every sentence reaches the teacher first, and nothing reaches the TV unapproved. A deleted sentence is removed, not kept.
4. Three sentences for each student on each Whiteboard, an 8-second Undo, and one "Show These N on the TV" button. Colin delegated these.
5. A teacher whose laptop only mirrors to the TV approves sentences from the phone. A student's phone shows a group as a count, never group-mates' names. Both are the plan's picks.
6. The Learner Profile shows counts and the student's own sentences: no grade, no percent, nothing that feeds a grade.
7. Still Colin's: his OK on each migration, the release and the email to teachers before it, and whether the district privacy officer is asked first.
