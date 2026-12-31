# Assignments and the Grader

What holds now. It replaces 35 older entries, and this topic's points in four that covered several; `DECISIONS.md` lists them. **(waits on Colin)** marks a point built before he answered it. "The lead's call" is a point decided for him, which he can reverse.

How a mark counts, what a Draft or a status does to a grade, and most of what a group shares are in `docs/decisions/topics/grades.md`. A quiz's own card is in `docs/decisions/topics/quizzes.md`.

## Making an Assessment

1. The form is a page of its own. Back, Cancel and Save return the teacher to exactly where they were: the same card selected, the same scroll, and the keyboard on what opened the form. (The lead's call.)
2. Scoring is above Competencies (Colin: "Yes, Scoring first"). The Tab key and screen readers follow the same order, which he was not asked about.
3. If the chosen rubric is deleted elsewhere while the form is being filled in, Create stops once, so the teacher can choose another or go on without one. Everything typed stays; that part was not put to Colin.
4. Type is the kind of task: Written, Test, Quiz, Project, Lab, Presentation, Oral, Performance, Observation or Conversation. Teachers add their own in the form, per class, saved on the assessment only. Old values are read, not rewritten: Audio reads as Oral, and Video and Photo stay only on work that has them. Only the teacher sees a type, and no grade reads it.
5. **A student left out by Choose Students is fully left out.** They don't see the work, have no row and can't be marked Missing. Save needs at least one student. The form says "Only the 12 students chosen see it."
6. **A student left out who already has something on the work still sees it:** a grade given back, a Missing, work or a quiz handed in, or a revision asked for. That grade counts for them. Hidden, it would make the overall grade on their page differ from the teacher's. View as Student follows the same rule.
7. In Assignments, Rubrics and the Calendar, every change that moves grades asks first, with Undo, and counts the grades in another class's copy too. **The app differs in two places.** Removing a scored criterion asks, but has no Undo (`features/new-assessment/model/rubricEdit.ts`, `features/rubric-bank/model/saving.ts`). Deleting a scored rubric asks, and is put back only from Recently Deleted.

## Drafts

1. The state is Draft and the action is Assign, as in Teams. Save as Draft is a button at the form's foot; the other buttons assign.
2. There is no separate scheduled date. Date Assigned does that.
3. A Draft is on the Assignments page, and in the iPhone app's Grade list, where it can be finished and assigned. No student, grade or report sees it.
4. Unassign is in the card's ⋯ menu until a student has work or a grade on it.
5. Bulk Edit shows Drafts, with a filter and Assign.

## Handouts and Links

1. A teacher can attach handouts and links to an assessment, and students see them on its card. This is a narrow exception to "no content pages".
2. The form's "+ Add a File" takes a PDF of up to 20 pages (Colin), or a web page, text file or EPUB of up to 20 MB, kept as chosen. A link is any http or https address, with an optional name, and opens in a new tab.
3. A web page is chosen together with its pictures, which are stored inside it. The form names pictures the page needs that weren't chosen.
4. **A web page runs sealed, in its own origin,** so it can't read the student page, its sign-in or its storage. **Nothing in a handout loads from the internet** (Colin: no third party sees a student's address or typing). Nothing in a handout can open a window, and a web link in one asks first.
5. A text file shows as text. An EPUB opens in pages, sealed, with Save to Phone.
6. Files are stored apart from students' work, private, in Canada.
7. A handout stays until it is removed, its assessment is deleted or its class is purged.
8. View as Student opens a file the way the student page does.
9. Every kind of copy brings its handouts and links, to another class too. A class backup doesn't hold them, and Restore doesn't say so.
10. At most 50 handouts and links on one assessment **(waits on Colin)**. Only the old data layer refused more; the new one has no such check.

## One Assessment in Several Classes

1. Each section stays its own class. There are no sections inside a class, and no syncing between linked sections.
2. The form's Classes row shows classes as chips under the title: this class fixed, then the same course's sections, then the others. A new assessment starts with the classes ticked last time in that class. An edit starts with none.
3. Dates are the same for every class, or set per class.
4. Category, competencies, rubric and module are matched by name in the other class. A missing category is the teacher's choice, a missing rubric is copied, and missing competencies are listed. Nothing is dropped unseen. Pairs and groups are not copied.
5. **Copies are linked, not synced.** Editing one offers "Update the other classes too?", lists each change, and changes only what the other copy still shares. Scores are never copied or moved.
6. A duplicate inside the same class is not a linked copy.
7. Linked copies show where the teacher works: an "Also in …" chip on the card, a switch to the course's other sections in the toolbar, and a line in the delete question saying a copy stays.

### Add From Another Class

These were a council's calls. Colin can reverse any.

1. The line under the name reads "Each copy brings its dates, settings, rubric, competencies, handouts and links. Student scores are never copied."
2. The class to copy from is a row of chips, not a drop-down, the course's other sections first. It opens on the class last copied from.
3. Rows have columns: Title, Category, Scoring and Date Assigned, newest first. A press anywhere on a row ticks it.
4. There is Search, and a Category and a Module picker, each only with two or more choices. Pickers narrow the list; they never group it.
5. Select All ticks what is shown, so Module, Select All, Add brings a whole unit. Ticks survive a change of search.
6. The button counts, "Add 3", and is grey with nothing ticked.
7. Work this class already has can't be ticked and says Already Here. DIBELS outside an ELA or Social Studies 8 class says why.
8. Unlinked work with a title this class already has says Same Title Here. It can be ticked, but Select All skips it and says so.
9. A Draft shows its Draft chip, and the box says "A Draft stays a Draft until you assign it here." Any other copy dated in the past is listed to students as soon as it is added.
10. The box opens with the keyboard on the class chip, not Search, so an iPad's keyboard doesn't cover the list. Arrows move, Space ticks, Escape closes.

## Rubrics

1. A rubric belongs to one class. Duplicate Class doesn't copy it. It is copied on demand, from the Rubric Bank or the form, with its criteria and descriptors.
2. A copy's competencies are matched by name, and unmatched ones are listed before copying. A rubric of the same name there is never replaced: the copy is "Name (2)".
3. Copies are linked. Each class keeps its own criteria and scores, and scores never move. Saving one offers "Update the other classes too?" with each class's changes. A part the other class changed on its own stays.
4. That offer never removes a scored criterion from a copy unless its box is ticked. The box starts unticked.
5. The Rubric Bank shows "Also in …" on a linked rubric, and the delete question says the copy stays.
6. The levels of a scored rubric can be changed. It asks first with the number of students, and offers a copy for new work.
7. Any rubric change that moves past grades says so, with how many students it reaches.
8. A deleted rubric waits 30 days in Recently Deleted with its scores. Restored, it is back on every assessment it was on, with its scores. (The lead's call.)
9. A long criterion name wraps in full. Nothing hides behind a hover. (The lead's call.)
10. Show Level Words, in a Standard rubric's ⋯ menu, shows each row's wording under the level bar. The device remembers it. There is no descriptor bar.

### A Criterion From a Competency

1. "+ From Competency" in the rubric editor makes a linked criterion with its levels already worded. A competency already on the rubric can't be picked.
2. The words are the teacher's own where they have written some, else the curriculum bank's, else a fixed draft that needs no server: Proficient is the I Can statements, three at most, and the other levels put the first of them into the BC scale's words, in the student's voice.
3. The teacher's own wording carries to the next draft in any class, by teacher and competency. The last save wins.
4. A draft never replaces typed descriptors until the teacher confirms. The new editor has no Draft From button; only + From Competency drafts there.
5. There is no AI rewrite of descriptors.

## Rubric Handouts

1. **The handout is the feedback:** the descriptors with the chosen level marked, a comment for each criterion, the assessment's comment, and the overall level as a proficiency. It is black and white.
2. It prints full, half or quarter sheet. Text shrinks to fit, and a sheet that still won't fit says so before printing.
3. A student with no score prints a blank rubric. Missing and Excused print as such.
4. Every assessment scored by level prints one, in the teacher's wording, the bank's or the BC scale's. Never empty boxes. Points and Complete/Incomplete work prints no rubric; Print Scores gives a score sheet.
5. The assignment's Description can print above the rubric. It is off by default.

## The Assignments Page

### Views and Toolbar

1. There are three views, in this order: Assess, Calendar and Bulk Edit. Assess is the cards. The switch is after the class picker and before Search.
2. Where the switch doesn't fit, one "Assess ▾" button names the view and opens a menu of the three, and "+ New Assessment" reads "+ New". Where that would still take two rows, the button is its icon alone.
3. The control never swaps mid-lesson or between views. It follows Assess, the tightest view, with Show's counts at two digits. A 1366-wide laptop always gets the Assess ▾ button.
4. The switch is a tab list: arrows move, Return or Space opens. Assess has two stacked cards for an icon, Calendar a calendar, and Bulk Edit a checklist.
5. Colin chose "Three Things" for the bar: Search, Show, New. Everything else sits behind one tap.
6. Search has Filter in its right end, an icon tinted while a filter is on. Each filter that is on has a chip with an × that turns it off. Chips never push the buttons off the row or squeeze Search.
7. Show is All, Submitted, To Grade, To Return and Not In, one at a time, in Assess only. To Grade and To Return carry counts. There is no separate "N to return" pill. Calendar and Bulk Edit have filters of their own.
8. Resting on a Show option dims what it would hide.
9. ⋯ holds Expand All and Collapse All, in Assess only, and Rubrics. Recently Deleted is there too when there is something in it. + New Assessment has a ▾ with New Quiz and Add From Another Class. Menus have the look and keys of a card's ⋯ menu.

### Cards

1. A card's category pill is a button that filters to its category.
2. **An open card says what its chips mean, on every device** (Colin: "Yes, on every device"): a Core Competency's full name ("CRT: Critical & Reflective Thinking"), what a category is worth and what a Factor does. A chip's tip shows only by pointer or keyboard, and a finger's press opens the card.
3. It is one run of small text in the tips' own words, in the chips' order, under the description and above the link, with a space after a sentence and " · " after anything else. It wraps and is never cut off. DIBELS and Needs a Category are in it. Points, a rubric's name, Complete/Incomplete, Competencies, No Category and Missing are not: the chip says enough. All but the tips' words and the code followed by its name were the builder's calls, agreed by the design lead.
4. Cards, modules and group members move by a finger's drag, and by the ⋯ menu: Move Up, Move Down and Move To….
5. An open card's buttons drop to a row of their own when the card itself is narrow. (The lead's call.)
6. The + on a student's work opens the small attach menu, not the Grader. (The lead's call.)
7. The criterion comment is a labelled button under the criterion's name, always visible. The checklist button shows the ticked count alone.
8. No new palette for levels. Where a level's words fail 4.5 to 1, darken or lighten the words only, in the same hue. Tiles and backgrounds don't change. (The lead's call.)

### Bulk Edit and the Calendar

1. Bulk Edit is a view, with no Done button. It changes only the ticked rows that are shown. One a filter hides stays as it is.
2. Marking No School offers the same day for the other classes, each with how many due dates would move.
3. A calendar bar's menu opens from a ⋯ button beside Open when the bar is selected.

### Set Everyone To

1. It sets only cells with no score yet. A score already entered is never replaced, and on a rubric each criterion is its own cell. Missing and Excused students are left out; Late students are set.
2. It asks first, with the count ("Set 13 Criteria"), and says scored ones stay. This is an exception to "Undo, not a question", at Colin's request.
3. Undo restores exactly the cells it set. A cell rescored since keeps its score.

## The Grader

### The Page

1. One frame and one top bar. The foot is one row, with Return & Next.
2. **Return & Next stays in the same place from student to student on one piece of work** (Colin). It is on the last row of the page, and what is over it grows upward. Long work scrolls inside. How tall the page is goes by the piece of work, never by the student. One that opened with room for work stays full until it closes.
3. How tall it is was the lead's call, and Colin hasn't been asked. With the student's work showing, it fills the window, for students with nothing in too. A rubric or levels with no work side fills it as well, because an open comment would otherwise move Return. A benchmark, a score or Complete/Incomplete with no work side is only as tall as what is in it. There the Overall Comment always has its 72 px, and what one student has and another doesn't keeps its room.
4. "3 of 27" is beside the student's name (Colin). It counts the students ‹ and › go through: "2 of 5" when Show leaves some out. The name is cut before the count is. **Under a group's name are the students its grade goes to** (Colin), so nobody grades a group thinking it is one student. One graded separately is left out, and so is one Missing or Excused, who is given nothing (the build's call). It is one line at every size: names with no room are behind "+ 2 More", which goes to Students in This Group.
5. **‹ and › follow the order of the page you came from** (Colin). The graders go by last name, not by the roster's order, which an earlier ruling made for Colin asked for **(waits on Colin)**.
6. The message with its Undo never covers the box being typed in, the levels just pressed, the Overall Comment or Return, and Tab reaches its Undo. The designer chose this, the lead approved it, and Colin hasn't been asked. When work shows, it sits over the bottom of the work. When none shows, it sits at the top of the grading area, or above the Overall Comment. It stays where it appeared unless the teacher starts typing or presses a level under it; then it goes to the other place. If both places are taken, the box being typed in comes first. The page never moves to make room.
7. In a window 900 px wide or less the work is over the grading, which has half the height, or 360 px if that is more, and never over 70%.
8. The To Grade menu lists the students, in place of a strip of initials.
9. There is no Suggested line on the cards. The ticks still set the level they suggest.
10. The Overall Comment is one line at rest (Colin), and grows to 72 px.
11. Level words show on a wide Standard rubric (Colin). The level reads its name alone, with its − or + shown pressed (Colin: "leave it just as the proficiency"). Codes show only where a name won't fit.
12. An Advanced Rubric's checklists show at any width. On a narrow rubric they become full-width rows.
13. On a Single-Point rubric, Work On and Went Beyond sit side by side beside student work, and each box has its own label. (The lead's call.)
14. Motion is 180 ms glides, none under Reduce Motion. "No bounce for anything" (Colin). Menus have their icons (Colin); which, and where, is in `docs/design.md`, "The look".
15. In dark mode the ring on Incomplete and Missing stays as it was. (The lead's call.)

### The Student's Work

1. The rubric's edge drags, Beside or Over the work (Colin). Its handle swaps a large rubric for a small one; the large one must hold the wording. There is no Focus on Work.
2. The fits are Fit Width, Whole Page and Side by Side. The Grader opens at Fit Width until the teacher chooses otherwise. Fit, zoom and rubric width are kept on the device.
3. Zoomed past fit, the work moves any way and stays put, "as if it's on a table and you're over top of it" (Colin). Part of it always stays in view. At fit or less nothing moves. Shift with ← or → moves it sideways.
4. Each student's work opens at its top, centred.
5. No twist. Rotate stays quarter turns, which Mark Up needs.
6. Mark Up is in place: the tools slide down, and the teacher draws where they are reading. The Hand moves the work (Colin). On an iPad, once a Pencil marks, a finger is the Hand.
7. Mark Up counts as started grading. Marked-up work can't be unsent.
8. Unsubmit says what stays. For writing: "Ana's writing on Essay goes back to her as a draft, and she can send it again. Her grade and your comments stay." With comments pinned to the writing it ends "Her grade and Overall Comment stay. Your comments on the writing are deleted and can't come back." It uses the student's own pronoun. (The lead's words.)

### Recordings and Transcripts

All the lead's calls.

1. WebAssembly is allowed for the recording decoder's worker and the transcript's worker, each under a policy of its own, and nowhere else.
2. The site carries the transcript model and its runtime, about 95 MB in each deploy. Without it, transcripts can't run.
3. One transcript is made at a time. The button greys and says one is already being made.
4. At its limits it says "This recording has 300 comments, the most it can hold." and "A comment can be 2,000 characters."

### Keys and Presses

1. Escape in a comment box keeps the words and leaves the box. A second Escape closes the Grader (Colin). It keeps the words in a Mark Up note and in a comment pinned to writing too (the lead's call).
2. ⌘Z works for everything in the Grader (Colin). The lead read that as a level, points, a status, a tick, a comment and Back to Group Grade, and added Redo.
3. Enter in a comment takes the grey suggestion when one shows. With none showing it starts a new line (Colin).
4. **A double click counts once** on a button that puts something on and takes it off: a level, its − or +, and Complete or Incomplete (Colin). The browser says what a double click is. A second press of its own still clears a level, with Undo.
5. Missing, Excused and Late count a double click once too. In the web app they go by the browser's count.

## Comments

1. **There is one comment on a piece of work, the Overall Comment** (Colin: "why are there two places to enter feedback for one assignment?"). It is the one feedback box in every grading view, and it is what prints on the rubric handout and on reports. Comments on each criterion stay, one to a criterion; Single-Point has Work On and Went Beyond.
2. Observations are a separate record, never the work's comment.
3. Your saved comments, Same As and Last Time are under each comment box (Colin).
4. **Same As changes the name** (Colin). A comment written for Ben and reused for Ava says Ava.
5. On a group's grade the Bank doesn't offer a kept comment with a name in it: a group has no one name to fill in. Others are offered as usual (Colin).
6. On group work the Grader shows every member's reflection, under their name. Each answer goes to that member alone (Colin).

## Group Work

Colin: "the group gets a grade that applies to everyone", and each student their own. What a newcomer, a Missing or Excused member, or Clear Score does to the group's grade is in `docs/decisions/topics/grades.md`.

1. A row is a criterion or a competency. Each row is graded for the group (the default) or for each student, which the form calls Grade Individually. A member can also be apart on one row.
2. A mark goes to group-mates only on the group's rows, and only where neither student is apart.
3. Whether a grade is a member's own looks only at the group's rows.
4. **Fail closed:** while it isn't known which rows are the group's, nobody is written.
5. Missing and Excused are for the whole piece, never one row.
6. Setting a row to each student changes no score.
7. Setting a row back to the group writes over nothing. A member with nothing on it takes the group's mark and comment, and the form says so before it is saved. Members whose marks differ each keep their own.
8. Taking a member apart changes no score. Putting them back asks first.

### A Comment for One Student

A comment written for one student alone stays with that student (Colin: "Keep it with them"), and a comment for the group no longer takes its place (Colin: "Yes, keep both"). It holds for the Overall Comment and for a comment on a row. A student could otherwise read words meant for a classmate.

1. Each student graded with a pair or group has a line of their own in the Grader, "Ana Only:", as rows in Assignments have. They stay graded with the group. One graded separately has no line: their Overall Comment is their own.
2. **It never reaches the others in the group,** on their page, their feedback or their report. The group's next grade still reaches everyone.
3. **The student reads the group's comment and then theirs, as a new paragraph,** on their page, their report and a printed sheet. Nothing says whose is which. The same words in both are said once. The others read the group's alone. What was returned doesn't change until the next Return.
4. **Words never go from one student to another.** Undo, Redo, Mark Blank Cells and its Undo, and Back to Group Grade give a student the group's words or none. One who came back to the group gets what the group was told, and never what a classmate was told alone. `tests/words-never-cross.test.js` holds this.
5. The group's box holds only what is the group's, in the Grader, in Assignments and on the phone page. Changing, emptying or undoing one leaves the other. A comment for one student and then one for the group are two steps to undo. A comment typed in the group's box is for the group, also while everyone in it is Missing or Excused.
6. What was written before counts as their line: to a student who is Missing or Excused, or while the work was still Individual. What every member has is the group's, and stays so when the work is made Individual and a group's again.
7. It is so in a group students make with a code, which nobody saves. What a student was told while alone is theirs, on the whole work and on a row, whoever joins, in whatever order. What was told to the group reaches all of it, also one who was out or joins later. When a partner is taken off the roster and put back, what was written in between is for the one who was there.
8. On a row, what was written while the work was Individual stands on that student's line there, in Assignments. A competency's row takes no new line, only what was there.
9. Grade Separately puts both in the student's one Overall Comment.
10. Back to Group Grade takes off what they were told while graded separately. Their line stays while its words still stand in their comment; one reworded in that box is part of what goes. It asks first, and Undo gives it all back.
11. If nobody else is there to take the group's comment from, Back to Group Grade leaves with them alone what they were told on their own. What was the group's when they were set apart is still the group's.
12. A row graded for each student, made the group's again, gives the others no student's line. The student gets the group's comment, as the form says before it is saved.
13. Mark Blank Cells passes over a student with a line.
14. A class backup keeps whose each comment is.
15. Changed on two devices at once, the last change to a student's comment stands. With the next grade they have the group's comment as the others do.
16. Comments from before December 29 2026 can't be told apart in a group the teacher made, and count as the group's. In one students made, words only one of them has are that student's.
17. The student is not told which words are theirs alone. A label for that would need a database change.

## Returning and Taking Back

A class either holds grades (When I Return Them) or gives each as it is saved (As Soon As I Save). The rest of what a student sees, and when, is in `docs/decisions/topics/student-page.md`.

1. A regrade that is still a draft shows in the teacher's views, marked Draft. Students and reports keep the returned grade until the regrade is returned.
2. **A quiz with an answer still to grade:** Return All leaves that student out and says who and why. Returning just that student asks first (Colin; "who" is the lead's).
3. **A rubric with some criteria scored and some blank asks before it is returned** (Colin), and never refuses. The Grader names the blank criteria on Return, Return & Next, its keys and Return for Revision, and Return N Graded says how many students have blanks. For its first second Enter and ⌘Return don't answer the question naming them, so a key pressed twice returns nothing unseen (the build's call). The grade still comes from the criteria scored. In a group it goes by what each student has. It doesn't ask with nothing scored, on points, Complete/Incomplete or competencies with no rubric, of Missing or Excused work, or where the student already has that grade (the build's call). **The other Returns don't ask it:** the Assignments page, the Gradebook, the Inbox, the returns offered before printing and in Class Settings, and the phone **(waits on Colin)**.
4. **A returned grade can be taken back at any time** (Colin: "Unreturn any time"), only in a class that holds grades, on any returned piece, Missing and Excused included, never on DIBELS. The server refuses it elsewhere.
5. **The student then stops seeing the piece whole:** grade, feedback, Mark Up, comments, quiz marking, revision and reflection. The teacher's grade stays, as a draft. Nothing is deleted.
6. For one student it is one press, with Undo for six seconds. For a group or a whole piece it asks first, naming everyone.
7. An open revision is cancelled. Pages already sent stay handed in. In the Grader, a piece with a revision open offers only the revision's own Take Back.
8. The next Return shows the piece as changed, with the taken-back grade as Before. The same grade again is plain New.
9. **The newer of Return and Take Back wins,** whichever device reaches the server last.
10. **A Return of that grade in the six seconds stops the Take Back.** The message closes and the student keeps the grade just returned. Otherwise the student got the new grade and lost it seconds later, and the teacher wasn't told. A Take Back waiting on another student goes on. It holds for every Return: Return Them, Then Print; Update and Return on a quiz; Return N Graded; and Return for Revision.
11. Each Take Back is recorded, and kept 2 years or until the student or class goes.

### Return for Revision

1. What to Fix is optional (Colin: "teachers shouldn't need to write anything here"). It holds up to 2,000 characters.
2. Left empty, the student sees no space for it: no Your Teacher block and no Your Teacher Asked.
3. There are no grey lines on the sheet. The student's grade is kept until the new version is graded, without saying so there.
4. Taking a revision back should have six seconds to undo, as a grade does (Colin). The app doesn't do this: it withdraws the revision at once, with no Undo (`features/grader/web/useReturning.ts`).

### A Comment With No Grade

Colin: "no grades, just good feedback", for rough drafts. The student page treats a forgotten grade and a deliberate comment alone the same.

1. **Returned with no result, the piece is not Back.** It stays on the student's Assignments (To Do or Coming Up, as a Handed In card once work is in), never in My Learning's results.
2. Its card keeps everything a piece to do has, plus View Feedback. Hand In Work stays the one filled button.
3. Your Feedback on it shows the comment and any rubric comments, with no Your Result and no Reflect on Feedback. The line under the title says "No Grade Yet".
4. A level, score or Complete, once returned, ends it. The piece is then Back as always.
5. A piece returned for revision with a comment and no grade shows the teacher's words in its own block.
6. In the teacher's lists it is Returned, so a teacher giving only comments still reaches All Caught Up.

## Undo After Something Else Has Happened

What ⌘Z, and the Undo on a message, do to a mark when something else has happened since.

1. **A student graded separately since keeps their score,** and the rest of the group goes back (Colin: "A student you've graded separately keeps their score when you undo the pair's"). It holds whoever it was typed on. One who works alone, or was separate already when it was typed, is undone by themselves.
2. A student back with the group since goes back with it, from Missing, Excused or Graded Separately.
3. Undo of Missing or Excused set in the Grader gives the group's grade as it is now, not as it was. Set from a cell's menu in the Gradebook, a status is no step to undo and stays.
4. **A grade returned since, to anyone the press reached, is not undone.** The student would keep a grade the teacher no longer has.
5. Back to Group Grade is not undone once the group has another grade.
6. Nothing is undone on work, or for a student, no longer in the class.
7. Mark Blank Cells goes back for everyone but those changed since.
8. Where nothing can be undone, nothing is said: the key does nothing, and the message goes by itself.
9. A press that changed nothing offers no Undo, which would take back the press before it.
10. In the Grader and the Gradebook, Undo goes to a student whose mark changed: the one it was typed on, or, where they kept their score, the first of the group who didn't.
11. Undo after Set Unmarked works in a class that gives grades as they are saved, also once they are saved.
12. Undo withdraws the press, so a newer mark from another device stays. Where that would not leave the marks as above, or this device has saved the same mark again since, it gives the marks as if typed. A newer mark on another device that this one hasn't heard of is then lost. That is accepted.
13. Not covered: a student graded separately, or a grade returned, on another device that this one hasn't heard of doesn't stop Undo. When another device has since saved the same score, the undone one comes back once the server answers. Both need the server or the database to change.

## Add Work for the Class

1. It is a page of its own. Dropping onto the Work Wall risks showing one student's work to another.
2. It is offered in every class, with or without the student page.
3. **Nothing is saved until the teacher presses Add Work.** A student who already has work gets Add as More Pages, Replace Them or Skip.
4. **File names are never kept. No outside service is used, and only each student's own pages are uploaded.** The web page doesn't read handwriting; the iPhone app reads the name on a scanned page, on the phone.
5. It never sets Missing, Late or a zero.
6. A class scan may have 150 pages, on this page only (Colin). Every other PDF keeps to 20.
7. Pieces are cut by page count, never by where stickers are. Split the Scan never names a pile by itself from last time: only the teacher can say a pile is in class-list order.
8. Upside-down pages are not found from the picture. Turn Every Page turns them.
9. **A file whose name could be a date is only suggested.** "May 12", in a class with a student called May, is not placed on that student (Colin: "Only suggest"). A photo alone, or any file dropped with others, waits, says "That could be a date." and asks "Is this May?" A scan is often named for its day, and one placed on the wrong student shows them someone else's work.
10. A date is a month's name, short or long, beside a day or a year: "Mar 3", "4th of June", "Apr-12-2026". "May Essay" has no number, so it is placed, and so is "May Fields May 12", which names the student without the date.
11. One PDF alone, whose name isn't certain for one student, opens Split the Scan. That includes one named like a date.
12. **Stickers are optional, always** (Colin). A sticker names the student only. Each student has one live code. Sheets are Avery 5167 or plain paper, and one reader works in every browser.
13. Sticker sheets are used in real classes by Colin's choice. The district privacy officer has not been asked.
14. Not built: an answer key, which needs a place students can never reach.
15. Not built: sharing a scan into the app from an Android phone's mail, which could send work outside Canada.
16. When On Paper can't be saved it should say "The change was not saved. Try again." (the lead's call). The app still says "The photos couldn't be kept. Try again." (`features/add-work/model/labels.ts`).

## Smaller Points

1. **A picture of student work still loading is a plain page** (Colin): a hairline page shape, 3:4, filling its tile, on the computer and the phone. It must not look like "No work sent", whose tile is grey. The phone page does this. **The computer app doesn't:** it draws a grey page with no hairline (`features/student/web/Thumb.module.css`), and on the Student page that is the same grey as the empty tile.
2. No blurred or low-detail preview of the work. Don't propose ThumbHash or BlurHash again. If a wait still shows after thumbnails are fetched early, try a small real photo next. Never the browser's broken-picture mark or its alt text (Colin).
3. On the teacher's Student page, a press on Missing, Excused or Late in the header opens the titles of that work (Colin: "Yes"), since a keyboard or a finger can't point. They stay open, the keyboard goes into the list, and Escape or a press outside closes them; those three were the builders' calls. Pointing still shows the titles.
4. Share on a reminder's ⋯ menu gives its words and link to the device's share sheet, or copies them. FullVision sends nothing.
5. A module with no name reads "Untitled Unit", and work in none reads "No Unit", where the Student page groups by unit (the lead's call). The Assignments page and the form still say No Module.
