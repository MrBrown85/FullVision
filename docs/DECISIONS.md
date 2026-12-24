# Decisions

Settled product decisions made up to 2026-11-30. This file is no longer added to: from 2026-12-01 each new decision is its own file in [`decisions/`](decisions/README.md), so two pull requests never add to the same place. Don't reopen a decision here without a new file there that supersedes it.

## The Dashboard row fits the screen (2026-11-28)

Colin approved the revised board. The row always fills the window, never under 420 px, so the student cards sit below the fold; on a short screen the page scrolls. In a window under 760 px tall the top bar's cards are two short lines. Competencies is narrow until something is assessed this term, then a third of the row. Inbox stacks fill the row edge to edge. Only whole cards show, the rest behind "+ N More", a link to To Grade; cards never scroll inside the tile. After the stacks, Coming Up shows the next assignments not yet due as pale solid cards, never dashed (dashed means a drop target). Bulletins with nothing posted is one strip with Write a Bulletin; with notes, each note is at least 240 px wide and Write a Bulletin is one more column, never a wide empty box. Question lines shrink with the height, down to "N Questions From Students →". No grade is affected.

## Points and Proficiency locks until Edit (2026-11-27)

Colin: "Users are accidentally dragging things and then forgetting where they had set them." The ruler is locked until Edit: markers don't drag, take keys or get picked. Edit opens a draft; nothing saves until Save, and Cancel or leaving the tab drops it. While editing, a moved step leaves a ghost where it was saved, and Check With a Student and a line beside pick-and-type preview the grade change through calc.js. Save asks only when a course % would change ("Change the Course %?", with what moved and how many letters change), and offers Undo. Use in Other Classes… copies the markers. A scale changed on another device is never overwritten (by recommendation, not Colin's ruling). No grade math changed.

## The Term Questionnaire is named Write Comments (2026-11-26)

Colin: "Write Comments", beside Print Reports: two verbs, two steps. Nothing on the page is a questionnaire, and "Term" went against the year-to-date rule. Every name a teacher reads changed; addresses, code names and older docs still say Term Questionnaire and mean this page.

## Moves that touch marks may travel grouped by area (2026-11-26)

Colin: "Group by area (Recommended)". Pieces that touch marks may share one pull request per area, replacing step 1 of the Nov 12 method for moves made with `scripts/split/cut.mjs`. Each piece keeps its own commit and proof; the side-by-side run against main, the independent reviewer, the full browser suite and small releases stay. A rename of a marks file's variables is not a move and goes to Colin first.

- Still needs Colin: changing how a mark is saved, queued, synced, returned or deleted.

## Size limits for new code (2026-11-26)

Colin: "Write the lint for it." A file may have 400 lines, a function 50, counted as ESLint counts them. Longer code is listed with its length and may not grow; a shrink lowers its limit, and a test fails until it is lowered. Raising one is a hand edit with a reason. This replaces the 1,500-line limit.

## Approve and Next is always on (2026-11-25)

Colin: "don't grey it out. That will confuse users." This reverses the "I checked this" ticks.

1. **The ticks are gone**, code included.
2. **The button is never disabled and never greyed.** Where approving would print something wrong, a press scrolls to that box; the next press approves.
3. **The grey text that explained why it was off is gone.** Where a box needs a word, it says what to pick: "Pick the date by which the IE must become a grade."
4. **The button's tooltip is always its usual words.** Only what would print wrong (an IE with no deadline, a sentence that no longer matches the gradebook) stops a press.

## New Class in two steps (2026-11-25)

Colin: "Yes, two steps".

1. **Choose Courses, then Name Your Class.** Step 1 picks a grade, then its courses in one list (Humanities 8 is a one-tick preset). Step 2 holds Class Name, Block, This Class Runs and Grades Show As.
2. **What Create Class sets on its own is under Already Set for You, each behind Change.** All competencies are ticked, replacing "The BC curriculum bank" 4's Choose Competencies step. The Review step is gone.
3. **Description and Late Work Policy are left out of the wizard** (Colin: "Yes, leave out"). They stay on Class Settings' Details tab.
4. **A custom class goes straight to step 2**, where its Grade Level is typed.
5. **Reporting Terms is set in the wizard (2026-11-27).** Colin: "teachers can't set reporting terms in setup? what the heck?" Change opens Class Settings' Reporting Terms section ("just reuse this"), and Create Class saves exactly the terms shown.
6. **New Class no longer asks how the overall counts (2026-11-27).** Colin: it "makes almost no sense to someone signing up". Defaults stand: one course counts its folders as one, a combined class counts each course equally. Teachers change them on the Grading tab.

## Slips and phone report links are removed (2026-11-24)

Colin: "get rid of it. no students actually got them."

1. **Gone from the database and the code**: the printed questionnaire slip, the phone report link, their tables and routes, and their rows. It cannot be undone.
2. **Cards and Reflect are untouched.** Card sign-in, questionnaires, Bulletins, Send Work and quizzes work as before. A six-character code now answers "That code didn't work."

## Per-student options on the Student Page (2026-11-17)

Colin: teachers "should be able to show/hide grades for individual students".

1. **Two options per student, each a class setting's exception:** Overall Grade (Use Class Setting, Show, Hide) and Student Page (Open, Paused). A paused student's card opens nothing until the teacher chooses Open. No reason is kept (privacy). Return Grades, Send Work and Reflect on Feedback stay per class.
2. **Hidden means the server never sends it.** The student's own Show or Hide wins, else the class's switch. Preview shows what that student sees.
3. **The card list is Students.** Columns: Student, Card, Status, Work Sent ("5 · 1 late"), Overall Grade. Filters: All, Questions, Exceptions, Not Printed, Locked, Never Opened. Unlock stays on a locked row; Print New Card is in the student's panel.
4. **Feedback Opened is off until Colin rules** (Wave 0 rulings 6 against "Student page build rulings (2026-11-10)" 10). The column, the filter and the panel's not-opened list are hidden everywhere, Demo Mode included.
5. **A name opens a side panel**: when they last opened their page, Preview as them, What They See (the two options), What They Have Done (work sent and late, reflections answered, questions waiting) and their Card.
6. **Ticked rows get a bar:** Overall Grade, Student Page (Pause, Resume), Replace Card (Colin's name, Nov 24, since the old card stops; asks first) and Clear. Another filter clears the ticks, so the bar never acts on students off screen. Every change has Undo for 5 seconds.
7. **Show Overall Grade names its exceptions** ("Hidden for Jordan and Priya", or "Shown for Liam" with the class switch off); the line narrows the list to Exceptions.
8. **Until the server has `list_student_page_options`, a signed-in class offers neither option** and sends nothing. Demo Mode keeps them on the device.
9. **Show and Hide are offered only where the class's Show Overall Grade row is**; Pause and Open wherever the options are.

## Photos stay with the class (2026-11-17)

Colin: "Always keep them for as long as the course exists… If the course has not been opened for a year, delete the images." This replaces Keep Photos Until ("Wave 0 rulings" 6, "Grades, photos and sign-in on the student page" 5, "Student page build answers" 8 but its backups part, and "Student page build rulings (2026-11-10, late night)" 20's reminder).

1. **No choice to make.** Keep Photos Until, Delete Photos Now?, the one-week reminder and the form's line about when photos go are removed. Class Settings › Student Page says: "Photos stay as long as this class exists. They're deleted when the class is deleted, or after a year without being opened."
2. **Kept with the class, archived included.** Nothing deletes a class's photos by date any more.
3. **Class deleted:** photos go at the 30-day purge.
4. **Not opened for a year:** after 365 days unopened, archived or not, the nightly job deletes every page of the class's handed-in work for good. Grades, comments, the handed-in record and Mark Up stay; handouts are never deleted. A class in the trash is left to the purge.
5. **"Opened"** is a teacher opening the class on a computer or phone, or picking it in Class Settings; background loads don't count. Every class that existed when this shipped counts as opened then.
6. **Choices made in building it, not ruled by Colin:** a table of its own for the stamp; a year is 365 days by the clock; Colin emails teachers before the release.
7. **A warning before the year runs out, and a restored class counts as opened.** In the last 30 days the Dashboard and the phone's Students screen show "Photos in Social Studies 10 will be deleted on Dec 17 because the class hasn't been opened for a year. Open it to keep them." with Open Class; opening it clears the line. No Dismiss, no email. A class restored from the trash counts as opened.

## Grading tab: each preset says what it does, and the Course Percentage bar drags (2026-11-17)

Colin: "Yes, build it". Each preset (BC Letter Bands, Match Columns, Reset to Defaults) has a sentence with the numbers it would save for this class, and a line says what markers and bands mean. A line between two categories drags or takes the arrow keys, in whole percents, moving weight between those two only so the total stays; nothing saves until Save Categories. Typing a weight moves the bar. No grade math changes.

## Start-up draws the saved class list first (2026-11-13)

- **Colin ruled on 2026-11-13:** run the sign-in re-check beside the class load and draw this teacher's saved class list, locked, meanwhile. A failed re-check or another user's session wipes the device's class data and goes to Sign In. Nothing from the server shows, and nothing is written, until it passes. This changes D9 of `class-loading-plan.md`.
- **Colin ruled on 2026-11-14,** on the review's four choices:
  1. A revoked, unexpired session shows the saved class, locked, until the re-check answers.
  2. "Gate them": reads outside the data layer's sender wait too.
  3. "Drop on failure": writes queued before the re-check are dropped if it fails.
  4. "This device's": the class on screen stays open.

## Older scores landing over newer ones: measured before anything is built (2026-11-13)

An offline laptop can overwrite newer phone scores when it reconnects. **Colin ruled on 2026-11-13:** measure first. When the outbox sends scores that waited a minute or more, it counts cells the server changed meanwhile, and cells it couldn't measure, in one Sentry warning with nothing from the scores. If it stays near zero, no versioning is built; if not, the design comes back with its nine changes.

## A refused score is not resent; refusals are counted first (2026-11-13)

**Colin ruled on 2026-11-13:** do not build the resend, since it could put an older score over a newer one. A score is refused when the outbox holds 500 changes or storage is full. Count refusals in Sentry, once per page load per function and reason, with nothing from the write. The lasting fix is a server-checked version on each score.

## The signed-out and signed-in roles can no longer create objects in schema public (2026-11-13)

Colin said yes: `revoke create on schema public from anon, authenticated;`, applied 2026-11-13. Nothing used the grant, so nothing breaks.

## Test-only code is deleted; code that tests use to reach real features stays (2026-11-13)

Code only tests call is deleted with its tests, including `tagScoresByAssessment`, the averaging Colin ruled against on Nov 3. Each candidate is sorted first: code that lets a test reach a real feature stays.

## Grade math may be touched; Colin's and Karen's scores must not break (2026-11-13)

> i approve things that touch grade math, but don't break colin or karen's scores

A grade-math change no longer waits for Colin if no grade, level or percent Colin or Karen sees in a real class changes. Each such PR shows it: golden-grade tests pass untouched, with a proof where a number could move. If one would move, it goes to him. Releases, live SQL and deletion stay his.

## The same-teacher rule was applied (2026-11-13)

The database checks that every record a row names belongs to the same teacher. Colin: "Approved".

## Wave 0 rulings (2026-11-13)

Colin: "you make the best practice decisions for Wave 0". The orchestrator's rulings; Colin can reverse any.

1. **One mark saves one mark.** Reviewed, built in steps, released alone.
2. **A criterion's level with mixed keys.** Every screen shows calc.js's level; both apps grade in roster order.
3. **The review of `87ed0faa`.** It must do "the one made later".
4. **The phone gets an Undo button.** One tap grades a student on the phone, so a wrong tap must be one tap to take back.
5. **The two `.xlsx` files stay where they are,** with the scripts that build them; CLAUDE.md rule 10 stands.
6. **The student page.** Rulings S4 to S16:
   - **Opened.** A teacher sees Opened and the date, nothing finer. It counts when the student opens Your Feedback, not when a piece shows in a list.
   - **iPhone photos.** No HEIC decoder (its licence terms). The phone's own JPEG is used; a file the browser can't read gets "Take the photo here, or save it as a JPEG first."
   - **Keep Photos Until.** _Replaced by "Photos stay with the class"._
   - **Mark Up counts as started grading.** Marked-up work can't be unsent.
   - **"Only Mr. Brown sees this." is kept.** A reflection is never quoted in anything a family reads, and an observation made from one stays out of reports. In Their Words is not built.
   - **A regrade that is still a draft** shows in the teacher's views, marked Draft. Students and reports keep the returned grade until the regrade is returned.
   - **My Learning's math.** Nothing owed.
   - **Passkeys and MyEdBC Input** stay unbuilt and paused.
7. **Left for later:** class ownership and the per-table load.

## Marks may be moved; Colin and Karen must see no change (2026-11-12)

> change that to 'must not' delete colin or karen's marks as they see them. - they should not experience a change

- **Rule:** code that touches marks may be moved; Colin and Karen must see no change.
- **The permission is for moving code, not for changing how marks behave.** The method:
  1. A move-only PR with a byte-for-byte proof.
  2. The same real teacher actions on main and branch, matching after every step: the device's saved copy, the calls to the server, and what the gradebook and student page show.
  3. An independent reviewer repeats it.
  4. The full browser suite.
  5. Small releases.
  6. Anything not identical goes to Colin.
- **Still needs Colin:** changing how a mark is saved, queued, synced, returned or deleted.

## Student-facing levels are proficiencies (2026-11-12)

Colin: "students don't see numbers-as-proficiencies. they only see the proficiency, because teachers may override it."

- **Rule:** in a Proficiency class nothing a student or family reads shows a level as a number. One piece's mark carries its + or −; a summary level is the word alone, the teacher's, through calc.js. No "1.8", "1.8 / 4" or "out of 4" anywhere, and no bar length, position or order gives the figure away; a change reads Up, Down or Same. Score out of 4 is gone from what students read. A Both class shows "Proficient · B 82%"; Letter classes and teacher screens (gradebook, dashboard, grade sheet, Download All My Data) are unchanged. Points and Complete/Incomplete stay as they are ("7/10", "Complete").
- **Rulings, 2026-11-12 (later).** "go with your recommendations on all four":
  1. No override reason prints on anything a student or family reads; it is the teacher's note.
  2. Highest Now and Lowest Now print together, only when their words differ, in a Proficiency or Both class. A Letter class is unchanged.
  3. Reports issued before 2026-11-12 reprint as they went, figures and all.
  4. Their "changed since last issue" flag is accepted.
- **The Quick Report's columns (2026-11-12, later).**
  1. One **Result** column replaces Score and Out Of, holding whatever the piece was marked in: "Developing +", "8 / 10", Complete, Missing, Excused. Late stays in its own column.
  2. No mark leaves the cell blank, no dash, in every style.
  3. A Proficiency class's summary drops Weight: Category, Assessments, Proficiency. A Both class keeps Weight, Grade and Course Grade; a Letter class keeps Score, Out Of and %.
  4. Its last line is **Overall Proficiency**, not Course Grade.
- **Assignment Grades matches the Quick Report (2026-11-12, later).**
  1. No mark: a blank cell, no dash, in every style.
  2. Points read "7 / 10", with spaces, in every style.
  3. No proficiency word beside points in a Proficiency or Both class ("7 / 10", "7 / 10 · 70%"). A Letter class keeps it when its option is on.
  4. A Both class's summary heading stays "Grade".
  - Complete, Incomplete, Missing and Excused keep their wording and marks ("✓ Complete", "✗ Incomplete").

## Handoff review rulings (2026-11-12)

1. **Order of work.** The save guard fix, then loading, then the split.
2. **Staging is held**: no second Supabase project or branch, no District Review Package, until selling to schools comes up.
3. **The file split is not held.** Non-marks pieces first.
4. **"I approve whatever the council would approve."** Still Colin's: production SQL, releases, grade math, deletion, purchases, and split or factual calls.
5. **What the council settles at once.**
   - Keep `schema.sql`.
   - Keep the `curriculum_data.js` fallback.
   - Keep the `fv_backup` tables.
   - Drop no server function without a live check.
   - No Sentry tracing while reports leave Canada.
   - The save guard fix merges once a reviewer fails to break it.

## Grade calculation (2026-10-16)

- **D1 Category weights must total exactly 100** to save. Not relative weights.
- **D2 Per-assessment weight** (0.5×–3×, proficiency work only). _Superseded by the Factor._
- **D3 A proficiency level counts as level ÷ 4** toward a percentage (3 = 75%). _Superseded by Proficiency percents; now the default._
- **D4 Extra credit:** up to 2× a maximum; the course % can pass 100.
- **D5 No drop-lowest.** Low demand.
- **D6 Rounding:** whole or one decimal per class, whole for 10–12. The letter follows the % shown.
- **D7 Missing counts as 0.** No switch to turn it off.
- **D9 Missing means labelled Missing** (Colin, 2026-10-30). Work is missing only when its status is Missing. A blank past its due date is just blank: no "0", no "Past Due", not counted as missing anywhere.
- **D8 + and − on every proficiency score** (Colin): a competency, a rubric criterion and an assessment's Overall row, on desktop and phone. A 3+ counts as 3.33.

## A level reads as it is printed (Nov 11, 2026)

Colin: "Make it so." A level reads as its printed figure, one decimal with a half rounding up, so 2.47 prints 2.5 and reads Proficient, and 2.44 prints 2.4 and reads Developing. The word, code, colour and + or − follow it (a tie goes up: 2.5 is 3−), so number and word agree. Stored levels, percents and letters don't change.

## Assessment Factor (2026-10-25)

Supersedes D2. Every assessment has a Factor from 0.1 to 10, to one decimal, default 1×, written 2.3×. The course % multiplies points earned and possible by it (5/6 at 4 counts as 20/24); competencies, level averages and group grades count it that many times. A gradebook column still shows the piece's own points. The form shows the piece's share of its category as a bar, with no explaining text.

### The factored score (2026-11-18)

The score as entered stays the only score; the factored one (20 / 24) is display only and the course % is unchanged. The grader shows "= 20 / 24" beside the score box on points work whose Factor isn't 1×. Students see it only if the teacher turns on Show Students the Factored Score, per assessment, off by default.

## Rubric criteria score on their own (2026-10-29)

Colin: clicking one criterion set the next too. Each criterion keeps its own score and is evidence for every competency it feeds. The gradebook's competency cell for rubric work shows the one level when criteria agree and the lowest, striped, when they don't; it is scored on the rubric. In Assignments' Competencies view a level set on a competency goes to every criterion that feeds it.

## A competency's mark on mixed rubric criteria, on reports (2026-11-03)

Colin: report blocks and Generate "follow the gradebook's lowest-when-mixed mark (tagMarksByAssessment), not the average." Start of Term still counts each criterion alone, inside the report's own term. Competency proficiency is unchanged.

## Counts As by step (2026-10-29)

Colin: "3+ should be 86." Counts As has a box for every step, 1 to 4 with + and −; a step with no value sits a third of the way between its levels, and between steps the % is a straight line. Each step must count for more than the one below. BC Letter Bands: 4 = 100, 4− = 92, 3+ = 86, 3 = 80, 3− = 73, 2+ = 67, 2 = 63, 2− = 55, 1+ = 50, 1 = 45. It sets Counts As only. New grade 10–12 classes start on it; other classes keep level ÷ 4 until changed.

## Category calculation (2026-10-29)

A 5-criterion rubric outweighed a 2-criterion one in the same category. Each category's Calculation is Total Points (default; existing categories stay on it) or Average of Percentages, which averages each assessment's percent, counted its Factor times; points work too (Colin). Missing counts 0%; Excused and ungraded work are left out. Only categories use it; competencies, level averages and Class Averages are unaffected. A change after a term ended asks first.

## A rubric piece's % (2026-11-03)

Colin: a rubric piece "uses the same math as its category". Its % is its criteria's percents by weight, as its category counts it, wherever the piece's % prints. Its level is unchanged.

## Proficiency percents (2026-10-29)

Supersedes D3. Each proficiency has a Counts As percent per class, default level ÷ 4 (100 / 75 / 50 / 25), used wherever a level becomes a percent. A rubric criterion with its own points keeps them; competencies and level averages stay on 0–4. Match Columns fills Counts As from Points to Proficiency (Emerging at 50, "Near 50"). Each must exceed the one below; a value that reads back as another level is flagged, not blocked. A change after a term ended asks first: issued reports have no snapshot.

## Points work's level (2026-11-01)

Colin: the table decides. A points or Complete/Incomplete piece's level is where its % falls on the class's Points to Proficiency table. Its % is unchanged and still counts its points in the course %. A points 0 and Incomplete are Emerging.

## Where DIBELS is offered (2026-11-02)

Offered by the class's linked courses, not its name: Social Studies 8 and every English Language Arts course, grades 8 to 12, English First Peoples included. Every grade uses the Grade 8 goals (Colin), since DIBELS publishes none past Grade 8. Stored work is untouched. Copies skip classes that don't offer it, and say so.

## Each Course Counts Equally (2026-11-02)

A combined class let the course with more competencies outweigh the other. A Grading tab switch, default off, shown only with two or more courses: each course rolls up alone, then courses are averaged. Off is the old math exactly. Proficiency only; letters don't move. It asks first when grades move. Copy Grading Setup and Duplicate Class copy it.

## Folders Count as One (2026-11-02)

A Grading tab switch, default on: each folder averages first and counts as one competency. Off, the overall is the plain mean of competencies. Each folder has its own Counts as One switch, default on. On everywhere is the old math. Teacher views say "Each competency counts on its own." where a folder doesn't count as one; family reports don't. Changes ask first. Reports print As Graded by default (Colin: "those are what gets reported").

## The BC curriculum bank (2026-11-02)

Rebuilt from the Ministry's files.

1. **The Ministry's words, copied by script.** Every Big Idea, curricular competency and Content item for grades 8–12 (not second languages), word for word, with source URL, date and hash; a test proves every string matches.
2. **Folders, codes and names by rule.** Codes are frozen once published.
3. **I Can statements written ahead of time, approved by Colin.** **The app makes no AI calls.**
4. **New classes import from the bank; old classes change only by Re-link.** Each imported competency keeps its bank id. Re-link changes nothing until the teacher applies it.
5. **The card shows where a competency comes from:** "BC Curriculum · Drafting 10 · Applied Design › Prototyping".
6. **Keeping it current.** Re-fetch the Ministry files each June and review what changed; the hashes flag statements to rewrite. Permission to reproduce the text was requested; FullVision ships without waiting.
7. **Comment phrases, next steps and proficiency descriptors are data.** Each I Can cluster has a phrase finishing "{he} can …" and a next step per level; every competency has four teacher-voice descriptors echoing the Ministry scale. Generate names a bank competency by its cluster's phrase.
8. **No shared sentence names a competency by its label** (Colin). Frames that printed a bare label or a first-person I Can are retired; a teacher's own sentences may still use the label.
9. **The strength says where the student is now** (Colin): the cluster's phrase with the Ministry scale's qualifier for the level ("is beginning to", "with growing consistency", "consistently", "with depth and complexity").
10. **The best piece names the skill it shows; one sentence per skill** (Colin). With no Note for the Report, it names a skill the piece scored Proficient or above on, never one the comment names elsewhere. A note is used as written.
11. **Progress in levels** (Colin): a competency that climbed a level or more can be said ("Maya rose from Developing to Proficient in her ability to …"), only where level words show, never for the next step's skill.
12. **The Core Competencies' descriptions are in the bank,** copied word for word from the Ministry's pages, for the assessment form's hover. The profiles are not copied.

## Staying signed in (2026-11-02)

Colin: teachers aren't on shared computers. No idle sign-out: a teacher stays signed in on their own device until they sign out. Sign Out ends this device's session only; it still clears the device's class data, and stops first when changes haven't reached the server.

## A category on every assessment (2026-11-01)

Colin chose option A.

1. **In a class with at least one category, scored work can't be saved without one.** The form opens on "Choose a Category" and Save stops there; copying to a class with no same-named category asks too. Nothing is chosen for the teacher.
2. **DIBELS work needs no category:** it counts toward no grade.
3. **A class with no categories is unchanged.** Its only choice is No Category.
4. **Work saved before the rule is marked "Needs a Category"** on its card, gradebook header and grader. How it counts is unchanged. Class Settings' Move To for it moves nothing until the teacher picks a category.
5. The phone can't create assignments.

## New class defaults (2026-10-25)

Grades 8–9: Proficiency, Rubric Levels Emerging First, Mean. Grades 10–12: Letter, Extending First, Mean. Mean is the default method for every new class; a class with none set reads as Mean.

## Product shape (2026-10-17)

- **Teacher-only.** No student or parent logins. Printed reports are the family surface. A class can turn on My Learning.
- **Flat learning map:** one section per competency, grouped by subject and competency group. Not a duplication to clean up.
- **Demo Mode is the only sample data.** No Welcome Class.
- **Manual archive; delete only after archive; soft delete with a 30-day purge.**
- **Under 50% is IE (Insufficient Evidence) until the course ends, then F** (Colin, BC policy), for every letter; proficiency words are never replaced. The course has ended once today reaches the last term's end, or while that term is in view. A class with no terms shows IE. Letter cutoffs are the fixed BC scale.
- **Overrides are per competency with a required reason.** No course-level final-grade override.
- **No LMS features:** no assignment submission, content pages, discussions or quizzes. _Submission superseded by "Student page build answers" 1._
- **Students are removed by withdrawal, not deletion.** A withdrawn student leaves the roster, gradebook, dashboard, phone and reports; their records stay on the server, and Class Settings lists them under Withdrawn with Re-enrol. Permanent delete is a second step from Withdrawn, with no Undo.
- **Sync failures show only on the sync dot.** No banners, toasts or count of unsynced changes.
- **Plain language in the UI:** no jargon without a legend.

## The teacher's student page tabs (2026-11-11)

Colin chose Folder Tabs.

1. **Six equal folder tabs on the panel they open.** Each shows its name and one figure (0 Missing, 19 of 27 Proficient, 38 Pieces…). No grey second line; the grade stays in the header's pill.
2. **A badge replaces the figure only when something needs the teacher:** orange for missing work, blue for work to grade or a question to answer.
3. **No grey line under a panel's heading** ("this type of grey text is annoying"). "Missing work counts as 0 until it is handed in" shows in the Missing tile only when something is missing.

## Student voice (2026-10-17)

1. **Two forms:** a core competency reflection (three prompts and the nine-dimension rating) and an optional curricular self-assessment from the course's I Can statements, each under ten minutes.
2. **Codes:** single-use, hashed, per questionnaire, plus a birthday, student number or password check. _Superseded by Student cards._
3. **Previous answers** show for the repeated questions only.
4. **Repeated questions:** "What am I good at as a learner?" · "What is hard for me right now?" · "What do I want to get better at, and how?" (September, January, June).
5. **English first;** translations as data.
6. **Interview answers are observations,** on the one timeline.
7. **The teacher's term questionnaire stays as is** until phase 5.
8. **Backend:** no anon-callable functions; one Edge Function in `ca-central-1` calls service-role-only functions, with short-lived tokens, rate limiting and append-only responses.
9. **UI:** the student page reuses the phone app's styles; reuse is one-way.

## Student cards (2026-11-07)

Colin: "one card per term."

1. **One card per student per term.** One code opens assignments, sending work, feedback, questionnaires and reports until a date the teacher sets. _The default is now the course; see "Grades, photos and sign-in on the student page" 9._
2. **The identity check stays as it is today:** birthday or student number, or the card's password. _Locks changed; see "Student page build rulings" 1._
3. **Teachers print cards**, eight to a page, and can Unlock or Reissue. Reissuing stops the old code at once and keeps what the student sent.
4. **Single-use slips stay only for one-offs,** such as a phone report for a student with no card.

## My Learning on the student page (2026-11-07)

1. **The student page can show My Learning** (Colin): the student's own skill levels, grade and how it changes. A per-class switch, Show My Learning, off by default.
2. **This reverses two earlier lines for a class that turns it on:** "no grades" and "not a portal".
3. **Only returned work counts.** A student never sees a level before the teacher returns that piece.
4. **Grades as shown**, from calc.js, as proficiencies.
5. **Next steps come from the comment bank; I Can statements from the curriculum bank.** Nothing is written for the student page alone.
6. **No class averages and no comparisons** with other students.
7. **Preview as Student shows exactly what one student sees,** for the teacher to check.

## Grades, photos and sign-in on the student page (2026-11-08)

Colin's calls. Every grade is Draft or Returned, from calc.js.

1. **Return Grades defaults to When I Return Them**, per class. A grade is a draft only the teacher sees until returned; the other choice is As Soon As I Save. A changed returned grade waits the same way, then shows as Updated.
2. **Scores entered before Draft and Returned ship become Returned.** Reports and the gradebook work as before.
3. **Printing progress reports with drafts asks first:** Return Them, Then Print; Print Without Them; Cancel. Drafts never print silently.
4. **Mark Up shows to students when the work is returned.** It is drawn over the photo, never burned in, so the teacher can erase before returning.
5. **Keep Photos Until defaults to End of Year.** _Replaced by "Photos stay with the class"._
6. **No second copy of submitted photos.** Backups don't hold stored files, so a deleted photo can't come back; every delete says so plainly.
7. **Supabase's spend cap goes off before photo submissions launch,** with usage alerts at about 70% of each quota.
8. **Photos and PDFs only.** A Word or PowerPoint file gets "Save it as a PDF first". Photos shrink in the browser before upload; the server refuses a photo over 2 MB. _PDF part superseded by "Student page build answers" 2._
9. **A student card lasts the course by default** (the class's last reporting date), with End of Term offered. Supersedes Student cards 1's term default.
10. **A graded revision's new grade replaces the old one** when returned; the first version and grade stay as history. Grade math; needs Colin's review.
11. **"Followed it" is the student's word.** Sending work, the student says whether they followed their plan (Yes, Partly, Not This Time), shown as theirs ("Jordan says…"); no teacher confirmation.
12. **The student page's tab is Questionnaires,** the teachers' word, not Questions.
13. **Cards, built account-ready.** A student with several teachers adds each card; the session belongs to the student, so one account can come later without rework.

## Student page build answers (2026-11-09)

1. **Students can send their work:** photos and PDFs, for an assessment the teacher sets to take student work. FullVision still has no content pages or discussions and still sits beside the district LMS. Supersedes Product shape's "no assignment submission".
2. **A PDF becomes pages:** the browser turns each page (PDF up to 20 MB) into a JPEG and uploads the pages; the PDF is not kept. An iPhone photo (HEIC) chosen on a Chromebook becomes a JPEG in the browser. Supersedes Grades, photos and sign-in 8's PDF part.
3. **A changed grade waits with the old one showing** under When I Return Them: the student and reports keep the returned grade, and the teacher sees "Jordan still sees the grade you returned Nov 3."
4. **Missing, Excused and Late are never drafts.** They show and count as soon as they are set. _See evening rulings 13._
5. **Existing classes start on As Soon As I Save** until the teacher first opens Class Settings › Student Page; new classes start on When I Return Them. Grades from the grade-scans skill follow the class's setting.
6. **Which grades each screen uses.** Anything a student or family reads (Progress Reports, the Term Questionnaire's facts and Generate, MyEdBC Input, the student page, Preview as Student): returned only. Teacher views: all work, drafts marked. A grade hidden during a revision is a draft.
7. **Cards.** A device stays signed in until midnight or Done; a card can send 20 times an hour. _The first sentence (the teacher can see a card's code again) is superseded by "Card codes the database cannot read"._
8. **Keep Photos Until is per class only.** Backups and Download All My Data leave photos out and say so.
9. **Migrations are tested locally only,** on the throwaway Postgres harness, with no Supabase branch. The first real check is Colin's own test class after a batch is applied.
10. **The MyEd extension is not in this build.** MyEdBC Input and the Export Sheet are.
11. **The old score RPCs keep no idempotency key** (`upsert_score`, `upsert_tag_score`, `upsert_rubric_score`, `save_score_comment`, `set_score_status`, `clear_score`, `set_rubric_check`): each overwrites one cell, so a retry is safe. Every new write RPC takes `p_idempotency_key`.

## Student page build rulings (2026-11-09, evening)

**Cards and sign-in**

1. **Five wrong tries in a row lock a card; a right answer resets the count.** A card also locks after 15 wrong tries in any 7 days, whatever right answers come between. Class Settings gets Unlock All. Slips keep their own locks.
2. **A card scanned from the start screen starts fresh.** It signs the last student out. Only Add Another Card joins a session, so two students never share one.
3. **Cards have a per-address guessing limit only: 300 wrong codes in 15 minutes.** The everyone-is-busy stop is not used for cards, since one person could shut sign-in for every class. Slips keep it, and their per-address limit also becomes 300.
4. **A card that won't open says why:** locked, past its date, the class's Student Page is off, or needs reprinting.
5. **A new slip avoids every live card code,** as a new card avoids every live slip code.
6. **With no reporting dates, a card lasts until June 30** of the school year it was made in, fixed at printing. Cards Work Until still overrides.
7. **The card screens' wording is approved as built** (PR 965): the code, password and lock messages, Give This Card Back, "Your results didn't load. Check your internet and try again.", and the Assignments list labels.

**Draft and Returned**

8. **Leaving When I Return Them returns the waiting drafts,** after asking ("12 grades are waiting as drafts. Changing this returns them to students now."). This covers switching to As Soon As I Save and turning the Student Page off.
9. **Under As Soon As I Save, a changed grade is marked Updated only if the student had opened the earlier one.** Under When I Return Them a re-returned grade is always marked.
10. **A cleared grade, once returned, shows no result.** The student is not told a grade was removed.
11. **A Note for the Report prints only once that piece's grade has been returned.** A note alone never makes a draft. _Sharpened by night ruling 2._
12. **Duplicate Class copies the original's Return Grades choice;** its Student Page starts off.
13. **Missing wins at once:** once a piece is marked Missing, a grade returned earlier stops counting and showing everywhere, with no Return; the student sees Missing with no result. Grade math, with Colin's review.
14. **Section overrides count at once,** on every screen, with no Draft state, even with no scored work under them. It counts in the folder and overall proficiency; the course %, letter and category grades do not move.
15. **DIBELS numbers show at once.** A benchmark is a reading record, not a returned grade.
16. **An assessment with no assigned date shows on the student's list as soon as it exists.**

**Photos**

17. **Nothing is handed in until every page is up.** One Page Didn't Send offers Try Again or Remove the Page; the teacher never opens a submission with a page missing.
18. **A PDF can have 20 pages at most.** A longer one is refused with a plain line. _Widened by "Add Work for the Class (2026-11-17)" 7._

**The server checks wait for the client.** Two new server refusals (a rubric level for a criterion not on the work's rubric, and Missing on scored work) wait until the client stops sending those writes, since a refused write becomes a dead letter.

## Student page build rulings (2026-11-10)

From this day Colin decides each question from an expert-backed recommendation.

1. **Missing wins everywhere,** the gradebook included: a piece marked Missing counts no level on any screen. Undo must not put a level back under a Missing mark.
2. **Only what a piece measures now counts.** A level on a removed competency or criterion is kept but counts nowhere; putting it back restores it. Removal warns first ("3 students have a level for Plan on this piece. Removing it stops those levels counting."), and grade-scans refuses the same.
3. **When two pieces share a date, the one made later counts later.** Most Recent and Decaying Average need an order. Pieces made at the same instant fall to a fixed order by id.
4. **Undated work is dated once, then left alone:** a level on undated work keeps the date it was first entered, so a draft cannot move a returned grade's place.
5. **The phone gets an Undo** after a clear, as the desktop's does.
6. **The rubric handout prints returned grades only, and asks** when the piece is a draft: Return It, Then Print; Print Without It; Cancel.
7. **The first migration batch (PR 966) is applied as verified,** its ownership helpers rewritten in PL/pgSQL for speed and its known limits closed in a small migration behind it.
8. **Three stronger measures are built now, each its own migration:** `pg_temp` last in every security-definer search path; score rows carry their class, so a score filed under another class's student is refused; the sync row is taken once at commit. None is applied without Colin.
9. _Superseded by "Card codes the database cannot read"._
10. **When a student opens a returned piece is recorded for the student's own page only,** to mark Updated. Teachers don't see it. It is kept as long as the grade and is on the privacy page.

## Student page build rulings (2026-11-10, later)

1. **A Return that reaches past the student on screen asks first,** naming who ("Return 3 Grades Now?"), since a return cannot be undone. Returning the one student on screen is one tap unless a partner's draft goes with it. The gradebook's Scores column menu stays one click.
2. **Counts are students, and they match who is returned.** On pair and group work, counts are students, not groups, and always equal the grades that will be returned.
3. **On the phone, Return and Next goes to the next student in the strip,** graded or not. The To Return tab returns what is left in bulk.
4. **The page signs itself out after 15 minutes with no activity,** on top of midnight and Done.
5. **"Opened" means the row was on screen:** 60% in view, in a visible tab, for 0.6 seconds.
6. **Any card that is recognised signs the last student out,** even one that won't open. A code that is no card signs nobody out.
7. **A piece switched to DIBELS and back keeps its returned grades.** While it is DIBELS they are dormant: nothing counts or shows them.

## Card codes the database cannot read (2026-11-10)

Supersedes "Student page build answers (2026-11-09)" 7's first sentence and "Student page build rulings (2026-11-10)" 9. The key, `STUDENT_CARD_KEY`, lives only in the edge functions.

1. **The database stores no card code or card password it can read back** (Colin: "yes, i would like the stronger fix to be built now rather than deferred"). The database keeps keyed tags, so a copy of it gives nobody a working card. No timed rotation: a code is replaced when the teacher asks and ends with the class's last reporting date.
2. **Slips get the same fix next, as their own change.** Done; old readable slip data removed 2026-11-24. A slip's password is checked only by its tag.
3. **A card code is eight characters** (`K7M4-QX2P`); a slip stays six, so length tells them apart.
4. **Colin keeps a copy of the key in his password manager.** No assistant sees it. The copy is only for putting a lost key back.
5. **A replaced card says so:** "This card has been replaced. Ask your teacher for your new card."
6. **A card number tells a student's cards apart** (Card 1, Card 2), printed small and shown in the list; never any characters of the code.
7. **A card password is the card's own:** four digits for a student with no birthday or student number, kept only as a tag.
8. **Print All, with the same codes, cannot exist.** It is New Codes for This Class, which stops every card and makes new ones.
9. **No code is shown on a teacher's screen.** Print Again works from the page's memory until the teacher leaves the screen, or ten minutes at most; the code is never saved.
10. **Colin's test class loses its 30 cards.** Their codes are erased, not converted.
11. **"A new slip avoids every live card code" now holds by length.**
12. **The privacy page changes** to say only a keyed fingerprint is kept, and that nobody can look a code up after printing.
13. **The key, then both functions, then the migration, then the release,** each on Colin's OK.

The costs Colin accepted:

14. One more migration, reviewed under project rule 2.
15. A reprint makes a new code and stops the old card.
16. A code cannot be looked up after it is made.
17. His test class's 30 cards are replaced.
18. Losing the key without the copy stops every card until new codes are made.
19. Backups from before the migration still hold the 30 old codes.

## Student page build rulings (2026-11-10, night)

1. **A pull request that is green and through its review merges without asking him again.** Still to him first: wording he has not seen, applying a migration, and every release.
2. **A Note for the Report waits with its grade:** a regrade's note reaches reports only when the regrade is returned. Replaces evening ruling 11.
3. **"Keep all grades."** The teacher's student page, Overview included, reads drafts too; the student's own page stays returned only.
4. **The redesign is paused after its first slice.** R2 to R7 are off until Colin says otherwise.
5. **Approved as built**, each by Colin on Nov 10: the wording in PRs 988 to 1016.
6. The card key, functions and migration were applied in the order "Card codes the database cannot read" 13 sets. What was applied and deployed that night included setting `STUDENT_SUBMIT_IP_KEY`.

## Student page build rulings (2026-11-10, late night)

1. **One private bucket, JPEG pages only, 2 MB a page.**
2. **"Started grading" means the piece has a draft or returned grade, or an Overall Comment, for that student.** Then no Unsend or Replace. Late or Missing alone does not lock it.
3. **A student may send work for a piece that already has a grade.** It locks at once.
4. **After the Due Date starts at Keep Accepting;** late work is marked Late. A piece closed to sending refuses Unsend and Replace.
5. **Deleting an assessment, permanently deleting a student, and the 30-day class purge delete that work's photos too. A deleted photo cannot come back.**
6. **A teacher can delete one student's submission and its photos.** The confirm's wording goes to Colin.
7. **A submission holds 30 pages at most. Copy Assessment, Duplicate Class and Restore do not copy the Student Work setting:** a copy starts at Nothing.
8. **Nobody, the teacher included, can open a photo a student unsent or never finished sending.** Only the cleanup job touches it.
9. **A student's Unsend or Replace removes only the student's own pages.** Pages the teacher added stay.
10. **A send can be finished for two hours from its first start, never longer.** Finished after the due date, it is Late; after two hours it is dropped.
11. **"Yes, I approve the migration." Then, asked which: "Both."**
    - (a) **The page-fields migration (S4-M1, PR 1032)** (reviewed): the student page also gets the description, category, unit, Core Competencies, I Can text and the teacher's name. No grade changes.
    - (b) **Batch B (PR 1024)**, unless review changes what it does or deletes.
12. **"good, make sure everything merges on green."** A migration pull request waits for its apply; unseen wording is listed for Colin before any release.
13. **"I'm heading to bed. keep an eye on usage, but continue on and finish all of the slices if possible."**
14. **"I approve a standing OK to migrate changes, except anything that touches current student data for Karen or Colin."** Read as: reviewed, rehearsed, and changing no existing student row or function that writes one. Edge function deploys and releases are not covered.
15. **"Let's pause the myed integration work but not anything else."** MyEdBC Input, the Export Sheet and the MyEd tables stop until Colin says otherwise.
16. **"Let's definitely relax the one pr per change rule."** For the student page build only: one slice's screens may share a pull request; migrations, grade math and tidy-ups stay separate.
17. **A fresh orchestrator session takes over from the long one.**
18. **On small choices, the recommendation stands** if easy to reverse; deletes, privacy and grades are asked first.
19. **One sitting a day for what only Colin can release:** edge function deploys, migrations that touch student data, and releases, together in the morning.
20. **"Approve them and I'll modify them later":** the privacy page and photo warnings, as drafted. The two current teachers are emailed before the release that carries the privacy page.
21. **PR 1025 (assignment cards and All Assignments), approved as built:** a "Missing" pill, "Back to cards", "Nothing matches.", and no teacher's name on the comment for now.

### Waiting for Colin (as of Nov 11 morning)

A snapshot of questions open that morning, not kept up to date; later sections record the answers.

## Phone-report birthday tries (2026-11-03)

1. **Phone reports keep the session and 15-minute limits, with no lifetime lock** (Colin: "keep as is"). Students reopen a phone report as often as they like.
2. `privacy.html` says so.

## Reports on phones are read-only (2026-11-07)

Colin: "it's a report."

1. **No reply.** The student opens it with their birthday and reads it; nothing sends. Sent to Phones shows who opened it.
2. A reflection on the report may come back later as its own thing.
3. The reply questionnaire is dropped.

## Year-to-date grading (2026-11-03)

1. **A report's grade is the year to date as of the report's end date.** See Reporting periods 2.
2. **The term picker comes off the gradebook, dashboard and student page.** See Reporting periods 3.
3. **Missing Work lists anything still Missing up to the report's end date, whatever term it was assigned in.** One rule everywhere: labelled Missing, dated on or before the report's end or undated. "None this term" is "None".
4. **Growth compares year-to-date grades** at each report's end, headed "Report 1" and "Report 2"; the dashboard arrow reads "Since Report 1".
5. **Progress in One Area compares with the last report** when there is one, else Start of Term. Every block that offered Start of Term does the same; a competency with no level at the last report falls back to Start of Term.
6. **Generate's next step needs 2 scored pieces on a competency, counted year to date.** Strongest still needs 3, also year to date.
7. **Generate's growth follows Growth Since Last Report.** A rise is half a step or more; a fall is any drop. On the first report it keeps the term's own trend.
8. **A score whose assessment was deleted counts the same everywhere:** a report drops a score only when its assessment exists and is dated after the report's end.
9. **Kept as they were:** attendance, comments and approval per report, Core Competency self-assessments per term, letterhead term dates.

## Reporting periods (2026-10-17)

1. **A class has up to six reporting terms**, each a label, start and end date, numbered by start date; Term N is Report N.
2. **A report's grade is the year to date as of its term's end date** (2026-11-03), not only the work dated inside the term (Colin). Undated work counts; work dated after the end doesn't. What describes this term only (Start of Term, This Term at a Glance, the This Term lists) still reads the term's own dates.
3. **The gradebook, dashboard and student page always show the year so far** (2026-11-03). No term picker; only the Reports page puts a report's term in view.
4. **A competency override applies from its date on;** an undated one applies to every report. With no evidence by a report's end the level is "no evidence", override or not.
5. **No overlap, no gaps required.** Terms may leave gaps; they may not overlap.
6. **Duplicate Class does not copy terms.** Dates belong to one school year.
7. **Mobile grades stay all-time** (the year so far). The date filter offers each term by name as a list filter only.
8. **Surrey secondary schools' reporting periods are built in.** Each school's four terms come from its published calendar; Feb 1 where a semester turnaround isn't published. **Grandview Heights Secondary is the default.** Refresh each August.
9. **A class runs Full year, Semester 1 or Semester 2** (2026-10-19) and **keeps the school's numbers:** Semester 2 keeps Terms 3 and 4. Narrowing a class hides terms but deletes nothing.

## Your own reporting dates (2026-11-17)

Colin: "There should be a 'create new' option that's obvious and easy to set up."

1. **Create New sits beside the school menu**, which is now **Dates From**, so a teacher outside Surrey never has to pick a school. A class on its own dates shows Your Own Dates.
2. **Create New starts from a copy of the class's dates** (4 Terms when it has none); **Start With** offers This Class's Dates, 4 Terms, 3 Terms, 2 Semesters and Blank.
3. **No saved-sets table and no migration.** Dates From lists other classes' own dates under Your Classes. **Also Use In** copies dates to other classes, superseding Reporting periods 6 for that case only.
4. **The row with a problem says so,** and Save stays off: no name or date, an end before the start, or an overlap ("Term 2 and Term 3 overlap: Term 3 starts Feb 1."). Gaps are allowed.
5. **A year strip under the rows** draws each term from September to June, an overlap in red.
6. **Saved reports follow their report number, not their dates.** Removing a term with saved reports says how many and that they come back with that term. Nothing is deleted.

## One assessment in several classes (2026-10-18)

1. **Each section stays its own class.** No sections inside a class and no linked-section syncing.
2. **"Also add to" on the assessment form** copies it into other classes on save, the same course's classes first.
3. **"Set dates per class"** gives each class its own assigned and due date.
4. **Matched by name in the other class:** category, competencies, rubric, module. A missing category is the teacher's choice, a missing rubric is copied, missing competencies are listed. Nothing is dropped unseen. Pairs and groups are not copied.
5. **"Add from another class"** copies chosen assessments from another class later.
6. **Copies are linked, not synced.** Editing one offers "Update the other classes too?" and changes only fields the other copy still shares. Scores are never copied or moved.
7. **A duplicate inside the same class is not a linked copy.**
8. **The form's Classes row** shows classes as chips under the title: this class fixed, the course's other sections as toggles. A new assessment starts with the classes ticked last time in that class; an edit starts with none.
9. **Linked copies are visible where the teacher works:** an "Also in …" chip, a section toggle, the delete confirm saying a copy stays, and the update dialog listing each change.

## Standard rubrics' words, Share on reminders, no descriptor bar (2026-11-18)

**Show Level Words** in a Standard rubric's ⋯ menu shows each row's wording under the level bar; the device remembers it. **The descriptor bar is gone.** **Share** on a reminder's ⋯ menu sends its words and link to the device's share sheet, or copies them; nothing is sent from FullVision.

## Assignments: Grade and Bulk Edit (2026-11-18)

Colin: "List is confusing- this should be Grade and Bulk Edit." The Cards | List switch reads Grade | Bulk Edit. Only the words change.

## Add From Another Class, the dialog (2026-11-17)

The council's calls; Colin can reverse any.

1. **The name is Add From Another Class.** The line under it says: "Each copy brings its dates, settings, rubric and competencies. Student scores are never copied."
2. **The class to copy from is a row of chips, not a drop-down,** the course's other sections first. It opens on the class last copied from.
3. **Rows are columns: Title, Category, Scoring, Date Assigned,** newest first. The whole row ticks.
4. **Search, and a Category and a Module picker.** A picker shows only with two or more choices; pickers narrow, never group.
5. **Select All ticks what is shown,** so Module, Select All, Add brings a whole unit. Ticks survive a search change.
6. **The button counts: "Add 3".** It is greyed with nothing ticked.
7. **A piece this class already has cannot be ticked** and says Already Here. DIBELS outside an ELA or Social Studies 8 class says why.
8. **New: a piece whose title this class already has, unlinked, says Same Title Here;** it can be ticked, but Select All skips it and says so.
9. **A Draft shows its Draft chip,** and the dialog says "A Draft stays a Draft until you assign it here".
10. **Keys:** the dialog opens on the class chip, not Search, so no iPad keyboard covers the list. Arrows move, Space ticks, Escape closes.
11. **Not changed:** what is copied, links and dates. A past-dated non-Draft copy is listed to students as soon as it is added.

## Copying a class's grading setup (2026-10-18)

1. **One dialog, two directions:** copy this class's setup to other classes, or import from one.
2. **What copies:** grading system, categories and weights, method, Points and Proficiency, rounding, Rubric Levels, late policy, each its own switch. Not terms.
3. **Categories match by name.** A matched category keeps its work; a target category the source lacks is removed, and the teacher chooses where its work goes (Colin: "Make me choose").
4. **A source with no categories never clears the target's.**
5. **A review step lists every change per class** before anything is saved.
6. **Copies are not linked** and scores are never touched. Grades follow the new setup.
7. **Signed in, removed categories with work stay at 0% until the work has moved,** then a second save deletes them.
8. **Duplicate Class copies categories and weights too,** not terms, rubrics or assessments. _Starters: see "Sentence starters belong to the teacher"._

## Editing a rubric that already has scores (2026-10-18)

1. **Nothing is locked.** A teacher can always fix a rubric.
2. **Removing a criterion that has scores asks first**, naming it and how many students have a score; "Remove and drop scores" is the only way through.
3. **Changing a scored criterion's top value shows a note:** past scores keep their level, and overall grades on work using the rubric will change.
4. **The rubric list closes when the editor opens from it.**

## Graded rubric handouts (2026-10-18)

1. **Descriptors stay off the scoring grid;** they belong on the handout. Hover still shows them.
2. **The handout is the feedback:** descriptors, the chosen level marked, a comment per criterion, the assessment comments and the overall level as a proficiency. Black and white.
3. **Three layouts:** full, half and quarter sheet. Text shrinks to fit; a sheet that still won't fit says so before printing.
4. **One comment per criterion.** It needs a level on the server; one typed first waits for it.
5. **Unscored students print a blank rubric.** Not Submitted and Excused print as such.
6. **Every proficiency assessment prints one,** from the teacher's wording, the bank's, or the BC scale's. Never empty boxes. Points and Complete/Incomplete work print none.
7. **The assignment's Description can print with its rubric** (2026-11-27), above the rubric, off by default.

## One rubric in several classes (2026-10-18)

1. **Rubrics stay per class.** Duplicate Class does not copy them.
2. **Copy on demand,** from the Rubric Bank or the assessment form, criteria and descriptors included.
3. **Competencies are matched by name.** Unmatched ones are listed before copying.
4. **A same-named rubric in the target is never replaced;** the copy is "Name (2)".
5. **Copies are independent:** scores never move.

## Linked rubric copies (2026-10-18)

1. **Copies share `rubric.copy_group`.** Each class keeps its own criteria and scores.
2. **Saving a rubric that has copies offers "Update the other classes too?"**, listing each class's changes. A field the other class changed on its own stays.
3. **A scored criterion is never removed from a copy by that offer** unless its box, unticked by default, is ticked.
4. **The Rubric Bank shows "Also in …" on a linked rubric.** The delete confirm says the copy stays.

## A criterion from a competency (2026-10-18)

1. **"+ From competency" in the rubric editor** makes linked criteria with drafted descriptors. A competency already on the rubric can't be picked.
2. **The draft is deterministic and needs no backend:** Proficient is the I Can statements (at most three); the other levels put the first into the BC scale's words, in the student's voice.
3. **"Draft from …" beside Level descriptors** drafts a one-competency criterion; typed descriptors are replaced only after the teacher confirms.
4. **The criterion comment is a labelled button under the criterion's name** (2026-11-06), always visible. The checklist button shows the ticked count alone.
5. **A teacher's own wording carries to the next draft** in any class, per teacher and competency; the last save wins.
6. **No AI rewrite of descriptors.**

## Observations (2026-10-18)

1. **Tags are stored as `observation.dims text[]`.**
2. **The feed's default is a card list.**
3. **Capture is roster-first, with one chip strip on every surface,** with `@name`, `#tag`, `!type`, `/starter`. _Starters: see "Sentence starters belong to the teacher"._
4. **The dashboard has one Observations card.** _Removed: see "Observations off the Dashboard"._
5. **An observation can link to a learning-map competency** (`observation_tag`) **with an optional level** that never counts. _Level removed 2026-12-06 (decisions/2026-12-06-no-level-on-observations.md)._
6. **The student page gets one Evidence panel** (All, By Competency, Assessments, Concerns), replacing Assignment Feedback and Notes & Observations.
7. **Text pills replace emoji. Enter sends. Delete shows an Undo toast. Cards show "Quoted in Report N". A concern observation offers to flag the student.**
8. **No dictation and no photo attachments this round.**
9. **Not decided:** one server row per multi-student capture. Until then each student gets a row.
10. **Observation cards use FullVision's own vocabulary** (2026-10-19): the type is a solid word block, the card shows the time, the day header the date. **The sticky-note view is gone.**
11. **The edit window is the same white card.** **Nothing is written until Save;** Esc and Cancel leave the note as it was.
12. **The capture strip** resets after Add, students and link included (Colin: "after writing a comment, it should reset"). **The phone has one form:** a student's sheet of one-tap starters, then Write Your Own.
13. **A fourth type, Note,** yellow, everywhere the other three are. **Note is neutral:** never a strength.

## Class dashboard (2026-10-26)

1. **A top bar of three cells:** Class Average (with the change since the last report), Missing and Late, and Upcoming Birthdays (three, with days away).
2. **Needs Attention replaces Who Needs Help and the Missing and Late list:** one row per student, worst first, with reasons in words and filters by reason.
3. **Curricular Competencies is a thin bar per competency**, with the average and "N Below".
4. **Core Competencies is a list** with each one's count of tagged assessments.
5. **Layout:** top bar, Needs Attention, Observations, Students.
6. **Student cards are smaller:** name, grade, missing work, flag, a thin strip per competency and the observation line.

## Sentence starters belong to the teacher (2026-10-22)

Replaces Observations 3's per-class bank.

1. **One list per teacher, used in every class:** My Sentence Starters, under Observations. Duplicate Class no longer copies starters.
2. **Existing banks merge,** one row per wording. **Custom tags are dropped from starters;** dispositions and Core Competencies stay.
3. **Times Used** orders the menus, most used first; My Sentence Starters keeps the teacher's order.
4. **Save as Starter** keeps what is in the box as a new starter; the observation still waits for Add.

## Count only the most recent scores (2026-10-22)

1. **A class can count only each competency's last N scored entries:** All Scores (default), 3 or 5. Off for Most Recent Score.
2. **The last N by date, before the category split.** Unscored work never counts.
3. **It is grade math:** a change shows how many students it moves. The course % doesn't use it.

## Class Averages and statuses (2026-10-22)

1. **One rule, in `calc.js`:** `classColumnAverage`. The gradebook, printed sheet and CSV export all use it.
2. **A status counts as it does in the student's own grade for that work.** Points: Excused out, NS 0. Proficiency: both no evidence.
3. **A criterion column averages every competency it feeds,** each student counting once.
4. **The NS mark says how it counts** by grading style (Colin: "Say both").
5. **The CSV export prints what the Scores view shows,** with a Class Average row.
6. **Level averages follow the class's grading style.** Amended by 7.
7. **Missing follows the class's grading style** (Colin: "work labelled as Missing by the teacher count as zero in grade/percent courses, and in proficiency courses as "no evidence" which is the equivalent"). Letter: 0 in the % and every level average. Proficiency: no evidence. Both: "0 in the %, no evidence in levels". Competency proficiency and folders leave Missing out everywhere.

## Buttons and breadcrumbs (2026-10-19)

1. **One primary action per screen; navigation and settings are secondary.** Solid blue marks the main action only; links to other screens use an outline button or icon. The Term Questionnaire's review screen has two (Generate Comment, Approve and Next).
2. **Screens under the dashboard keep "Dashboard" lit in the top nav** and show a breadcrumb ("Dashboard › Mei Wong"); no separate back button.
3. **No page titles on the five top-level pages.**

## Text size and casing (2026-10-19)

1. **12 px minimum on screen, 14 px body text.** Printed sheets keep their own sizes.
2. **Title Case for labels, headings, buttons, tabs and menu options.** Hints and messages stay sentences. Supersedes Product shape's "sentence case".
3. **No uppercase or monospace labels.** Monospace only for numbers that line up and codes.

## Report forms (2026-10-20)

1. **A class has one report form,** the same layout for every student. No per-student layout exceptions.
2. **Blocks are fixed or flowing.** _Replaced in part by 13._
3. **A flowing block has reserved room and a rule.** Nothing is shrunk, clipped or hidden. _Replaced in part by 13._
4. **A form is a sheet:** Letter by default, Legal as an option. _Replaced in part by 13._
5. **The Parent / Guardian Response and the student reflection keep their wording.** Colin wrote them.
6. **Levels print as dots and a word,** in black. Colour is never the only sign of a level.
7. **The letterhead names the school, class and block, the report by its school name ("Nov Report Card"), the term dates, the teacher and the student number.**
8. **Page Studio is the Progress Reports screen.** _Replaced by 13._
9. **Printing saves a copy;** a reprint uses it. No "Issue" step or word.
10. **Sending a report emails a link, not the report,** opt-in, after the district's position is checked. The family opens it with the birth date for 30 days; the email carries no grades.
11. **Plain labels:** "1 sheet / 2 sheets", "Page 1 of 2", "Print Reports"; not "pp", "proof" or "issue".
12. **Attendance and dispositions print as the teacher entered them, in one vocabulary:** Rarely · Sometimes · Usually · Consistently. Attendance is its own block from the totals copied from MyEd. "Developing" means proficiency only.
13. **Front and Back, in rows** (2026-10-27). Colin: "most of the functionality of this page doesn't work… teachers are really frustrated." Sides of rows; a block is full width or Side by Side. Letterhead first, Response last; overflow goes to a Continued side; every side after the Front names the student.

## Assignment Grades leaves out work not yet due (2026-11-03)

Colin: "Assignment Grades on This Term leaves out work dated after today, like Year to Date and Last 10." Undated work still shows.

## Term Questionnaire (2026-10-28)

14. **The questionnaire is rebuilt around the comment.** One student per screen: the roster, the student strip (About Me, the goal, attendance), Growth, Observations, the student's Voice, the Comment Bank, and the Teacher Comment pinned at right. Bank sentences come in BC's four parts (Work Habits; Where they are now; Where they need to go; How they will get there), each offered only when the data it names exists. **Generate** builds a varied draft from bank sentences for the teacher to edit; no model writes a sentence (Colin: "there must be a generate button and a large, high-quality bank"). The comment is plain text. Six work habits (Completes Work; Comes Ready and Uses Class Time; Works With Others; Takes Part; Uses Feedback; Uses Devices Well), rated Rarely · Sometimes · Usually · Consistently or Not Seen, replace the disposition pills and the Quick Profile, and print in the Learning Dispositions block. A comment is Approved by the teacher; an edit after approval clears it, and nothing stops printing. The questionnaire asks only for what the class's report prints. The habits part of a draft speaks to families: what the student does, never "work habits", "six" or a rating word (Colin, 2026-11-04); a blank habit is never named.

15. **The best piece backs up the strength** (2026-11-02). Of pieces tied at the top mark, the best piece is one on the strongest competency, then the higher mark, then the newest.

16. **Never block a teacher's own choice** (Colin, 2026-11-02: "don't block users from custom actions like that"). Generate keeps its rules, but anything the teacher picks or writes goes in, even a sentence used for classmates. Browse Sentences' Use adds a sentence without replacing another, so a comment can be as long as the teacher likes.

17. **No length limit on a comment** (2026-11-02). Generate never cuts a draft; the character limit box is gone (2026-11-26). No style warnings of any kind (Colin, Nov 27: "this isn't a babysitting app"); warnings only for what is untrue or required.

## Competencies scoring (2026-11-03)

Scoring gets a fourth choice, Competencies: each tagged competency scored Emerging to Extending, with + and −, no rubric. It is what proficiency work with no rubric always was, so grade math is unchanged. It needs at least one tagged competency; offered only in a class with competencies. Switching between Rubric and Competencies asks first only when a chosen rubric would be dropped.

## Term Questionnaire: At a Glance and Observations (2026-11-03)

18. **At a Glance sets up the comment.** Skills rows (Strongest, Next step, Biggest change) and Work rows (Best piece, Missing, Late), each skill with its figure, pieces and change since the last report, through `formatLevel`. Strongest and Best piece are the comment's own, so card and sentence agree; with none clearing the comment's gate, Strongest is the highest skill with 3 or more pieces (Colin: "Show the highest anyway"). With no earlier report the change parts are left out.
19. **Counting is the comment's: the year to date as of the report's end** (Year-to-date grading). The earlier report's end is a marker, never a filter; no term switch. No missing-work sentence that says "this term" is offered while a missing piece is from outside the term.
20. **An Observations card and a drawer.** Counts by type and the newest three observations, read-only; nothing on it feeds Generate. Its drawer covers the left column only, so the Teacher Comment stays beside it.
21. **The right column stays in view** while the left scrolls. Reports are desktop only; nothing new on the phone (Colin, Nov 3).

## Attendance when an earlier report is blank (2026-11-03)

Colin: "Year total, no 'this term'." When the earlier report's attendance is blank, Generate states the year total, offers no sentence that says "this term", and the printout heads it "Year to Date" (the fixer's call; Colin can reverse it). _Replaced by "The comment says the year, not the term" 1._

## One Print Box (2026-11-29)

Every print dialog is drawn in One Print Box (Colin: "The print menu is not at FullVision design or UX standards").

1. **One layout.** Preview left with Previous and Next Page, settings right, and Print last at bottom right naming the pages ("Print 7 Pages on Legal"); at most 960 × 720 to fit a school Dell without scrolling.
2. **Four sections, always in this order:** What to Print, Students, Page, Include; each only when it has a choice. Title Case names, never all caps.
3. **Three controls.** Menu, segmented switch, on/off switch; no explaining lines, the preview explains. The Legal step and Print at 100% stay.
4. **Which Students starts on what the teacher was looking at:** one student on screen opens on This Student, named; otherwise the class.
5. **Student Cards and DIBELS' Print Class Sheet stay as they are:** nothing to choose, and a card's code never shows on screen.

## Printed class grade sheet (2026-10-20)

A class grade sheet that prints like MasterGrade: names down the left, assignments and dates across the top.

1. **Print Grades on the Gradebook toolbar** opens the dialog: Term, Assessments, Scores, Show, Sort By, Paper and Text Size.
2. **Landscape only, Letter or Legal, 0.4 in margins.** Replaced by 8. Paper is remembered per class, shared with Reports.
3. **The sheet:** a class header, columns grouped by category then date, category averages and Overall, a Class Average row. Layout replaced by 8, averages by 9.
4. **Cells print what the Scores view shows,** through `assessmentCellValue` in `calc.js`: NS and EXC replace the score, Late adds an L, ✓ and ✗ are Complete and Incomplete.
5. **A term is the year to date as of its end** (2026-11-03). Term N Year to Date prints the columns up to that term's end and the Final Grade as of it. Custom Dates picks columns only, with no Final Grade.
6. **Pages are counted, not measured.** The dialog's count is the printed count.
7. **Black and white, labels and numbers only.** No shading or explanatory text; the key lists only the marks it uses.
8. **Portrait, filled, laid out like MyEd's class list** (Colin: "it should be portrait, and fill the page"). Letter or Legal, 0.3 in margins, MyEd's header, Pupil # and Name down the left, titles turned up each column; rows and columns stretch to fill the page, with blank ones for writing in.
9. **Assignments only** (Colin: "Teachers only need the assignments"). No category or overall grades; the Class Average row stays.
10. **Final Grade, and names or numbers.** Amends 9: a Final Grade column through `studentGradeSummary`, on by default (off for Custom Dates and blank sheets); Pupil # and Name, Name Only or Pupil # Only.
11. **True Letter and Legal paper.** The print rule names the paper and portrait, so the browser picks the Legal tray.
12. **Blank Grid.** The roster on an empty grid to fill in by hand. Replaced by 14.
13. **The dialog is a preview beside a settings list.** Now drawn in One Print Box (2026-11-29).
14. **Blank Gradebook and Attendance** (2026-10-21). Replaces 12. Blank Gradebook prints the chosen columns with every score box empty. Blank Attendance prints school days Monday to Friday from the week printed, with no holidays (the sheet doesn't know the school calendar). Scores is Proficiency, Percentages or Points ("proficiency" is the teachers' word), opening on the class's grading style; the Final Grade still follows the grading style.

## Assignment feedback (2026-11-01)

1. **One comment on a piece of work: the Overall Comment** (Colin: "why are there two places to enter feedback for one assignment?"). It is the one feedback box in every grading view and is what prints on the rubric handout and the Quick Report. Per-criterion comments stay.
2. **Observations are a separate record,** never the work's comment; they are added from the Observations page.
3. **Nothing printed changes.** Observations that printed as feedback were copied into empty Overall Comments; the observations stay.

## Set Everyone To (2026-11-03)

1. **It sets only cells with no score yet.** A score already entered is never replaced; on a rubric each criterion is its own cell. Missing and Excused students are left out; Late students are set.
2. **It asks first, with the count** ("Set 13 Criteria"), and says scored ones stay. An exception to Undo-over-confirm, at Colin's request.
3. **An easy Undo** restores exactly the cells it set; a cell rescored since keeps its score.

## Gradebook sweep (2026-11-01)

1. **A click never changes a score.** It opens the grader. On points work 0 is a score; Delete clears.
2. **Late shows in the gradebook** as a small L after the score. Late is always allowed.
3. **Rubrics by Criterion is the Competencies view's default.** A class with a saved choice keeps it.
4. **The keyboard works in both views.** The selected cell keeps the keyboard focus through redraws, the grader and the menu.
5. **One Newest First switch for both views, on by default.** Remembered on the device.

## Class backups (2026-11-01)

1. **A restore is always a new class,** with fresh ids, so it never overwrites one. A class that still exists shows twice; links to copies in other classes are dropped.
2. **The button sits beside New Class** (Colin): it makes a class.
3. **A student already in another of the teacher's classes keeps one record,** matched on student number.
4. **Everything the file holds comes back:** settings, competencies, students, assessments, every score and comment, rubrics, observations, ratings, goals, reflections, overrides and notes. Backups from before November 2026 hold no class row; the class takes the name given and the defaults.
5. **One request, offline-safe.** A refusal removes the class and tells the teacher; it is a failed restore, not a sync problem.

## Class Settings (2026-11-05)

"Class Management" read as behaviour management, so the screen is **Class Settings** everywhere. Addresses and code names stay.

## Browser tests on every pull request (2026-11-05)

Replaces "Playwright runs on main after each merge, not on PRs", after main went red from changes nobody had run in a browser.

1. **Four workers per runner on CI.** A runner has four cores.
2. **Four shards, every fourth test location each,** so slow files split evenly.
3. **The e2e job runs on every pull request.** Made a required check by "Browser tests required before a merge".
4. **The repo stays public** (Colin): Actions minutes are free. Outside pull requests need Colin's approval before CI runs.

## Browser tests required before a merge (2026-11-25)

Colin: "change all of my settings and relevant memories to reflect this workflow."

1. **The browser tests run on every pull request and must pass before it merges,** and again on main to catch two PRs that fail together.
2. **A test that fails at random is set aside, not chased:** `@flaky` keeps it out of the gating run, with an open issue; fixing it is its own PR.
3. **A test that depends on timing also runs on a slowed CPU** before its pull request opens.
4. **A release ships a commit whose browser run passed:** main when green, otherwise the newest green commit. It never waits on a moving main.
5. **Not done: GitHub's merge queue.** It needs an organization; Colin's call.

## Dashboard cards (2026-11-05)

1. **A student card's strip is one chip per folder (or competency), with its code,** when the class has eight or fewer; more keeps thin bars. Pointing at a chip shows the name and level.
2. **A card's views sit behind a view menu beside its title.** No explanatory footers. Curricular Competencies offers Class Average, Level Mix, Needs Support and Change; Core Competencies offers Self-Assessment and Evidence.
3. **Clicking a competency filters the page instead of leaving it:** cards sort weakest first on it, with a chip to clear it.
4. **Students' self-ratings never use the level colours.** They have their own blues, so a student's honest "Beginning" is not a red mark.
5. **Motion only where something moved.** Nothing moves under Reduce Motion.
6. **One PR for the whole batch** (Colin), to save Netlify credits.
7. **Needs Attention is gone** (Colin: "it wasn't useful for users").

## Class Results (2026-11-06)

1. **No designation-group statistics** (Colin). No statistic compares ELL or any designation with others; a designation shows only as a tag on a name.
2. **A hover card and a panel** (Colin) on the Class Average: hovering shows the spread; selecting opens the Class Results panel.
3. **One layout per scoring mode** (Colin): rubric and competency work a grid by criterion; points a Score Spread; Complete/Incomplete a ring; DIBELS its reading levels.
4. **Students count as the Class Average counts them:** Missing is 0 in a Letter class and left out in Proficiency or Both; Excused always left out. Every figure from `calc.js`.
5. **Colour means a proficiency level, nothing else** (Colin). No grey explainer lines, standard deviation or messaging.
6. **Other Classes uses the link copies already carry.** A Duplicate is new work.
7. **One pull request, one merge,** for Netlify credits.

## Releases from the production branch (2026-11-06)

Netlify credits ran short when every merge deployed.

1. **Netlify deploys the `production` branch, not `main`** (Colin).
2. **A release is one pull request from `main` into `production`,** when Colin says: at once for a bug teachers are hitting, otherwise batched.
3. Only `production` builds; no other branch deploys.

## Download All My Data (2026-11-06)

1. **One button, one file:** an Excel workbook of every class and all the writing, so no teacher is trapped (Colin).
2. **Grades as shown,** through `calc.js`, in the class's grading style.
3. **Organized, if dense.** No internal ids.
4. **Read-only.** Restoring a class is Class Backup's job.
5. **Withdrawn students** are on the Summary, marked.
6. **ExcelJS** writes it, loaded on click. A test fails when a per-class reader is left out.

## Class settings on two computers (2026-11-10)

1. **The server holds the one true copy of a class's settings** (Colin).
2. **A device's copy is a working cache: it gives way to the server's on every load** (Colin).
3. **A save sends only what the teacher changed** (Colin).
4. **A stale Save Categories is checked in the browser** (Colin) and not saved over another device's change.
5. **A settings save the older app left waiting is discarded on any difference** (Colin). An old offline change may be lost; accepted, since it can't be told from a stale value. **Before each release, every computer opens the app online and waits for a green sync dot.**
6. **Display preferences kept on one device follow in a later pull request** (Colin).
7. **A category save that waits says why** (Colin, 2026-11-24): an expired sign-in or another tab. Kept category edits are never purged.

## Handouts and Links (2026-11-11)

1. **A teacher can attach a handout and links to an assessment.** Students see them on the assignment's card. This narrows Product shape's "no content pages".
2. **A handout is a PDF of up to 20 pages** (Colin), stored as pages; Keep Photos Until never deletes them. Removing the handout, deleting its assessment or purging the class does.
3. **A link is any http or https address,** with an optional name; it opens in a new tab.
4. **At most 50 handouts and links on one assessment.** Colin has not ruled on it.
5. **Open:** whether copies and restores carry them.

**Handout files (2026-11-17).**

6. **+ Add a PDF is + Add a File:** also HTML, text and EPUB, 20 MB each, kept as chosen.
7. **A web page is chosen together with its pictures,** which are stored inside it; the form names pictures the page needs that weren't chosen.
8. **A web page runs, sealed,** in its own origin, so it can't read the student page, its sign-in or storage. **Nothing in a handout loads from the internet** (Colin: no third party sees a student's address or typing). **Nothing in a handout can open a window;** a web link asks first.
9. **A text file shows as text.** **An EPUB opens in pages**, sealed, with **Save to Phone**.
10. **Files are in a bucket of their own,** private, in Canada.
11. **Preview as Student opens a file the way the student page does.**

## One Report (2026-11-12)

Colin: "retire the 'custom' report ... and roll features into the 'quick report'".

- **One list of parts,** switched on, in print order; the starting points are Setups. Replaces Report forms 8.
- **Switches, not ticks** (Colin: "i don't love checkboxes").
- **Order is set in the panel** (Colin: "simplified is better"), never by dragging on the page.
- **Parts flow** to the next page, "(continued)", so no whitespace is wasted. The Parent / Guardian Response docks at the foot of the last side; Colin dropped the tear-off rule.
- **Teachers choose what is listed and can leave any row off.** It never changes a grade; no note prints (Colin: "No note"). Missing Work reads the gradebook.
- **A change can be for one student.** Replaces Report forms 1.
- **Teachers can reword the student reflections and the Parent / Guardian Response**, per class (Colin: "Per class only"), with Reset to Original Wording. Replaces Report forms 5 for a teacher's own edits.
- **Core Competencies** may print in the student's words or as a blank form. The teacher never rates them (Colin, 2026-11-12).
- **The Teacher Comment can be edited where it prints,** asks to save, and saves to the Term Questionnaire. Unsaved changes never print.
- **Saved reports are read, never rewritten.**
- **Letter and Legal** stay.

## One Report is the Progress Reports screen (2026-11-13)

Colin: "make one report the screen for everyone and remove the old editor."

1. **One Report is the Progress Reports screen for every teacher.** Replaces Report forms 8.
2. **The template library is removed;** no teacher had saved one. Tables stay.
3. **Saved report settings are read, never rewritten.** They open as the same parts in the same order, and a printed copy reprints as it went home.
4. **What a class that used the old screens now sees:** its parts in the same order, flowing; a long report stays regular size instead of shrinking.
5. **Kept for what was already printed or saved.** The old print styles stay so printed copies reprint.
6. **The Term Questionnaire's "Where This Information Comes From" lists One Report's parts,** not the old form.

## Reporting polish (2026-11-13)

1. **The top tab is Reporting.** The address stays `/reports`.
2. **Assignment Grades and Missing Work are the Assessments part** (Colin). One List prints as before ("i don't want that to change"); Only Missing Work lists every missing piece.
3. **Ways to Support at Home is removed.** A saved report that had it opens without it.
4. **Every part prints as the Assessments list does:** no boxes, the part's name, a black rule, grey rules between rows.
5. **Work Habits explains itself to a family.** **Student Self-Assessment** adds circles on paper; nothing stored.
6. **The two student reflections print as forms:** circles to rate and ruled lines to write on.
7. **Print Reports** is the second tab's name.
8. **Sent to Phones is removed** (Colin: "students have a live app that has replaced this functionality").

## The Student Page switch is in every class's Class Settings (2026-11-13)

Colin: "there should be no hidden option ... Even if it is 'off' switched by default."

1. **Every class has the Student Page tab in Class Settings, for every teacher.** The hidden build address is gone.
2. **The switch is still off for every class until its teacher turns it on.** Until then nothing changes, and grades return as soon as saved.
3. **Turning it on and off works as it did at the build address.** Turning it off with grades waiting asks first.

## The desktop app on an iPad held upright (2026-11-14)

Colin: "i don't want the desktop app changed. it's perfect."

1. **An iPad still gets the desktop app**, with a touch layer (`html.fv-tablet`). A computer never gets it.
2. **Every iPad rule is in `teacher/tablet.css`**, upright only; nothing else changes for the iPad.
3. **What it does upright:** the grader fills the screen, Help slides over, toolbars wrap.
4. **`e2e/ipad-portrait.spec.js` keeps it so:** nothing off the side, cut off or overlapping at upright iPad widths.

## The grader with Mark Up built in (2026-11-29)

1. **One frame,** one top bar.
2. **Mark Up in place:** tools slide down; the teacher draws where they are reading. The phone's Mark Up is unchanged.
3. **The handle replaces Focus on Work,** with large and small rubric sizes (Colin: "the full sized view needs to be able to hold the wording"). Codes only where a name won't fit.
4. **The To Grade menu** replaces the strip of initials.
5. **Wording.** Fit Width, Whole Page and Side by Side.
6. **Defaults kept per device.** The grader opens at Fit Width unless the teacher's kept fit, zoom and rubric width say otherwise.
7. **No Suggested line on the grader's cards.** The ticks still set the level they suggest.
8. **The foot is one row,** with Return & Next.
9. **Motion.** 180 ms glides, none under Reduce Motion; "no bounce for anything" (Colin).
10. **Drag the rubric's edge, Beside or Over** (Colin), kept per device.
11. **Checklists at any width.** On a narrow rubric an Advanced Rubric's checklists become full-width rows.
12. **Menus have their icons** (Colin).
13. **The Overall Comment is one line at rest** (Colin).
14. **The Hand** (Colin): moves the work; on an iPad, once a Pencil marks, a finger is the Hand.
15. **Level words in the grader** (Colin) on a wide Standard rubric. The level reads its name alone, its − or + shown pressed (Colin: "leave it just as the proficiency"). Replaces the sign in the label in 3.

## The student page from the student's side (2026-11-14)

1. **Three tabs: Assignments, My Learning, Reflections.** No Reports tab ("students can look at the app themselves"); replaces "Reporting polish" 8 for the card page.
2. **Reflections is the tab's name** (Colin). Itself replaced by Reflect (2026-11-16).
3. **Assignments is what the student still has to do, in two groups:** Outstanding (due or no due date, not handed in, plus Missing and Needs Revision) and Upcoming, scrolled (Colin: "they're used to scroll").
4. **A card shows what a student wants:** unit, due date, title, Missing, Late, Group or Needs Revision, instructions, handouts, See the Rubric and Send My Work. The wordy parts come off ("far too wordy and confusing").
5. **Work sent goes to My Learning,** at the top as Sent with the time it was sent; Unsend and Replace are on its card while they can be used.
6. **All Assignments is gone.** Replaces its parts of "Student page build rulings (2026-11-10, night)" 21. What is new shows as a count on its tab.
7. **My Learning is the student's report card:** the year's grade through `calc.js`, then Your Work, every piece newest first with its result. Narrows "My Learning on the student page" 1; its rules 3, 4, 6 and 7 stand.
8. **Your Feedback, cleanly:** the result, overall comment, and each criterion's level and comment.
9. **Done is Log Out, and asks first** (Colin). Idle and midnight sign-outs stay silent.
10. **Unchanged:** returned work only; Missing wins at once.
11. **Demo Mode shows My Learning** in every sample class.
12. **The switch is Show Overall Grade** (Colin: "a highly requested feature"). Off hides only the grade; work, results and feedback still show.
13. **No Work On Next on the student page** (Colin: "It seems like clutter"). Narrows 7.
14. **One status band across the top of each card, each status with its own word, icon and colour** (Colin). Only Missing is solid red; nothing turns red from the date alone; a past-due piece not back reads "Not Assessed Yet". Replaces 4's red date.

## Settings on the student page: the gear (2026-11-17)

1. **The header holds the class's name and block as plain text, and one gear.** The gear, Settings, replaces Log Out and the class picker.
2. **Settings, top to bottom:** signed-in name, Switch Class (two or more classes), Add Another Card, Text Size, Log Out last.
3. **Log Out still asks first;** Cancel sits where a double tap lands.
4. **Text Size zooms the whole card page:** Large 1.15, Larger 1.3; Normal draws as before.
5. **What the device keeps:** the size in the session entry, cleared with the session; nothing sent.
6. **Left out:** dark theme, the privacy link, and anything needing the server.

## Draft assessments (2026-11-16)

1. **The state is Draft and the action is Assign,** as in Teams.
2. **Save as Draft is a footer button** in the New Assessment form; the other buttons keep their names and assign as before.
3. **No new scheduled date.** Date Assigned already does that.
4. **A Draft is on the Assignments page only.** No student, grade or report sees it; how grades leave it out: `decisions/2026-12-23-drafts-count-toward-no-grade.md`.
5. **Unassign is in the card's ⋯ menu** until a student has work or a grade.
6. **The List view** shows Drafts with a filter and Assign.

## Assessment types (2026-11-17)

1. **The form's Type is the kind of task:** Written to Conversation; Audio, Video and Photo leave.
2. **Teachers add their own, in the form, per class,** saved on the assessment only.
3. **Old values are read, not rewritten.** Audio reads as Oral.
4. **Only the teacher sees a type.** No grade reads it.

## Reflect: one sign-in, a teacher's switch, and reflections a teacher builds (2026-11-16)

Colin: "No more QR code slips specifically for the questionnaires."

1. **One name: Reflect.** Replaces "The student page from the student's side" 2. The Term Questionnaire keeps its name.
2. **A reflection reaches a student through their card, with no slip.** Replaces Student voice 2 and narrows Student cards 4. Nothing deleted.
3. **The switch is the gate.** A closing date is optional.
4. **A teacher builds their own**, like Microsoft Forms (Colin). No file upload, NPS or branching.
5. **Required is checked on the student page, not by the database.** A student who gets past it only leaves their own reflection short.
6. **A reflection with answers cannot be deleted; turn it off.** Delete is offered only while nobody has answered.
7. **See Answers:** counts, never an average; no group comparisons.
8. **A count on the student's Reflect tab** of reflections open and not yet answered.
9. **The Core Competency reflections keep their own 1 to 4 scale** and their copy to the core self-assessment; a teacher's Rating question writes nothing there.

## The student Overview pictures the grade (2026-11-17)

1. **Start With These and Next to Work On come off.** The Missing tile shows missing work, each piece saying what handing it in adds.
2. **The grade card holds Over the Year:** the grade day by day, through `calc.js`, in the grading style.
3. **Your Competencies, under the grade.** Since 2026-11-27, see "Your Competencies at a glance".
4. **What is behind every part, a point away.** Pointing at a day shows that day's grade and work; at a competency, its level and pieces. Clicking narrows All Your Work.
5. **One student only.** No class average or designations.
6. **All Your Work: every piece open to read,** no clicks.
7. **The Grades tab's rows still open in place,** with the same feedback.

## Teacher's Delete Work is Unsubmit (2026-11-17)

1. **Delete Work is renamed Unsubmit,** on desktop and phone. Grades and comments stay.
2. **It is offered on any sent work of the student's own;** not a group's.
3. **The confirm says what goes.** Deleted photos can't come back.
4. **No new server rule.** It is the existing `delete_submission`; the student's own Unsend is unchanged.

## Observation follow-ups (2026-11-17)

One column on `observation`, not a new system.

1. **A follow-up is a dated entry under one observation:** Called Home, Spoke With Student, Still Happening, Resolved, or words alone, edited or deleted on its own.
2. **Resolved closes a Concern.** The count moved off the Dashboard on 2026-11-24.
3. **Never a card of its own.** The observation's card shows the count and opens the timeline in place.
4. **Teacher-only.** Never prints, grades, or reaches students or Generate.
5. **Deleting an observation deletes its follow-ups**, after asking.

## Add Work for the Class (2026-11-17)

1. **Add Work for the Class is a page of its own** (Option B). Dropping onto the Work Wall risks a wrong drop showing one student's work to another.
2. **Nothing is saved until the teacher presses Add Work.** A student who already has work gets Add as More Pages, Replace Them or Skip.
3. **The build order:** one file per student, Split the Scan, folder, stickers.
4. **Stickers are optional, always** (Colin). Pieces are cut by page count, never by where stickers are.
5. **The rules the build follows:** file names never kept, no handwriting reading or outside service, only each student's pages uploaded, never sets Missing, Late or a zero.
6. **No database change until sticker sheets.** That SQL goes to Colin first.
7. **A class scan may have 150 pages, on this page only** (Colin). Every other upload keeps 20.
8. **The rest was built on Nov 17:** sticker codes in their own table, one live code per student; the sticker names the student only; Avery 5167 or plain paper; one QR reader in every browser.
9. **Split the Scan never names a pile by itself from last time.** Only the teacher can say a pile is in class-list order.
10. **Upside-down pages are not found from the picture.** Turn Every Page does it.
11. **A scan is not shared into the app from an Android phone's mail:** it could send work outside Canada.
12. **The answer key was not built with the rest;** it needs a place students can never reach. See 14.
13. **Sticker sheets go ahead in real classes now** (Colin's choice); the district privacy officer has not been asked.
14. **The answer key is kept in the database, in a table of its own** — cancelled the same day.
15. **A scan is not shared into the app from Android mail** (ruling 11).
16. **Add Work for the Class is offered in every class,** with or without the student page.
17. **One release when the last pull requests are in and main's browser tests are green.**

## The handout's pages to swipe through on what's left to do (2026-11-17)

1. **Which cards.** Due or Missing cards with a handout show its pages; Needs Revision and My Learning keep the handout row.
2. **What it looks like.** Full width, the page's shape, at most 70% of the screen, swiped sideways.
3. **More than one handout** follow one another, in the order the teacher added them.
4. **A tap opens the page full size;** Back returns to the same page.
5. **Lazy, and inside the route's limits.** Pages load only as the card nears the screen.
6. **Demo Mode** shows it.

## The Dashboard's middle row (2026-11-17)

Teachers found the Dashboard "overwhelming"; the calm comes from the row between the top bar and the cards.

1. **The top bar and the student cards keep their look.** The top bar (Class Average, To Grade, Missing and Late, Upcoming Birthdays) is not redesigned, moved or merged, and no Today strip is built. The cards keep their chips, level pill, flag, observation line and alert count, and may start below the first view.
2. **Two small changes to the top bar**. Missing and Late never repeats its own number ("All Missing" or "All Late" when the other part is zero). "No Change Since Report N" is hidden when nothing changed.
3. **The middle row is an Inbox at two thirds and one Competencies tile at one third.** The Inbox's header has no count; To Grade on the top bar owns that number and jumps to the Inbox.
4. **This will replace "Dashboard cards" 7's two cards side by side at one height.** Done in 7.
5. **Bulletins sits under the Inbox, and the row takes the whole first view.** The Students heading and cards start below it.
6. **The rest was delegated**: the drop area matches the Add Work page; the Inbox opens on By Assessment, with Side by Side and Flip Through; work the teacher added shows as one "You Added" line; "new since you last looked" is kept on the device; with Send Work off the slot shows Recent Assessments.
7. **The row is on** (Nov 18). The Curricular and Core cards are now the two pages of the one Competencies tile.
   - **Level Mix for every class**: the Curricular page opens on Level Mix in every grading style; a view the teacher picked wins.
8. **Choices made in the build**: Recent Assessments shows up to 12 rows, newest first. Roll Call has no Mark Missing, since Missing can change a grade. "+N" counts a student's sends since the teacher last looked on this device. All Caught Up shows only when nothing is to grade or return.

## Bulletins (2026-11-17)

A one-way class feed. It narrows Product shape: the class's own content, not a discussion.

1. **One way.** The teacher posts; students read, react and answer polls. Students post nothing but Whiteboard sentences the teacher approves.
2. **Its own page, and the first tab on the student page.** On the teacher's side, a top tab after Assignments.
3. **A full tile on the teacher Dashboard.** It shows the latest few with their Seen counts.
4. **Seen and reactions are for the teacher only.** Seen is always recorded. Reactions (Got It, Done, I Have a Question) are a switch on each bulletin, off by default.
5. **Link cards only, no embedded players.** No outside site sees a student who has not opened the link.
6. **A Quick Poll is a bulletin.** Names for the teacher, totals only on the TV.
7. **A Whiteboard's sentences are anonymous on the TV by default.** Names on Screen is a switch per bulletin. Every sentence reaches the teacher first and nothing reaches the TV unapproved; a deleted sentence is removed, not kept.
8. **Learner Profile shows counts and the student's own sentences.** No grade, no percent, nothing that feeds a grade.
9. **The name is Bulletins** everywhere. One post is a bulletin; Post is the verb.
10. **The teacher's phone app has it too.** A teacher can post from the phone, with a photo taken on the spot.
11. **The rest was delegated**. A class with a bulletin opens on Bulletins; three Whiteboard sentences per student per bulletin; an 8-second Undo; one "Show These N on the TV" button.
12. **Three picks the plan made from the code**, each showing the least about a student: "Seen by N of M" counts only students who can open the page; a mirrored laptop approves sentences from the phone; a student's phone shows a group as a count, never group-mates' names.
13. **Still Colin's**: his OK on each migration, the release and the email to teachers before it, and whether the district privacy officer is asked first.
14. **`student_submit._bulletin_session_enrollments` mirrors `_session_classes`**: it names the classes a device may name by exactly the same rules, and a test keeps the two together.
15. **Bulletins is on** (Nov 18).
16. **The privacy page, Download All My Data and the class backup** cover it. The export has a Bulletins sheet and a Bulletins Seen sheet, with who saw but not when. A backup holds no bulletins and says "Bulletins are not in this file."
17. Colin told teachers before it was turned on, as `privacy.html` promises.

## Quizzes (2026-11-17)

A quiz is a way to do an assessment the teacher made, not a quiz service. It narrows Product shape again.

1. **A quiz is a Student Work answer on the assessment form**, "They Answer a Quiz". Not a new Scoring kind and not a page of its own.
2. **It feeds whatever scoring the teacher picks.** It starts on Competencies in Proficiency and Both classes and on Points in Letter classes.
3. **The first question types**: Choice (one or several right), True or False, Number with a tolerance, Text assessed by hand.
4. **A competency needs at least three questions** before a level is suggested.
5. **A quiz can suggest Extending**, by the class's Points to Proficiency table, as for points work. Colin chose this over capping at Proficient.
6. **A suggested level counts nowhere until the teacher confirms it**, in every class, even under As Soon As I Save. Confirm asks first, naming what moves, and offers Undo.
7. **What students see when it comes back: "Teacher chooses".** A setting per quiz, starting on the grade, which questions were right, and the answers; the teacher can show Grade Only, or the grade and which were right.
8. **A question may count toward no competency.** It is labelled "Counts Toward No Competency".
9. **Tries: "Teacher sets tries".** One, two or unlimited, with Best or Latest counting. It starts at one try, shuffle on; Reopen for One Student stays.
10. **Unfinished answers save to the class on the server as the student goes**, so another device can carry on.
11. **Chosen under his delegation**: under Best, the whole higher try counts, never a mix; on a tie, the later try.
12. **The answer key never reaches a student's device before the work is returned to that student.**
13. **Still Colin's**: his OK on each migration, his review of the slice that turns a quiz into grades (one new `calc.js` function), and the release.
14. **Confirm again.** A later Confirm replaces only a score that still holds exactly what an earlier Confirm of the same quiz wrote, untouched since, when its suggestion has changed. It never replaces a score the teacher set by hand. The question names the replacements, and Undo puts them back.
15. **A student's marking is stored only beside a score it agrees with.** Otherwise the earlier marking stays and the results say Changed Since Confirmed.
16. **A one-try quiz where Reopen gave a second try counts the latest try.**
17. **A 0-point question carries no evidence.** It does not count toward a competency's three questions.
18. **On Points scoring the total is suggested whatever the number of questions.** The three-question rule is for a competency's level only.
19. **See Your Quiz is on a returned piece's card and on Your Feedback.** It shows only after the server says the piece is returned; otherwise the page stays as it was and says nothing.
20. **The grade in the returned view is the page's own Your Result and comment**, so it cannot differ from Your Feedback.
21. **Right and wrong carry a word and a mark as well as a colour.** Right, Partly Right, Not Right, Not Assessed Yet.
22. **Nothing from `quiz-result` is kept on the device on a real sign-in.** It lives in memory only.
23. **Preview as Student works out the same reply from the teacher's own quiz, tries and confirmed marking.** It follows the server's rules and writes nothing.
24. **Quizzes is on** (Q6).
25. **Download All My Data has two quiz sheets, and the right answers are in them**: Quizzes (each question with its right answer) and Quiz Answers (each answer sent, by try, with confirmed points). The file is the teacher's alone; right answers never reach a student's device.
26. **Every class backup says "Quizzes are not in this file."** Restore says "Quizzes are not in a backup." Quizzes live on the server with the class.
27. **The sample class's two quizzes are on the student page and in Preview as Student.** They hold no score, so no sample grade moves.
28. **Colin waived the independent check before merge and the email to teachers before the release** ("release q6").
29. **Found while turning it on, for Colin**: "Your Plan From Last Time" goes on the next piece to do, which can now be a quiz, where there is no Send My Work. Which piece a plan belongs on is his call.

## See Your Work from My Learning (2026-11-18)

1. **Every piece with pages in has See Your Work**, marks or not: the pages the student sent and the pages the teacher added for them. On a group piece the pages are the group's.
2. **What a row on My Learning opens.** Sent and Missing open their card; a piece with feedback opens Your Feedback, which offers See Your Work; a piece with pages and no feedback opens See Your Work; a piece with neither does nothing.
3. **Marks follow the rules they had**: only on returned work, with Students See Your Mark Up on, not Missing or Excused, and only the copy given at Return.
4. **When the pages show is the server's rule, unchanged.** A student sees the pages of their own handed-in work on any piece on their page, even with Send Work off. No server change.
5. **Privacy.** Short-lived links, held in memory, gone at Log Out.
6. **Found while building, fixed with it**: pages failed to show on a real card, and a revision's pages mixed with the first version's. Now only the newest version shows.

## Rubric Levels, the BC six-point guides, How Folders Count (2026-11-19)

- **A rubric may have 2 to 6 level columns of its own**, each with a name and the FullVision level (and + or −) it counts as. A score is stored as that level, so no grade math changes. A higher column always counts for more.
- **The six-point mapping:** 6 Extending, 5 Proficient +, 4 Proficient, 3 Developing, 2 Emerging +, 1 Emerging. No + or − on a column; no halves. 0 is not a score; NR is Missing. Split, for Colin: 5 at 3+ or 4-, and 3 at 2 or 2+.
- **The three English 12 guides** are ready-made six-column rubrics, offered in ELA and Social Studies classes, with condensed wording, not the Ministry's text.
- **The editor is one design:** the Blank Rubric card, level headers typed in place, each with Counts As, Insert Before, Insert After and Remove.
- **How Folders Count** sits in Competencies, per folder: As One or Each. The class switch stays on while any folder counts as one.

## The reflections' questions edited on the page (2026-11-24)

1. **Edited where it prints**, in One Report's One Student view, for the whole class: the two reflections and the Parent / Guardian Response. Words save when the box loses focus. Everyone view has no controls.
2. **Headings, not categories.** The table's groups are called Headings, since "Categories" already names other things.
3. **Moving and adding.** A grip drags a statement or a heading with its statements; a + between rows adds a statement or heading; ⋯ has the same moves, Remove, and Reset to Original Wording. A new row is not saved until it has words.
4. **⌘Z (Ctrl+Z)** steps back through the named changes to the class's report, outside a text box.
5. **Use This Wording in My Other Classes** copies the part's wording to the classes picked, says which own wording it replaces, and has one Undo.
6. **Edit Questions in the panel** goes to the part on the page. The old dialog stays only for a class with no students.
7. **Found while building, fixed with it**: a page never ends on a table's heading row, and a teacher's scale words wrap in their column.
8. **Follow-up, not built**: making Reflect's builder work the same way (done in "Reflect's builder works the way One Report's editor does").
9. **Fixed Nov 25, from teachers' reports**:
   - **A reflection flows like any other part.** It starts in the room left and goes on, instead of jumping to a new side.
   - **A page is as tall on screen as it prints.**
   - **⠿ and ⋯ stay until the pointer reaches them.** Escape puts a dragged row back.
   - **The writing lines print.** Each student writing line prints as a real line.
   - **Legal paper, said where Print is pressed** (Colin chose this over Letter only). On Legal, Print shows the teacher's own browser settings to change; after a Legal print a bar asks "Did the pages come out small?" with Use Letter Instead.

## Reflect's builder works the way One Report's editor does (2026-11-24)

Reflect keeps its draft and Save, so students never see half-edited questions.

1. **Headings are called Headings.** Not Section Heading; nothing changes for students.
2. **Cards move as One Report's rows do.** A grip drags a card; ⋯ has Move Up, Move Down and Move To a heading. A heading moves with its questions. Students see only the new order.
3. **Adding where the teacher is looking.** A + between cards adds a question (taking the type of the one above) or a heading. The footbar stays (Colin: "keep the footbar, i like it").
4. **Removing, and Undo.** ⋯ ends with Remove Question in red; removing a heading keeps its questions. Every remove has Undo, and ⌘Z steps back through the session's changes. Nothing saves until Save.
5. **Enter goes down the card, then makes the next one** ("the full chain"). Every card it adds is on the Undo list.
6. **The card reads as lines, not boxes.** Underlined lines with even gaps; the Quizzes card keeps its own look.

## The phone's new look (2026-11-24)

Colin: "the phone is a tool to be used". On for everyone since Nov 25; the old phone layout is deleted.

1. **The levels read EMG, DEV, PRF and EXT on the phone grader** ("teachers know those terms"). The chosen one takes its + or − ("PRF +").
2. **Missing, Excused and Late are under ⋯ on work that is handed in.** A set status shows on the card; a card with nothing handed in keeps all three on the card.
3. **For Revision sits beside Return and Next,** and a return is held seven seconds so Undo never takes a grade back from a student. Leaving the screen or the app sends a held return at once.
4. **The Students card is the student's My Learning.** No row per competency on the phone; To Grade is on the card, not the profile.
5. **A list a teacher finds a student in by position never reorders itself.** Observe's faces stay alphabetical.
6. **Bulletins on the phone:** Remind moves a bulletin to the top and sends nothing.
7. **The profile leads with what the student said** and what the teacher noticed. The private note is behind a tap.
8. **No grey lines of explanation on these screens.** A control's name is fine; a sentence explaining it is not.

## Observations off the Dashboard (2026-11-24)

Colin: "toss the grid, keep the signal."

1. **The grid is gone from the Dashboard.** Supersedes "Observations (2026-10-18)" item 4. The student cards' "Last observed N days ago" stays, amber from 21 days.
2. **The Observations page's roster shows the days since each student was last observed**, in place of grades: amber from 21 days, "None" if never.
3. **Not Observed in 3+ Weeks** keeps only those students and counts them; a student being written about stays in the list.
4. **Open concerns moved to the Observations page.** A button shows "N Open Concerns" while a Concern has no Resolved follow-up. Replaces "Observation follow-ups (2026-11-17)" item 2's dashboard flag.

## The Assignments toolbar: Search, Show, New (2026-11-25)

Colin chose "Three Things": Search, Show, New. Everything else sits behind one tap.

1. **Search carries Filter in its right end.** An icon, tinted while a filter is on; the menu is unchanged.
2. **A chip for each filter that is on**, with an × that turns it off. Chips never push the buttons off the row.
3. **Show is a standard `.seg`**: All, Submitted, To Grade, To Return, Not In. To Grade and To Return carry counts.
4. **To Return is a Show option; the amber "N to return" pill is gone.** It can no longer be combined with another Show option.
5. **⋯ holds what was spread across the bar:** Expand All, Collapse All, Bulk Edit and Rubrics.
6. **+ New Assessment has a ▾ joined to it.** It holds New Quiz and Add From Another Class.
7. **The menus are the page's own.** They use the card ⋯ menu's look and keys.
8. **A card's category pill is a button** that filters to its category.
9. **Point to preview:** resting on a Show option dims what it would hide.

## The Gradebook toolbar and filter, in the Assignments bar's style (2026-11-25)

1. **Search carries Filter in its right end.** As on Assignments.
2. **Show replaces the amber pill**: All, To Grade, To Return, Questions, each drawn only when its count is above 0.
3. **To Grade, To Return and Questions can no longer be combined.**
4. **A chip for each filter that is on**, including "Showing N Students". A chip that does not fit is left off whole.
5. **The filter panel floats over the grid, under Search.** Category, Competencies (by folder) and Modules; the filters themselves are unchanged.
6. **Print Grades and Export now sit under ⋯.** Replaces "Print Grades on the Gradebook toolbar".
7. **Point to preview.** Resting on a Show option dims the cells and names it would hide.

## The Dashboard's toolbar and Students bar, in the Assignments bar's style (2026-11-25)

1. **Class Settings is the tinted secondary button.** The "N Students" label on the page toolbar is gone.
2. **The Students bar reads** Students N, Cards | Grid, Search, Show, sort.
3. **Flagged is now a Show choice.** All and Flagged; Flagged carries a count while anyone is flagged.
4. **The sort stays the native select.** Same options, restyled.
5. **Point to preview.** Resting on Flagged dims students who are not flagged.

## The Reporting toolbar, in the Assignments bar's style (2026-11-25)

1. **Report, Copy and the student picker are grey.** The picker has a fixed width.
2. **Edit Student and Where This Information Comes From sit under ⋯.**
3. **The Ready count has a track.** It reads "N of M Ready", and "All M Ready" in green when everyone is.
4. **Approve and Next and Print Reports are one size and one width.**
5. **Print Reports › when everyone is Ready.** Approve and Next becomes "Print Reports ›" and opens that tab; it returns to Approve and Next as soon as one student is not Ready.

## The Bulletins write bar, in the Assignments bar's style (2026-11-25)

1. **The closed bar** has Add a File and Add a Link buttons.
2. **The open box** keeps Announcement and Reminder.
3. **Let Students React is a row of its own.** Its switch is at the right; while on, it shows the three reactions as chips.
4. **The "N students can see it" count beside the title is gone.** Only notes that need the teacher show there: Student Page off, students with no card, paused.
5. On an iPad the controls are 44 tall.

## The Observations feed's bar and filter, in the Assignments bar's style (2026-11-25)

1. **Search carries Filter in its right end.**
2. **Show replaces the amber "N Open Concerns" pill.** All and Open Concerns; it still filters Concerns with no Resolved follow-up.
3. **The seven outlined filter chips and their popovers are one panel of three columns**: Tag, Type, and Date over Context. Tag, Type and Context take several at once; Date one.
   - **Student is the roster's job.** A click on a name in the roster picks the student.
   - **Assessment and Quoted were dropped**; the data is untouched.
4. **A chip for each filter that is on.**
5. **The "N observations" count at the right is gone.**
6. **Clear Filters lets go of the panel's filters and the students picked in the roster.** The search and Open Concerns stay.
7. **This bar's controls are the standard toolbar height.** It is no longer a slimmer secondary bar.
8. **A card's type badge and its tags filter.** On this page only; neither opens the card.
9. **Point to preview.** Resting on Open Concerns dims the cards that are not open concerns.
10. **The capture strip, the roster and the cards' look are unchanged.**

## Class Settings bars, in the Assignments bar's style (2026-11-25)

1. **New Class** and **Open Gradebook** are the tinted secondary button.
2. **Class Actions is a grey ⋯ button.** Same menu: Duplicate Class, Download Class Backup, Archive Class, and Delete Class once archived.
3. **The tabs lose their counts.** None was a warning.
4. **The Students bar**: "Find a Student" is the shared search field; Import Roster is secondary; Add Student is primary.
5. **Two sentences and a count are gone.** The editing hint and the plain "27 students" line.
6. **`.cm-action-btn` elsewhere is untouched**; Colin has not decided on the other tabs.
7. On an iPad the controls are 44 tall.

## A comment bank per rubric (2026-11-25)

1. **Same As stays exactly as it is.** The bank is a second row under it.
2. **Only Add to Bank keeps a comment.** Nothing joins the bank by itself.
3. **A banked comment belongs to one criterion of one rubric, at the level it was given.** Overall comments belong to the rubric. Comments on one competency are about different tasks, so they don't follow it.
4. **Last Time stays, above the comment box as a line of text.** It follows the competency, because it is about the student.
5. **The rubric writer stays the grid.** Colin chose it over a cards design.
6. **No sliders, no codes, no "where is it kept" choice.** A use count ("6×") is the only statistic.
7. **Left out of this build:** the Curriculum line, the phone grader, any rename.

The bank is teacher-only and never reaches a student. Limits: 500 characters, 40 comments per criterion and 40 overall. `[Name]` fills with the student's first name.

## The Gradebook's card and menu on a student's name (2026-11-25)

1. **The card has no competencies.** It shows the grade as the class shows it, how far it moved in a month, a line of the year, the categories, then Missing Work.
2. **The categories are the student page's Course Grade strip.** A category that counts toward nothing is left out.
3. **Missing Work lists up to five pieces**, by the student page's own model, each with what it would add If Handed In, then the grade with all handed in. If Handed In shows only in a class with a %, once a third of the work is assessed.
4. **A click on a name opens a menu, not the student's page.** Open Student Page is its first line; a modified click still opens it in a new tab.
5. **The menu**: Open Student Page, Show Only This Student, Add Observation, Copy Missing Work List; then **Mark Missing**, **Excuse** and **Clear** among its lines, and Undo Last Marking.
6. **The lists.** Each line says how many cells it changes, by blank cells, category or month. A cell is blank when it has no grade (Colin: "blank means no grade"). Only columns on screen count. Scored work is never changed.
7. **One use is undone** by its toast (ten seconds), ⌘Z, or Undo Last Marking. A cell changed since is left alone.
8. **Not built**: a count of work sent and waiting on the card.

## The comment says the year, not the term (2026-11-25)

Colin: "teachers always grade year-to-date and never in individual, isolated terms."

1. **The comment's attendance sentence prints the year's total.** "So far this year, he has missed 14 classes…". Replaces "Attendance when an earlier report is blank". The printed Attendance block is unchanged.
2. **Attendance frames h79-h90 replace the twelve that said "this term".** No sentence saying "this term" is offered.
3. **Missing-work frames m22-m28 replace m02-m21.** The count is the year to date.
4. **Retired sentences stay readable by id.** A saved comment holding one reads the same and is never offered again. No id is reused.
5. **The other bank sentences say the year too.** Lines about marks rising say "since the last report" and aren't offered before Report 1.

## The owner's health page (2026-11-26)

1. **fullvision.ca/health**: is main safe to release, what is waiting, are browser tests green, from GitHub's public data with no key.
2. **Usage counts**: from `fv_owner_health()`, counts only, owner only. No name, email, id, grade or comment.
3. **Errors** stay in Sentry; no new secret.

## Your Competencies at a glance (2026-11-27)

The Overview is "an at-a-glance overview while the student is standing next to you".

1. **The card names the strongest competencies and the next to work on.** Up to three each, with name, level as the class shows it, and an arrow when it moved.
2. **The picks are the Competencies tab's own rule.** Up to a third of the competencies with enough scores, three at most, and no level appears on both sides. Both screens use one function, so they never disagree.
3. **A competency scored once is not ranked.** Until any has enough scores, the card lists what is assessed so far.
4. **How the levels split stays above the names** ("Keep the split bar").
5. **See All opens the Competencies tab.**
6. **What a tile did, a bar does.** Pointing shows when it was assessed; a click narrows All Your Work to it.
7. **The label is "Next to Work On"**, the tab's own words. Colin has not ruled on the label.

## The Parent / Guardian Response's place and options (2026-11-27)

1. **Place: Bottom or After Part Above.** Bottom docks it at the foot of the last side; After Part Above prints it after the part above and it moves like any part. It is never split. This amends "Parts flow" (One Report) for the response only.
2. **Student's Name**, off at first, prints the name and class beside the heading.
3. **Cut Line**, off at first: a dashed line with scissors; nothing is kept blank behind it.
4. **Return By** is a date, filled into the instruction ("…return this section to {teacher} by {date}.").
5. **Comment Lines** stays.
6. Saved copies reprint unchanged.

## The Student Page on a printed report (2026-11-27)

1. **The code opens the page's address, never a card.** A report goes home and is saved on the server; a card code on it would be a sign-in on paper. The student signs in with their own card.
2. **Two ways, both off at first:** in the Letterhead, or a Student Page part with three sign-in steps, the day cards work until, and "Lost your card? Ask your teacher for a new one."
3. **Only where the class's Student Page is on.** With it off neither is offered, and a saved report prints without it.
4. **One inch square.** It encodes HTTPS://FULLVISION.CA/S.
5. **The BC Proficiency Scale, restyled**: a grey-to-black bar over the four levels, with the telling word in bold. No step meters: they read as a score out of four.
6. **Printed pages are never in colour** ("it can never be colour- ever.").
7. Saved copies reprint unchanged.

## Self-hosted fonts (2026-11-28)

1. **Inter on every screen**, so Windows matches the Mac. The system fonts follow it.
2. **From fullvision.ca, never a font service.** No third party sees who opens a page.
3. **Two files.** One variable file, preloaded; italic loads only when needed.
4. **Print is unchanged**: Helvetica Neue or Arial, since Chrome prints a variable font badly.
5. **Fit tests keep the wide stand-in.** A fit that holds only in Inter is not a fit.

## Students' typed work (2026-11-27)

1. **Kept as text in the database**, not as page pictures.
2. **Formatting:** bold, italic, underline, lists, two headings, tables; links not clickable. A paste keeps those and drops the rest.
3. **Length:** about 20 pages, 60,000 characters.
4. **Drafts saved on the server** every few seconds and follow the student; nothing stays on a shared device; the teacher sees nothing until Send.
5. **Teachers pin comments to passages**; students see them when returned, by Mark Up's rule. A pinned comment counts as grading started.
6. **Any assignment that takes work** also accepts writing. No new setting.

Supersedes "Grades, photos and sign-in on the student page" 8 for typed work. Data stays in Canada; no third-party editor.

### How pinned comments work (2026-11-30)

1. **Select words, or Comment with nothing selected.** With nothing selected it pins to the sentence clicked.
2. **The card has a ✕, no Cancel button.** An empty card goes.
3. **From the Bank fills the field** to edit before saving; Add to Bank keeps a typed comment.
4. **The comment column shows only while there are comments.**
5. **Writing stays at reading size** and reflows, rather than shrinking.
6. **Students see comments tinted and numbered:** under each paragraph on a phone, in a column on a Chromebook, and listed with their quoted words while revising.
7. **The phone reads writing and comments, and adds them.** A tap or long-press selection shows Comment.

## Pronouns suggested by MyEd's Gender (2026-11-29)

1. **M is he/him, F she/her, X they/them.** Anything else suggests nothing; no pronouns reads as they.
2. **A suggestion, never a final answer.** Gender is a legal record, not pronouns; the import shows Pronouns From Gender to change before adding.
3. **Never over pronouns already on file.** A Pronouns column in the file wins.
4. **Gender is not kept.** Only the pronouns are saved.

## Course Percentage locks with Points and Proficiency (2026-11-29)

1. **Locked until Edit.** At rest nothing on the card can be typed in or dragged.
2. **One Edit opens both cards.** Both headers then have Cancel and Save.
3. **Nothing is written before Save.** Cancel puts back what Edit found; leaving with changes asks first.
4. **Save writes both**: categories first, then the markers. If categories can't be saved, nothing is written. A change that moves an ended term's % asks first.
5. **Save Categories is gone.**

## Undo keeps its second send (2026-11-30)

1. **Not built** (Colin, Nov 30: close B4): removing Undo's second send, which alone restores a mark from a tab that is behind. It costs one extra call per undo and loses nothing.
2. **The send stays public**, because the grader's Undo still calls it.

## Write a Bulletin is a blank note, not a dashed box (2026-11-30)

Dashed means a drop target. A solid pale-blue blank note; not grey, which reads as off.

## A long bulletin shows whole when the tile has room (2026-11-30)

1. **A note grows to show its whole message**, up to the room the tile has; notes in a row share the tallest height. Too long even then, it ends in "…".
2. **Short notes do not grow.**
3. **The row's split is unchanged.** Only the room a tile already has is used.

## A Word file becomes writing (2026-11-30)

1. **A .docx is writing.** Wherever students send work, a Word file becomes Write Your Work writing, graded as writing.
2. **On the student's device only.** Nothing about the file goes to a server or service; the .docx is not kept.
3. **The student checks it first.** Check Your Writing says what came across and what was left out.
4. **Files that can't** (Pages, old .doc, macros, a password, over 60,000 characters) say what to do instead.
5. **Teacher Add Work is not in it yet**: it needs a new database function, SQL first. Until then a teacher's Word file says "Save it as a PDF first."

## The App Icon Count (2026-11-30)

1. **Live, by push.** The teacher's number (To Grade) changes while the app is closed.
2. **Count only.** A notification says only a number ("4 to grade"), titled "FullVision": no names, class or title.
3. **Quiet.** One notification at a time, at most one push per phone every 15 minutes, only when the count went up.
4. **Turned on by the person.** Only the App Icon Count switch, in the installed app, asks for permission.
5. **Push is for teachers only.** A student's number is set when they open their page.
