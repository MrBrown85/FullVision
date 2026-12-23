# The Dashboard, Everything It Does

The list the rebuilt Dashboard is held to (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`, point 9). The page is done when every line is ticked on the web and the Mac, each with its own test. Read from the code and tests on 2026-12-22, and all of it a second time on 2026-12-23.

**A change to today's Dashboard adds or edits its line here in the same pull request.**

**Web** and **Mac** take a ✓ when the line works there and a test proves it. **Today's proof** is the test that holds the line now: `e/` is `e2e/` and `u/` is `tests/`. "None found" means a search found no test that holds it, so the new one is likely the first. The proofs were read, not run.

The grader, the Work Wall, Add Work, Class Settings and the Bulletins page open from here and get lists of their own. Colin's calls about this page are in `docs/DECISIONS.md`: "Dashboard cards", "The Dashboard's middle row", "Observations off the Dashboard", "The Dashboard's toolbar and Students bar" and "The Dashboard row fits the screen".

## Opening the Page

| #   | What it does                                                                                                                                                                                    | Today's proof                                                      | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --- | --- |
| A1  | An unknown address opens the Dashboard; the page opens scrolled to the top                                                                                                                      | `e/clean-urls` (the address)                                       |     |     |
| A2  | The Dashboard tab stays lit on the Student page and in Class Settings                                                                                                                           | `e/primary-actions`                                                |     |     |
| A3  | A link can name a class (`course`), which is loaded first, or a part of Class Settings (`manage`); an old link to sentence starters goes to My Sentence Starters                                | `e/clean-urls` (the old link)                                      |     |     |
| A4  | A teacher with no classes gets "No classes yet" with Create a Class and Open Demo Mode                                                                                                          | `e/cm-first-run`                                                   |     |     |
| A5  | An open class that has been archived gives way to the first class that isn't                                                                                                                    | None found                                                         |     |     |
| A6  | Every figure is the year so far; a term picked in Reports never carries over                                                                                                                    | `u/year-to-date-reports` (the change arrow only)                   |     |     |
| A7  | The class menu shows only while the student list is shut; it lists classes in block order, without archived ones                                                                                | `u/dashboard`, `u/course`, `u/picker-courses`, `e/class-picker`    |     |     |
| A8  | Changing class keeps the old class on screen until the new one has loaded                                                                                                                       | None found                                                         |     |     |
| A9  | Search, Show and Sort hold when the class changes and start fresh on each visit: no search, All, Last Name A→Z                                                                                  | None found                                                         |     |     |
| A10 | Class Settings is a tinted button in the toolbar                                                                                                                                                | `e/dashboard-students-bar`                                         |     |     |
| A11 | The class kept on the device is drawn before the sign-in check answers, and can't be used until it does                                                                                         | `e/start-up-saved-list`                                            |     |     |
| A12 | Offline, the page opens from what is on the device                                                                                                                                              | `e/loading-on-demand`, `e/sw-saved-copy-first`                     |     |     |
| A13 | Works in Demo Mode with every part filled in                                                                                                                                                    | `e/clean-urls`, `e/demo-sample-to-grade`                           |     |     |
| A14 | A change from another device or tab redraws the page, but waits while a box is being typed in or the mouse is held down                                                                         | `e/click-after-typing` (in part)                                   |     |     |
| A15 | A search, sort, Show choice, flag, or Cards or Grid redraws only the students                                                                                                                   | `u/dash-students-only`                                             |     |     |
| A16 | In Cards a flag redraws one card and the count, or all the students when Flagged is pressed or the sort is Flagged First. The Grid has no flag to press. Term or Year redraws only Competencies | `e/dashboard-keeps`, `u/dash-students-only` (a flag, then Flagged) |     |     |
| A17 | A new class says "No students yet" with how to add some, has no Students bar, and each part says it is empty in its own words                                                                   | `u/dashboard`, `u/dash-row`, `e/dashboard-row-shapes`              |     |     |
| A18 | Every box is 12 px from the next and lines up with the toolbar                                                                                                                                  | `e/dashboard-row`, `e/page-spacing`                                |     |     |
| A19 | Dark mode: all text is readable                                                                                                                                                                 | `e/contrast`                                                       |     |     |
| A20 | No text is under 12 px, and "Last observed…" is whole on a Dell                                                                                                                                 | `e/dell-text-fit`                                                  |     |     |
| A21 | On an upright iPad the middle row stacks and controls are 44 px high                                                                                                                            | `e/ipad-portrait`                                                  |     |     |
| A22 | In a window as narrow as a phone nothing scrolls sideways                                                                                                                                       | `e/phone-width-desktop-pages`                                      |     |     |

## The Photo Warning

| #   | What it does                                                                                                                                 | Today's proof                                             | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --- | --- |
| B1  | A line above the top bar names a class whose photos go within 30 days because it hasn't been opened for a year, with the date and Open Class | `u/photo-expiry`, `e/photo-expiry`                        |     |     |
| B2  | Soonest first, three at most, then "And N more classes."                                                                                     | `u/photo-expiry`                                          |     |     |
| B3  | Never for the class now open; opening a class clears its line, and an archived one opens in Class Settings                                   | `u/photo-expiry`, `e/photo-expiry` (not the archived one) |     |     |
| B4  | No Dismiss; a failed read shows nothing; Demo Mode asks no server                                                                            | `u/photo-expiry`                                          |     |     |
| B5  | A line that arrives late makes the row below fit itself again                                                                                | `e/dashboard-row`                                         |     |     |

## The Top Bar

| #   | What it does                                                                                                                                                                                                 | Today's proof                                                                  | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | --- | --- |
| C1  | Four cards, each a link, in one row: Class Average, To Grade, Missing and Late, Next Report; three with Send Work or the Student Page off; two across at 900 px or less                                      | `u/to-grade-everywhere` (To Grade only)                                        |     |     |
| C2  | Class Average as the class shows grades (level, letter or both), with the level's word; opens the Gradebook                                                                                                  | `u/grade` (not the link)                                                       |     |     |
| C3  | "▲ 0.3 Since Report 1", green up and red down; no words when nothing changed or no report has ended                                                                                                          | `u/dash-top-bar-d1`, `u/class`, `u/year-to-date-reports`                       |     |     |
| C4  | The change is in levels to one decimal, or in percent in a Letter class, whole or to one decimal as the class rounds                                                                                         | `u/class`                                                                      |     |     |
| C5  | A bar and counts of how many students are at each level, or at each letter in a Letter class; empty ones left out. With no grades yet it says "No scores yet." instead                                       | `u/letter` (not "No scores yet.")                                              |     |     |
| C6  | Resting on a part of the bar lists its students A–Z, inside the card                                                                                                                                         | `u/letter` (the list)                                                          |     |     |
| C7  | To Grade's number is the same here, on the Inbox, on Assignments and in the Gradebook; a group counts once                                                                                                   | `u/to-grade-everywhere`                                                        |     |     |
| C8  | Under it, while anything waits: Not Returned always, even at 0; Groups only when all the work to grade is group work; Revised and Questions only when there are some; Oldest N Days, amber, only from 7 days | `u/to-grade-everywhere`, `u/grader-revision`, `u/reflect-teacher-places`       |     |     |
| C9  | With nothing waiting it says "All Caught Up · N Returned This Week"                                                                                                                                          | `u/to-grade-everywhere`                                                        |     |     |
| C10 | To Grade opens the grader on the first work waiting; with none it scrolls to the Inbox and rings it for a moment; with ⌘ it is a plain link to Assignments                                                   | `e/dashboard-to-grade-starts`, `u/dash-inbox`                                  |     |     |
| C11 | Missing and Late counts work labelled Missing or Late, one for each student and assessment; an empty cell past its due date and a draft are not counted                                                      | `u/missing-labelled`, `u/class` (not drafts)                                   |     |     |
| C12 | Under it: "3 Missing · 2 Late", "All Missing", "All Late" or "Nothing is missing or late."                                                                                                                   | `u/class`, `u/dash-top-bar-d1`                                                 |     |     |
| C13 | Missing and Late opens the class's whole Gradebook, even at zero, and says so to a screen reader                                                                                                             | `e/dashboard-layout`, `u/class`                                                |     |     |
| C14 | Next Report names the first report that hasn't ended, in the school's words, with "N of M ready" (comments approved), a bar and the end date; opens Write Comments                                           | `u/dash-next-report`                                                           |     |     |
| C15 | After the last report it says ended; with no dates it says "No report dates set"                                                                                                                             | `u/dash-next-report`                                                           |     |     |
| C16 | In a window under 760 px tall each card is two short lines, without the bars or the change; Next Report keeps its date                                                                                       | `u/dash-row-fit`, `e/dashboard-row` (the height, not what the cards leave out) |     |     |
| C17 | Words stay inside their cards at 1280 × 800, in a wide font too                                                                                                                                              | `e/dashboard-top-bar`                                                          |     |     |

## How the Middle Row Fits

| #   | What it does                                                                                                                                                                                                                        | Today's proof                              | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| D1  | The row fills the window to 12 px above its foot and is never under 420 px tall, so Students starts below the first view. On a short screen with stacks it runs past the foot, so a stack's page is not under 112 px                | `e/dashboard-row`, `u/dash-row-fit`        |     |     |
| D2  | Competencies is narrow (260 to 340 px) until an assessment dated this term carries a competency, scored or not, drafts aside; then it is a third of the row. With no term it goes by the year. Term or Year never changes its width | `u/dash-row-fit`, `e/dashboard-row-shapes` |     |     |
| D3  | The Inbox (or Recent Assessments) sits over Bulletins; with no Bulletins it has the whole column                                                                                                                                    | `e/dashboard-row`                          |     |     |
| D4  | The stacks, with Coming Up beside them, fill the row from edge to edge when there are enough to fill its columns, shrink a little to show all, and take a second row on a tall screen                                               | `u/dash-row-fit`, `e/dashboard-row-shapes` |     |     |
| D5  | Nothing is cut by the Inbox's edge: a card that doesn't fit whole is left out                                                                                                                                                       | `e/dashboard-row-fit`                      |     |     |
| D6  | "+ N More" beside the switch counts the stacks left out and opens Assignments on To Grade                                                                                                                                           | `e/dashboard-row-shapes` (the count)       |     |     |
| D7  | At 900 px or less the tiles stack, the Inbox, then Bulletins, then Competencies, and nothing scrolls sideways                                                                                                                       | `e/dashboard-row`, `e/ipad-portrait`       |     |     |
| D8  | The row fits itself again when the student list or Help slides, the window or zoom changes, or the fonts arrive                                                                                                                     | `e/panel-motion` (the slides)              |     |     |

## The Inbox

| #   | What it does                                                                                                                                | Today's proof                                                    | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --- | --- |
| E1  | Shows only in a class with its Student Page and Send Work both on; any other class has Recent Assessments there                             | `e/dashboard-inbox`, `u/dash-inbox`                              |     |     |
| E2  | Its header has Inbox, a To Grade and Roll Call switch, Assignments →, and one button at most                                                | `u/dash-inbox`, `u/dash-inbox-stacks`                            |     |     |
| E3  | Opens on To Grade; the view picked is kept for each class, through a reload                                                                 | `u/dash-inbox-stacks`, `e/dashboard-inbox-rollcall` (the reload) |     |     |
| E4  | The button is Start Grading while work waits, Return All N when only graded work is left on more than one assessment, and none in Roll Call | `u/dash-inbox-stacks`                                            |     |     |
| E5  | Switching the view, or opening or closing a stack with a click, redraws the Inbox alone; Escape draws the whole page                        | `e/dashboard-keeps`                                              |     |     |
| E6  | The numbers on the stacks add up to To Grade on the top bar                                                                                 | `u/dash-inbox`, `e/dashboard-inbox`                              |     |     |
| E7  | Each draw asks for new student work, at most once in 30 seconds, and the page draws again if some came in                                   | `u/student-work-server` (the 30 seconds)                         |     |     |
| E8  | A redraw keeps the view, the open stack and the scroll, and asks for no picture twice                                                       | `e/dashboard-inbox` (not the scroll)                             |     |     |
| E9  | Pictures fill in after the tile is drawn; an open stack asks only for the pages in view or close to it                                      | `e/dashboard-inbox-stacks` (the pictures, not which pages ask)   |     |     |
| E10 | A picture that can't load leaves a white sheet and is asked for again at the next draw                                                      | None found                                                       |     |     |
| E11 | Offline it draws from what is on the device                                                                                                 | `e/sw-saved-copy-first`                                          |     |     |
| E12 | Dark mode: every word is readable in each view, with a stack open and with nothing waiting                                                  | `e/contrast`                                                     |     |     |
| E13 | Tiles and stacks glide to their new places in 200 ms; with Reduce Motion they change at once or fade                                        | None found                                                       |     |     |

## The Stacks

| #   | What it does                                                                                                                                                             | Today's proof                                                      | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | --- | --- |
| F1  | One stack for each assessment with work to grade, in order of its oldest waiting work, the newest of those first                                                         | `u/dash-inbox-model`, `u/dash-inbox-queue` (newest first)          |     |     |
| F2  | Its number is the pieces of work waiting, a pair or group once; more sheets show behind as it grows, four at most                                                        | `u/dash-inbox-stacks`, `u/dash-inbox-queue`                        |     |     |
| F3  | The top sheet is the first page of the newest work; work handed in on paper shows the student's name                                                                     | `u/dash-inbox-model`, `e/dashboard-inbox-stacks`                   |     |     |
| F4  | Says Late when any of its waiting work is late                                                                                                                           | `u/dash-inbox-queue`, `u/dash-inbox-model`                         |     |     |
| F5  | A blue dot when a student sent work since the last look, never for work the teacher added or on a first look; a look ends on leaving the page or changing class          | `u/dash-inbox-model`, `u/dash-inbox` (not when a look ends)        |     |     |
| F6  | A title opens the Work Wall, on a stack open or closed and on a graded pile                                                                                              | `u/dash-inbox`, `e/dashboard-inbox` (both a closed stack)          |     |     |
| F7  | Start Grading opens the grader on the first stack's oldest work, with every other stack after it; closing it draws the Dashboard again                                   | `u/dash-inbox-stacks` (one stack only), `e/dashboard-inbox-stacks` |     |     |
| F8  | Inside a stack, work is graded in the order it was sent, oldest first; work with no send time goes last                                                                  | `u/dash-inbox-model`                                               |     |     |
| F9  | A stack of recordings shows a play mark, a waveform and the time to listen, "About 3 Min"                                                                                | `e/assign-recording`, `e/demo-recordings-waiting`                  |     |     |
| F10 | Groups asking to work together are a card before the stacks with See N Groups, even with nothing to grade; it goes once all are answered and hides while a stack is open | `e/teacher-groups` (not the hiding)                                |     |     |
| F11 | A screen reader hears the title, how many to grade, new work and late                                                                                                    | `u/dash-inbox-stacks`                                              |     |     |
| F12 | Opened from a later stack, the grader goes on to the stacks after it, then those before                                                                                  | None found                                                         |     |     |
| F13 | Groups asking have one card for each assessment, with up to three students' initials, the title and how many groups                                                      | `e/teacher-groups` (one card)                                      |     |     |

## A Stack Spread Open

| #   | What it does                                                                                                                                    | Today's proof                                                                 | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --- | --- |
| G1  | A click spreads the stack open where it stands; Close or Escape shuts it                                                                        | `e/dashboard-inbox-stacks`                                                    |     |     |
| G2  | The focus goes to the first page on opening and back to the stack on closing                                                                    | `e/dashboard-inbox-stacks`                                                    |     |     |
| G3  | One page for each piece of work, oldest first: the name ("A and B", "A and 2 more"), the time sent, Late, and how many pages when more than one | `u/dash-inbox-stacks`, `u/dash-inbox-queue` (not two names or the page count) |     |     |
| G4  | The time reads "Thu 1:05 pm" in the class's time zone, then "Nov 3, 1:05 pm" after six days                                                     | `u/dash-inbox`                                                                |     |     |
| G5  | A click on a page opens the grader on that student, then the rest of the stack, then the other stacks                                           | `u/dash-inbox-stacks` (one stack only), `e/dashboard-inbox-stacks`            |     |     |
| G6  | After the pages, Not In with its count and names in class-list order; its heading opens Roll Call on that assessment                            | `u/dash-inbox-stacks`, `u/dash-inbox-queue`                                   |     |     |
| G7  | A Not In name opens a menu, Handed In on Paper and Add a Scan or Photo; Escape shuts the menu and leaves the stack open                         | `e/dashboard-inbox-stacks`                                                    |     |     |
| G8  | It stays open through a redraw, and shuts itself when all its work is graded                                                                    | `u/dash-inbox-stacks`, `u/dash-inbox`                                         |     |     |
| G9  | One stack is open at a time; the others stay beside it in order, and a click on another opens that one instead                                  | `e/dashboard-inbox-stacks`                                                    |     |     |
| G10 | While a stack is open, Coming Up goes and the graded piles sit in a green box at the right                                                      | None found                                                                    |     |     |
| G11 | Handed In on Paper from an open stack takes the name out of Not In and adds a page to the stack                                                 | `e/dashboard-inbox-stacks`                                                    |     |     |

## Return From the Inbox

| #   | What it does                                                                                                                                    | Today's proof                                                                                                                                     | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --- | --- |
| H1  | Graded work not yet returned is a face-down pile with a tick, its count, its title and Return N, only in a class that holds grades until Return | `u/dash-inbox-stacks`, `u/dash-inbox-queue`                                                                                                       |     |     |
| H2  | Return N asks first, then the Dashboard draws again                                                                                             | `u/grader-queue` (the question and the return), `u/dash-inbox-stacks` and `e/dashboard-inbox-stacks` (the draw after, with the question replaced) |     |     |
| H3  | Return All N asks once for every pile                                                                                                           | `u/dash-inbox-stacks` (asks once)                                                                                                                 |     |     |
| H4  | Return N is solid green beside stacks and outlined when only piles are left                                                                     | None found                                                                                                                                        |     |     |

## Questions From Students

| #   | What it does                                                                                                                                                                                                                                                                                                                                | Today's proof                                                                       | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --- | --- |
| J1  | Each question waiting is a line at the top of the Inbox, in both views: the student, the assessment, their own words, and Answer                                                                                                                                                                                                            | `u/reflect-teacher-places` (in To Grade)                                            |     |     |
| J2  | Two lines at most, then "+ N More Questions"; in a short tile one line, then only "N Questions From Students →"                                                                                                                                                                                                                             | `u/dash-row-fit`                                                                    |     |     |
| J3  | The oldest question is first, and "+ N More Questions" opens the first one not shown                                                                                                                                                                                                                                                        | None found                                                                          |     |     |
| J4  | Answer opens the grader on that student and assessment alone; closing it draws the Dashboard again                                                                                                                                                                                                                                          | `u/reflect-teacher-places`                                                          |     |     |
| J5  | A follow-up after an answer waits again, in its own words                                                                                                                                                                                                                                                                                   | `u/reflect-teacher-places` (on the Learner Profile)                                 |     |     |
| J6  | No question shows with Reflect on Feedback off; one answer clears it here, in the Gradebook and on the Learner Profile                                                                                                                                                                                                                      | `e/questions-from-students` (the card, not the Inbox's line)                        |     |     |
| J7  | A class with no Inbox has a Questions From Students card instead, with its count and one line of explanation: questions from all the teacher's classes that aren't archived, oldest first, each with the student, the assessment, the class, the day asked, the whole question and Answer in the Grader. With none waiting there is no card | `u/reflect-teacher-places`, `e/questions-from-students` (both one class's question) |     |     |
| J8  | The whole question line can be pressed, not only Answer                                                                                                                                                                                                                                                                                     | None found                                                                          |     |     |

## Quizzes in the Inbox

| #   | What it does                                                                                                                                                                                | Today's proof                               | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --- | --- |
| K1  | A quiz with answers waiting is one stack with marks drawn on its sheet; its number is the students waiting                                                                                  | `u/quiz-to-grade`, `e/dashboard-inbox-quiz` |     |     |
| K2  | Under the title it says "N to Assess", or Ready to Confirm when only levels wait                                                                                                            | `u/quiz-to-grade`                           |     |     |
| K3  | A click on the stack or its title opens the quiz in its card on Assignments                                                                                                                 | `e/dashboard-inbox-quiz`                    |     |     |
| K4  | It has the new-work dot, is placed by the oldest of its waiting students' latest tries, and never goes ahead of a stack with late work                                                      | `u/quiz-to-grade`, `e/quiz-g8-fixes`        |     |     |
| K5  | Quizzes are not in Start Grading's round; when only quizzes wait it opens the first one                                                                                                     | `u/quiz-to-grade` (the round only)          |     |     |
| K6  | Signed in, quiz answers are read as To Grade draws a stack, a graded pile or a group's card, a known quiz again at a draw 2 minutes or more later, and the page draws again as each arrives | `u/quiz-to-grade-review` (how often)        |     |     |

## Roll Call

| #   | What it does                                                                                                                                                                                                                                                                                                             | Today's proof                                                                           | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | --- | --- |
| L1  | The whole class for one assessment, in class-list order, read down four columns, fewer in a narrow tile; a long class scrolls inside the tile                                                                                                                                                                            | `e/dashboard-inbox-rollcall` (the columns; the order only against Roll Call's own list) |     |     |
| L2  | Starts on the newest assessment with work to grade, else the newest; the one picked is kept for the class                                                                                                                                                                                                                | `u/dash-inbox-rollcall`, `e/dashboard-inbox-rollcall`                                   |     |     |
| L3  | The left arrow steps to the newer assessment and the right to the older, and each is off at its end                                                                                                                                                                                                                      | `u/dash-inbox-rollcall`, `e/dashboard-inbox-rollcall`                                   |     |     |
| L4  | The title opens a list of every assessment that takes work or has some in, newest first, with how many are to grade                                                                                                                                                                                                      | `u/dash-inbox-rollcall`, `e/dashboard-inbox-rollcall` (not the counts)                  |     |     |
| L5  | To Grade, Returned and Not In each show a count, left out at 0; a press picks those students out and a second press clears it                                                                                                                                                                                            | `u/dash-inbox-rollcall`, `e/dashboard-inbox-rollcall`                                   |     |     |
| L6  | Each student is marked To Grade, Returned (a tick) or Not In; graded but not returned, grading begun, or Excused, is plain. A revision asked for and not in yet stays Returned, and one sent in is To Grade again. A student marked Missing with nothing in is Not In, but one graded or returned with nothing in is not | `u/dash-inbox-rollcall` (not revisions, or a grade with nothing in)                     |     |     |
| L7  | Resting on a name, or a screen reader, gives the state in words: To Grade, Assessed, "Assessed, returned", Missing, Not In Yet or Excused, then On Paper, Late and "with" the group-mates                                                                                                                                | `u/dash-inbox-rollcall` (To Grade, Missing and Not In Yet)                              |     |     |
| L8  | A click on a student not marked Not In opens the grader there, and the focus comes back to that name after                                                                                                                                                                                                               | `e/dashboard-inbox-rollcall`                                                            |     |     |
| L9  | A click on a Not In student opens Handed In on Paper and Add a Scan or Photo; Escape or a click outside shuts it, and the arrow keys move in it                                                                                                                                                                          | `e/dashboard-inbox-rollcall`                                                            |     |     |
| L10 | Handed In on Paper saves at once and moves the student out of Not In; a save that fails shows only on the sync dot                                                                                                                                                                                                       | `u/dash-inbox-rollcall`, `e/dashboard-inbox-rollcall` (not the failure)                 |     |     |
| L11 | The names are one Tab stop, and the arrow keys, Home and End move among them                                                                                                                                                                                                                                             | `u/dash-inbox-rollcall` (the Tab stop)                                                  |     |     |
| L12 | A redraw keeps the scroll, the students picked out, an open menu and which name Tab lands on                                                                                                                                                                                                                             | None found                                                                              |     |     |
| L13 | With no assessment to show it says "Nothing is taking work yet."                                                                                                                                                                                                                                                         | None found                                                                              |     |     |
| L14 | There is no Mark Missing here, since Missing can change a grade                                                                                                                                                                                                                                                          | `e/dashboard-inbox-rollcall` (the menu's two items)                                     |     |     |
| L15 | From Roll Call the grader goes on through everyone who is not marked Not In and not Excused, in class-list order, so also a student with a grade and nothing handed in. An Excused student opens alone                                                                                                                   | None found                                                                              |     |     |
| L16 | Add a Scan or Photo opens the grader on that student, then the others not in                                                                                                                                                                                                                                             | `e/dashboard-inbox-stacks` (the student only)                                           |     |     |

## Nothing to Grade

| #   | What it does                                                                                                                                                                                                                                   | Today's proof                                              | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | --- | --- |
| M1  | In To Grade, with nothing to grade, return or answer and no group asking, the Inbox is one 64 px line: the switch, All Caught Up, Add Work and Assignments →, and Bulletins takes the room. Roll Call stays a full tile                        | `e/dashboard-inbox-empty`, `u/dash-inbox-targets`          |     |     |
| M2  | The line names up to two assessments still taking work with someone not in, the latest assigned first, "Light Lab 16 Not In"; a click opens Roll Call on it                                                                                    | `e/dashboard-inbox-empty`, `u/dash-inbox-targets`          |     |     |
| M3  | When they don't fit, a title is cut and then the last one left out; the count is never cut                                                                                                                                                     | `e/dashboard-inbox-empty`                                  |     |     |
| M4  | Add Work opens the tile on a choice of assessments; Close or Escape shuts it and the focus goes back to Add Work                                                                                                                               | `e/dashboard-inbox-empty`, `u/dash-inbox-targets`          |     |     |
| M5  | With no Bulletins under it the tile keeps its full height and the choices are always there                                                                                                                                                     | `e/dashboard-inbox-empty`, `u/dash-inbox-targets`          |     |     |
| M6  | With nothing to grade but a question waiting, the question sits over All Caught Up, a place to drop with Choose Files…, Choose a Folder… and Split a Scan…, and "Next taking work: Light Lab, open until Fri · 16 not in yet" with Work Wall → | `u/dash-inbox-drop` (not the question over it, or the day) |     |     |
| M7  | There, Add Work For picks the assessment, three at most, with the next one due chosen                                                                                                                                                          | `u/dash-inbox-drop`                                        |     |     |
| M8  | There, with no assessment taking work, it says "No assessment is taking work."                                                                                                                                                                 | None found                                                 |     |     |

## Dropping Files on the Inbox

| #   | What it does                                                                                                                                                                                                      | Today's proof                                                     | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | --- |
| N1  | In To Grade, files held over the tile show a target for each assessment taking work, the latest assigned first, seven at most, each with its Not In count, and its date if two share a title                      | `u/dash-inbox-targets`, `u/dash-inbox-drop-shown` (not the seven) |     |     |
| N2  | A drop on a target opens Add Work for the Class on that assessment with the files in it; a drop between targets does nothing                                                                                      | `e/dashboard-inbox-empty`, `u/dash-inbox-targets`                 |     |     |
| N3  | A click on a target opens Add Work for the Class with no files                                                                                                                                                    | `u/dash-inbox-targets`, `e/dashboard-inbox-empty`                 |     |     |
| N4  | Another Assessment goes to Assignments. It is hidden when held files open the choices, but stays when they were already open or there are no Bulletins                                                            | `e/dashboard-inbox-empty`, `u/dash-inbox-targets`                 |     |     |
| N5  | In Roll Call one cover names where the files will go: the newest assessment taking work, or with nothing to grade the next one due                                                                                | `u/dash-inbox-drop`, `e/dashboard-inbox-drop`                     |     |     |
| N6  | With nothing taking work, Roll Call's cover says the files have nowhere to go, and takes none                                                                                                                     | `u/dash-inbox-drop`                                               |     |     |
| N7  | If the assessment stopped taking work in the meantime, nothing opens and the tile says so                                                                                                                         | `u/dash-inbox-targets`, `u/dash-inbox-drop-shown`                 |     |     |
| N8  | A dropped folder arrives with all its files, and nothing is saved until Add Work is pressed there                                                                                                                 | `e/dashboard-inbox-drop`                                          |     |     |
| N9  | A file dropped elsewhere on the page or on the student list is refused, so the browser doesn't open it (only in a class with an Inbox, and not on the toolbar); the grader and other file boxes still take theirs | `e/dashboard-inbox-drop`, `u/dash-inbox-drop-shown`               |     |     |
| N10 | Dragged text, or a picture dragged from the page, is never taken                                                                                                                                                  | `u/dash-inbox-drop-shown`, `e/dashboard-inbox-drop`               |     |     |
| N11 | The targets and the cover go however the drag ends, and never stick                                                                                                                                               | `u/dash-inbox-drop-shown`, `e/dashboard-inbox-drop` (the cover)   |     |     |

## Coming Up and Recent Assessments

| #   | What it does                                                                                                                                                                                                                                                | Today's proof                                                  | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --- | --- |
| P1  | In the Inbox, Coming Up is a pale card for each assessment taking work and due today or later, nearest first, in the columns the stacks leave empty: "N of M in" over a bar, the title and the due date                                                     | `e/dashboard-row-shapes` (not the counts)                      |     |     |
| P2  | Eight at most, never one that already has a stack or a graded pile, behind a thin line and a label; a card opens the assignment                                                                                                                             | `e/dashboard-row-shapes` (the cards)                           |     |     |
| P3  | A class with no Inbox has Recent Assessments, with Assignments →: newest first, drafts left out, up to 12 and as many as fit, "N of M assessed" (a score or feedback), each a link to the assignment. With none it says "No assessments in this class yet." | `u/dash-row`, `e/dashboard-row`, `u/dash-row-fit` (not the 12) |     |     |
| P4  | With Send Work off, Coming Up under them lists the next three due today or later, nearest first, even one already listed above, and is gone when none is due                                                                                                | `u/dash-coming-up`, `e/dashboard-row-shapes`                   |     |     |
| P5  | With Send Work off it says photos of work can be sent once it is on, with a link to Class Settings                                                                                                                                                          | `u/dash-row`                                                   |     |     |

## Competencies: the Tile

| #   | What it does                                                                                                                                                                    | Today's proof                                                                          | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --- | --- |
| Q1  | Curricular and Core are two pages of one tile; the hidden page takes no focus                                                                                                   | `e/dashboard-row`                                                                      |     |     |
| Q2  | The pages slide sideways; with Reduce Motion they fade in place                                                                                                                 | None found                                                                             |     |     |
| Q3  | Arrow keys, Home and End move between the two tabs and keep the focus                                                                                                           | `e/dashboard-row`, `u/dash-row`                                                        |     |     |
| Q4  | The page picked is kept for each class on this computer; Curricular at first                                                                                                    | `e/dashboard-row`, `u/dash-row`                                                        |     |     |
| Q5  | A switch, the term's own name then Year, sets what is counted on both pages and starts on the term; with no terms, or today in none, there is no switch and the year is counted | `u/dash-competencies-pages`                                                            |     |     |
| Q6  | Term or Year is kept for each class on this computer, and the focus stays on the button                                                                                         | `e/dashboard-competencies`, `e/dashboard-keeps`                                        |     |     |
| Q7  | "Gradebook →" on Curricular and "Assignments →" on Core open those pages for this class                                                                                         | `u/dash-competencies-pages`, `e/dashboard-competencies` (the words, not where they go) |     |     |
| Q8  | Nothing runs past the tile in a small window or a wide font                                                                                                                     | `e/dashboard-competencies`, `e/dashboard-row`                                          |     |     |
| Q9  | A long list scrolls inside the tile, with a fade at its foot only while there is more below; arrow keys scroll it                                                               | `e/dashboard-competencies`, `e/dashboard-class-shapes` (not the keys)                  |     |     |
| Q10 | On an upright iPad everything in it but the ticks and the names under Not Assessed is 44 px to press                                                                            | `e/ipad-portrait`                                                                      |     |     |
| Q11 | The count's heading is Assessed on Curricular and Tagged on Core                                                                                                                | `u/dash-competencies-pages`, `e/dashboard-competencies` (Tagged)                       |     |     |

## Competencies: Curricular

| #   | What it does                                                                                                                               | Today's proof                                           | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | --- | --- |
| R1  | One row for each competency with an assessment in the period, in the class's own order, folder by folder                                   | `u/dash-competencies-pages`                             |     |     |
| R2  | Folder names show only when more than one set has rows; loose ones come under Other Competencies                                           | `u/dash-competencies-pages`, `e/dashboard-class-shapes` |     |     |
| R3  | The number is how many assessments carry the competency, scored or not; drafts are left out, and work with no date counts only in the year | `u/dash-competencies-pages`                             |     |     |
| R4  | A count of 1 is amber                                                                                                                      | `e/dashboard-competencies`, `u/dash-competencies-pages` |     |     |
| R5  | A competency's name opens the Gradebook with only the assessments that carry it                                                            | None found                                              |     |     |
| R6  | A long name is cut with "…" on one line, its count beside it                                                                               | `e/dashboard-competencies` (one line)                   |     |     |
| R7  | One tick for each student in their level's colour: strongest first, class-list order within a level, no mark last and hollow               | `u/dash-competencies-pages`, `e/dashboard-competencies` |     |     |
| R8  | The ticks share the row's full width, 12 px tall, and answer a press 6 px above or below                                                   | None found                                              |     |     |
| R9  | A screen reader hears each tick as a button, "Cy Eng, Extending" or "Di Fox, No Mark Yet"                                                  | `u/dash-competencies-pages`                             |     |     |
| R10 | On the term, levels are the year so far at the term's end; later work does not move them                                                   | `u/dash-competencies-pages`                             |     |     |
| R11 | A tick has a dark ring while pointed at or open, never cut by the list's edge                                                              | `e/dashboard-competencies-ring` (pointed at)            |     |     |
| R12 | A coloured tick opens the list of students at that level; a hollow one opens that student's page on Competencies                           | `e/dashboard-competencies` (coloured only)              |     |     |
| R13 | "3 Not Assessed This Term" (or This Year) ends the list and opens to the names; it is gone when all are assessed                           | `u/dash-competencies-pages`, `e/dashboard-competencies` |     |     |
| R14 | One of those names opens the New Assessment form with only that competency ticked                                                          | `e/dashboard-competencies`                              |     |     |
| R15 | With nothing to list: "No competencies in this class yet." or "Nothing assessed this term yet."                                            | `u/dash-competencies-pages`                             |     |     |
| R16 | The open Not Assessed line (Not Tagged on Core) stays open through a redraw and shuts on a change of class; opening it scrolls to the end  | `e/dashboard-competencies` (the redraw)                 |     |     |

## Competencies: Core

| #   | What it does                                                                                        | Today's proof                                           | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --- | --- |
| S1  | Each Core Competency tagged in the period with its count, most tagged first                         | `u/dash-competencies-pages`                             |     |     |
| S2  | A plain dark bar shows each count against the most tagged; no ticks and no amber                    | `e/dashboard-competencies`, `u/dash-competencies-pages` |     |     |
| S3  | "2 Not Tagged This Term" opens to plain names; with none tagged, "Nothing is tagged this term yet." | `u/dash-competencies-pages`, `e/dashboard-competencies` |     |     |

## The List of Students at One Level

| #   | What it does                                                                                                                                            | Today's proof                                                                           | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --- | --- |
| T1  | Its heading is the competency, the level and how many: "Inquiry · Proficient · 5"                                                                       | `u/dash-competencies-pages`, `e/dashboard-next-steps` (both the level only)             |     |     |
| T2  | "Shared next step: …" for that level from the curriculum bank; left out at Extending or when the competency isn't from the bank                         | `e/dashboard-next-steps` (not Extending)                                                |     |     |
| T3  | Each student is a chip in the level's colour: first name, last initial, and their value as the class shows grades, lowest first                         | None found                                                                              |     |     |
| T4  | A chip opens that student's page on Competencies; "Open These Students in Gradebook →" opens only those students and only that competency's assessments | `e/gradebook-toolbar` (the students, from a typed link)                                 |     |     |
| T5  | One list at a time; opening moves the focus into it; the same tick closes it                                                                            | `u/dash-competencies-pages`, `e/dashboard-competencies`                                 |     |     |
| T6  | Escape, × or tabbing out closes it and returns the focus to the tick; a click elsewhere just closes it                                                  | `e/dashboard-competencies` (not × or the click), `e/dashboard-next-steps` (× closes it) |     |     |
| T7  | It sits under its tick, else above, else beside the tile, always inside the window, and scrolls inside when long                                        | `e/dashboard-competencies` (inside the window)                                          |     |     |
| T8  | It stays open when the page redraws, and closes if no one is at that level any more                                                                     | `u/dash-competencies-pages` (stays open)                                                |     |     |

## Bulletins: When They Show

| #   | What it does                                                                                                                                                  | Today's proof                                                                                                                                      | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --- | --- |
| U1  | Until the server has answered for the class there is no tile and no message, and the Inbox has the whole column; offline after a reload too                   | `u/dash-bulletins`, `e/dashboard-bulletins-late`                                                                                                   |     |     |
| U2  | A late answer redraws the row once, keeping the scroll and focus, and waits while the grader or anything in the row is open, or a file is held over the Inbox | `e/dashboard-bulletins-late`, `u/dash-bulletins` (once, an open list, and a file held over Roll Call's cover; not To Grade, where it doesn't wait) |     |     |
| U3  | Asks for new ones every 30 seconds while the page is showing                                                                                                  | `e/dashboard-bulletins-late`                                                                                                                       |     |     |
| U4  | A failed read keeps what was showing and says nothing                                                                                                         | `e/dashboard-bulletins-late`, `u/dash-bulletins`                                                                                                   |     |     |
| U5  | A change redraws only this tile, and never while the focus is in it                                                                                           | None found                                                                                                                                         |     |     |
| U6  | With nothing posted it is one 56 px strip (300 px tall where the tiles stack): "Nothing Posted Yet", Write a Bulletin and Open Bulletins →                    | `e/dashboard-bulletins-tile`, `u/dash-bulletins`                                                                                                   |     |     |
| U7  | With the Student Page off the strip says students can't see Bulletins until it is on, with Class Settings →                                                   | `u/dash-bulletins`                                                                                                                                 |     |     |

## Bulletins: What Each One Says

| #   | What it does                                                                                                                                                                                                               | Today's proof                                                                                        | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --- | --- |
| V1  | The pinned one first, then the newest, five at most; a pin counts through its last day                                                                                                                                     | `u/dash-bulletins`                                                                                   |     |     |
| V2  | Labelled Reminder (amber, with a pin), Announcement or Photo, then the whole message; with no words, the link's name, "A photo" or the file's name. On notes, an announcement and a photo shown as a picture have no label | `u/dash-bulletins`                                                                                   |     |     |
| V3  | The time: Just Now for a minute, "10:15" today, Yesterday, "Mon" within six days, then "Mon, Nov 9"                                                                                                                        | `u/dash-bulletins`                                                                                   |     |     |
| V4  | "Seen by 24 of 26", "Seen by All 26" or "Not Seen Yet"                                                                                                                                                                     | `u/dash-bulletins`                                                                                   |     |     |
| V5  | "Not Sent Yet" while it waits to send, "Didn't Finish Uploading" if its file stopped                                                                                                                                       | `u/dash-bulletins`                                                                                   |     |     |
| V6  | Its words open Bulletins at that one; Seen by opens it with its list open; Write a Bulletin opens the page with the box open                                                                                               | `e/dashboard-bulletins-tile`                                                                         |     |     |
| V7  | A new one is there on coming back, under the pinned one; one deleted offline is gone at once                                                                                                                               | `e/dashboard-bulletins-tile` (a new one), `u/photo-queue-bulletin` (the delete, not the tile)        |     |     |
| V8  | Says "26 can see it, 1 page paused" or "No one can see it yet"; on notes, only when a page is paused or no one can. Rows leave it out at 560 px or less                                                                    | `u/dash-bulletins` (the paused words), `e/dashboard-bulletins-tile` (nothing shows when all is well) |     |     |
| V9  | A screen reader hears the kind, the end day, the whole message and the full time                                                                                                                                           | `u/dash-bulletins`, `e/dashboard-bulletins-tile`                                                     |     |     |
| V10 | Tab order follows the screen                                                                                                                                                                                               | `e/dashboard-bulletins-tile`                                                                         |     |     |
| V11 | Seen by answers a press at least 24 px tall, 44 px on an iPad                                                                                                                                                              | `e/dashboard-bulletins-tile`, `e/ipad-portrait`                                                      |     |     |

## Bulletins: Rows and Notes

| #   | What it does                                                                                                                                                                                    | Today's proof                                                     | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | --- |
| W1  | Rows under 580 px across, inside the tile's padding, and notes from 580 px; it changes as the tile changes size                                                                                 | `e/dashboard-bulletins-tile`                                      |     |     |
| W2  | Only whole rows, two lines of words each; the label goes at 560 px and the time at 430 px, never Seen by                                                                                        | `e/dashboard-bulletins-tile` (at 390, not what goes)              |     |     |
| W3  | Notes are pinned paper, each a little tilted; a reminder is yellow with "Until Thu"                                                                                                             | `e/dashboard-bulletins-tile`, `u/dash-bulletins`                  |     |     |
| W4  | With the tiles side by side, as many notes as fit at 240 px or more across; the rest are "+ 1 More" beside the title. Where the tiles stack, two notes, or three from 860 px, and no "+ 1 More" | `e/dashboard-bulletins-tile`                                      |     |     |
| W5  | With room to spare the next place is a blank blue note, Write a Bulletin; with every column full there is none. Where the tiles stack, a slim one is always there                               | `e/dashboard-bulletins-tile`                                      |     |     |
| W6  | With the tiles side by side, notes are up to 168 px tall; a longer message makes them all taller, up to the tile's room, then ends in "…". Where the tiles stack, each note has its own height  | `e/dashboard-bulletins-tile`                                      |     |     |
| W7  | A photo with no words shows the photo on its note                                                                                                                                               | `e/dashboard-bulletins-tile`                                      |     |     |
| W8  | Nothing is cut or overlaps on short laptops or an iPad; tilted corners, pins and shadows stay whole                                                                                             | `e/dashboard-bulletins-short`, `e/dashboard-bulletins-notes-edge` |     |     |
| W9  | A note straightens and lifts when pointed at; in dark mode it stays light paper with dark words                                                                                                 | None found                                                        |     |     |

## The Students Bar

| #   | What it does                                                                                                                            | Today's proof                                                                                   | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --- | --- |
| X1  | Students and their count, Cards or Grid, Search, Show and Sort, in one row on a laptop; it wraps cleanly when narrow and in a wide font | `e/dashboard-students-bar`                                                                      |     |     |
| X2  | Cards or Grid is kept for the teacher on every computer                                                                                 | `u/class`                                                                                       |     |     |
| X3  | Search by shown, first or last name or student number; the focus and cursor stay put                                                    | `e/dashboard-students-bar`, `u/dash-students-only` (a first name only; not the focus or cursor) |     |     |
| X4  | Show is All or Flagged, with a count of the flagged; a second press lets go                                                             | `e/dashboard-students-bar`                                                                      |     |     |
| X5  | Resting on Flagged dims the rest, in Cards and in Grid                                                                                  | `e/dashboard-students-bar`                                                                      |     |     |
| X6  | Sort: Last Name or First Name A→Z or Z→A, Overall High→Low or Low→High, Flagged First                                                   | `e/dashboard-students-bar`                                                                      |     |     |
| X7  | Overall sorts by course percent in a Letter class and by level in the others                                                            | `u/dashboard`                                                                                   |     |     |
| X8  | A student with no grade goes last both ways                                                                                             | None found                                                                                      |     |     |
| X9  | Cards slide to their new places after a sort, or fade with Reduce Motion                                                                | `u/dash-slide-cards` (the slide)                                                                |     |     |
| X10 | "No matches" with "Try adjusting your search or filters." when nobody fits                                                              | `u/dashboard`                                                                                   |     |     |

## A Student's Card

| #   | What it does                                                                                                                                                                                                                                                                                                                                         | Today's proof                                 | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --- | --- |
| Y1  | Picture with initials in the student's own colour, and the full name on up to two lines, whole when pointed at                                                                                                                                                                                                                                       | `u/dash` (pointed at)                         |     |     |
| Y2  | Designation, IEP and MOD tags; the designation says its meaning when pointed at                                                                                                                                                                                                                                                                      | None found                                    |     |     |
| Y3  | Overall as the class shows grades, with ○ ◐ ● or ◆ (no shape in a Letter class), or "—"                                                                                                                                                                                                                                                              | `u/dash`, `u/grade`                           |     |     |
| Y4  | An arrow, Rising, Falling or Steady: the later half of the marks on competencies against the earlier half, on a change over 0.2 of a level; with an odd number the middle mark is in the later half. Under four marks it is Steady; an assessment counts once for each competency it carries; Excused, and work in a category worth 0%, are left out | `u/dash` (not 0% work or an odd number)       |     |     |
| Y5  | A strip of labelled chips, one for each folder or loose competency, or thin bars from nine up; each code is different from the rest                                                                                                                                                                                                                  | `u/dash`                                      |     |     |
| Y6  | Pointing at a chip names it with its level, or "Not assessed yet"; a folder says how many of its competencies have work and how it counts                                                                                                                                                                                                            | `u/dash`                                      |     |     |
| Y7  | The three newest observation types as dots, and "Last observed N days ago", amber from 21 days, or "No observations yet", with how many in all                                                                                                                                                                                                       | `u/dashboard`                                 |     |     |
| Y8  | ⚠ with how many pieces are labelled Missing, and "N not assessed"                                                                                                                                                                                                                                                                                    | `u/missing-labelled`, `u/dash`                |     |     |
| Y9  | The flag is 22 px, turns on and off with one press, saves to the account and puts a red bar on the card's edge                                                                                                                                                                                                                                       | `e/dashboard-layout` (its size)               |     |     |
| Y13 | A flag shows at once beside the name in the student list too                                                                                                                                                                                                                                                                                         | None found                                    |     |     |
| Y10 | A click on the card opens the student, on the chips Competencies, on the observation line Evidence                                                                                                                                                                                                                                                   | `e/student-tabs`                              |     |     |
| Y11 | The name is a link, so ⌘ opens it in a new tab; the name, chips and flag take the keyboard. From nine folders or competencies up the thin bars don't                                                                                                                                                                                                 | `u/dash` (chips are buttons and bars are not) |     |     |
| Y12 | Four cards across, three at 960 px or less, one at 768 px or less                                                                                                                                                                                                                                                                                    | None found                                    |     |     |

## The Grid

| #   | What it does                                                                                                                                   | Today's proof                                                     | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | --- |
| Z1  | A row for each student that Search and Show let through; if none, the cards' message shows instead                                             | `u/dash-students-only` (the rows)                                 |     |     |
| Z2  | Columns: Student, Overall, one for each folder, one for each loose competency, Last Observed                                                   | None found                                                        |     |     |
| Z3  | A heading's full name shows when pointed at, with "Each competency counts on its own." for a folder not counted as one                         | `u/folders-count-as-one` (the words)                              |     |     |
| Z4  | Above each competency, four small bars with how many of the whole class are at each level; a search doesn't change them; not in a Letter class | None found                                                        |     |     |
| Z5  | Overall and each competency show the value as the class shows grades, tinted by level, with its shape (no shape in a Letter class), or "—"     | None found                                                        |     |     |
| Z6  | Last Observed says None Yet, Today, Yesterday or "12 days ago"; amber at None Yet and from 21 days                                             | None found                                                        |     |     |
| Z7  | The foot row, Class Avg, is always the whole class's, in every column but Last Observed                                                        | `u/class-average-percents` (a Letter class's figure, not the row) |     |     |
| Z8  | A key to the shapes sits under the table, in the class's own level order; not in a Letter class                                                | None found                                                        |     |     |
| Z9  | Every heading sorts, and a second press turns the order round; ↑ or ↓ marks it and a screen reader hears which                                 | `u/dash-students-only` (Student only)                             |     |     |
| Z10 | First press: Student A→Z, Overall and competencies highest first, Last Observed longest ago first; the focus stays on the heading              | None found                                                        |     |     |
| Z11 | No mark goes last both ways; never observed goes first in Longest Ago First; ties in a competency or Last Observed go by last name             | None found                                                        |     |     |
| Z12 | The Sort menu follows a heading, with its own line such as "Questioning High→Low", and the sort holds between Cards and Grid                   | `u/dashboard` (the menu)                                          |     |     |
| Z13 | Only the name is a link, to the student's page                                                                                                 | None found                                                        |     |     |
| Z14 | A wide table scrolls sideways in its own box, not the page                                                                                     | None found                                                        |     |     |
| Z15 | Names are the first name and last initial, "Noor K."                                                                                           | `u/dashboard`                                                     |     |     |

## What It Remembers

| Setting                                                              | Kept for                                               |
| -------------------------------------------------------------------- | ------------------------------------------------------ |
| `studentView`, in the teacher's dashboard preferences: Cards or Grid | The teacher, on every computer                         |
| `fv-dash-inbox-view:<class>`: To Grade or Roll Call                  | This device, for each class                            |
| `fv-dash-inbox-rollpiece:<class>`: the assessment Roll Call shows    | This device, for each class                            |
| `fv-dash-inbox-seen:<class>`: the last look, for the blue dots       | This device, for each class                            |
| `fv-quiz-seen-<class>`: which assessments are quizzes                | This device, for each class                            |
| `fv-dash-comp-page:<class>`: Curricular or Core                      | This device, for each class                            |
| `fv-dash-comp-span:<class>`: the term or the year                    | This device, for each class                            |
| Search, Show, Sort, the open list of students                        | This visit only                                        |
| The open stack                                                       | Until another class is shown or the page reloads       |
| The open Not Assessed or Not Tagged line                             | Until another class is shown or the page reloads       |
| The students picked out in Roll Call                                 | Until another assessment is picked or the page reloads |
| The assessment picked in Add Work For                                | This visit only                                        |

## What It Saves

| Edit               | Function                                              |
| ------------------ | ----------------------------------------------------- |
| A flag, on or off  | The student flags in `shared/data-student-records.ts` |
| Cards or Grid      | `saveDashboardPrefs`                                  |
| Handed In on Paper | `markStudentWorkOnPaper`                              |

Returning, grading, answering a question and adding work are saved by the pages that open for them.

## Help Articles

Read these again before the new Dashboard replaces today's.

- **About a part of it:** `grade-a-quiz.md` (the Inbox), `post-bulletins.md` (the Bulletins tile)
- **Steps that start here, at Class Settings:** `create-a-class.md`, `add-your-students.md`, `set-up-grading.md`, `reporting-terms.md`, `where-your-data-lives.md`
- **A mention or a link only:** `whats-new.md`, `glossary.md`, `keyboard-shortcuts.md`, `print-sticker-sheets.md`, `use-fullvision-on-your-phone.md`, `get-a-class-list-from-myeducation-bc.md`

No article explains the top bar, the Inbox, Roll Call, Competencies or the student cards.

## Not Carried Over

Nothing a teacher can reach is in this first list.

- Upcoming Birthdays. Only its styles are left.
- The rule for Who Needs Help (`helpRule`). Its screen went in November.
- A folder's shared next step. No button leads to it.
- The filter on cards from a competency. Only a comment is left.
- "This term" beside a card's observation count. The page always shows the year so far, so it can only say "in all".
- A quiz stack in a class with Send Work off. The code makes one, but that class has no Inbox.
- The "new" mark on each page of an open stack. It is worked out and never drawn.

**Bugs today, not to copy:**

- With nothing to grade but a question waiting (M6), none of the tile's buttons works: Choose Files…, Choose a Folder…, Split a Scan…, the choice of assessment and Work Wall →.
- Signed in, quiz answers are read only while To Grade shows a stack, a graded pile or a group's card (K6). The tile can say All Caught Up while answers wait.
- Files dropped on Another Assessment, while Add Work's choices are open or where there are no Bulletins, are lost.
- With no Bulletins the choices are already showing, but Add Work is still there, and its first press does nothing.
- With nothing taking work, files held over To Grade get no reason. Roll Call gives one.
- "+ N More" on Bulletins counts only the five it reads, and it is not a link as the Inbox's is.
- Sorted by a competency, a change to a class without it leaves the Sort menu on nothing.
- The list of students at a level in Class Average (C6) can't be reached by keyboard.
- A picture that can't load looks like a blank page handed in.
- The narrow Bulletins rows hide "No one can see it yet", where it matters most.
- When a bulletin changes while the page is open, its tile is drawn again but not fitted: notes change shape and lose "+ N More", and a first bulletin lands in the 56 px strip's place. Read from the code, not seen.
- The cards go to one across at 768 px (Y12). The Dashboard's own styles ask for two at 700 px, and an older rule in `teacher/styles.css` wins.
- With Flagged pressed, or sorted Flagged First, a flag changes the cards but not the student list beside them. Read from the code, not seen.
- Capitals typed in Search turn to small letters.
- With Send Work on but the Student Page off, Recent Assessments has no Coming Up, and nothing says why no work can be sent.
- Bulletins that arrive late redraw the row while a file is held over To Grade, and its targets go. Read from the code, not seen.

## The Size of It

Counted with `wc -l` on 2026-12-22.

| Part                                             | TypeScript   | Lines     |
| ------------------------------------------------ | ------------ | --------- |
| The Inbox, with Roll Call and drops              | 9 files      | 4,120     |
| The page, the top bar and the row's sizing       | 5 files      | 1,885     |
| The students: cards, Grid, the list at one level | 3 files      | 1,330     |
| Competencies                                     | 1 file       | 887       |
| Bulletins                                        | 3 files      | 614       |
| Coming Up, Recent Assessments, Next Report       | 3 files      | 385       |
| **All of it**                                    | **24 files** | **9,221** |

- **Styles:** six `dash-*.css` files, 2,727 lines, and about 1,730 of the 8,301 in `teacher/dashboard.css`. The rest of that file is Class Settings'.
- **With the six style files:** 30 files, 11,948 lines. The build plan says about 12,400 in 28; it doesn't say how it was counted.
- **Not counted:** `teacher/dash-class-manager.ts` (1,190), which is Class Settings and goes with that page; `shared/photo-expiry.ts` (213), which the phone uses too; `teacher/assign-audio-inbox.ts` (77).
- **Tests:** 21 files in `tests/` (6,161 lines) and 24 in `e2e/` (5,135), by name. Others hold a line or two.
- **Lines in this list:** 249, of which 35 have no test at all.

## The Order to Build

The frame comes first because the rest sits in it. After that, smallest first, by the size of today's code. Each slice is useful by itself. `shared/data.ts` is already split (`docs/plans/data-split-map.md`), and no part of it belongs to the Dashboard alone; what each slice leans on is named. All six use `courseToday`, which stayed in `shared/data.ts`.

### 1. The Frame and the Top Bar

- **Lines:** A, B and C. To Grade is a plain link to Assignments until slice 5.
- **In the door already:** the classes, the terms, the class average, and the counts to grade, to return and of questions.
- **Missing from the door:** the change since the last report; how many students are at each level; the Missing and Late counts; To Grade's other words (oldest, revised, groups, returned this week); Next Report and its approved comments; the photo warning.
- **`ui/`:** has the class picker's parts, the level badge and the level bar. New: a top bar card, a small progress bar.
- **Parts of `data.ts`:** 9 (the class list), 15 (changes from the server), 23 (loading a class).

### 2. Competencies

- **Lines:** Q, R, S and T.
- **In the door already:** the class's competencies and assessments.
- **Missing from the door:** how many assessments carry each competency in the term or the year; each student's level on it, as of the term's end; the bank's next step; the page and the span kept on the device.
- **`ui/`:** has the segments and the hover card. New: the Dashboard tile, the row of ticks. The Gradebook must take a link to some students at one competency (its lines A2 and A10).
- **Parts of `data.ts`:** 9 and 23.

### 3. The Students

- **Lines:** X, Y and Z.
- **In the door already:** the students, their order and flags, and each overall grade.
- **Missing from the door:** each student's competency strip, arrow, Missing count, not-assessed count and observation summary; the class's levels on each competency, for the Grid; Cards or Grid. Slice 2's levels do for the Grid's columns.
- **`ui/`:** has the picture, the tags, the search box, the pickers and the level badge. New: the student card, a table heading that sorts.
- **Parts of `data.ts`:** 9 (the teacher's settings) and 23.

### 4. Recent Assessments, Bulletins and the Row

- **Lines:** D, P3 to P5, U, V, W, and J7. A class with an Inbox has a link to Assignments in its place until slice 5.
- **In the door already:** the assessments. Drafts still need leaving out.
- **Missing from the door:** how many are assessed on each; the next ones due; the bulletins, who has seen them and who can; a bulletin's photo; questions with their words.
- **`ui/`:** has the tile from slice 2. New: the bulletin note. The row's sizing should be CSS where it can be; today it is 688 lines that measure the page.
- **Parts of `data.ts`:** 13 (saves under way) and 15. The bulletins themselves are `shared/data-bulletins.ts` (1,499 lines) and its queue (890), which Stage 7 splits.

### 5. The Inbox: To Grade

- **Lines:** E, F, G, H, J1 to J6, J8, K, P1 and P2.
- **In the door already:** the counts, returning grades, and asking for quiz answers.
- **Missing from the door:** the work handed in, by assessment, with who, when, late, on paper and new since the last look; its pictures; groups asking to work together; the view and the last look kept on the device.
- **`ui/`:** has the segments and the question before Return. New: the work stack and its open pages, the graded pile.
- **Parts of `data.ts`:** 12 (Draft and Returned) and 15. Also `shared/data-student-work.ts` (2,362) and `shared/data-reflect.ts` (1,020), which Stage 4 splits. It needs the new grader to open.

### 6. Roll Call, Nothing to Grade and Drops

- **Lines:** L, M and N.
- **In the door already:** the students and the counts for one assessment.
- **Missing from the door:** each student's state on one assessment; which assessments are taking work and until when; Handed In on Paper; the assessment kept on the device.
- **`ui/`:** has the menus and the status counts. New: the drop area, the grid of names.
- **Parts of `data.ts`:** 13 and 15. It needs the new Add Work, in Stage 4.

## Questions for Colin

1. **The coloured ticks on Competencies.** Set to the term, the number beside a competency counts this term's assessments, but the ticks show each student's grade for the whole year so far. A competency assessed once this term can show a full row of ticks earned last term. What should the ticks show?
   - **a.** The year so far, as now, with a few words on the tile that say so. _Recommended: every other grade is the year so far._
   - **b.** This term's work only.
2. **Missing and Late.** The card says "5", but a click opens the whole Gradebook and you look for the five. What should it open?
   - **a.** The Gradebook with only the students and assessments that are Missing or Late. _Recommended._
   - **b.** The whole Gradebook, as now.
   - **c.** A list on the Dashboard: who, and which assessment.
3. **Questions from students.** A class with an Inbox shows only its own questions. A class without one shows questions from all your classes that aren't archived. Which should every class do?
   - **a.** Show all your classes' questions, this class's first, the others with the class's name. _Recommended: no student waits unseen._
   - **b.** Show this class's questions only.
4. **A file dropped on Roll Call.** Roll Call may be showing the Light Lab, but a dropped scan goes to your newest assessment, or with nothing to grade to the next one due. Where should it go?
   - **a.** To the assessment you are looking at. _Recommended._
   - **b.** To the newest one, as now.
   - **c.** Ask each time.
5. **Adding work while some is waiting.** The Inbox's Add Work button shows only in To Grade, and only when there is nothing to grade, return or answer and no group is asking. The rest of the time you can only drag files onto it, which is hard on an iPad, or add one student's scan from their Not In name. Should the button always be there?
   - **a.** Yes, beside Start Grading. _Recommended._
   - **b.** No, keep the Inbox for grading and add work from Assignments.
6. **Whose tick is it?** On Competencies each tick is one student, but nothing on screen says who. A click lists everyone at that level, not whose tick it was. What should pointing at a tick do?
   - **a.** Show the student's name and level. _Recommended._
   - **b.** Nothing, as now, so no name shows by accident when the class can see your screen.
