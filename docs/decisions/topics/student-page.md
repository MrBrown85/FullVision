# Student Page

What holds now. It replaces 48 older entries; `DECISIONS.md` lists them. **(waits on Colin)** marks a point built before he answered it.

The student page (`s/`) is what a student opens with a printed card. The students' iPhone app follows the same rules. Quizzes, bulletins, and how grades are worked out have pages of their own in this folder. What students read on screen follows `docs/design.md`, "Words" (Colin, December 21 2026), and this page uses those words: Withdraw was Unsend, Sign Out was Log Out, Hand In Work was Send My Work. The Student page is the teacher's own page about one student; it has a section below.

## The Card

1. One card for each student in each class. It opens everything on the page: work, feedback, reflections, bulletins and quizzes. There are no single-use slips and no phone report links. Colin removed both, with their data, on November 24 2026.
2. A card works until the class's last reporting date. With no reporting date ahead, it works until June 30 of the school year. Either day is fixed when the card is made. **In the app,** changing the reporting dates later moves the day Cards Work Until shows, but not the cards already made. Cards Work Until can set End of Term or a day the teacher picks.
3. After the code, the student shows the card is theirs: a birthday or a student number. A student with neither on file gets a four-digit password, printed on the card.
4. Five wrong tries in a row lock a card. A right answer resets that count. Fifteen wrong tries in any 7 days lock it too, whatever right answers come between. The teacher has Unlock and Unlock All.
5. One network address can try 300 wrong codes in 15 minutes. There is no stop for everyone at once, because one person could then shut sign-in for every class.
6. A card that won't open says why: locked, past its date, the class's Student Page is off, needs printing again, or "This card has been replaced. Ask your teacher for your new card."
7. Teachers print cards eight to a page. A new card stops the old one at once and keeps everything the student sent.
8. A card number (Card 1, Card 2) tells a student's cards apart. It is printed small and shown in the list. No characters of the code are.
9. A student with several teachers adds each card with Add Card. The session belongs to the student, so one account could come later without rework.

## Card Codes

Colin: "i would like the stronger fix to be built now rather than deferred".

1. **The database keeps no card code or password it can read back,** only a keyed tag of each. A copy of the database gives nobody a working card.
2. The key, `STUDENT_CARD_KEY`, lives only in the edge functions. Colin keeps one copy in his password manager, only for putting a lost key back. No assistant sees it. If the key and the copy are both lost, every card stops until new codes are made.
3. A code is eight characters, like `K7M4-QX2P`.
4. Nobody can look a code up after it is made. A reprint makes a new code and stops the old card. Print All with the same codes cannot exist; New Codes for This Class stops every card and makes new ones.
5. Print Again works from the page's memory until the teacher leaves the screen, ten minutes at most. The code is never saved.
6. Codes aren't changed on a timer. One is replaced when the teacher asks.
7. The ruling says no code is shown on a teacher's screen. The app has had Replace and Show since November 24 2026: it makes a new card and shows it large, code and all, for a student standing there. No ruling allows it. Keep it? **(waits on Colin)**
8. The privacy page says only a keyed fingerprint is kept, that nobody can look a code up after printing, and that "No teacher's screen shows it." **Replace and Show breaks the last one.** If it stays, the privacy page must change.

## Signing In and Out

1. **A student stays signed in until Sign Out,** or until another card is recognised on that device. There is no idle or midnight sign-out. Students use their own phones and laptops, never shared Chromebooks.
2. A card that is stopped, replaced or past its last day ends the session. So does withdrawing the student, deleting the class, or turning the page off or pausing it. Replace Card is how a teacher signs out a lost device. Colin accepted that until then a lost device stays signed in.
3. A card scanned from the start screen signs the last student out, even when the new card won't open. Only Add Card joins a session, so two students never share one. A code that is no card signs nobody out. **In the iPhone app** the phone's Camera can read a card while someone is signed in (Jan 2 2027): their own card opens their class, their card for another class goes to Add Card, and someone else's asks to sign out first. A student in the middle of a hand-in, a quiz or a recording is left in it.
4. Sign Out asks first. Cancel sits where a double tap lands.
5. Links to a student's work are short-lived, held in memory, and gone at Sign Out.
6. **Teachers have no idle sign-out either.** A teacher stays signed in on their own device until Sign Out, which ends that device's session only. It clears the device's class data, and stops first when changes haven't reached the server.

## What the Teacher Turns On

1. Every class has the Student Page tab in Class Settings, for every teacher (Colin: "there should be no hidden option"). It is off until the teacher turns it on. Until then nothing changes, and grades count as returned as soon as they are saved.
2. Send Work, Reflect on Feedback and Show Overall Grade are each off until turned on. Return Grades, Send Work and Reflect on Feedback are for the whole class.
3. Two settings can differ for one student: Overall Grade (Use Class Setting, Show, Hide) and Student Page (Open, Paused). The student's own setting wins. A paused student's card opens nothing until the teacher chooses Open. No reason is kept, for privacy.
4. **Hidden means the server never sends it.**
5. Show Overall Grade names its exceptions: "Hidden for Jordan and Priya", or "Shown for Liam" with the class switch off. Pressing the line narrows the list to them.
6. The list is called Students. Its columns are Student, Card, Status, Work Sent ("5 · 1 late") and Overall Grade. Its filters are All, Questions, Grade Exceptions, Not Printed, Locked and Never Opened. Unlock stays on a locked row.
7. A name opens a side panel: when they last opened their page, Preview, what they see (the two settings), what they have done (work sent and late, reflections answered, questions waiting), and their card.
8. Ticked rows get a bar for Overall Grade, Pause or Resume, and replacing cards, which asks first. Changing the filter clears the ticks, so the bar never acts on students off screen. Changes to Overall Grade and Student Page can be undone.
9. **Preview as Student shows exactly what one student sees,** and saves and sends nothing. View as Student on Bulletins opens on the student whose page was open last in that class; with none, the first by last name (the lead's pick).
10. Duplicate Class copies the class's Return Grades choice. The copy's Student Page starts off. Send Work, Reflect on Feedback and Show Overall Grade start off too, as point 2 says.

## Draft and Returned

1. **Every grade is Draft or Returned. A student sees nothing of a grade, comment or mark until it is returned.**
2. Return Grades is When I Return Them or As Soon As I Save. New classes start on When I Return Them. A class where nobody has chosen returns every save at once. The ruling had that end when the teacher first opens the tab; in the app, opening it chooses nothing.
3. **Anything a student or family reads uses returned grades only:** progress reports, the facts and Generate in Write Comments, the student page, Preview as Student, and MyEdBC Input if it comes back. The teacher's own views, the Student page's Overview included, show all work with drafts marked ("Keep all grades.").
4. Leaving When I Return Them returns the waiting drafts, and asks first with the count: "12 grades are waiting as drafts. Changing this returns them to students now." Turning the Student Page off does the same.
5. A changed grade waits with the old one still showing. The teacher sees "Jordan still sees the grade you returned Nov 3."
6. A changed grade shows as Updated once it is returned. Under As Soon As I Save it does so only if the student had opened the earlier one.
7. A grade cleared after it was returned shows no result once that is returned. The student isn't told a grade was removed.
8. A Return that reaches past the student on screen asks first, naming who ("Return 3 Grades Now?"). Returning only the student on screen is one tap, unless a partner's draft goes with it. The Gradebook's title menu names who is waiting, so it stays one click.
9. Counts are students, never groups, and always equal the grades that will be returned. The Work Wall's To Return filter counts the same (Colin asked for the filter).
10. On the phone, Return and Next goes to the next student in the strip, graded or not. The To Return list returns the rest in bulk.
11. Take Back hides the whole piece from the student again: grade, feedback, Mark Up, comments, quiz marking, revision and reflection. Its rules are in `assignments-and-grader.md`.
12. Printing progress reports with drafts waiting asks first: Return Them, Then Print; Print Without Them; Cancel. The rubric handout asks the same for one piece: Return It, Then Print; Print Without It; Cancel. **Drafts never print silently.**
13. A Note for the Report waits with its grade, a regrade's included. A note alone never makes a draft.
14. A graded revision's new grade replaces the old one when it is returned. The first version and its grade stay as history. A grade hidden during a revision is a draft.
15. An override counts at once on every screen and has no Draft state, even with no scored work under it. It moves the folder and the overall proficiency. It never moves the course percent, the letter or a category grade.
16. A DIBELS benchmark has no Draft state and needs no Return, because it is a reading record: its numbers show at once on reports. The student page doesn't list benchmarks. A piece switched to DIBELS and back keeps its returned grades; meanwhile nothing counts or shows them.
17. Grades entered by the grade-scans skill follow the class's setting.
18. Two rules about order, for Most Recent and Decaying Average. When two pieces share a date, the one made later counts later; made at the same instant, they fall to a fixed order. A level on undated work keeps the date it was first entered, so a draft can't move a returned grade's place.
19. Only what a piece measures now counts. A level on a competency or criterion since taken off is kept but counts nowhere, and putting it back restores it. Taking off one with levels asks first, and grade-scans refuses to. A rubric's criterion differs: the question says its scores are dropped. They are kept, but nothing in the app brings them back: there is no Undo, and a criterion added again is a new one.
20. The phone should have Undo after a mark (a ruling made for Colin; he can reverse it) and after a clear: one tap grades a student, so one tap must take it back. **Not built** for a level or Complete; a status has it.

Changes to any of this that move a grade need Colin's review.

## Missing, Excused and Late

1. They are never drafts. They show and count as soon as they are set.
2. **Missing wins at once, everywhere, the Gradebook included.** A grade returned earlier stops counting and showing, with no Return. The student sees Missing and no result. Undo must not put a level back under a Missing mark.
3. An Excused piece that came back with a grade still shows that returned grade, marked Excused (`grades.md`). Mark Up, writing comments, a revision's Before and After, and group-mates' marks stay hidden under Excused.
4. Late is set when work comes in after the due date.

## What a Student Never Sees

1. A grade not yet returned, or a comment, note or level that hasn't been.
2. Another student's name or work, except in their own pair or group.
3. Class averages, or any comparison with other students.
4. Observations, designations, private notes, and the reason for an override.
5. A photo that was withdrawn or never finished sending. Nobody can open one, the teacher included; only the cleanup job touches it.
6. An original Word file, their own or another student's.

The page reaches the server only through one edge function, in Canada. The public (anon) role can run no database function.

Work a student is left out of by Choose Students isn't on their page, unless something of theirs is already on it (`assignments-and-grader.md`).

## Has the Student Opened It?

Two rulings disagree, so nothing about it shows on any screen, Demo Mode included. One (November 10) says teachers don't see when a student opened returned work. A later one, made for Colin (November 13), says they see Opened and the date.

1. The time is recorded, so the page can mark a grade Updated or New. It is kept as long as the grade and is on the privacy page, which says teachers do not see it.
2. In the app, "opened" means the row was on screen: 60% in view, in a visible tab, for 0.6 seconds. The November 13 ruling would count it only when the student opens Your Feedback.
3. The teacher's browser is sent the time, for Preview as Student. Don't show it.

May a teacher see that a student opened returned work? **(waits on Colin)**

## The Page Itself

1. The tabs are Bulletins, Assignments, My Learning and Reflect. Bulletins shows only when the class has some. There is no Reports tab ("students can look at the app themselves").
2. A tab's count says what is new, or for Reflect, what is open and not answered.
3. The header has the class's name and block as plain text, and one gear.
4. The gear opens Settings: the signed-in name, Switch Class (with two or more classes), Add Card, Text Size, then Sign Out last. App Icon Count was added later. Left out on purpose: a dark theme, the privacy link, and anything needing the server.
5. Text Size zooms the whole page: Large 1.15, Larger 1.3. It is kept with the sign-in and goes with it.
6. **The page is read again when the student looks back:** on returning to the tab or window, or pressing Assignments, My Learning or Reflect, once what is shown is 20 seconds old. There is no timer, because a class of 30 would ask about once a second. Bulletins asks every 30 seconds while it shows. The quiz list is read once, when the class opens.
7. Reading again keeps the student's place: tab, group, picked piece, scroll and focus. Nothing redraws while a finger is down or the student is typing. A failed read says nothing. One that finds the card stopped, replaced or expired, or the class closed, signs the student out. No notification is sent.
8. **Only Bulletins names the teacher.** Everywhere else the page says "your teacher". Colin: "Leave the name off."
9. Nothing is written for the student page alone. I Can statements come from the curriculum bank.
10. Demo Mode shows My Learning in every sample class, and asks the server nothing.

### Motion

Colin: "like it's a real app that they already know how to use".

1. A tab slides the screen. On a phone a swipe follows the finger; past a fifth of the width, or a flick, it goes to the next tab. A swipe that starts up or down scrolls. On a Chromebook the tabs are a switch at the top, and there is no swipe.
2. The phone's tab bar doesn't slide. Its lit pill glides to the new tab in 280 ms ("Keep it"); the tab's colour and icon change at once. To Do and Coming Up slide too.
3. A screen opened from a card slides in from the right in 220 ms, and back out on Back. A sheet rises from the bottom in 220 ms. Every button dips when pressed.
4. Nothing waits on a move. The new screen works from the first frame.
5. **Reduce Motion fades; it doesn't switch animation off.** Whatever slides, zooms, glides or springs becomes a fade of about 150 ms in place. A change of size just changes. The pill doesn't glide, and a swipe doesn't move the page. Colour, shadow and hover transitions run as normal, and so do a control's own small changes, such as a switch's knob. School PCs report Reduce Motion by policy, and no motion at all "puts a dampener on the app". This holds in the teacher's app and the phone page too.

## Assignments

1. It holds what the student still has to do, in two groups, scrolled. **To Do** is work due today or earlier, work with no due date, Missing work, and work returned for revision. **Coming Up** is work due after today.
2. Work handed in stays where it was, as a Handed In card with when it went in and one button, View or Change Work, until its grade is returned. It is on My Learning too. A group-mate's hand-in, work marked handed in on paper, and revisions follow the same rule. The group's count leaves handed-in work out.
3. Coming back from handing in, the card folds into its Handed In card. It opens out again on Withdraw.
4. A piece with no assigned date shows as soon as it exists. One assigned for a later day shows on that day.
5. A card has its unit, due date, title, status, the teacher's instructions, handouts, View Rubric and Hand In Work. The rest came off as "far too wordy and confusing".
6. One status band crosses the top of the card. Each status has its own word, icon and colour. **Only Missing is solid red, and nothing turns red from the date alone.** Missing is the teacher's word.
7. Work past its due date, not Missing and not handed in, says Not Handed In Yet. A quiz that was sent says Not Assessed Yet.
8. On a Chromebook the card fits the window and its action button stays in view.
9. A To Do or Missing card with a handout shows its pages, to swipe sideways: full width, the page's own shape, at most 70% of the screen. Several handouts follow one another in the teacher's order. A tap opens the page full size, and Back returns to the same page. Pages load only as the card nears the screen. Needs Revision cards and My Learning keep a plain handout row.
10. There is no What the Levels Mean on the page (Colin: "it's slop").
11. A comment with no grade keeps the work on Assignments (`assignments-and-grader.md`).

## My Learning and Your Feedback

1. My Learning is the student's report card: the year's grade on top, then Your Work, every piece newest first with its result.
2. **Show Overall Grade** puts the grade on top, for returned work only. It is off until the teacher turns it on. Off hides only the grade: work, results and feedback still show.
3. The grade is in the class's grading style. A level is always its name, never a number.
4. There is no Work On Next here ("It seems like clutter").
5. Your Feedback shows the result, the overall comment, and each criterion's level and comment.
6. A handed-in or Missing row opens its card. A piece with feedback opens Your Feedback, which offers View Work. A piece with pages and no feedback opens View Work. One with neither does nothing.
7. Every piece with pages in has View Work, marked or not: the student's pages, the pages the teacher added, and on a group piece the group's. Only the newest version shows. It works even with Send Work off.
8. **The teacher's marks show only on returned work,** with Students See Your Mark Up on, not on Missing or Excused, and only the copy given at Return. Mark Up is drawn over the photo, never burned in, so a teacher can erase it before returning.

## Handing In

1. The teacher chooses whether a piece takes work, and which kinds: photos, files, writing, a recording, a link. (The November 27 ruling had writing taken wherever work is, with no setting. The app gives it a tick of its own, Text Editor.)
2. **As few taps as possible, whatever kind of file it is.** The app works out the kind; the student is never asked. Colin: "students just want to upload their work- they don't really care what the filetype is." So there is no Help button and no sheet of steps for getting work out of other apps.
3. The screen is Check and Hand In. Once something is added, handing in is its only filled button. After it: Handed In, and Back to Assignments. Failure screens say Hand In, never Send.
4. **Nothing is handed in until every page is up.** One page that fails offers Try Again or Remove Page. The teacher never opens a hand-in with a page missing.
5. A send can be finished for two hours from its start, never longer. Finished after the due date it is Late; after two hours it is dropped.
6. A hand-in holds 30 pages at most. A PDF can have 20 pages and 20 MB; a longer one is refused in a plain line. The PDF becomes page pictures in the browser and isn't kept.
7. A photo is made smaller in the browser. The server refuses one over 2 MB. Pages are JPEG only, in one private place.
8. There is no HEIC decoder, because of its licence. A photo the browser can't read gets "Take the photo here, or save it as a JPEG first." (A ruling made for Colin; he can reverse it.)
9. A card can send 20 times an hour.
10. After the due date a piece keeps taking work, marked Late, unless the teacher sets a close date or stops it.
11. A student may send work for a piece that already has a grade. It locks at once.
12. Copying an assessment or restoring a class doesn't copy the Student Work setting: a copy starts taking nothing. Duplicate Class brings no assessments. The app differs for Restore: a class made from a backup keeps what each piece takes (`layer/backup.ts`). Its Student Page and Send Work start off, so nobody can send until the teacher turns them on.
13. With work handed in after a plan, the student answers Did You Do It? with Yes, Partly or Not This Time. It is shown as theirs, never confirmed by the teacher.

### Changing It or Taking It Back

1. **A student can Withdraw or Replace their work until grading starts or the piece closes.** Grading has started once there is a draft or returned grade, an Overall Comment, Mark Up, or a comment on the writing. Late or Missing alone doesn't count.
2. Withdraw and Replace remove only the student's own pages. Pages the teacher added stay.
3. The teacher has Unsubmit, on the computer and the phone, for any work of the student's own that was sent, not a group's. The grade and comments stay, except that comments pinned to writing are deleted for good. The question says what goes and that deleted photos can't come back.

### Writing

1. Writing is kept as text, not page pictures. It can be about 20 pages, 60,000 characters.
2. It has bold, italic, underline, lists, two headings and tables. Highlight, superscript and subscript came later. Links aren't clickable. A paste keeps those and drops the rest.
3. A draft saves to the server every few seconds and follows the student. Nothing stays on a shared device. **The teacher sees nothing until the student hands it in.**
4. No outside editor or service is used.
5. The teacher pins comments to passages: select words, or press Comment with nothing selected to take the sentence clicked. An empty comment goes. From the Bank fills the box to edit before saving, and Add to Bank keeps a typed one. The comment column shows only while there are comments, and the writing stays at reading size and reflows. The phone reads writing and its comments, and adds them.
6. The student sees the comments once returned, by Mark Up's rules: tinted and numbered, under each paragraph on a phone and in a column on a Chromebook, and listed with their quoted words while revising.

### Word, PowerPoint and Other Files

1. **A .docx becomes writing,** and is assessed as writing. It is read on the student's own device; no outside service reads it. The student checks it first, on a screen that says what came across and what was left out.
2. The .docx is also kept whole, for the class's teacher only, to download (Colin: "keep the original word file as a download for teachers"). A macro-enabled file never is. It goes when its hand-in goes, and one not finished in two hours is deleted.
3. If keeping it fails, the writing is handed in anyway and nothing is said.
4. PowerPoint, Excel, Keynote and Numbers files are handed in as they are, wherever the piece takes files or writing. Each goes alone, with no pages or writing. The teacher downloads it and can't mark it up in FullVision. Colin: "they don't need to convert to anything."
5. A Pages file or an old .doc can go in as the file alone too. The card says the teacher can't comment on it, and gives the steps to paste the words instead.
6. A Word file that is locked, has macros or is over 60,000 characters shows a card with the one-line steps to copy the words. Those steps stay: that card is already a dead end.
7. Every kept file is 20 MB at most, private and in Canada. The ruling made the teacher's download a 60-second link. The app now fetches it with the teacher's own sign-in, only for a class they may open.
8. A revision can't be one of the files kept as they are. The student saves it as a PDF.
9. A teacher's Word file in Add Work still says "Save it as a PDF first."

### Recordings

1. **Record Here opens Get Ready, not the recorder** (Colin: "it's too sudden!"). The microphone opens there, so permission comes first, and it says when it hears sound. Start Recording counts 3, 2, 1. Nothing before that is in the recording. Recording again goes through Get Ready too.
2. Pause is the main button, and reads Keep Recording while paused. Stop is red, at the top right, since students might stop when they mean to pause. Cancel asks before throwing away more than a few seconds. On an iPhone, leaving the app pauses the recording; it carries on when the page comes back, if the browser kept it.
3. **Maximum Length warns and never stops a recording** ("Yes, warn only"). At the limit the timer turns orange: "You can keep going." In All counts the group's parts; Each Student counts that student's. The teacher sees "6:40 (1:40 over)".
4. A transcript is made on the student's device. It keeps going when the student leaves its screen, and says Transcript Ready. Signing out or another student stops it and keeps nothing. It is never stored or sent unless the student turns on Include With Recording.
5. A recording made on the page is MP4 with AAC sound, mono, 32 kbps. Where the browser can't, it is WebM or Ogg with Opus. It goes up exactly as recorded. A chosen file that has to be made smaller is Opus in WebM. iOS can't open WebM, and Colin asked only that recordings take little space.
6. Also Colin's, from the Audio Submissions board: never the word "podcast" on a screen. Audio only, so a video keeps only its sound. Parts are start and end times, and the sound is never re-encoded. Anyone in a group can move, rename or Unsend; only who recorded a part edits or deletes it; Unsend stops when grading starts. No limit on group size. Transcripts are made on the device: audio and text never go to an outside service.

## Work Together

**Nobody is put in a group students make without their own act,** because every member sees the group's work.

1. A student is in one only by starting it or typing its code. There is no Same Group as Last Time, and nothing invites a student in. Colin: "There shouldn't be a same group as last time option for students."
2. A student who has already sent work on the piece can't start or join until they withdraw it, so earlier work never reaches people who weren't in the group. Parts of a recording not yet sent go into the group with the student.
3. Once a piece is closed, nobody leaves or is removed. A graded student is never taken out.
4. The teacher approves the group they saw. If it changed since, the approval is refused and it asks again.
5. A student-made group keeps its place in the piece's list, so "Group 3" stays Group 3 when another changes.

## How Long Work Is Kept

Colin: "Always keep them for as long as the course exists… If the course has not been opened for a year, delete the images."

1. **Photos, recordings and files stay with their class, archived included.** There is no choice to make. Class Settings says: "Photos stay as long as this class exists. They're deleted when the class is deleted, or after a year without being opened."
2. A deleted class's work goes for good 30 days later.
3. **A class not opened for a year,** archived or not, loses the photos, recordings and files students handed in. Grades, comments, the record that work was handed in, and Mark Up stay. Handouts are never deleted this way. A class in the trash is left to the 30 days.
4. "Opened" was ruled to be a teacher opening the class on a computer or phone, or picking it in Class Settings. Background loads don't count. **The app doesn't keep to this:** since December 29 2026 any time a device asks the server about a class, it counts as opened (`database/functions/exchange.sql`), and the phone page asks about every class in use each time it starts (`bringOthers`, `teacher-mobile/shell.ts`). A class that isn't archived may never reach its year, and the privacy page promises the year.
5. In the last 30 days the Dashboard and the phone's Students screen say "Photos in Social Studies 10 will be deleted on Dec 17 because the class hasn't been opened for a year. Open it to keep them." with a button to open it. Opening it clears the line. There is no Dismiss and no email. A class restored from the trash counts as opened.
6. A deleted assessment's work waits 30 days in Recently Deleted, seen by no one, and then goes for good. Delete Forever, and permanently deleting a student, take it at once.
7. A teacher can delete one student's work at any time, with Unsubmit.
8. **There is no second copy.** Backups and Download All My Data leave photos out and say so. A deleted photo can't come back, and every delete says so plainly.
9. A recording is saved to the server as it is made. An unfinished one is kept 30 days from its last piece.
10. Pieces the server has confirmed leave the device at once. Pieces it hasn't stay on the device, tied to that student, for up to 24 hours (Colin: "Keep for 24 hours."), and send when the same student signs in there again. Another student signing in wipes them at once, unsent. The student isn't told, and nothing shows on the sync dot.
11. Student data stays in Canada.
12. Pages being handed in stay on the student's device until the server has them. Signing out wipes them. Any over a day old are wiped when the page next opens. Typed writing is never kept there. The privacy page doesn't mention the waiting pages.

Choices of the build, not Colin's: a year by the clock.

## Reflect on Feedback

1. After work is returned, a student can say whether the feedback makes sense, ask a question, and make a plan for next time.
2. **Only the teacher sees it, and the page says so:** "Only your teacher sees this." It is never quoted in anything a family reads, and an observation made from one stays out of reports. In Their Words is not built. This and point 3 were made for Colin; he can reverse them. Core Competency self-assessments are separate and can print on a report.
3. Mark Up counts as grading started, so marked work can't be withdrawn.

## Reflections

1. The student's tab is Reflect. A reflection reaches a student through their card, with no slip.
2. The teacher's switch is the gate. A closing date is optional.
3. The built-in ones are About Me and, for each reporting period, a Core Competency reflection with a Goal Check-In. Each should take under ten minutes. A teacher can also build their own, like Microsoft Forms. No file upload, NPS or branching.
4. Repeated questions, in September, January and June: "What am I good at as a learner?", "What is hard for me right now?", and what they want to get better at, and how. Earlier answers show for these only.
5. English first. Translations are data.
6. Required is checked on the page, not by the database. A student who gets past it only leaves their own reflection short.
7. **A reflection with answers can't be deleted; turn it off.** Delete is offered only while nobody has answered.
8. See Answers shows counts, never an average, and compares no groups.
9. Core Competency reflections keep their own 1 to 4 scale and are copied to the Core Competency self-assessment. A teacher's Rating question writes nothing there.
10. A self-assessment the teacher edited shows both: the student's answer, and the teacher's beside it.
11. The backup window and file say "What students wrote in Reflect is not in a backup." (words from the lead).

### Building One

1. A reflection is a draft until Save, so students never see half-edited questions. A half-made one stays on the device, and Cancel asks.
2. Headings are called Headings. A heading moves with its questions. Removing it keeps them.
3. A grip drags a card, and ⋯ has Move Up, Move Down, Move To a heading, and Remove Question last, in red.
4. A + between cards adds a question of the kind above it, or a heading. The bar at the foot stays ("keep the footbar, i like it").
5. Every remove has Undo, and ⌘Z steps back through the session's changes.
6. Enter goes down the card, then makes the next one. Colin chose "the full chain".
7. A card reads as underlined lines, not boxes. A quiz's cards keep their own look.

## The Teacher's Student Page

1. Six equal folder tabs on the panel they open. Colin chose Folder Tabs. Each has its name and one figure: "0 Missing", "19 of 27 Proficient", "38 Pieces". There is no grey second line, and the grade stays in the header.
2. A badge replaces the figure only when something needs the teacher: orange for missing work, blue for work to grade or a question to answer.
3. No grey line under a panel's heading ("this type of grey text is annoying"). That missing work counts as 0 is said only in the Missing tile, and only when something is missing.
4. **The Overview is for reading with the student,** "an at-a-glance overview while the student is standing next to you". It is about that one student: no class average and no designations.
5. The Missing tile shows missing work, and each piece says what handing it in would add.
6. The grade card holds Over the Year: the grade day by day, in the class's grading style.
7. Your Competencies names up to three strongest and up to three to work on, each with its level and an arrow when it moved. The bar showing how the levels split stays above the names. A Letter class has no bar.
8. The Overview and the Competencies tab pick by one rule, so they never disagree. Each side is at most a third of the competencies with enough scores, and three at most. No level is on both sides. A competency scored once isn't ranked; until any can be, the card lists what is assessed so far.
9. The heading over the lowest is Focus On Next (Colin, December 23). It replaced Next to Work On.
10. Pointing shows what is behind any part: a day's grade and work, a competency's level and pieces. A click narrows All Your Work to a competency. See All opens the Competencies tab.
11. All Your Work has every piece open to read, with no clicks. Rows on the Grades tab open in place, with the same feedback.
12. A Concern, a Note and the Private Note are hidden everywhere until Show. What the phone does is in `observations-and-bulletins.md`.
13. Clear Override clears at once, with Undo for the level and the reason. A level set by hand keeps its first date until the level itself changes.
14. The lead's picks, which Colin can reverse: Group By Unit says No Unit. The note box's hint is "Add an observation…". Course Grade in a Both class shows the level, the letter and the course percent, the same as the header. Observation cards here have no filter buttons.

## On a Printed Report

### The Student Page Code

1. **The code on a report opens the page's address, HTTPS://FULLVISION.CA/S, and never a card.** A report goes home and is saved on the server, so a card's code on it would be a sign-in on paper. The student signs in with their own card.
2. It goes in the Letterhead, or in a Student Page part with three sign-in steps, the day cards work until, and "Lost your card? Ask your teacher for a new one." Both are off at first.
3. It is offered only where the class's Student Page is on. With it off, a saved report prints without it.
4. It is one inch square.
5. The BC Proficiency Scale prints as a grey-to-black bar over the four levels, with the telling word in bold. No step meters: they read as a score out of four.
6. **Printed pages are never in colour** ("it can never be colour- ever.").
7. Saved copies reprint unchanged.

### The Reflections and the Parent / Guardian Response

1. The two printed reflections and the Response are edited where they print, in One Student view, for the whole class. Words save when the box loses focus. Everyone view has no controls.
2. The table's groups are Headings, not categories, which already names something else.
3. A grip drags a statement, or a heading with its statements. A + between rows adds one. ⋯ has the same moves, Remove, and Reset to Original Wording. A new row isn't saved until it has words. Escape puts a dragged row back.
4. ⌘Z steps back through the changes to the class's report, outside a text box.
5. Use This Wording in My Other Classes copies the part's wording to the classes picked, says whose own wording it replaces, and has one Undo.
6. Edit Questions goes to the part on the page. A box of its own is only for a class with no students.
7. A reflection starts in the room left on a page and runs on. A page never ends on a table's heading row. A page is as tall on screen as it prints, and each writing line prints as a real line.
8. Legal paper stays (Colin chose this over Letter only). Print shows the teacher's own browser settings to change, and afterward a bar asks "Did the pages come out small?" with Use Letter Instead.

## Not Built, or Paused

1. **Passkeys:** not built, and paused. `docs/status/student-page.md` says what restarting takes.
2. **MyEdBC Input, the Export Sheet and the MyEd tables:** paused until Colin says otherwise. The MyEd browser extension isn't part of this.
3. Phone reports, replies to a report, and single-use slips are gone. A reflection on a report could come back as its own thing.

## Who Decides, for This Page

1. Colin decides anything about deletion, privacy or grades before it is built. On small choices that are easy to reverse, the recommendation stands.
2. Wording he hasn't seen goes to him before a release.
3. SQL on the live database, edge function deploys and releases need his OK (`docs/migrations.md`).
4. He emails teachers before a release that changes what the privacy page says about student information.
5. Supabase's spend cap is off, so photos can't stop saving, with usage alerts at about 70% of each quota.
6. A new server refusal waits until the app has stopped sending what it refuses.
