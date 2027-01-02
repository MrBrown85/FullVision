# Classes, Gradebook and Settings

What holds now. It replaces 25 older entries, and this topic's points in two that covered several; `DECISIONS.md` lists them. It covers the Dashboard, New Class, Class Settings, the Gradebook, Class Results, the account, and how every computer page looks and behaves. **(waits on Colin)** marks a point built before he answered it. **(lead's pick)** marks one the lead decided on December 24 2026, when Colin handed the open ones over: "you make the decision based on the app itself and what users would expect." He can reverse any of them.

How a grade is worked out is in `grades.md`. The Student Page tab, student cards and Reflect are in `student-page.md`, bulletins in `observations-and-bulletins.md`, and saving in `data-and-saving.md`.

## Every Page

1. **One primary action on a screen.** Solid blue marks it alone. Navigation and settings are secondary: a link to another screen is an outline or blue-tinted button, or an icon. Write Comments' review has two: Generate Comment, and Approve and Next.
2. Screens under the Dashboard keep Dashboard lit in the top bar and show a path ("Dashboard › Mei Wong"). There is no separate back button.
3. Dashboard, Assignments, Observations, Gradebook and Reporting show no page title. Bulletins, added later, shows one.
4. The smallest text on screen is 12 px, and body text is 14 px. Printed sheets keep their own sizes.
5. Title Case for labels, headings, buttons, tabs and menu options. Hints and messages are sentences.
6. No uppercase or monospace labels. Monospace is for numbers that line up, and for codes. The Gradebook's competency codes are in capitals; criterion names show as typed.
7. **The bars on Assignments, Gradebook and Observations work alike.** Search carries Filter in its right end, and each filter that is on has a chip. There and on the Dashboard's Students bar, Show picks one kind of thing at a time, an option that counts something waiting shows its count, and resting on an option dims what it would hide.
8. Buttons that do the same job are identical. A panel's close button is the 36 px rounded square, on Class Results and Add Observation alike. The student list's search box looks like the Gradebook's.
9. Toolbar controls are 32 px high, and the taller size is used everywhere else. (lead's pick)
10. Gaps and padding are on the 4 px scale.
11. A failed load is titled with the thing, then Didn't Load, in Title Case: "Comments Didn't Load".
12. A count takes a capital everywhere: "3 Missing", "8 Observations", and "6 To Grade" in the notification that sets the app icon's number.
13. A failed save is never silent and never a banner: it shows on the sync dot only. What was typed stays in its box wherever the page can keep it. (The first half is Colin's rule; the second is the lead's pick.)
14. Where words are needed, use words the app already has. (lead's pick)
15. Changing class keeps the old class on screen until the next one is ready. (lead's pick)
16. A link into Demo Mode asks first when saves are waiting to be sent. (lead's pick)
17. iPad, phone and touch work on the computer pages stays unbuilt (Colin's rule), apart from what Class Settings says below.

### Colours of Levels and Marks

1. A score in the Gradebook, the overall grade beside a name, the grade badge in the student list and the Class Average row are written in their level's darker colour (lighter, in dark mode). The old words were too faint on their pale backgrounds. The grid's pale backgrounds and the Class Average row's grey stay.
2. The dashed line round a grade not yet returned is in its words' colour, and its sample in the key matches.
3. The Developing and Proficient tiles are dark enough for a white number to meet 4.5 to 1.
4. There is no new palette: each page keeps its colours. Where a level's words fail 4.5 to 1, change the words only, in the same hue. Tiles and backgrounds don't change. (lead's pick)
5. The S mark (Graded Separately) is `#545458` in light and `#98989d` in dark.
6. The average card, the name card, the ticks, the legend, and the figures and rings in Class Results have not been put to Colin and stay as they were. `tests/level-colours.test.js` lists each place, and a new one fails there until it is stated.
7. Students' self-ratings never use the level colours, so a student's honest "Beginning" is not a red mark. They have blues of their own (`--self-1` to `--self-4`), which no computer page uses now.

### The Student List and Help Beside a Page

1. The page's edge follows the student list or Help as it slides, both ways ("Yes, follow"). Nothing shifts sideways. It opens in 240 ms and closes in 200 ms, with no bounce. Nor does a page or the student list bounce when it is scrolled past its end, or the Gradebook in any direction (Colin). He accepted about 20 frames a second on a slowed Dashboard.
2. On Print Reports, Write Comments, Assignments and Observations, a name in the list shows that student there. The page stays.
3. Pressed again, the name on Assignments goes back to the whole class. On the others the student stays.
4. Shift adds a student or takes one off on Observations alone. Nowhere else does it pick a second student.
5. On the Dashboard and Bulletins a name opens the Student page, since neither shows one student. On the Student page the next student opens on the same tab.
6. The Gradebook has no student list.

## The Dashboard

Teachers found it "overwhelming". The calm comes from the row between the top bar and the student cards.

### Its Shape

1. From the top: the toolbar, the top bar, the middle row, then Students.
2. **The middle row always fills the window** and is never under 420 px, so the Students bar and the cards sit below the first view. On a short screen the page scrolls.
3. The row is the Inbox at two thirds and one Competencies tile at one third, with Bulletins under the Inbox. Competencies is narrow until something is assessed. **A button on it slides it off the page's edge, and the Inbox and Bulletins take its room** (Colin), in the same motion and times as the student list and Help. Competencies in the toolbar brings it back. Like the student list, it stays as the teacher left it, in every class.
4. In a window under 760 px tall the top bar's cards are two short lines.
5. Class Settings is the tinted secondary button in the toolbar. The toolbar has no "N Students" label.
6. Not built: a Today strip. Taken off: Needs Attention ("it wasn't useful for users"), Who Needs Help, and a separate Missing and Late list.
7. No explanatory footers on the cards.
8. Motion only where something moved. Under Reduce Motion nothing moves; it fades in place.

### The Top Bar

1. It is Class Average, To Grade, Missing and Late, and Next Report. Next Report took the place of Upcoming Birthdays. The bar is not redesigned, moved or merged with anything.
2. Class Average shows the change since the last report. Nothing shows when nothing changed.
3. Missing and Late never repeats its own number: it says "All Missing" or "All Late" when the other part is zero. It opens the Gradebook with only those students and assessments.
4. To Grade owns the count of work to grade. The Inbox's header has no count. The ruling was that pressing To Grade goes to the Inbox. The app starts grading the first work waiting, and goes to the Inbox when there is none.

### The Inbox

1. It opens on To Grade, a stack for each assessment. Its other view is Roll Call.
2. Stacks fill the row edge to edge, and only whole cards show. The rest are behind "+ N More", a link to To Grade on Assignments. Cards never scroll inside the tile.
3. After the stacks, Coming Up shows the next assessments not yet due as pale solid cards. They are never dashed: **dashed means a place to drop files.**
4. Add Work is always in the Inbox, beside Start Grading.
5. All Caught Up shows only when nothing is to grade or return.
6. New work since the teacher last looked is marked, and the last look is kept on the device.
7. Question lines shrink with the height, down to "N Questions From Students →".
8. Every class shows the questions from all the teacher's classes: its own first, the others with the class's name.
9. **Roll Call has no Mark Missing,** because Missing can change a grade.
10. A file dropped on Roll Call goes to the assessment being looked at. When that one isn't taking work and others are, it says "This assessment isn't taking work. Pick one that is." (The words are the lead's pick.)
11. With Send Work off, Recent Assessments is in its place: up to 12, newest first.
12. **A pile to return opens the Grader on only the grades waiting there,** because it was too hard to review what was going back (Colin). Return & Next gives one and goes on, from pile to pile. A quiz's pile opens its own page. A pile's title opens the Work Wall on To Return.
13. Return and Return All list each assessment, how many and whose, and a row opens that pile to look over first. With more piles than fit, "+ N More" opens To Return on Assignments.

How the Inbox opens, what counts as new, and Recent Assessments with Send Work off were delegated. Points 5, 9 and 13, and the 12 in point 11, were the build's choices.

### Bulletins on the Dashboard

1. With nothing posted it is one strip with Write a Bulletin.
2. With notes, each is at least 240 px wide and Write a Bulletin is one more column. There is never a wide empty box.

### Competencies

1. One tile with two pages: Curricular and Core.
2. **Both pages count the whole year** (Colin: "don't bother with term"). There is no switch.
3. Curricular has a row for each competency assessed, how many assessments carry it, and a tick for each student in their level's colour. The ticks fill the row's width.
4. Pointing at a tick shows the student's name and level.
5. Core lists each Core Competency with its count of tagged assessments.
6. This replaced the tile's view menu (Class Average, Level Mix, Needs Support, Change, Self-Assessment, Evidence) and the filter that sorted the cards by a competency. A competency's name now opens the Gradebook on it.

### Students

1. The bar reads: Students N, Cards | Grid, Search, Show, sort. Show is All and Flagged; Flagged carries a count while anyone is flagged. The sort is the browser's own menu.
2. A card has the name, the grade, missing work, the flag, the competency strip and the observation line. The cards keep this look.
3. The strip is one chip for each folder or loose competency, with its code, when there are eight or fewer. With more it is thin bars. Pointing at one shows its name and level.

## New Class

Colin: "Yes, two steps".

1. **Choose Courses, then Name Your Class.** Step 1 picks a grade, then its courses in one list. Humanities 8 is a one-tick preset. Step 2 has Class Name, Block, This Class Runs and Grades Show As. There is no Review step.
2. What Create Class sets by itself is under Already Set for You, each behind Change. All of the courses' competencies start ticked.
3. Description and Late Work Policy are not asked ("Yes, leave out"). They are on Class Settings' Details tab.
4. A custom class goes straight to step 2, where its Grade Level is typed.
5. **Reporting Terms can be set here.** Colin: "teachers can't set reporting terms in setup? what the heck?" Change opens the same part as Class Settings' Reporting Terms, and Create Class saves exactly the terms shown.
6. **It doesn't ask how the overall counts,** which "makes almost no sense to someone signing up". A class of one course counts each folder as one; a combined class counts each course equally, and each competency in a folder on its own. The teacher can change both in Class Settings.
7. **Defaults.** Grades 8 and 9: Proficiency, Rubric Levels Emerging First, Mean. Grades 10 to 12: Letter, Extending First, Mean. A class with no method set reads as Mean.
8. A half-made class stays on the device, and Cancel asks. So does a half-made reflection.
9. **New Class and Duplicate Class need a connection,** also when it drops while FullVision is open, because a class not sent yet is easily lost.

### Schools and Dates

The rest of the rules for terms are in `reports-and-comments.md`.

1. **A new class starts with no school and no reporting terms** ("Always none"). The row reads "None yet. Pick your school or add your own dates." The class can be made without them. Teachers elsewhere were getting Grandview Heights' dates, and its name on their reports, unless they noticed.
2. Dates From reads Choose a School until one is picked, in New Class and in Class Settings. Schools are listed by district, then by name.
3. In New Class the first pick fills the dates at once. Changing to another school asks, with Replace With This School's Dates.
4. Classes made before this keep their dates.
5. The districts are Surrey and Campbell River. Refresh both each August.
6. Campbell River's two public secondary schools are listed, Carihi and Timberline. School runs Sep 9 to Jun 29. Neither has published 2026-27 report dates, so their terms follow the school's own terms and semesters. The line under them reads "Each term ends where the school's next term or semester begins."
   - Timberline, four terms: Sep 9 – Nov 13, Nov 14 – Jan 29, Jan 30 – Apr 16, Apr 17 – Jun 29.
   - Carihi, two terms, one a semester: Sep 9 – Jan 29, Jan 30 – Jun 29. A Semester 2 class keeps Term 2 as Report 2. A teacher who reports mid-semester adds a term with Edit Dates.

## Class Settings

### The Page

1. The screen is called Class Settings everywhere. "Class Management" read as behaviour management.
2. New Class and Open Gradebook are tinted secondary buttons.
3. ⋯, Class Actions, has Duplicate Class, Download Class Backup and Archive Class, and Delete Class once the class is archived.
4. The tabs have no counts.
5. The Students bar has Find a Student (the shared search field), Import Roster (secondary) and Add Student (primary). It has no editing hint and no plain "27 students" line.
6. On an iPad the bars' controls are 44 px high.
7. **Every change on the page that would move a grade says so,** and only when one would.
8. Reporting Terms dates typed and not saved: leaving the page asks first, with the app's question for unsaved changes. (lead's pick)

### Students and Import Roster

1. **There is no box for a parent's or a student's email** in the Students table, Add Student, Edit Student or Import Roster, and nothing counts who is "missing a parent email". Colin: "leave out parent emails. we don't have those", and "leave out the space for the student email as well". Addresses saved before stay in the database; nothing was deleted.
2. An email column in an imported file is not brought in. The import says so, in the lead's words **(waits on Colin)**.
3. A withdrawn student in a new class list reads "Withdrawn in October", with Re-enrol, and comes back with their scores.
4. The same name with a different number asks on that row: Same Student or New Student.
5. **Undo This Import** is one press. It withdraws the students it added, who stay in the Withdrawn list, and deletes nobody (the withdrawing is the lead's pick). It spares a student with scores, observations, a printed card or work sent.

### Copying a Grading Setup

1. One dialog, two ways: copy this class's setup to other classes, or import one.
2. It copies the grading system, categories and weights, calculation method, Points and Proficiency, rounding, Rubric Levels and the late work policy, each with its own switch. Colin's ruling left terms out. The app now has a Reporting Terms switch too, off until the teacher turns it on.
3. Categories match by name, and a matched one keeps its work. One the source lacks is removed, and the teacher chooses where its work goes ("Make me choose"). **The app differs:** it starts with a guess already picked, so the teacher can go on without choosing (`features/class-settings/model/copySetup.ts`). Only work in no category waits for an answer.
4. A source with no categories never clears the other class's.
5. A review step lists every change for each class before anything is saved.
6. The classes aren't linked afterwards. Scores are never touched; grades follow the new setup.
7. A removed category is deleted only once its work has moved. The app sends both in one change, the work first.
8. **Duplicate Class** copies the settings, competencies, categories and weights. The copy's Student Page starts off. It doesn't copy terms, rubrics or assessments, or the teacher's sentence starters, which are in every class anyway.

### Grading and Competencies

1. Work in a 0% category, or in none, can still be left out of a level in a Proficiency class, and the Course Percentage card says so. No grade changes.
2. That card is to be greyed out in a Proficiency class (lead's pick). The app shows the note and leaves the card as it is.
3. **Deleting a subject keeps its scores.** Its competencies leave the class, and the question says whose grade changes. The app gives the number of students.
4. Dragging a competency reorders it as well as changing its folder. The teacher's order shows in the Gradebook and on reports.
5. Folders and competencies have 23 colours and a custom one. (lead's pick)
6. A blank course name is ignored and the old name kept. (lead's pick)
7. Re-link has subject headings and Find a Course. (lead's pick)
8. There is no setting for a teacher's own level names.

### Backups

1. The backup window and the file say "What students wrote in Reflect is not in a backup." (lead's pick)

## The Gradebook

### The Page and Toolbar

1. The bar is as Every Page, point 7. Show is All, To Grade, To Return and Questions, each drawn only when its count is above 0. They can't be combined.
2. Each filter that is on has a chip, "Showing N Students" among them. A chip that doesn't fit is left off whole.
3. The filter panel floats over the grid, under Search: Category, Competencies (by folder) and Modules.
4. Print Grades and Export are under ⋯.
5. **Newest First** is one switch for both views, on by default and remembered.
6. The Competencies view opens on Rubrics by Criterion. A class with a saved choice keeps it.
7. A very long name is shortened with "…" and never covers the Overall grade. (lead's pick)
8. A Class Average with no grades shows a dash.
9. Newest First's blue when pressed, the shadows of the name card and the code tip, and Filter's grey under the pointer match the old app exactly. Don't swap in the standard values.
10. A typed mark shows within 0.1 s on a slow school laptop, about four times slower than Colin's Mac. The test measures at that speed.

### Entering Marks

1. **A click never changes a score.** It opens the Grader.
2. On points work 0 is a score. Delete clears.
3. Late shows as a small L after the score, and is always allowed.
4. Clear Score on work marked Missing or Excused is refused, with a message to take the status off first.
5. A number typed into a Scores box is saved even when the box already held it: a cell showing 2.7 from 3, 3 and 2, with 3 typed, becomes 3, 3 and 3. Return on a box nobody typed in saves nothing.
6. On work with no date, a level typed where a score was cleared keeps the old day. (lead's pick)

### Keys and Menus

1. The keyboard works in both views. The selected cell keeps the focus through redraws, the Grader and the menu.
2. Competencies has the same menus as Scores, on a score and on a column.
3. Tab on the last cell of a row leaves the grid, in both views.
4. Typing down a column starts with a double-click on its title, and nothing else.

### Undo and Redo

What Undo does when something else has happened since is in `assignments-and-grader.md`.

1. ⌘Z skips an edit that changed nothing and undoes the last real change.
2. ⌘Z after Undo Marking Blank Cells goes one step further back.
3. **Undo looks only at the score that was edited.** Another competency on the same work changing since does not refuse it.
4. For an edit of the whole work (Clear Score, or one score given to every competency), Undo brings back the cleared marks and keeps a newer mark made elsewhere on a criterion that was already blank ("Yes, and keep the new mark"). When the newer mark is on a row the edit did change, Undo does nothing.
5. **Redo is ⌘⇧Z.** Redo of Clear Score, or of one score given to every competency, does nothing when any row of that work has a newer mark, tick or comment, even a row the edit hadn't changed: a newer comment would be lost **(waits on Colin)**.
6. Redo after another device wrote the same score carries the date of the teacher's own change. (lead's pick)

### The Card on a Student's Name

1. It shows the grade as the class shows it, how far it moved in a month, a line of the year, the categories, then Missing Work. It has no competencies.
2. The categories are the student page's Course Grade strip. One that counts toward nothing is left out.
3. Missing Work lists up to five pieces, each with what it would add If Handed In, then the grade with all of them in. If Handed In shows only in a class with a %, once a third of the work is assessed.
4. Not built: a count of work sent and waiting.

### The Menu on a Student's Name

1. A click opens the menu, not the student's page. Open Student Page is its first line, and a click with ⌘, Ctrl or Shift still opens it in a new tab.
2. The lines: Open Student Page, Show Only This Student, Add Observation, Copy Missing Work List, Mark Missing, Excuse, Clear and Undo Last Marking.
3. Mark Missing, Excuse and Clear open lists by blank cells, category or month. Each line says how many cells it changes.
4. A cell is blank when it has no grade, no status and no comment of the student's own. Colin first said "blank means no grade"; the later ruling passes by commented cells too (`docs/decisions/topics/grades.md`, "Missing, Excused, Late and Blank" 8). Only columns on screen count. **Scored work is never changed.**
5. One use is undone by its message (ten seconds), ⌘Z or Undo Last Marking. A cell changed since is left alone.

## Class Results

1. **No statistic compares ELL or any other designation with other students** (Colin). A designation shows only as a tag on a name.
2. Pointing at a Class Average shows a card with the spread. Selecting it opens the Class Results panel.
3. One layout for each kind of scoring. Rubric and competency work: a grid by criterion. Points: a Score Spread. Complete/Incomplete: a ring. DIBELS: its reading levels.
4. **Students count as the Class Average counts them.** Every figure comes from `layer/grades/`. Excused is always left out. The ruling was that Missing is 0 in a Letter class and left out in Proficiency and Both; the app does that on rubric and competency work. On points and Complete/Incomplete work it counts Missing as 0 in every class, as the Class Average does (`docs/decisions/topics/grades.md`, "Class Averages" 3).
5. Colour means a proficiency level, nothing else.
6. No grey explainer lines, no standard deviation, no messaging.
7. Other Classes lists copies that are still linked. A Duplicate is new work and isn't listed.
8. In the dots, a bonus score is stacked above the full-marks dots, not drawn over them.

## The Account

1. **Settings,** in the account menu, is where a signed-in teacher changes their name, email and password.
2. **Delete Account is the last thing in Settings,** on the computer, the phone page and the iPhone app (Colin, Jan 1 2027; Apple asks for it). Before, the teacher wrote to Colin.
   - It asks once, in Colin's words, with the day everything goes: "Your account, your classes and your students' records will be permanently deleted on January 31. Until then, sign in to restore them. First, check that your grades are saved where your district requires." Nothing has to be typed.
   - What waits to be sent goes first. What can't be is said, and asked about, as at Sign Out.
   - Then this device is signed out. Signing in asks whether to restore the account, for 30 days to the moment. Later than that, it says the account can't be restored and opens nothing.
   - With no connection it says so and nobody is signed out. Demo Mode has no account, so no button.
3. **Sign in with Apple is beside Google** on the computer and phone pages, and hides the email if the teacher wants (Colin, Jan 1 2027). An account with the same email opens as it is.
   - With no account to open, FullVision asks "Create a New Account?", and makes nothing until the teacher says so. I Already Have One goes back to the usual sign-in. Leaving the question and opening another page comes back to it.
   - It asks for a Display Name, because Apple gives the website none.
   - When an account goes for good, FullVision gives up its Apple sign-in too, so Apple no longer lists FullVision for that teacher (Colin, Jan 1 2027; Apple asks for it). If Apple can't be reached the account still goes on its day, and Apple is asked each hour for 30 days. What is kept to ask with says nobody's name.
   - Someone who chose I Already Have One leaves a bare sign-in at Supabase, with no account. It goes the same way, a day later.
4. **Download All My Data includes archived classes,** marked Archived. The rest about it is in `data-and-saving.md`.
5. Help is a panel beside the page. **Pop Out** opens it large over the page, since its pictures are too small to read in the panel, and pressing any picture opens that picture larger still (Colin, Dec 31 2026). Closing it goes back to the panel at the same article.

## The Mac App

It is set aside (`phone-and-iphone-apps.md`). These hold if it is taken up again.

1. Scores keeps its slanted titles. Redo is in the Edit menu.
2. Help is the help site.
3. Its errors go to their own Sentry project.
4. Teachers get the Mac and iPad app from the App Store, through TestFlight first.
5. The rules above for emails, colours, failed loads, counts and the student list are for it too.
