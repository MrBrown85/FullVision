# The Student Page, Everything It Does

The list the rebuilt Student page is held to (`docs/decisions/topics/how-we-build.md`, "Moving and Removing Old Code"). This is the teacher's page about one student. The page is done when every line is ticked on the web and the Mac, each with its own test. Read from the code and tests on 2026-12-23.

**A change to today's Student page adds or edits its line here in the same pull request.**

**Web** and **Mac** take a ✓ when the line works there and a test proves it. **Today's proof** is the test that holds the line now: `e/` is `e2e/` and `u/` is `tests/`. "None found" means a search found no test that holds it, so the new one is likely the first. The proofs were read, not run. A line ending in **(review)** decides a grade, decides what a student sees, or deletes something.

The page students open themselves, the grader, the Work Wall, the Observations page and Class Settings get lists of their own; the Student Page tab and its list of students are Class Settings'. The card on a name in the Gradebook is in `gradebook-parity.md`. Colin's calls about this page are in `docs/DECISIONS.md`: "The teacher's student page tabs", "The student Overview pictures the grade", "Your Competencies at a glance", "Observations" and "Observation follow-ups"; and in `docs/decisions/topics/observations-and-bulletins.md`.

## Opening the Page

| #   | What it does                                                                                                                                                                                                    | Today's proof                                          | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --- | --- |
| A1  | A link opens one student in one class, and loads that class first if another was open. The browser's title is "FullVision — " and the student's name                                                            | `e/student-names` (the name in the title)              | ✓   |     |
| A2  | The page opens on the tab the link names. With none named, a link to one observation opens Observations; otherwise the tab last opened on this device; otherwise Overview. On a Mac it is built and has no test | `e/student-tabs` (not the observation link)            | ✓   |     |
| A3  | Old links still work: Goals opens Learner Profile, and Assessments and Grade Breakdown open Grades                                                                                                              | `e/student-tabs`                                       | ✓   |     |
| A4  | A link to one observation goes to it on Observations and highlights it                                                                                                                                          | None found                                             |     |     |
| A5  | A student who isn't in the class gives "Student not found", "This student may have been removed or the link is outdated." and Back to Dashboard                                                                 | None found                                             | ✓   | ✓   |
| A6  | The student list opens beside the page with this student picked. Picking another student there changes the page and keeps the tab                                                                               | `e/sidebar-stays` (not that the tab stays)             | ✓   |     |
| A7  | Picking another class while on this page goes to that class's Dashboard                                                                                                                                         | None found                                             | ✓   |     |
| A8  | Every figure on the page is the year so far, with no term picker, even when a report's term was in view (review)                                                                                                | `e/student-tabs`                                       | ✓   | ✓   |
| A9  | Draft assessments are left out everywhere here. Grades not returned yet are counted and shown, on the Overview too: this is the teacher's page (review)                                                         | `u/work-wall` (the Work tab only)                      | ✓   |     |
| A10 | A change from another device or tab redraws the page, but waits while the teacher is typing in a box or holding the mouse down                                                                                  | `u/rerender-while-typing` (the rule, not on this page) | ✓   |     |
| A11 | A redraw on the same student and tab keeps the scroll and leaves the keyboard on the button pressed                                                                                                             | `e/student-tabs` (Grades only)                         | ✓   |     |

## The Toolbar

| #   | What it does                                                                                                                                                                             | Today's proof                                | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | --- | --- |
| B1  | "Dashboard › name" leads back to the Dashboard, by mouse or keyboard                                                                                                                     | `e/primary-actions`                          | ✓   | ✓   |
| B2  | ‹ and › go to the previous and next student in last-name order, keep the tab, and name who is next when pointed at. At either end the arrow is off. On a Mac it is built and has no test | `e/student-tabs` (not the ends)              | ✓   |     |
| B3  | View as Student shows only while the class's Student Page is on                                                                                                                          | `e/view-as-student`                          | ✓   | ✓   |
| B4  | Edit Student opens the student's details (Z)                                                                                                                                             | `e/edit-student-dialog`                      | ✓   | ✓   |
| B5  | On a phone's width the name takes its own line and the buttons go under it; nothing runs off the side                                                                                    | `e/phone-width-desktop-pages` (that it fits) | ✓   |     |
| B6  | In a wide font the two buttons still fit at 1440 px                                                                                                                                      | `e/view-as-student`                          |     |     |

## The Header

| #   | What it does                                                                                                                                                                                                           | Today's proof                             | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --- | --- |
| C1  | Initials, then the preferred first name and last name                                                                                                                                                                  | `e/student-names`                         | ✓   | ✓   |
| C2  | Each designation is a tag beside the name with its letter and name. Pointing adds "IEP Required" and "Modified Program" where they apply; IEP and Modified get tags of their own. On a Mac it is built and has no test | None found                                | ✓   |     |
| C3  | One line has pronouns, student number and birthday, each only when there is one. Today it has the email too                                                                                                            | `e/student-tabs` (the number)             | ✓   | ✓   |
| C4  | A click on the student number copies it and says "Copied!"                                                                                                                                                             | `e/student-tabs`                          | ✓   |     |
| C5  | Not in the new app, which has no parent or student emails (decided Dec 23, 2026). Today: a click on the email copies it and says "Copied" for 1.5 seconds. It never opens a mail app                                   | `u/student-header-email`                  | n/a | n/a |
| C6  | Missing (orange), Excused and Late each show a count, only when there is one. Pointing at a count lists the assessments. On a Mac it is built and has no test                                                          | `e/page-spacing` (that none show at zero) | ✓   |     |
| C7  | A Proficiency class shows the level and its word; a Letter class the letter and %; a Both class both (review)                                                                                                          | `u/course` (a Letter class's %)           | ✓   | ✓   |
| C8  | With no grade, a Proficiency or Both class shows "—" and "No Evidence", and a Both class shows no letter until it has a level or a %. A Letter class shows two dashes (review)                                         | None found                                | ✓   |     |
| C9  | In a Both class, points work with no competencies still shows the letter and % (review)                                                                                                                                | `u/course` (in a Letter class only)       | ✓   |     |
| C10 | Write Comments is the page's one solid button. It opens Write Comments at this student                                                                                                                                 | `e/primary-actions` (that it is the one)  | ✓   | ✓   |

## The Tabs

| #   | What it does                                                                                                                                                            | Today's proof                          | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --- | --- |
| D1  | Overview, Competencies, Grades, Work, Observations and Learner Profile are folder tabs on the panel they open. Each has its name and one figure, with no second line    | `e/student-tabs`, `u/student-overview` | ✓   | ✓   |
| D2  | ← and → move between tabs and wrap round; Home and End go to the first and last. The new tab opens at once and keeps the keyboard. On a Mac it is built and has no test | `e/student-tabs` (→ and End)           | ✓   |     |
| D3  | Opening a tab puts it in the address, so a reload or a shared link opens it                                                                                             | `e/student-tabs`                       | ✓   |     |
| D4  | Overview says "0 Missing", or "2 Missing" as an orange badge                                                                                                            | `u/student-overview`                   | ✓   | ✓   |
| D5  | Competencies says "19 of 27 Proficient", counting Proficient and Extending. A Letter class says "19 of 27 Scored"; with nothing scored it says "Not Scored"             | `e/student-tabs` (not "Not Scored")    | ✓   | ✓   |
| D6  | Grades says how many assessments the year has so far: "38 Pieces"                                                                                                       | `e/student-tabs`                       | ✓   | ✓   |
| D7  | Work says "3 Pieces", or "1 to Grade" as a blue badge                                                                                                                   | `u/work-wall`                          | ✓   | ✓   |
| D8  | Work shows only when the class takes work or some work is in for it. On a Mac it is built and has no test                                                               | `u/work-wall`                          | ✓   |     |
| D9  | If Work goes away while it is open, the page goes to Overview. On a Mac it is built and has no test                                                                     | None found                             | ✓   |     |
| D10 | Observations says "5 Notes", and counts an add, a delete and an Undo at once                                                                                            | `e/student-evidence-sweep`             |     | ✓   |
| D11 | Learner Profile says "2 Goals", counting the student's own and the competency goals                                                                                     | `e/student-tabs`                       | ✓   | ✓   |
| D12 | With Reflect on Feedback on, it says "3 Reflections" once there are any, and "1 to Answer" as a blue badge while a question waits                                       | `u/reflect-teacher-places`             | ✓   |     |
| D13 | Under 900 px the tabs scroll sideways; on an iPad held upright nothing is cut off                                                                                       | `e/ipad-portrait`                      | ✓   |     |

Work and Learner Profile show no figure until it has been read, and "Not Loaded" if the server refuses; today's page says 0. Learner Profile also has no figure when a student has answered a questionnaire but their answers haven't come, or when no goals are found and the class has no questionnaires. Today's page counts what it has.

With Send Work off, the Work tab is left out when the server refuses the work, as on today's page.

When the class didn't load, or is still being checked, the page says so above the student and leaves out "0 Missing", "Not Scored", "No Evidence" and other zeros; today's page shows them as fact.

## Overview: The Grade

| #   | What it does                                                                                                                                                                                                                                                                                       | Today's proof                              | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| E1  | The Overview is written to the student: "Ana's Overview", "Your Grade Right Now". It shows no notes, class average or other students. The header above it, with its designation tags, stays until Full Screen (review)                                                                             | `e/student-tabs` (the title)               | ✓   |     |
| E2  | Your Grade Right Now shows the letter and %, with the level under it in a Both class. A Proficiency class, or a Both class with no %, shows the level and its word. With none, "No grade yet" (review)                                                                                             | `u/student-overview` (letter and %)        | ✓   | ✓   |
| E3  | If You Hand In Your Missing Work shows the letter and % with this student's Missing work left out, category weights and all (review)                                                                                                                                                               | `u/student-overview`                       | ✓   |     |
| E4  | Under it: "B → A at your usual level", or "At your usual level" when the letter stays                                                                                                                                                                                                              | None found                                 | ✓   |     |
| E5  | It shows only in a class with a %, with something Missing, when handing it in would raise the grade. A Proficiency class never has it (review)                                                                                                                                                     | `u/student-overview`                       | ✓   |     |
| E6  | In any class, with under a third of the work assessed and something Missing, there is Where You're Headed: "Hand in more work to see where you're headed." and "Only 2 of 9 pieces are assessed so far."                                                                                           | `u/student-overview` (not the words)       |     |     |
| E7  | The Missing tile shows the count, and "4 of 6 handed in": the work assigned less what is Missing. _The new page also leaves out work students send, or a quiz, that nothing has come in for._ "Costing you 6%" shows only when the tile beside it does. Excused work is in neither number (review) | `u/student-overview`                       | ✓   |     |
| E8  | In a class with a %, it adds "It counts as 0 until it's in." or, for more than one, "Each counts as 0 until it's in."                                                                                                                                                                              | `u/student-overview`                       | ✓   |     |
| E9  | With work missing, the tile is a button, Show Missing Work: it sets All Your Work to Missing and scrolls to it                                                                                                                                                                                     | `e/student-overview`, `u/student-overview` |     |     |

## Overview: Over the Year

| #   | What it does                                                                                                                                                                                               | Today's proof                                       | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --- | --- |
| F1  | A line of the grade with a point on the date of each assessment that was assessed or is Missing, not the day it was graded, then one for today. Excused work and dates still to come are left out (review) | `u/student-overview`                                | ✓   |     |
| F2  | The scale is the four levels in a Proficiency class. With a %, it is the letter bands from 50, 30 or 0 up to 100, whichever holds the lowest grade                                                         | None found                                          | ✓   |     |
| F3  | Months run along the bottom. With nothing assessed it says "No assessed work yet."                                                                                                                         | None found                                          | ✓   |     |
| F4  | Pointing at a day shows the date, the grade, and each piece with its score. The whole strip nearest a day counts as that day                                                                               | `e/student-overview` (that the box shows)           |     |     |
| F5  | Pointing at a day lights the competencies its work was scored on and dims the rest; pointing at a competency lights its days                                                                               | `e/student-overview` (from a day)                   |     |     |
| F6  | A click on a day scrolls to its first piece in All Your Work and flashes it, clearing the filters first if they hide it                                                                                    | `e/student-overview` (not the flash or the filters) |     |     |
| F7  | A dashed line rises from today to a point named "If missing work is in: A 88%"                                                                                                                             | `u/student-overview` (the point, not its words)     | ✓   |     |
| F8  | On an iPad the first tap on a day or a competency shows what is behind it; a second tap acts                                                                                                               | None found                                          |     |     |
| F9  | A screen reader hears each day whole: "Today: 3.1 Proficient. Quiz 81%"                                                                                                                                    | `e/student-overview` (today's)                      | ✓   |     |

## Overview: Your Competencies

| #   | What it does                                                                                                                                                | Today's proof                              | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| G1  | Strongest and Next to Work On each name a third of the competencies with enough scores: at least one, three at most. A tie goes to the one with more scores | `u/student-overview`                       |     |     |
| G2  | Enough is two scores at least 14 days apart. A competency with fewer is never ranked, and no level sits on both sides                                       | `u/student-overview`                       | ✓   |     |
| G3  | Until any can be ranked, it shows Assessed So Far with the first six assessed. With none, "None of 9 assessed yet". With no competencies, there is no card  | `u/student-overview` (not the last)        | ✓   |     |
| G4  | Each bar has the name, the level as the class shows it, its word, and ↑ or ↓ when it moved                                                                  | `u/student-overview`, `e/student-overview` | ✓   |     |
| G5  | Pointing at a bar shows "↓ Down from 4.0" and "Show its 2 pieces"                                                                                           | `u/student-overview`                       |     |     |
| G6  | A click narrows All Your Work to that competency's work and scrolls to it; a second click shows all of it again                                             | `e/student-overview`, `u/student-overview` |     |     |
| G7  | A split bar over the names shows how many competencies are at each level, with Not Yet last, and a key. A Letter class has none                             | `u/student-overview` (not Not Yet)         | ✓   |     |
| G8  | Pointing at a part of the split bar or its key lights that level's competencies                                                                             | None found                                 |     |     |
| G9  | See All 27 opens the Competencies tab                                                                                                                       | `e/student-overview`, `u/student-overview` |     |     |
| G10 | Long names fit at every width, in a wide font too                                                                                                           | `e/student-overview`                       |     |     |

## Overview: All Your Work

| #   | What it does                                                                                                                                                                                                 | Today's proof                              | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | --- | --- |
| H1  | Every piece of the year so far is listed, newest first, already open to read                                                                                                                                 | `e/student-overview`, `u/student-overview` | ✓   |     |
| H2  | All, Assessed and Missing narrow it. A picked competency adds a chip with ✕. With nothing left it says "Nothing here."                                                                                       | `e/student-overview` (Missing)             | ✓   |     |
| H3  | Each piece has its title, a Missing, Late or Excused mark, its date and its category. Missing work says "Was due Oct 4"                                                                                      | `e/student-overview` (the Missing mark)    | ✓   |     |
| H4  | Points work reads "81%" over "65 / 80", and Complete/Incomplete a ✓ or ✗. A level is in its colour, as the class shows it. Excused reads "Doesn't count", and work with no grade "Not assessed yet" (review) | None found                                 | ✓   |     |
| H5  | Missing reads "0%", or "Missing" in a class with no %. Under it is "+4% when it's in", or "Not in yet" when there is no gain to give (review)                                                                | `u/student-overview` (the gain)            | ✓   |     |
| H6  | Missing work shows the assessment's description, so the student can see what to do                                                                                                                           | None found                                 |     |     |
| H7  | The student's pages show beside the feedback as small pictures, with their links and typed writing. "Handed in on paper." stands in when there is nothing else                                               | `u/work-wall` (the pages)                  |     |     |
| H8  | A press on a page opens the grader on that piece, for this student only                                                                                                                                      | `u/work-wall`, `e/work-wall`               |     |     |
| H9  | The teacher's link shows only when the piece is pointed at or the keyboard is on it: Enter a Score on Missing work, Open in Assignments on the rest. On a touch screen it always shows                       | None found                                 |     |     |
| H10 | The foot says "Shows grades, feedback and missing work only: no notes, observations, designations or other students."                                                                                        | None found                                 |     |     |

## Overview: The Feedback on a Piece

| #   | What it does                                                                                                   | Today's proof                   | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------- | ------------------------------- | --- | --- |
| J1  | Your overall comment shows first, with no click                                                                | `u/student-overview`            |     |     |
| J2  | Then each criterion, with its level and your comment on it; work with no rubric lists its competencies instead | `e/student-overview` (criteria) | ✓   |     |
| J3  | A six-point criterion reads as its score and then its level: "5 · Proficient +"                                | None found                      | ✓   |     |
| J4  | On group work, the group's comment comes first and then the line for this student alone                        | None found                      |     |     |
| J5  | A Single-Point Rubric's notes are Went Beyond and Work On                                                      | `e/student-overview` (Work On)  |     |     |
| J6  | Missing and Excused work shows no feedback, even when a comment was saved (review)                             | None found                      | ✓   |     |
| J7  | Work with one competency and no comment shows no list, since the score already says it                         | None found                      |     |     |

## Full Screen and Screen Sizes

| #   | What it does                                                                                                            | Today's proof                           | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | --- | --- |
| K1  | Full Screen fills the screen with the Overview alone, to turn toward a student. The same button leaves it               | None found                              | ✓   |     |
| K2  | In Full Screen and on a touch screen the type is large. In a window at least 1025 px wide with a mouse it is smaller    | None found                              |     |     |
| K3  | On an iPad held upright, no tab has anything cut off or on top of something else                                        | `e/ipad-portrait`, `e/student-overview` |     |     |
| K4  | On a touch screen the Overview's buttons, Sort, Override Proficiency and the Observations chips are at least 44 px high | None found                              |     |     |
| K5  | Every tab but Overview and Work is checked for contrast, light and dark                                                 | `e/contrast`                            |     |     |
| K6  | Boxes sit 12 px from the page's edges, and the tabs sit on their panel                                                  | `e/page-spacing`                        | ✓   |     |

## Competencies: The List

| #   | What it does                                                                                                                                                                               | Today's proof                                   | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- | --- | --- |
| L1  | Sort has Curriculum Order and Lowest First. Lowest First drops the folders and puts competencies not assessed yet last                                                                     | None found                                      | ✓   |     |
| L2  | A line says "19 of 27 Competencies Assessed", then the first of Strongest and Next to Work On, the same ones the Overview picks                                                            | `e/student-overview`, `u/student-overview`      |     |     |
| L3  | How Levels Are Worked Out opens Class Settings at Grading; pointing at it names the class's method                                                                                         | None found                                      |     |     |
| L4  | Each folder has its name and its level. Where competencies count on their own it adds "Each competency counts on its own."; those in no folder are under Other Competencies (review)       | None found                                      | ✓   |     |
| L5  | Each row has the name, the I Can wording, a scale of 1 to 4 filled to the level, and the level as the class shows it, or "Not yet". With no wording at all, it doesn't open (review)       | `e/student-tabs` (the level, in a Letter class) | ✓   | ✓   |
| L6  | A mark on the scale shows where the first scores started                                                                                                                                   | None found                                      |     |     |
| L7  | Since the Start reads "↑ Up from 2.5", "↓ Down from 3.5", "Steady at 3.0" or "Too few to tell"; a Letter class reads "↑ Up from 63%". Pointing gives both figures and the weeks they cover | None found                                      | ✓   |     |
| L8  | It compares the average of the first four weeks with the last four, or the two halves when the scores span under eight weeks. It needs two scores at least 14 days apart (review)          | `u/student-growth-line` (the averages)          | ✓   |     |
| L9  | Evidence reads "3 scores · 2 observations" or "No evidence yet"                                                                                                                            | `u/competency`, `e/competency-evidence`         |     |     |
| L10 | A competency you set by hand has an "Overridden" mark. Open, its facts say "The calculated level is set aside" (review)                                                                    | None found                                      | ✓   |     |
| L11 | With none, it says "This class has no competencies yet."                                                                                                                                   | None found                                      |     |     |
| L12 | The foot says "Levels compare the student to the competency, not to classmates. Private observations show only to you."                                                                    | None found                                      |     |     |
| L13 | There is no Competency Profile list                                                                                                                                                        | `e/student-tabs`                                |     |     |

## Competencies: An Open Row

| #   | What it does                                                                                                                                                                                        | Today's proof                                                   | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | --- | --- |
| M1  | A press on a row opens it in place. Several can be open, and they stay open through a redraw or a change of tab, until the page is left                                                             | `e/student-tabs`, `u/student-page-drawers` (not the tab change) |     |     |
| M2  | "Now · Proficient:" gives what the student can do at that level, and "Next step:" what the next one asks for. A Letter class says "Now:"                                                            | `e/student-evidence-now`                                        |     |     |
| M3  | The bank's wording can arrive late and fills in without moving the page. Offline, it is asked for again                                                                                             | None found                                                      |     |     |
| M4  | A wording you wrote yourself wins over the bank's. At Extending there is no next step                                                                                                               | `u/competency`                                                  | ✓   |     |
| M5  | Where It Shows compares the average on each type of assessment, highest first, when the scores come from at least two types                                                                         | `e/student-evidence-now` (that it shows)                        | ✓   |     |
| M6  | Facts, in the figures the class shows: Level with the class's method and the number of scores; Latest, such as "3− on Science Fair Proposal"; Since the Start; and Override, "Set by you" or "None" | `e/student-grades-table` (Latest)                               | ✓   |     |
| M7  | From 901 px the open row is in two columns; under that it is one                                                                                                                                    | None found                                                      |     |     |

## The Evidence for a Competency

| #   | What it does                                                                                                                                                                                          | Today's proof                                 | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --- | --- |
| N1  | The top line names the method and any override, with its reason in full: "Competency level: Most recent score. Overridden to Extending: reason." Only the teacher sees this row (review)              | `u/competency`                                | ✓   |     |
| N2  | Scores and linked observations are one list, newest first. On one day observations come first, then the piece made later                                                                              | `u/competency`                                | ✓   |     |
| N3  | A score has its level, title, criterion and date, and opens that assessment in Assignments                                                                                                            | `e/competency-evidence` (the list)            | ✓   |     |
| N4  | An observation has its type, a Private mark, its first line and its date, and no level. A private one shows its words too, and all of them when pointed at. A press opens it on Observations (review) | `e/competency-evidence`, `u/competency`       |     |     |
| N5  | Add observation opens the note box in the row, set to this student and competency ("What did you notice?"). It changes no grade (review)                                                              | `e/competency-evidence`, `u/competency`       | ✓   |     |
| N6  | Done closes the box and puts the keyboard back on Add observation. A redraw keeps the box and what was typed                                                                                          | `u/competency` (not the keyboard)             |     |     |
| N7  | An observation added or deleted here changes the counts here and on Observations at once                                                                                                              | `e/competency-evidence`, `u/student-evidence` |     |     |

## Overriding a Level

| #   | What it does                                                                                                                                                                                                                | Today's proof                                                                                                        | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --- | --- |
| P1  | Override Proficiency, or Edit Override when there is one, opens a panel under the row, with any level and reason already filled in. The button again closes it, and only one is open at a time                              | `e/student-tabs` (the first), `u/student-helpers` (filled in)                                                        | ✓   | ✓   |
| P2  | It says "Calculated: 3.2 Proficient", "80%" in a Letter class, or "—" with no scores. The four levels are in the class's Rubric Levels order in every style, each with what it means and the calculated one marked (review) | `e/override-descriptors` (not the order)                                                                             | ✓   |     |
| P3  | A press picks a level; the same press again unpicks it                                                                                                                                                                      | `e/override-descriptors` (picking)                                                                                   |     |     |
| P4  | A reason is required. The box's hint is "Professional judgment — what evidence supports this override?"                                                                                                                     | `u/student-helpers` (a save with one)                                                                                | ✓   |     |
| P5  | Saving with no level says "Select a proficiency level." With no reason, the box turns red, takes the keyboard and says "Reason is required"                                                                                 | None found                                                                                                           | ✓   | ✓   |
| P6  | Save Override puts the level in place at once, with the reason, today's date and the level calculated then (review)                                                                                                         | `u/student-helpers`, `u/section-override-without-evidence`                                                           | ✓   | ✓   |
| P7  | It replaces the competency's level everywhere: this page, its folder, the overall level and what is returned to students. There is no draft of it (review)                                                                  | `u/returned-only-overrides`, `u/section-override-without-evidence`, `u/student-facing-proficiency`                   | ✓   |     |
| P8  | It counts, and shows, even with no scored work under it. It is still not evidence: the counts and Since the Start don't change (review)                                                                                     | `u/section-override-without-evidence`                                                                                | ✓   |     |
| P9  | It never moves the course %, the letter or a category grade (review)                                                                                                                                                        | `u/section-override-without-evidence`                                                                                | ✓   |     |
| P10 | In a report it applies when its date is on or before the report's last day. The year so far always has it (review)                                                                                                          | `u/section-override-without-evidence`, `u/year-to-date-reports`                                                      | ✓   |     |
| P11 | Clear Override shows only when there is one. It takes the level and the reason at once, and the calculated level comes back (review)                                                                                        | `u/section-override-without-evidence` (the level)                                                                    | ✓   | ✓   |
| P12 | × and Cancel close the panel and save nothing                                                                                                                                                                               | None found                                                                                                           | ✓   |     |
| P13 | The reason never prints on anything a student or family reads (review)                                                                                                                                                      | `u/student-submit-my-learning` (that the student page is never sent it; a Letter class's report breaks it, see Bugs) | ✓   |     |
| P14 | Saving it again, even to change only the reason, gives it today's date. A report that ended before today then goes back to the calculated level (review)                                                                    | None found                                                                                                           |     |     |

## Grades: The Top

| #   | What it does                                                                                                                                                                                                                      | Today's proof                                    | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| Q1  | Open in Gradebook opens the class's Gradebook                                                                                                                                                                                     | None found                                       | ✓   |     |
| Q2  | Course Grade shows the letter and % in a Letter class, the level and its word in a Proficiency class, and "3.2 · B 78%" in a Both class: the level, then the letter and course % the header has (Dec 24). With none, "—" (review) | `e/student-grades-tab` (that it shows)           | ✓   | ✓   |
| Q3  | A bar has a part for each category that counts, as wide as its weight and filled to its grade. Each says its grade, or "—", and "40% of the grade" (review)                                                                       | `e/student-grades-tab`, `e/student-tabs`         | ✓   |     |
| Q4  | A screen reader hears the bar as one line: each category, its grade or "not yet graded", and its weight                                                                                                                           | None found                                       | ✓   | ✓   |
| Q5  | Group By has Category, Unit, Type, Rubric and Date                                                                                                                                                                                | `e/student-tabs`                                 |     |     |
| Q6  | All, Assessed and Missing narrow the lists, each with its count                                                                                                                                                                   | `e/student-grades-tab`, `e/student-grades-table` | ✓   |     |
| Q7  | Show Class Average is off until it is ticked. Then each group adds the class's, as the class shows grades: "Class B 78%", "Class 3.1" or, in a Both class, both                                                                   | `e/student-tabs`                                 | ✓   |     |
| Q8  | The foot says why: "Class averages are off unless you turn them on: a grade compares a student to the criteria, not to classmates."                                                                                               | None found                                       |     |     |

## Grades: The Groups

| #   | What it does                                                                                                                                                                               | Today's proof                                | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | --- | --- |
| R1  | Each group has its name, "9 pieces · 40% of the grade · 1 missing" and its grade as the class shows it, then its work, newest first (review)                                               | `e/student-tabs` (not the missing count)     | ✓   |     |
| R2  | Work with no category, unit, type or date has a group of its own, such as "No Unit" or "No Date"                                                                                           | None found                                   | ✓   |     |
| R3  | Under Type, older work with only an old label is still sorted, and an audio recording counts with oral work                                                                                | `u/assessment-type`                          | ✓   |     |
| R4  | Date groups the work by month, newest first, with the year and no grade                                                                                                                    | `e/student-grades-tab`                       | ✓   |     |
| R5  | Rubric shows a table for each rubric: a row for each criterion, a column for each assessment, oldest first, then Start to Now and Average                                                  | `e/student-tabs` (the Average)               | ✓   |     |
| R6  | A criterion's Average counts each assessment by its Factor (review)                                                                                                                        | `e/student-tabs`                             |     |     |
| R7  | Pointing at a cell says the assessment, the date and the level, or "not scored"                                                                                                            | None found                                   | ✓   |     |
| R8  | When empty: "Nothing here with this filter.", "No assessments yet." or "No work uses a rubric yet."                                                                                        | None found                                   |     |     |
| R9  | A row has the title, its status, the date and the score. Points work reads "81%" and "65 / 80"; a level keeps its + or −                                                                   | `e/student-grades-table` (not the status)    | ✓   |     |
| R10 | A press opens a row in place and closes the one that was open                                                                                                                              | `e/student-grades-tab`, `u/student-overview` |     |     |
| R11 | An open row has the feedback, the student's pages, and facts: Due, Was Due, or Date when it has no due date; Handed In, Late; Category, and "Adds About +4% to your grade" on Missing work | `u/student-overview` (the gain)              | ✓   |     |
| R12 | Missing work shows The Task. Excused says "Excused. It doesn't count toward your grade, up or down." With nothing to read: "No comment or rubric on this one yet."                         | None found                                   |     |     |
| R13 | An "Only You" bar at the foot has Open in Assignments, or Enter a Score in Assignments on Missing work                                                                                     | None found                                   |     |     |

## The Work Tab

| #   | What it does                                                                                                                         | Today's proof                                   | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- | --- | --- |
| S1  | A card for each piece with work in, newest first: its first page, title, date and the level or status                                | `u/work-wall`                                   |     |     |
| S2  | A card with no page says "Handed in on paper", "A link" or "No pages". Typed writing shows its first lines                           | `e/teacher-writing` (the writing)               |     |     |
| S3  | With none: "No work has come in from Ana yet."                                                                                       | None found                                      |     |     |
| S4  | Chips narrow it by competency, from All Competencies on, when the work covers more than one                                          | `u/work-wall`                                   | ✓   |     |
| S5  | Show has All, To Grade, To Return and Returned, each with a count                                                                    | `u/work-wall`                                   | ✓   |     |
| S6  | A Category menu shows when the work is in two or more categories                                                                     | `u/work-wall`                                   |     |     |
| S7  | Sort has Newest First and Oldest First                                                                                               | `u/work-wall`                                   |     |     |
| S8  | The count reads "2 Pieces", or "1 of 2 Pieces" when narrowed. With none left: "No work matches these filters."                       | `u/work-wall` (the count)                       | ✓   |     |
| S9  | A filter slides the cards to their new places and leaves the rest of the page alone. With Reduce Motion they fade                    | `u/work-wall` (that only the cards are drawn)   |     |     |
| S10 | A card opens the grader on that piece, for this student only. Closing it draws the page again                                        | `u/work-wall`                                   |     |     |
| S11 | Pointing at a card shows its rubric with the student's levels and your comments, or the score and % on points work                   | `u/work-wall`                                   | ✓   |     |
| S12 | That box says "Draft, not returned" on a grade kept back, and says so when nothing is graded yet. Escape puts it away                | `u/work-wall`                                   | ✓   |     |
| S13 | Flip Through Work shows the pages large. ← and → turn pages, a swipe does too, and the arrows by the title go to the next piece      | `e/work-viewer`, `u/work-wall` (not the swipe)  |     |     |
| S14 | Open in Grader there opens that piece for this student. Close or Escape goes back to Flip Through Work                               | `u/work-wall`, `e/work-viewer`                  |     |     |
| S15 | A small picture is used on every card, and the first 18 are fetched before the tab is opened, unless the browser is set to save data | `e/work-thumbs-ahead`, `e/work-thumbs-requests` |     |     |

## Observations: The Box and the Timeline

| #   | What it does                                                                                                                      | Today's proof                              | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| T1  | The note box ("Add an observation…") is set to this student. The rest of the box belongs to the Observations page's list          | `u/student-evidence`, `e/student-evidence` | ✓   |     |
| T2  | The box stays where it is when the first observation is added                                                                     | `e/student-evidence-sweep`                 |     |     |
| T3  | After a Concern it offers Flag. The flag shows in the student list at once, with Undo                                             | `e/student-evidence-sweep`                 | ✓   |     |
| T4  | What is typed and not added is still there after a change of tab or student, until the page reloads                               | None found                                 |     |     |
| T5  | The timeline, All Time, runs from the first observation to today, with at least a week of width. Its line reads "Sep 12 to today" | `u/student-evidence`                       | ✓   |     |
| T6  | It has Mondays marked up to 12 weeks, and months after that                                                                       | `u/student-evidence`                       | ✓   |     |
| T7  | Each observation is a mark in its type's colour. A square is linked to an assessment, and several on one day stack                | `u/student-evidence`                       | ✓   |     |
| T8  | A stretch of more than 14 days says "No notes for 23 days". The latest one is repeated beside the heading with its dates          | `u/student-evidence`                       | ✓   |     |
| T9  | With ten days or fewer, a sentence lists them: "Notes on Sep 12 and Oct 3."                                                       | `u/student-evidence`                       | ✓   |     |
| T10 | Pointing at a mark shows its date, type and first line. A private one shows no words until it is shown (review)                   | `u/student-evidence`                       | ✓   |     |
| T11 | A press on a mark goes to its note and highlights it for 2 seconds, clearing any filter that hides it                             | `u/student-evidence`, `e/student-evidence` | ✓   |     |
| T12 | ← and → move between marks, and Escape hides the box                                                                              | None found                                 |     |     |

## Observations: The Notes

| #   | What it does                                                                                                                                     | Today's proof                                                             | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | --- | --- |
| U1  | Seen in Class lists every competency with how many notes it has. A press shows only its notes; ×, or a second press, shows all                   | `u/student-evidence` (not the second press)                               |     |     |
| U2  | Under it: "3 competencies have no observation yet. Watch for them next class."                                                                   | `u/student-evidence`                                                      |     |     |
| U3  | All, Strength, Growth, Concern and Note each have a count. A note with no type is under All only                                                 | `u/student-evidence`                                                      | ✓   |     |
| U4  | Search looks in the words, tags, type, setting, assessment and competency, and the counts follow it                                              | `u/student-evidence` (the words and the assessment)                       | ✓   |     |
| U5  | Notes are in months, newest first; another year's month has the year                                                                             | `u/student-evidence`                                                      |     |     |
| U6  | Concerns and Notes are private. Each hides its words until you press Show, and hides them again on the next student (review)                     | `u/student-evidence`                                                      | ✓   | ✓   |
| U7  | The foot says "Concerns and Notes are private: only you see them. They stay hidden on this screen until you show them."                          | None found                                                                |     |     |
| U8  | When empty: "No observations yet. Add one above.", "Nothing here matches “word”." or "No notes match." with Show All Notes                       | `u/student-evidence`                                                      |     |     |
| U9  | A press, Enter or Space on a note opens the edit window, and nothing is written until Save                                                       | `e/student-evidence-sweep` (not Space)                                    | ✓   |     |
| U10 | Delete takes the note away and says "Observation deleted" with Undo. It is really deleted when that message goes, after about 6 seconds (review) | `u/student-evidence`, `e/student-evidence`                                | ✓   |     |
| U11 | A note with follow-ups asks first: "Delete this observation and its 2 follow-ups?" (review)                                                      | `u/observation-follow-ups`, `e/observation-follow-ups` (not on this page) | ✓   |     |

## Learner Profile: Who They Are

| #   | What it does                                                                                                                                                                    | Today's proof                                                | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --- | --- |
| V1  | A card has the name, pronouns, grade and class, how to say the name with the loud part in bold, and when they answered About Me and the Goal Check-In                           | `e/learner-profile-editors` (how to say it)                  | ✓   |     |
| V2  | "Private Note · only you see it" has what the student wrote to you in About Me. With none: "Ana hasn't left you a note. A note comes from the About Me questionnaire." (review) | `e/learner-profile-editors` (the note)                       |     | ✓   |
| V3  | In Ana's Words has each About Me answer under its question. An answer meant only for you is left out (review)                                                                   | `e/learner-profile-editors` (the answers)                    | ✓   |     |
| V4  | Not answered: "Ana hasn't answered About Me yet." Answered but blank: "No answers written yet."                                                                                 | `e/learner-profile-editors` (the first)                      |     |     |
| V5  | With About Me off, it says so and links to Class Settings › Reflect                                                                                                             | `e/learner-profile-editors`                                  |     |     |
| V6  | Answers sent since the page was read show when it is opened again, but not while a box is being typed in                                                                        | `u/learner-profile` (the reading again)                      | ✓   |     |
| V7  | How Ana Learns counts each learning disposition and identity tag across your observations: "3 times" or "Not seen yet". A link opens Observations                               | `e/student-tabs`, `e/learner-profile-editors` (the headings) |     |     |
| V8  | The foot says "Ana's own words and your private note never appear on the Overview or in Full Screen." (review)                                                                  | None found                                                   |     |     |

## Learner Profile: Goals and Reflections

| #   | What it does                                                                                                                                              | Today's proof                                    | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| W1  | The student's own goals say "From Ana": the course goal, with its check-in step from Not Started to Done as four small bars, and the Core Competency goal | `e/learner-profile-editors` (the step)           |     |     |
| W2  | Each competency with a goal or a reflection has a card: your goal ("Set by you") beside the student's words, with the competency's level                  | `e/student-tabs`, `e/learner-profile-editors`    |     |     |
| W3  | The rest are folded into "Add a Goal or Reflection", with how many have none yet. With no goals at all it says "No goals yet."                            | `e/student-tabs` (the fold)                      |     |     |
| W4  | Add Goal opens that fold and puts the keyboard on the first + Goal                                                                                        | None found                                       | ✓   |     |
| W5  | + Goal and Edit open a box as wide as the row: "What will Ana work on next?"                                                                              | `e/learner-profile-editors`                      |     | ✓   |
| W6  | In a goal or reflection box Enter saves, Shift+Enter adds a line, and Escape leaves it as it was. The keyboard goes back to Edit                          | `e/learner-profile-editors` (a goal)             | ✓   |     |
| W7  | Remove Goal, or saving it blank, says "Goal removed". Undo puts back the words and their date (review)                                                    | `e/learner-profile-editors` (the words)          | ✓   | ✓   |
| W8  | + Reflection takes the student's own words and a confidence: Beginning, Growing, Confident or Leading                                                     | `e/learner-profile-editors` (the words)          | ✓   | ✓   |
| W9  | Reflections has the student's reflections from questionnaires, newest first, as they wrote them, with blanks shown                                        | `u/learner-profile`, `e/learner-profile-editors` |     |     |
| W10 | A Personal Shield shows as its own group of answers, and a questionnaire's self-assessment as the step chosen with its "Why?", or "No step chosen"        | `u/learner-profile` (not "No step chosen")       |     |     |
| W11 | With none, it says how many competency reflections there are and where, or "No reflections from Ana yet."                                                 | `u/learner-profile`, `e/learner-profile-editors` |     |     |

## Learner Profile: Self-Assessment

| #   | What it does                                                                                                                                                               | Today's proof                                                      | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --- | --- |
| X1  | How Ana Sees Their Learning puts the student's own confidence beside your level for each competency                                                                        | `e/learner-profile-calibration`                                    | ✓   |     |
| X2  | A note reads "You agree.", "Rates themselves higher. Ask what they'd point to.", "Rates themselves lower. Show them the evidence." or "No level from you yet."             | `e/learner-profile-calibration` (the first and third)              | ✓   |     |
| X3  | Competencies not rated say "Ask Ana to rate it in a reflection." They fold away once one is rated, or when there are more than eight                                       | None found                                                         | ✓   |     |
| X4  | Core Competencies has a button for each reporting term and opens on today's. A line says "Term 2: 3 of 6 answered.", or "not answered yet" and the day reports are due     | None found                                                         | ✓   |     |
| X5  | Each Core Competency has the student's name under the step they chose, their words and their goal, and whether it came from them and when                                  | `e/learner-profile-editors`                                        | ✓   |     |
| X6  | Work to Point To counts the scored assessments tagged with it, or "None tagged yet"                                                                                        | None found                                                         |     |     |
| X7  | + Self-Assessment and Edit open the step, "In Ana's words" and "Ana's goal", with Save and Cancel. What you type wins over the student's own answer for that term (review) | `e/offline-student-records`, `e/two-devices-newer-wins` (the save) |     | ✓   |
| X8  | Clear shows only on what you typed. It takes it at once, and the student's own answer comes back (review)                                                                  | None found                                                         | ✓   | ✓   |
| X9  | It is the student's self-assessment, never a grade (review)                                                                                                                | None found                                                         |     |     |

## Learner Profile: Reflections on Feedback

| #   | What it does                                                                                                                                             | Today's proof                                             | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --- | --- |
| Y1  | None of this section shows while Reflect on Feedback is off for the class                                                                                | `e/questions-from-students`                               | ✓   |     |
| Y2  | While a question waits, this section moves up under the student's card                                                                                   | `u/reflect-teacher-places`                                | ✓   |     |
| Y3  | Working On has the student's newest plan and the piece it came from, and says which assignment it shows on next                                          | `u/reflect-teacher-places`                                |     |     |
| Y4  | Reflecting So Far counts reflections on returned pieces, plans followed on the next piece, and questions waiting                                         | `u/reflect-teacher-places`                                |     |     |
| Y5  | Each reflection has the piece, its grade, "Makes sense" or "Not sure", the day, and what they asked, planned and were proud of                           | `u/reflect-teacher-places`                                |     |     |
| Y6  | A question with no answer says "Not answered yet", with Answer in the Grader. It opens that piece for this student only; closing it draws the page again | `u/reflect-teacher-places`, `e/questions-from-students`   | ✓   |     |
| Y7  | An answered question has your answer and its day, then "Ana says it makes sense now." or a follow-up question, which waits again                         | `u/reflect-teacher-places`                                | ✓   |     |
| Y8  | A plan says whether they did it on the next one: Yes, Partly or Not This Time. Otherwise "Didn't say on the next one" or "Not yet shown"                 | `u/reflect-teacher-places` ("Not yet shown")              | ✓   |     |
| Y9  | All, Questions and Plans narrow it. With none: "No questions from Ana yet." or "No plans from Ana yet."                                                  | `u/reflect-teacher-places` (not "No plans from Ana yet.") | ✓   |     |
| Y10 | With nothing reflected yet: "No reflections on feedback from Ana yet."                                                                                   | None found                                                |     |     |

## Edit Student

| #   | What it does                                                                                                                                                                                    | Today's proof                                    | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| Z1  | It has every detail in two columns: Name, School Record, Language Support, and the 12 Ministry designations. Today it has Contact too, for emails                                               | `e/edit-student-dialog`                          |     |     |
| Z2  | It opens with the keyboard in First Name, and Tab stays inside. Every control is 44 px high                                                                                                     | `u/edit`, `e/edit-student-dialog`                | ✓   |     |
| Z3  | A designation or support is a row that turns blue when pressed                                                                                                                                  | `e/edit-student-dialog`                          |     |     |
| Z4  | A blank first name says "Enter a first name." The box turns red until it is typed in. Today a bad email has its own words                                                                       | `e/edit-student-dialog`                          | ✓   | ✓   |
| Z5  | Save or Enter saves it all, and the name changes here and in the student list                                                                                                                   | `u/edit`, `e/edit-student-dialog` (not the list) | ✓   | ✓   |
| Z6  | Escape or a click outside closes it. If anything changed, "Changes to Ana not saved" has an Undo that brings the box back as it was                                                             | `u/edit` (Escape, not a click outside)           | ✓   | ✓   |
| Z7  | Cancel closes it and offers no Undo. On a Mac it is built and has no test                                                                                                                       | None found                                       |     |     |
| Z8  | On closing, the keyboard goes back to the button that opened it                                                                                                                                 | `u/edit`                                         |     |     |
| Z9  | Not in the new app, which has no parent or student emails (decided Dec 23, 2026). Today: parent emails arrive a moment later, never fill over what is typed, and never land on the next student | `u/edit` (the next student)                      | n/a | n/a |
| Z10 | Write Comments opens the same box for its own student                                                                                                                                           | None found                                       | ✓   |     |

## Preview as Student: Opening It

| #   | What it does                                                                                                                                                                         | Today's proof                                                          | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | --- | --- |
| AA1 | View as Student here opens the preview on this student                                                                                                                               | `e/view-as-student` (that it opens, not on which student)              | ✓   | ✓   |
| AA2 | An assessment's ⋯ menu in Assignments opens it at that piece: its card while it is to do, My Learning once work is sent, Your Feedback once it is returned. A draft has no such item | `e/view-as-student` (not sent work or a draft)                         | ✓   |     |
| AA3 | The Bulletins page's button opens it on the Bulletins tab                                                                                                                            | `e/view-as-student`                                                    | ✓   |     |
| AA4 | From those two it opens on the student picked in the list, or the first by last name                                                                                                 | `e/preview-send-writes-nothing` (the picked student, from Assignments) |     |     |
| AA5 | All three show only while the class's Student Page is on. Class Settings opens the same preview (its own list)                                                                       | `e/view-as-student`                                                    | ✓   |     |
| AA6 | "Previewing as" and the full name sit over a drawing of a phone. Phone and Chromebook switch the size, and it always opens on Phone                                                  | `u/preview-student`                                                    | ✓   |     |
| AA7 | ×, a click outside, Escape or the browser's Back closes it, and the keyboard goes back to the button. Tab stays inside                                                               | `u/preview-student`, `e/view-as-student` (not Back)                    | ✓   |     |
| AA8 | Escape first closes what is open inside: Settings, Sign Out?, a file, Save or Print, or a link's question                                                                            | `u/preview-student` (Settings)                                         | ✓   |     |
| AA9 | Over Class Settings, it closes if the Student Page is turned off or another class is opened. On a Mac it is built and has no test                                                    | `u/preview-student`                                                    | ✓   |     |

## Preview as Student: What It Shows

| #    | What it does                                                                                                                        | Today's proof                                       | Web | Mac |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --- | --- |
| AB1  | It is the student's own page, drawn by the same code the student's phone runs, always in light colours (review)                     | `u/preview-student` (not the colours)               | ✓   | ✓   |
| AB2  | It shows returned grades only, never a draft; a changed grade shows the copy last returned (review)                                 | `u/preview-student`                                 | ✓   |     |
| AB3  | Its tabs, rows, View Work, Your Feedback and Settings answer presses as the student's page does                                     | `u/preview-student`                                 | ✓   |     |
| AB4  | A quiz still to do opens on its questions and gives away no answers. A returned one shows what the class lets students see (review) | `e/quiz-preview`, `u/preview-student-quiz-returned` | ✓   |     |
| AB5  | Hand In goes all the way: a photo, a note and Send. It says "This is a preview. Nothing is sent." and writes nothing (review)       | `e/preview-send-writes-nothing`                     | ✓   | ✓   |
| AB6  | Unsend and Replace ask first there, as on a phone, and change nothing real                                                          | None found                                          | ✓   |     |
| AB7  | A bulletin's reactions can't be pressed, and its links ask first, as on a phone                                                     | `e/preview-send-writes-nothing` (the reactions)     | ✓   |     |
| AB8  | A handout opens, and can be printed or saved                                                                                        | None found                                          |     |     |
| AB9  | A student whose page is paused shows "The student page is turned off for this class. Ask your teacher." (review)                    | `u/student-page-students`                           | ✓   |     |
| AB10 | Over Class Settings, it says "Loading this class…" until the class is here, then draws itself                                       | `u/preview-student`                                 | ✓   |     |
| AB11 | Its returned pieces are marked New, never Updated. It never says what the student has opened (review)                               | None found                                          | ✓   |     |
| AB12 | My Learning shows the overall grade when the class's Show Overall Grade is on, or by the student's own exception (review)           | `u/student-page-students`                           | ✓   |     |

## Offline and Two Devices

| #   | What it does                                                                                                         | Today's proof                          | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --- | --- |
| AC1 | A goal, a reflection or a self-assessment typed offline is kept and sent later, even for a student added offline     | `e/offline-student-records`            | ✓   |     |
| AC2 | So is a level set by hand; set, cleared and set again, it ends as it was last (review)                               | `u/student-records-follow-student`     | ✓   |     |
| AC3 | When two devices change the same goal, reflection or self-assessment, the newer one is kept, whichever arrives first | `e/two-devices-newer-wins`             | ✓   |     |
| AC4 | A save that fails shows only on the sync dot                                                                         | None found                             | ✓   |     |
| AC5 | Everything here works in Demo Mode                                                                                   | `e/student-tabs` (the tabs and a goal) | ✓   |     |
| AC6 | A level set by hand has no such rule: when two devices set the same one, the save that arrives last stands (review)  | None found                             |     |     |

## What It Remembers

| Setting                                                                                               | Kept for                                            |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `gb-student-tab`: the tab last opened                                                                 | This device, for every class and student            |
| Sort on Competencies; Group By, All or Missing, and Show Class Average on Grades                      | Until the page reloads, for every student           |
| All, Questions or Plans on Reflections on Feedback                                                    | Until the page reloads, for every student           |
| The Overview's filter and picked competency; the rows left open; the term picked in Core Competencies | This visit to this student                          |
| The Work tab's filters and order                                                                      | Until another student's Work is opened or a reload  |
| The Observations filters, the search, and the private notes shown                                     | Until another student is opened or the page reloads |
| A note typed and not added, for the student and for each competency                                   | Until the page reloads                              |
| Phone or Chromebook in the preview                                                                    | Not kept. It opens on Phone                         |

## What It Saves

| Edit                                     | Function                                                         |
| ---------------------------------------- | ---------------------------------------------------------------- |
| A level set by hand; Clear Override      | `upsert_section_override`, `clear_section_override`              |
| A goal, changed or removed               | `upsert_goal`; a removed one is sent empty                       |
| A reflection and its confidence          | `upsert_reflection`                                              |
| A Core Competency self-assessment        | `upsert_core_self_assessment`; Clear sends it empty              |
| An observation added, changed or deleted | `create_observation`, `update_observation`, `delete_observation` |
| The flag after a Concern                 | The student flags in `shared/data-student-records.ts`            |
| Edit Student                             | `saveStudents`                                                   |

Offline, each of these waits on the device and is sent later. One for a student or a competency added offline waits until that is saved, and then carries its real id. The preview saves nothing. Grades, comments, answers and returns are saved by the grader, which opens from here.

## Help Articles

Read these again before the new page replaces today's.

- **About a part of it:** `record-observations.md` (the note box, and what Private means), `comment-on-student-writing.md` (typed work)
- **A mention or a link only:** `read-the-gradebook.md` (Open Student Page), `add-your-students.md`, `whats-new.md`, `glossary.md`

No article explains the Student page, overriding a level, goals, the self-assessment or Preview as Student.

## Not Carried Over

Nothing a teacher can reach is in this first list.

- The older Core Competencies table, with a column for the goal. Only the Learner Profile's is drawn.
- The full-size goal and reflection blocks. Only their + Goal and + Reflection buttons are used.
- The ID card and its jump links. Tests still hold them (`u/learner-profile`), and no screen draws them.
- A row that opens in place on the Overview. Only Grades uses it now.
- "This term" wording, and the timeline that covers one term. This page is always the year so far.
- A competency's short code on its bar. It is worked out and never drawn.

**Bugs today, not to copy:**

- ‹ and › always go in last-name order, even when the student list beside them is sorted another way.
- Full Screen ends whenever the page is drawn again: a press on All, Assessed or Missing, the Missing tile, a competency or its ✕, See All, a day whose work the filters hide, or a change from another device. A press on any other day is safe.
- In Full Screen, a press on a page of work opens the grader behind it, out of sight.
- In a Both class, Course Grade on the Grades tab shows the level and the level's own %, never the letter. That % can differ from the course % in the header. With only points work it shows "—", though there is a letter and a %.
- Grouped by Rubric, All, Assessed and Missing do nothing. Show Class Average does nothing under Rubric or Date.
- The header's Missing count and the lists take in work from a category worth 0%. The tab's badge and the Missing tile don't, so the two can disagree.
- Add Goal does nothing once every competency has a goal or a reflection.
- Saving an empty reflection leaves a dated empty record. A reflection has no Remove and no Undo, as a goal has.
- Undo on a removed goal puts its old date back only until the class is read again. Then it has today's.
- An observation opened from a competency changes the tab but not the address, so a reload goes back to Competencies.
- The first time a class's answers arrive after signing in, the page is drawn again even while a goal or reflection is being typed. The box closes and the words are lost. Later reads wait.
- If the teacher has gone to another page of that class by then, the student's page is drawn over it.
- An override panel left open closes when the page is drawn again, and loses the level picked and the reason. Only typing in the box holds the page still.
- A preview opened from this page before the class's returned grades have arrived stays on "Loading this class…" until Phone or Chromebook is pressed, it is opened again, or its own bulletins or quizzes come in. Only Class Settings draws it when the grades arrive.
- An override set in the evening on a report's last day drops out of that report once the class is read again, because its date is kept in another time zone.
- Setting an override again moves its date to today, so an earlier report opened again loses it.
- When two devices set the same override, the last to arrive stands, even if it is the older.
- "4 of 6 handed in" counts work not marked yet, or not due yet, as handed in.
- Pointing at Since the Start always says "First four weeks" and "last four weeks", even when it compared the two halves. The open row's facts say the same.
- Saving an override with no level gives the browser's own alert. The panel's × has no spoken name, and a screen reader isn't told which level is picked.
- Group By Unit says "No Module" and "Untitled Module".
- "2 competency reflections are under Competency Goals." names a heading that is now Goals.
- Sort, Group By, the term buttons and Phone or Chromebook are announced as radio buttons, but the arrow keys don't move between them.

## The Size of It

Counted with `wc -l` on 2026-12-23.

| Part                                                | TypeScript   | Lines     |
| --------------------------------------------------- | ------------ | --------- |
| The page: header, tabs, Competencies, Grades, goals | 1 file       | 3,286     |
| Preview as Student, and its buttons                 | 3 files      | 1,455     |
| Observations                                        | 1 file       | 960       |
| The Learner Profile                                 | 1 file       | 792       |
| The Overview's picture, competencies and feedback   | 2 files      | 604       |
| The evidence for a competency                       | 1 file       | 458       |
| Edit Student                                        | 1 file       | 392       |
| Overriding a level                                  | 1 file       | 175       |
| Groups on the Grades tab                            | 1 file       | 118       |
| **All of it**                                       | **12 files** | **8,240** |

- **Styles:** `teacher/student.css` (4,849 lines) and `teacher/preview-student.css` (368), with a few rules in `teacher/tablet.css`.
- **Not counted:** `shared/work-wall.ts` (1,353), whose Work tab and small pictures are used here and which goes with the Work Wall; `teacher/work-rubric-card.ts` and `shared/work-viewer.ts`, the same; `shared/student-card.ts` (217), which the new app already uses; the header in `teacher/ui.ts` (about 115); `teacher/student-cards.ts` and `teacher/student-page-students.ts`, which are Class Settings'.
- **Tests:** 15 files in `tests/` (4,670 lines) and 17 in `e2e/` (2,027), by name. Others hold a line or two.
- **Lines in this list:** 266, of which 62 have no test at all. 54 are marked (review).

## The Order to Build

The frame comes first because the rest sits in it. After that, what a teacher asks at a desk comes before what is written there. Each slice is useful by itself. `shared/data.ts` is already split (`docs/status/removing-old-code.md`), and no part of it belongs to this page alone; what each slice leans on is named.

### 1. The Frame, the Header and Edit Student

- **Lines:** A, B, C, D, K3, K5, K6, Z, AC4 and AC5. A tab not built yet links to today's page. View as Student waits for slice 8.
- **In the door already:** the students, their order and flags; the overall grade; the counts of work to grade and of questions.
- **Missing from the door:** one student's Missing, Excused and Late work by title; how many competencies are Proficient; how many notes and goals; saving a student's details; the tab kept on the device.
- **`ui/`:** has the picture, the designation tags, the status counts, the level badge, the fields, the box and the Undo message. New: folder tabs with a figure or a badge.
- **Parts of `data.ts`:** 9 (the class list), 15 (changes from the server), 23 (loading a class).

### 2. Competencies

- **Lines:** L, M and N1 to N4. Until slice 7, an observation in the list opens today's page.
- **In the door already:** the class's competencies, folders and assessments.
- **Missing from the door:** one student's level on each competency and folder; the scores behind it; where it started and is now; the average by type of work; Now and Next step; the observations on a competency.
- **`ui/`:** has the level badge, the level bar and the segments. New: a row that opens in place, and the scale with a start mark.
- **Parts of `data.ts`:** 9 and 23.

### 3. Overriding a Level

- **Lines:** P, AC2 and AC6. All of it is Colin's review.
- **In the door already:** nothing.
- **Missing from the door:** the override with its reason and date, the level calculated under it, setting it, and clearing it.
- **`ui/`:** has the text box, the buttons and the Undo message. New: the list of levels with what each means.
- **Parts of `data.ts`:** 13 (saves under way). Also `shared/data-overrides.ts` (51), and the rule itself in `shared/calc.ts`, which stays as it is.

### 4. Grades and Work

- **Lines:** J, Q, R and S. The feedback on a piece is built here, and the Overview uses it again.
- **In the door already:** each score as the class shows it, points and %, the category grades, and what is waiting on a cell.
- **Missing from the door:** the feedback on a piece; a group's grade and its class average; what one missing piece adds; a rubric's levels across assessments; the work sent, with its pictures, links and writing.
- **`ui/`:** has the segments, the level badge, the choice menu and the card on pointing. New: the category bar, the rubric table, the work card and the page view, which the Work Wall needs too.
- **Parts of `data.ts`:** 12 (Draft and Returned). Also `shared/data-student-work.ts` (2,362), which Stage 4 splits. Cards need the new grader to open.

### 5. The Overview

- **Lines:** E, F, G, H, K1, K2 and K4.
- **In the door already:** the grade, its line over the year, the missing work with what each piece adds, and the grade with all of it in. They are on the student's card (`data-api/card.ts`), five pieces at most.
- **Missing from the door:** the pieces behind each day; the strongest and next to work on; all the missing work; how many are handed in; when too little is assessed to look ahead.
- **`ui/`:** has the card on pointing and the level bar. New: the line chart, the split bar. Full Screen must survive a press.
- **Parts of `data.ts`:** 23.

### 6. The Learner Profile

- **Lines:** V, W, X, Y, AC1 and AC3.
- **In the door already:** the questions waiting for an answer.
- **Missing from the door:** goals with their dates; reflections and confidence; self-assessments by term; the answers to About Me, the Goal Check-In and other questionnaires; reflections on feedback, with plans and answers.
- **`ui/`:** has the text box, the segments and the Undo message. New: the student's words as a quotation, and the four-step scale.
- **Parts of `data.ts`:** 13 and 15. Also `shared/data-student-records.ts` (345), `shared/student-voice.ts` (465) and `shared/data-reflect.ts` (1,020), which Stage 4 splits.

### 7. Observations

- **Lines:** T, U and N5 to N7.
- **In the door already:** adding an observation, the tags, the starters, and the observations on one assessment.
- **Missing from the door:** all of a student's observations; changing and deleting one, with its follow-ups; the flag's Undo.
- **`ui/`:** has the search box, the text box and the Undo message. New: the timeline, and the observation card, which the Observations page needs too.
- **Parts of `data.ts`:** 13. Also `shared/data-observations.ts` (1,451), which Stage 7 splits.

### 8. Preview as Student

- **Lines:** AA and AB. On the Mac it is the real student page in a web view.
- **In the door already:** which grades are returned.
- **Missing from the door:** whether the class's Student Page is on; whether a student's page is paused; the student page's own view of one student, from returned grades only.
- **`ui/`:** has the box, the segments and the close button. New: the drawn phone and Chromebook.
- **Parts of `data.ts`:** 12 and 23. The page inside is `s/`, as it is.

## Questions for Colin

Answered on 2026-12-23: `docs/decisions/topics/student-page.md`. The numbers are those of `2026-12-23-how-the-other-pages-work.md`, "The Student's Page" (removed; in git history).
