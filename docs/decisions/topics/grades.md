# Grades

What holds now. It replaces 44 older entries; `DECISIONS.md` lists them. **(waits on Colin)** marks a point built before he answered it. Quiz grades are in `quizzes.md`, "From Answers to a Grade".

## Changing Grade Math

1. **One place works out a grade: `layer/grades/`.** Every grade, level, percent, letter, colour, average, quiz mark and grade word comes from there, for teachers and students, on the web, an iPhone and the server. Colin: "we should absolutely be only a single- that's the defining piece of this entire app." With two copies, a teacher and a student can be shown different grades for the same work.
2. Nothing else works one out. `tests/one-grade-place.test.js` holds this, and its list of what it lets pass, `tests/one-grade-place.json`, only gets shorter.
3. `shared/calc.ts`, the old copy of the rules, went with the old data layer on December 31 2026. The grades both gave are kept as answers (`tests/fixtures/`) that `layer/grades/` is held to.
4. The check sees the usual shapes of a grade's sum, not every one. A sum that has the shape and isn't a grade says so in the code.
5. A change to grade math doesn't wait for Colin when no grade, level or percent that he or Karen sees in a real class moves, and the pull request proves it (November 13: "don't break colin or karen's scores"). If one would move, it goes to him. Releases, live SQL and deletion stay his. `CLAUDE.md`, rule 2, asks for his review of every grade math change, so say in the pull request which it is.
6. Changing how a mark is saved, queued, synced, returned or deleted needs Colin. Code that touches marks may be moved, with proof that nothing changed: the same teacher actions before and after, matching at every step, repeated by an independent reviewer. Anything not identical goes to him.
7. A new grade calculation is checked against the old on made-up classes, and against every real student's grades before a switch.
8. A change to Counts As, a category's Calculation or the Course Percentage card that moves an ended term's percent asks the teacher first, because issued reports have no snapshot. So does every other change that moves grades.

## The Scale

1. The scale is Emerging, Developing, Proficient and Extending, 1 to 4. + and − are on every proficiency score: a competency, a rubric criterion and an assessment's Overall row. A 3+ counts as 3.33.
2. A level reads as its printed figure, to one decimal with a half rounding up. 2.47 prints 2.5 and reads Proficient; 2.44 prints 2.4 and reads Developing. The word, code, colour and + or − follow it, and a tie goes up: 2.5 is 3−. Stored levels, percents and letters don't change.
3. **Counts As** is the percent each step counts for, by class, used wherever a level becomes a percent. There is a box for every step, 1 to 4 with + and −. A step with no value sits a third of the way between its levels, and between steps the percent is a straight line. Each step must count for more than the one below. A value that reads back as another level is flagged, not blocked. A whole level with no value counts as its level ÷ 4 in every grade, and Class Settings shows it so. (The build's call, December 30 2026, on Colin's "go with whatever you think real users would expect". Settings showed a missing 3 as a third of the way down to 2, and Save would have written that and moved grades.)
4. The default is level ÷ 4: 100, 75, 50, 25. New grade 10 to 12 classes start on BC Letter Bands: 4 = 100, 4− = 92, 3+ = 86, 3 = 80, 3− = 73, 2+ = 67, 2 = 63, 2− = 55, 1+ = 50, 1 = 45. That sets Counts As only.
5. Match Columns fills Counts As from Points to Proficiency, with Emerging at 50, or half of Developing's start when that is 50 or less, and Extending halfway from its start to 100.
6. A points or Complete/Incomplete piece's level is where its percent falls on the class's Points to Proficiency table. Its percent is unchanged and still counts its points in the course percent. A points 0 and Incomplete are Emerging.
7. A rubric criterion with its own points keeps them. Competencies and level averages stay on 0 to 4.

## The Course Percent

1. Category weights must total exactly 100 to save. They are not relative weights.
2. Extra credit goes up to twice a piece's maximum, and the course percent can pass 100.
3. There is no drop-lowest.
4. A percent is whole or to one decimal, by class. Whole is where grades 10 to 12 start; the app lets one choose a decimal. The letter follows the percent shown.
5. **Factor.** Every assessment has one, 0.1 to 10 to one decimal, 1× by default, written 2.3×. The course percent multiplies points earned and possible by it: 5/6 at 4× counts as 20/24. Competencies, level averages and group grades count the piece that many times (a competency only where its level is an average, not under Median, Highest or Most Recent). In a Decaying Average a piece keeps its Factor as newer ones come. A Gradebook column still shows the piece's own points.
6. The form shows the piece's share of its category as a bar, with no explaining text.
7. The score as entered is the only score. The factored one (20 / 24) is display only: the Grader shows "= 20 / 24" beside points work whose Factor isn't 1×. Students see it only if the teacher turns on Show Students the Factored Score, off by default on each assessment.
8. **Calculation,** by category, is Total Points (the default) or Average of Percentages, which averages each piece's percent, counted its Factor times, points work too. Missing counts 0%; Excused and ungraded work are left out. Only categories use it: competencies, level averages and class averages don't.
9. A rubric piece's percent is its criteria's percents by weight, as its category counts it, wherever the percent prints. Its level is unchanged.
10. **A category on every assessment.** In a class with at least one category, scored work can't be saved without one. The form opens on Choose a Category and nothing is chosen for the teacher. Copying to a class with no category of that name asks too. In a class with no categories the only choice is No Category.
11. Work saved before that rule says Needs a Category, and counts as it did. Class Settings' Move To moves nothing for it until the teacher picks one.
12. DIBELS work needs no category and counts toward no grade. It is offered by the class's linked courses, not its name: Social Studies 8, and every English Language Arts course from grade 8 to 12, English First Peoples included. Every grade uses the Grade 8 goals, since DIBELS publishes none past Grade 8. Work a class already has is untouched. A copy skips a class that doesn't offer it, and says so.

## Competencies and the Overall

1. Each rubric criterion keeps its own score, and is evidence for every competency it feeds. A score or a Complete counts for every competency the work is about, not only the first, and an Incomplete counts as Emerging for each.
2. The Gradebook's competency cell for rubric work shows the one level when its criteria agree, and the lowest, striped, when they don't. It is scored on the rubric. Reports and Generate use that lowest-when-mixed mark for one piece, not the average. Start of Term still counts each criterion alone, inside the report's own term.
3. In Assignments' Competencies view, a level set on a competency goes to every criterion that feeds it.
4. Every screen shows the same level for a criterion with a mixed answer, the calculator's own. (A ruling made for Colin; he can reverse it.)
5. **Competencies scoring** scores each tagged competency Emerging to Extending with no rubric. It needs at least one tagged competency, and is offered only in a class that has some. Switching between Rubric and Competencies asks first only when a chosen rubric would be dropped.
6. A class can count only each competency's last 3 or 5 scored entries that count, by date. Work with no category, left out because the competency has some in one, takes none of those places: a teacher reads "last 3" as the last 3 that count. All Scores is the default, and it is off for Most Recent Score. Unscored work never counts toward the number. A change shows how many students it moves. The course percent doesn't use it.
7. **How Folders Count.** Each folder counts As One (it averages first and counts as one competency) or Each. Both the class's switch and each folder's start on As One. The class switch stays on while any folder counts as one. Teacher views say "Each competency counts on its own." where a folder doesn't count as one; family reports don't. Reports print As Graded by default: "those are what gets reported".
8. **Each Course Counts Equally** is off by default, and shown only with two or more courses. A new class made from two or more BC courses starts with it on, and with folders on Each (`docs/decisions/topics/classes-gradebook-and-settings.md`, "New Class" 6). Each course rolls up alone, then the courses are averaged. It moves proficiency only, never letters, and Copy Grading Setup and Duplicate Class copy it.
9. A folder's level, now or at an earlier report, is the plain average of its competencies, with Each Course Counts Equally on too. That setting is for the overall alone ("Yes, plain average"). The entry also named the course grade; the course percent doesn't use the setting.
10. A level set by hand keeps its first date until the level itself changes.

## Missing, Excused, Late and Blank

1. Work is missing only when its status is Missing. A blank past its due date is just blank: no "0", no "Past Due", and not counted as missing anywhere.
2. **Missing follows the grading style.** In a Letter class it is 0 in the percent and in every level average. In a Proficiency class it is no evidence. In a Both class it is 0 in the percent and no evidence in levels. Competency proficiency and folders leave it out in every class. There is no switch to turn its 0 off, and the mark says how it counts. **The app differs:** the printed grade sheet, showing points work as proficiency, averages Missing as level 0 in every style (`data-api/printGrades.ts`).
3. **Excused is left out of every grade.**
4. Missing, Excused and Late can go on any one cell, scored or not, wherever a cell's status is set.
5. A score already there stays. While Missing or Excused is on, the score can't change; taking the status off brings it back into the grade. Missing saves only the status, and grades read it as point 2 says.
6. The Gradebook cell shows only the status (EXC or M), so cells keep one size. The Grader shows the status and the kept score: "Excused · 8 of 10".
7. A kept grade shows its own percent, the one given: "Missing · Proficient (75%)". Under Missing, only on teachers' screens. Under Excused, on the student's page too. A Proficiency class shows no percent.
8. Fills (Mark Blank Cells, Set Unmarked To, Mark Missing) pass by scored or commented cells. They never mark a scored student.
9. The Missing count is the same everywhere on the Student page: every piece marked Missing, work in a 0% category included. That work still counts toward no grade.
10. A student sees the returned grade kept under Excused; under Missing they see Missing and no result (`student-page.md`).

## What Counts and When

1. A grade is the year to date. A report's grade is the year to date as of the report's end date. There is no term picker on the Gradebook, the Dashboard or the student page, and no "This Year So Far" line over a grade.
2. A report's Missing Work lists anything still Missing, dated on or before the report's end or undated, whatever term it was assigned in. None reads "None".
3. Growth compares year-to-date grades at each report's end, headed "Report 1" and "Report 2", and the Dashboard arrow reads "Since Report 1". Progress in One Area, and every block that offered Start of Term, compares with the last report when there is one. A competency with no level then falls back to Start of Term.
4. Generate's next step needs 2 scored pieces on a competency, and Strongest needs 3, both year to date. A rise is half a step or more; a fall is any drop. On the first report Generate keeps the term's own trend.
5. A report drops a score only when its assessment exists and is dated after the report's end. A score whose assessment was deleted counts the same everywhere.
6. By report, not by year: attendance, comments, approval, Core Competency self-assessments and the letterhead's term dates.
7. **A Draft counts toward no grade,** even one with a mark or Missing on it. The mark is kept and counts once the work is assigned. A piece's share of its category, a rubric's Class So Far and the earlier work in Class Results leave Drafts out. A Draft's own form still shows what it would be worth. Leaving out Missing on a Draft, covering every grading style, and a rubric's Class So Far were the build's calls.
8. These still count a Draft, and were left as they were: Download All My Data's Summary (Missing and Late), the Dashboard's Not Returned and Returned This Week, Class Settings' waiting count, and the same piece in other classes in Class Results.
9. A draft regrade shows in the teacher's views, marked Draft. Students and reports keep the returned grade until it is returned. (A ruling made for Colin; he can reverse it.)
10. Assignment Grades leaves out work dated after today. Undated work still shows, and so does later work that already has a mark or a status.

## Where a Student and Their Teacher Used to Differ

Both read the same grade. Colin, December 30 2026: "For grade math, go with whatever you think real users would expect for everything. All questions." Each point here was chosen for him on that sentence, and he can reverse it. The reason for all of them: a student who reads one grade, and hears another from their teacher, trusts neither.

1. **Work with no date counts from the day it was first graded,** on the student's page too. Their page is told that day only once a score or level on the work is returned.
2. **A competency in no course,** with Each Course Counts Equally on, is left out of the overall when the class has competencies in two or more courses, and averaged in with one. Two courses at 4 and a loose competency at 1 is a 4.
3. **A competency whose course was deleted** counts as one in no course. It shows in the student's My Learning, under the class's name when headings show. Its name was already on their page, beside the work, so nothing new is told.
4. **Missing over a score with the student's own total** is 0 of that total, 0 of 9 and not 0 of 10, once that score has been returned. The student's page is told the total and never the score. A total on a score never returned stays the teacher's, so there the two can still differ, rightly.
5. **A comment on something the work is no longer about doesn't hide a grade given for the whole work.** The student sees the grade once it is returned, and not the old comment. That grade counts only while the work is about no competency and has no level left on one from before, as on the teacher's screens. Once the work is about a competency, the page isn't sent that level. The work reads No Grade Yet, still to do, with the Mark Up, the reflection and the revision it came back with (the lead's ruling: nobody expects Returned with nothing beside it).
6. **A rubric with no rows is no rubric.** The work reads by its competencies, or by one level for the whole of it, and the student isn't shown the empty rubric.

`tests/student-page-grades.test.js` and `database/tests/student-same-grade.test.mjs` hold these.

## Class Averages

1. One rule for the Gradebook, the printed sheet and the exports. A status counts as it does in the student's own grade for that work.
2. On proficiency and rubric work in a Letter or Both class, a class average in percent is the mean of the percents in the students' cells. The median, lowest and highest come from those percents too. It is never an average level turned into a percent, because what a level counts as isn't evenly spaced. An essay at 90%, 54% and 100% averages 81%. Points work is all points earned over all possible.
3. On that work Missing counts as 0% in a Letter class: three at 100% and three Missing is 50%. On points and Complete/Incomplete work it counts as 0 in the class average in every class.
4. A criterion's column averages every competency it feeds, each student counting once.
5. The CSV export prints what the Scores view shows, with a Class Average row.

## Entering and Changing Scores

1. A typed number below 0, or above twice the total, is not saved. The score already there stays, or the box stays blank. The teacher is told, with the student's name, the number and the limit, in every score box. A number past the limit is a slip, and a made-up score can go unseen.
2. A partly scored rubric keeps its grade from the criteria that are scored. It shows under To Return once one is scored, and Return sends it with no warning and no "1 of 2 criteria" note (Colin: "i'm ok with that").
3. **When the scoring changes, no score is deleted.** It is read again as the new scoring reads it, for the teacher and the student alike.
   - Points to Complete/Incomplete: above 0 is Complete, for full credit; 0 is Incomplete.
   - Complete/Incomplete to Points: no grade, and nothing in the course grade, until the teacher enters a score. Fills take such a cell as having none.
   - Changing it back brings the first scores back. One given since then is the one that counts.

## Rubrics

1. Nothing about a scored rubric is locked. Removing a criterion that has scores asks first, naming it and how many students have one; Remove and Drop Scores is the only way through.
2. Changing a scored criterion's top value shows a note: past scores keep their level, and overall grades on work using the rubric change.
3. A rubric may have 2 to 6 level columns of its own, each with a name and the level, with + or −, that it counts as. A score is stored as that level. A higher column always counts for more, but for point 6.
4. The BC six-point guides: 6 Extending, 5 Proficient +, 4 Proficient, 3 Developing, 2 Emerging +, 1 Emerging. No + or − on a column and no halves. 0 is not a score, and NR is Missing. **For Colin:** 5 at 3+ or 4−, and 3 at 2 or 2+.
5. The three English 12 guides are ready-made six-column rubrics, offered in ELA and Social Studies classes, in condensed wording, not the Ministry's text.
6. **A level added above Extending counts as Extending, full marks.** Scores already on Extending stay there, no grade moves, and the app remembers which was clicked. A level added below Emerging counts as Emerging the same way. Only one can be added past each end like this; a second spreads what every level counts as. Rubrics given one before December 25 2026 keep what their levels count as.
7. Any rubric change that moves past grades shows a note with how many students' grades change. Changing a scored rubric's levels asks first with the number of students, and offers a copy for new work.
8. A Fill in the Blanks, Matching or Ordering question worth 0 points reads as it was answered, not always Right. No grade changes.
9. **A returned grade stays returned when its work is given a rubric (December 31 2026).** The levels go on the rubric's rows, and the student has them there too: the same grade, returned the same day, and not Updated. The server decides, and only where each row says what the student already has on one of its competencies. Where anything on the work isn't returned, the grade is a Draft, and the student sees none on that work until the next Return. Marks on their pages not returned yet stay the teacher's.

## Groups

1. Clear Score on one member clears the grade for everyone who shares it, and moves nobody to Graded Separately. Members share a grade when their levels, row comments and Overall Comment are the same. One with a different level or comment has their own grade, and keeps it.
2. A member with a grade of their own who is marked Missing or Excused keeps it, and moves to Graded Separately.
3. When everyone in a group is Missing or Excused, the last one marked keeps the group's grade on their own mark, so it can read "Excused · 8 of 10".
4. **A mark typed on a student who joined a graded group changes that student alone** ("Only Cal"), and they become Graded Separately. This holds when at least two others share a grade and this student has none, or another one. It is so for a level, a score and a comment, and in groups students make. It is settled at the mark: nothing is kept about who joined, and saving the groups changes no grade.
5. What a student already has, typed on them again, sets nobody apart.
6. One against one, and two against two: the one typed on keeps the group, and those with another grade become Graded Separately.
7. A mark on one of the others is the group's, and reaches a newcomer who has nothing. The group's card is its first member's who isn't Missing or Excused. Where that is a newcomer with nothing, a mark on the card is theirs alone.

## What Students and Families Read

1. In a Proficiency class nothing a student or family reads shows a level as a number. Colin: "they only see the proficiency, because teachers may override it." One piece's mark carries its + or −; a summary level is the word alone. No "1.8" or "out of 4" anywhere, and no bar length, position or order gives the figure away. A change reads Up, Down or Same.
2. A Both class shows "Proficient · B 82%". Letter classes and teacher screens show figures. Points and Complete stay as they are: "7 / 10", "Complete".
3. No override reason prints on anything a student or family reads. It is the teacher's note.
4. Highest Now and Lowest Now print together, and only when their words differ, in a Proficiency or Both class.
5. A student's page, Preview as Student and the students' iPhone app show the levels the teacher's report shows ("Yes, match my report"). Work returned before it had a competency shows no level for one it was given since, until it is returned again.
6. **The Quick Report.** One Result column holds whatever the piece was marked in: "Developing +", "8 / 10", Complete, Missing, Excused. Late has its own column. No mark leaves the cell blank, with no dash. A Proficiency class's summary has Category, Assessments and Proficiency, and its last line is Overall Proficiency. A Both class keeps Weight, Grade and Course Grade. A Letter class keeps Score, Out Of and %.
7. **Assignment Grades** follows it: no mark is a blank cell, points read "7 / 10" with spaces, and there is no proficiency word beside points in a Proficiency or Both class ("7 / 10 · 70%"). A Letter class keeps the word when its option is on. A Both class's summary heading stays Grade. Statuses keep their marks ("✓ Complete", "✗ Incomplete").
8. A report issued before November 12 2026 reprints as it went, figures and all, and its "changed since last issue" flag is accepted.

## The Grading Tab

1. Course Percentage and Points and Proficiency are locked until Edit. At rest nothing on them can be typed in, dragged, picked or reached by key. Colin: "Users are accidentally dragging things and then forgetting where they had set them."
2. One Edit opens both, and both headers then have Cancel and Save. Nothing is written before Save. Cancel puts back what Edit found, and leaving with changes asks first.
3. Save writes both, categories first. If the categories can't be saved, nothing is written. It asks only when a course percent would change, with what moved and how many letters change, and offers Undo for the markers, not the categories.
4. While editing, a moved step leaves a ghost where it was saved, and Check With a Student previews the grade change.
5. A line between two categories drags or takes the arrow keys, in whole percents, moving weight between those two only, so the total stays. Typing a weight moves the bar.
6. Each preset (BC Letter Bands, Match Columns, Reset to Defaults) says the numbers it would save for this class, and a line says what markers and bands mean.
7. Use in Other Classes… copies the markers.
8. A scale changed on another device is never overwritten. (A recommendation that was built, not Colin's ruling.)
