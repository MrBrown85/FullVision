# The Grader, Everything It Does

The list the rebuilt Grader is held to, on the web and in the Mac app, as `gradebook-parity.md` is for the Gradebook (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`, point 9). Read from the code and tests on 2026-12-22 and 23. Nothing is built from it until Colin has answered the questions at the end.

Slices 1 and 2 of The Order to Build, every line that needs Colin's review, and the facts in the questions had a second reading against the code on 2026-12-23; the other lines have not.

**A change to today's Grader adds or edits its line here in the same pull request.**

**Web** and **Mac** take a ✓ when the line works there and a test proves it. **Today's proof** is the test that holds the line now: `e/` is `e2e/`, `u/` is `tests/`, and `gr-` stands for `grader-`. "None found" means a search found no test that holds it, so the new one is likely the first. Words in brackets after a test say what it doesn't hold, or the only part it does. _Needs Colin's review_ marks a line that decides a grade or what a student sees: building it differently needs his word.

A class **holds grades** when its students have their page and Return Grades is When I Return Them. The other choice is As Soon As I Save.

Add Work, Print, the quiz's own card and the Assignments page's class list get lists of their own.

## Opening and Closing

| #   | What it does                                                                                                | Today's proof                                                                      | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --- | --- |
| A1  | A click opens it over the page, which stays behind, dimmed                                                  | `e/gradebook-grader-dialog` (not the dimming)                                      |     |     |
| A2  | It grows from the cell, row or stack pressed in 220 ms, with no overshoot; at once with Reduce Motion       | `e/gr-open-glide` (from a cell only)                                               |     |     |
| A3  | The glide plays whole on a busy page, and the Grader appears even if the browser's animations are stuck     | `e/gr-open-glide`                                                                  |     |     |
| A4  | A click made while it is still growing lands on the button aimed at                                         | `e/gr-open-glide`                                                                  |     |     |
| A5  | With work to show it fills the window, less 12 px; with none it is at most 960 px wide                      | None found                                                                         |     |     |
| A6  | The work side shows when the piece takes student work, and when work is in after that was turned off        | `u/gr-work-pane`, `e/gr-work-pane`                                                 |     |     |
| A7  | There is no work side on a draft, on a reading benchmark, or where no work is taken and none is in          | `u/gr-work-pane` (not the benchmark)                                               |     |     |
| A8  | It asks for the newest hand-ins as it opens                                                                 | None found                                                                         |     |     |
| A9  | It steps through the students the page gave it, in that order; with none given, the class by last name      | `e/group-grader`, `u/work-wall` (not by last name)                                 |     |     |
| A10 | Opening one closes any other                                                                                | None found                                                                         |     |     |
| A11 | The keyboard goes to the Grader, and the page behind doesn't scroll                                         | `u/assignments-scroll-focus` (not the page behind)                                 |     |     |
| A12 | Done closes it                                                                                              | `e/gradebook-grader-dialog`, `e/dashboard-to-grade-starts`                         |     |     |
| A13 | A press on the dimmed page closes it                                                                        | None found                                                                         |     |     |
| A14 | Closing saves a box still being typed in. _Needs Colin's review_                                            | `e/gr-step-right-student`                                                          |     |     |
| A15 | Closing leaves the page as it was, the same cards open, showing what was graded                             | `e/work-wall`                                                                      |     |     |
| A16 | From the Gradebook, it closes on the cell of the student it ended on, selected                              | `u/gradebook-focus-stays-on-cell`, `u/gr-merged` (after moving to another student) |     |     |
| A17 | It closes by itself if its assessment or its student is deleted                                             | None found                                                                         |     |     |
| A18 | Questions, the Print box and the Return for Revision sheet open above it, and closing them comes back to it | None found                                                                         |     |     |
| A19 | It works in Demo Mode, where everything stays on this device                                                | `u/pin-grader-dialog-writes`                                                       |     |     |
| A20 | In Demo Mode with the student page off, only work the teacher added shows, not the sample work              | `e/gr-work-pane`, `u/work-wall`                                                    |     |     |

## The Top Bar

| #   | What it does                                                                                                                                                                             | Today's proof                                                        | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --- | --- |
| B1  | One bar: the student or group, chips, the assessment's title, the menus and Done                                                                                                         | `u/gr-dialog-return` (not the chips), `e/toolbar-consistency`        |     |     |
| B2  | The student reads First Last, by the preferred name when there is one; a long name ends in …                                                                                             | `e/group-grader` (not the …, nor the preferred name)                 |     |     |
| B3  | ‹ and › are Previous Student and Next Student, or Previous and Next on a group; off at the first and the last                                                                            | `e/group-grader`, `u/gr-queue`, `u/gr-dialog-return` (on a group)    |     |     |
| B4  | Chip: Handed In Oct 30, by the day where the class is                                                                                                                                    | `u/gr-work-pane`                                                     |     |     |
| B5  | Chip: Not In, or Missing or Excused when nothing is in and that is set                                                                                                                   | `u/gr-work-pane` (Not In only)                                       |     |     |
| B6  | Chip: Added by You Oct 30, or Handed In on Paper                                                                                                                                         | `e/gr-work-pane`, `e/unsubmit-work`                                  |     |     |
| B7  | Chip on group work: Sent by Mia K. Nov 3                                                                                                                                                 | None found                                                           |     |     |
| B8  | A Late chip when it came in after the due day or is marked Late; 7 Days Late while nothing is in                                                                                         | `u/gr-work-pane`                                                     |     |     |
| B9  | Pointing at the chip gives the whole line: "Submitted Oct 30, 8:41 pm · 2 photos"                                                                                                        | `u/gr-work-pane`, `e/gr-work-pane`                                   |     |     |
| B10 | With nothing in, that line says how late it is, or when it is due                                                                                                                        | `u/gr-work-pane`                                                     |     |     |
| B11 | Same Photo as Mia K. when a page is exactly another student's; pressing it opens that student                                                                                            | `u/gr-work-pane`, `u/gr-work-counts`                                 |     |     |
| B12 | Members of one group are never flagged for the same photo                                                                                                                                | None found                                                           |     |     |
| B13 | The title sits in the middle, and a line under it says what the piece counts as, in a class that shows a course %                                                                        | None found                                                           |     |     |
| B14 | Needs a Category shows on a piece without one, in a class that has categories; never on a reading benchmark                                                                              | `e/category-required` (not the benchmark)                            |     |     |
| B15 | ⋯ holds Print Rubrics, Level Words, Rubric Over the Work and Unsubmit, each with its icon, each only where it works                                                                      | `e/gr-layout`, `e/gr-divider`, `e/gr-level-words`, `e/unsubmit-work` |     |     |
| B16 | ⋯ is gone when it would be empty                                                                                                                                                         | None found                                                           |     |     |
| B17 | Unsubmit is for one student's own work; not a group's, and not the first version of a revision                                                                                           | None found                                                           |     |     |
| B18 | It asks "Unsubmit Ana's Work?", with Unsubmit and Keep It, and says when photos would be gone for good                                                                                   | `u/gr-work-pane`, `e/unsubmit-work`                                  |     |     |
| B19 | It puts the piece back to not handed in, paper too, and keeps the grade and its comments. Marks on its pages and comments pinned to its writing go with the work. _Needs Colin's review_ | `u/gr-work-pane`, `e/unsubmit-work` (not the marks going)            |     |     |
| B20 | After it, Add Work is back at once                                                                                                                                                       | `e/unsubmit-work`                                                    |     |     |
| B21 | Saying yes after moving to another student deletes nothing                                                                                                                               | `u/gr-work-pane`                                                     |     |     |
| B22 | Done is grey, not blue, while a Return waits, so only one button is blue                                                                                                                 | None found                                                           |     |     |
| B23 | At 900 px or narrower the title goes and one chip stays; at 600 px the chips go. An upright iPad keeps the title (E13)                                                                   | None found                                                           |     |     |
| B24 | Nothing in the bars is cut off, in the wide font too                                                                                                                                     | `e/toolbar-consistency`                                              |     |     |

## The Queue of Students

| #   | What it does                                                                                                                                       | Today's proof                                          | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --- | --- |
| C1  | Show lists To Grade, To Return, Returned, Not In and All, each with its count; one with nobody is grey                                             | `u/gr-work-counts`, `u/assignments-return`             |     |     |
| C2  | To Grade and Not In are there only while the piece takes work                                                                                      | `u/gr-work-counts`                                     |     |     |
| C3  | There is no Show with one student, on a reading benchmark, or in a class with no work and no Return                                                | `u/assignments-return`                                 |     |     |
| C4  | Under them, Students to Grade (or Groups to Grade) names who waits; a click opens one, and the one on screen has a dot                             | `u/gr-work-pane`, `e/gr-work-pane` (not the dot)       |     |     |
| C5  | A choice that leaves out the student on screen opens its first                                                                                     | `u/assignments-return`, `e/gr-work-pane`               |     |     |
| C6  | ‹ and › follow the choice; when it runs out, Show goes back to All                                                                                 | `u/assignments-return`, `u/gr-queue`                   |     |     |
| C7  | A group graded together counts once in To Grade                                                                                                    | `u/gr-work-counts`, `u/group-grading`                  |     |     |
| C8  | Excused with nothing in is not in Not In; Missing is                                                                                               | `u/gr-work-counts`                                     |     |     |
| C9  | Any grade, tick or comment takes a student out of To Grade. A mark on the page does so only on a revision, and Late alone doesn't                  | `u/gr-work-counts`, `u/revision-data` (the revision)   |     |     |
| C10 | The counts are the same as on the Assignments card, the Gradebook and the Dashboard                                                                | `u/assignments-return-counts`, `u/to-grade-everywhere` |     |     |
| C11 | Stepping saves a box still being typed in, for the student it was typed for. _Needs Colin's review_                                                | `e/gr-step-right-student`, `u/gr-box-student`          |     |     |
| C12 | Stepping never copies a score to the next student or empties theirs. _Needs Colin's review_                                                        | `e/gr-step-right-student`, `u/gr-box-student`          |     |     |
| C13 | The next student opens at the top of the rubric, and fades in over 0.15 s                                                                          | `e/gr-step-scroll` (not the fade)                      |     |     |
| C14 | The same criterion's card, or the points box with its score selected, has the keyboard for the next student                                        | `e/gr-points-keys`, `e/gr-step-scroll`                 |     |     |
| C15 | From Assignments, group work steps by group, each followed by its members graded separately, then students in no group                             | `e/group-grader`, `u/gr-queue` (by group only)         |     |     |
| C16 | From the Gradebook, the Inbox or the Work Wall, group work keeps to the students given, in their order                                             | `e/group-grader`                                       |     |     |
| C17 | From the Inbox, the last student's › reads "Next: Lab Report →" and opens that piece in the same window                                            | `u/gr-queue`, `e/gr-queue`                             |     |     |
| C18 | ‹ on its first student goes back to the piece before, on that one's last student                                                                   | `u/gr-queue`, `e/gr-queue`                             |     |     |
| C19 | Pieces since deleted, or with none of the class left, are passed over                                                                              | `u/gr-queue`                                           |     |     |
| C20 | Each piece opens on the Show the run began with, with Mark Up away and a fresh view of the work                                                    | `u/gr-queue` (the Show only)                           |     |     |
| C21 | Started partway down the Inbox, it goes round to the stacks above before it ends                                                                   | None found                                             |     |     |
| C22 | On the last piece › reads Finish, and shows All Caught Up with what is graded on each piece                                                        | `u/gr-queue`, `e/gr-queue`                             |     |     |
| C23 | All Caught Up has Return N Graded and Not Yet, or Done alone with nothing waiting; ← goes back to the last student                                 | `u/gr-queue`, `e/gr-queue`                             |     |     |
| C24 | Return N Graded there asks once, naming three and how many others, returns every piece and closes; Not Yet returns nothing. _Needs Colin's review_ | `u/gr-queue`, `e/gr-queue`                             |     |     |

## The Work's Pages

| #   | What it does                                                                                                      | Today's proof                                        | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --- | --- |
| D1  | Every page shows at once, one under another; there is no page switching                                           | `u/gr-work-pane`, `e/student-work-signed-in`         |     |     |
| D2  | Fits: Fit Width, Whole Page and, with two or more pages, Side by Side                                             | `u/gr-work-pane`                                     |     |     |
| D3  | It opens at Fit Width, or the fit and zoom last chosen on this device                                             | `e/markup`, `u/gr-work-pane`                         |     |     |
| D4  | Side by Side: up to 3 in a row, 4 as two by two, 5 or 6 in three columns, more in four                            | None found                                           |     |     |
| D5  | A page clicked in Side by Side opens at Fit Width, at the top; the fit kept doesn't change                        | `u/gr-work-pane`                                     |     |     |
| D6  | − and + step through 50, 75, 100, 125, 150, 175, 200 and 300%; each is off at its end                             | `u/gr-work-pane` (not − at 50%)                      |     |     |
| D7  | The zoom menu lists the fits, then 50, 100, 150, 200 and 300%, and the zoom that is on                            | None found                                           |     |     |
| D8  | A fit chosen sets the zoom back to 100% and the work back to the centre                                           | `u/gr-work-pane`, `e/gr-hand`                        |     |     |
| D9  | A zoom glides in 0.18 s and holds the spot in the middle, even at three quick presses                             | `e/gr-glide`, `e/markup`, `e/teacher-writing`        |     |     |
| D10 | With Reduce Motion a zoom lands at once. A resized window fits again with no glide                                | `e/gr-glide`                                         |     |     |
| D11 | Past 100% the work moves every way and stays where it is left, always partly in view                              | `e/gr-hand`                                          |     |     |
| D12 | Another student's work opens at its top, centred; the same student drawn again keeps its place                    | `e/gr-hand` (not the second half)                    |     |     |
| D13 | Dragging moves the work with the pointer; a press that moves under 4 px is a click                                | `e/gr-hand` (not the 4 px)                           |     |     |
| D14 | Ctrl or ⌘ with the wheel, or a pinch, zooms about the pointer; over the rubric that is the browser's own zoom     | `e/gr-hand`                                          |     |     |
| D15 | Rotate turns the page nearest the middle a quarter turn; in Side by Side each page has its own                    | `u/gr-work-pane`, `e/gr-glide`                       |     |     |
| D16 | A turn is for looking only: it is gone when the Grader closes                                                     | `u/gr-work-pane`                                     |     |     |
| D17 | There is no Rotate on typed writing alone                                                                         | None found                                           |     |     |
| D18 | A page shows its small picture at once, then the full one; one not here yet is a grey box, never a broken picture | `u/gr-pages`, `e/gr-page-requests`, `e/gr-work-pane` |     |     |
| D19 | The students on each side are fetched ahead; going back downloads nothing again                                   | `u/gr-pages`, `e/gr-page-requests`                   |     |     |
| D20 | A picture that arrives after moving on never shows on the wrong student. _Needs Colin's review_                   | `u/gr-work-pane`                                     |     |     |
| D21 | A tool bar short of room drops its words, then shrinks, then takes two rows. It is never cut                      | `e/toolbar-consistency`, `e/gr-divider`              |     |     |
| D22 | The student's note shows under the pages: "Ana's Note, Sent With the Work", or "Sent for the Group"               | `u/gr-work-pane`, `u/group-grading`                  |     |     |

## The Rubric's Edge

| #   | What it does                                                                                                    | Today's proof                    | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------- | -------------------------------- | --- | --- |
| E1  | Dragging the edge sets the rubric's width, from 400 px to 70% of the window                                     | `e/gr-divider`                   |     |     |
| E2  | Beside the rubric the work keeps at least 540 px; under it, 360 px                                              | `e/gr-divider` (not the 360)     |     |     |
| E3  | It follows the pointer exactly and stays where let go. A press must move 4 px first, 8 with a finger            | `e/gr-divider` (not the 4)       |     |     |
| E4  | A click on the handle swaps the large rubric for the small one (464 px) and forgets a dragged width             | `e/gr-divider`                   |     |     |
| E5  | Large is 42% of the window, 560 to 760 px                                                                       | `e/gr-divider`, `e/gr-work-pane` |     |     |
| E6  | Going small also sets Fit Width                                                                                 | `u/gr-work-pane`                 |     |     |
| E7  | Every kind of grading fits both sizes with nothing cut off                                                      | `e/gr-work-pane`, `e/gr-divider` |     |     |
| E8  | Rubric Over the Work floats the rubric over it, and the work keeps the whole width                              | `e/gr-divider`                   |     |     |
| E9  | Over the work, the tool bars, Whole Page and Side by Side keep to the part still showing                        | `e/gr-divider` (the bars only)   |     |     |
| E10 | Over the work, a zoomed page can be pulled out from under the rubric                                            | `e/gr-hand`                      |     |     |
| E11 | Beside and over keep a width each, on this device, and swap with a 0.18 s glide                                 | `e/gr-divider`                   |     |     |
| E12 | An iPad on its side starts with the rubric over the work, until the teacher chooses                             | `e/gr-divider`                   |     |     |
| E13 | An iPad held upright has the work above and the rubric below, filling the screen, with a title that stays clear | `e/ipad-portrait`                |     |     |
| E14 | A computer window 900 px or narrower has them half and half, with no handle                                     | None found                       |     |     |
| E15 | On an upright iPad a tap on the handle gives the work more height: 64 to 36, from 46 to 54                      | None found                       |     |     |
| E16 | With the work above, there is no Rubric Over the Work, and a drag keeps no width                                | `e/gr-divider` (the drag only)   |     |     |

## Other Kinds of Work

| #   | What it does                                                                                                                                                                                      | Today's proof                                          | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --- | --- |
| F1  | Typed writing shows as a white sheet before any photos, its words growing with the zoom                                                                                                           | `e/teacher-writing`                                    |     |     |
| F2  | Its highlights, superscripts and subscripts show; a link in it is plain text and can't be followed                                                                                                | `e/writing-marks`, `u/writing-model`                   |     |     |
| F3  | While it loads: "Opening the writing…"; if it fails, it says to check the connection and open it again                                                                                            | None found                                             |     |     |
| F4  | Writing alone has Comment on the bar and no Mark Up                                                                                                                                               | `e/teacher-writing`                                    |     |     |
| F5  | Download the Word File gives the original, when the writing came from Word; the button says so if it fails                                                                                        | `e/teacher-word-file` (not the failure)                |     |     |
| F6  | A Pages, Keynote, Numbers, Excel, PowerPoint or old Word file is a card: its kind, and that it is read in its own app                                                                             | `u/kept-file`, `e/teacher-word-file`                   |     |     |
| F7  | Its Download gives the file as handed in; the button says so if it fails                                                                                                                          | `u/kept-file`, `e/teacher-word-file` (not the failure) |     |     |
| F8  | Links the teacher attached to the student's work show on a card and open in a new tab, web addresses only                                                                                         | `e/work-wall` (not the web-only rule)                  |     |     |
| F9  | Paper says "Handed in on paper. Grade it from the paper."                                                                                                                                         | `u/gr-work-pane`, `e/unsubmit-work`                    |     |     |
| F10 | With nothing in, the work side is Add Work for Dee, with Choose Files                                                                                                                             | `u/gr-work-pane`, `e/gr-work-pane`                     |     |     |
| F11 | It takes photos, PDFs (a page a sheet) and Word files (typed writing with its photos)                                                                                                             | `u/gr-work-pane`, `e/teacher-word-file`                |     |     |
| F12 | A file it can't take says why, on that student only; while files go in, the button is off                                                                                                         | `u/gr-work-pane` (not the button)                      |     |     |
| F13 | Set Dee To, with nothing in, fills only the empty criteria with one level and marks the work handed in on paper. _Needs Colin's review_                                                           | `u/gr-work-pane`                                       |     |     |
| F14 | Set Dee To isn't on points or Complete/Incomplete work, and does nothing under Missing or Excused. Its Undo takes the levels off again; the work stays handed in on paper. _Needs Colin's review_ | `u/gr-work-pane` (Missing only)                        |     |     |
| F15 | Every member of a group sees the one set of files the group sent                                                                                                                                  | `u/group-work-reader` (the data, not the screen)       |     |     |
| F16 | A second hand-in takes the place of the first; only a revision keeps the first to look back at                                                                                                    | `u/group-work-reader` (the data, not the screen)       |     |     |

## Comments Pinned to Writing

| #   | What it does                                                                                                                                                                                     | Today's proof                                                   | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | --- | --- |
| G1  | Selecting words brings up Comment above them; Comment on the bar pins to what is selected                                                                                                        | `e/writing-comments`                                            |     |     |
| G2  | With nothing selected, Comment lights the sentence under the pointer, and a click pins to it                                                                                                     | `e/writing-comments`                                            |     |     |
| G3  | Comments sit in a column beside the sheet, level with their words, 8 px apart, numbered in order                                                                                                 | `e/writing-comments`                                            |     |     |
| G4  | The words get an outline, not a fill, so the student's own highlights still show                                                                                                                 | `e/writing-marks`                                               |     |     |
| G5  | A click on a comment or its words lights both; again lets go                                                                                                                                     | `e/writing-comments`                                            |     |     |
| G6  | Enter saves, Shift+Enter starts a line, Escape or ✕ drops it; an empty new one isn't kept                                                                                                        | `e/writing-comments` (not Shift+Enter)                          |     |     |
| G7  | A comment holds 1,000 characters                                                                                                                                                                 | None found                                                      |     |     |
| G8  | From the Bank fills the box from the rubric's kept comments, its criteria's and overall ones, most used first, with the student's name in                                                        | `e/writing-comments`                                            |     |     |
| G9  | From the Bank isn't there with no rubric                                                                                                                                                         | `e/writing-comments`                                            |     |     |
| G10 | A lit comment has Edit, Delete and Add to Bank; Add to Bank goes once the bank has it                                                                                                            | `e/writing-comments` (not Add to Bank going)                    |     |     |
| G11 | Delete is at once, with no question and no Undo                                                                                                                                                  | `e/writing-comments`                                            |     |     |
| G12 | The student sees them at Return, or as each is saved in a class that doesn't hold grades; only while Students See Your Mark Up is on, and never under Missing or Excused. _Needs Colin's review_ | `e/writing-comments` (Return only)                              |     |     |
| G13 | If another device saved first, both devices’ comments are kept; one changed on both shows twice. One deleted here comes back                                                                     | `u/writing-comments-other-device`, `e/markup-reflect-signed-in` |     |     |

## Mark Up

| #   | What it does                                                                                                                     | Today's proof                                    | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| H1  | Mark Up, or M, brings the tools down in place; nothing on the page moves                                                         | `e/markup`, `u/markup-desktop`                   |     |     |
| H2  | There is none with no pages in, and none on the first version of a revision                                                      | `u/markup-desktop` (no pages only)               |     |     |
| H3  | Tools: Hand, Pen, Highlight, Note, Tick, Cross and Eraser. Colours: red, green and blue                                          | `u/markup-desktop`, `e/gr-hand`                  |     |     |
| H4  | It opens on a red Pen. The next student keeps the tools down, the same tool and colour, if they have pages                       | `u/markup-desktop` (not the kept tool)           |     |     |
| H5  | Highlight is a wide see-through line. Along a line of writing it settles onto it, tilted if the page is                          | `u/markup`, `u/markup-snap`, `e/markup`          |     |     |
| H6  | Tick and Cross are placed with a click; the Eraser takes whole marks, by a click or a drag                                       | `u/markup-desktop`                               |     |     |
| H7  | Note puts a pin and a box, up to 500 characters: Save Note or Enter keeps it, Cancel or Escape drops it                          | `u/markup-desktop`                               |     |     |
| H8  | An empty note can't be saved                                                                                                     | None found                                       |     |     |
| H9  | A saved note is a numbered pin with its words beside it; its × takes it away while the tools are down                            | `u/markup-desktop`                               |     |     |
| H10 | Undo and Redo act on the page last marked                                                                                        | `u/markup-desktop`                               |     |     |
| H11 | A chip says who sees the marks: Shown on Return, Shown Right Away or Not Shown, with a sentence on hover. _Needs Colin's review_ | `u/markup-desktop`                               |     |     |
| H12 | Each mark saves as it is made. There is no Save                                                                                  | `u/markup-desktop`, `e/markup-reflect-signed-in` |     |     |
| H13 | If another device saved first, it says so and shows the newest marks                                                             | `u/markup-desktop`                               |     |     |
| H14 | It says when the class can't keep marks, when the page was taken back, and when a save fails                                     | `u/markup-desktop` (the first only)              |     |     |
| H15 | Marks made after a Return wait for the next one: "Marks saved. Not returned yet." _Needs Colin's review_                         | `u/markup-desktop`                               |     |     |
| H16 | A mark erased before the Return never reaches the student. _Needs Colin's review_                                                | `u/markup-desktop`, `e/markup`                   |     |     |
| H17 | Marks still show with the tools away                                                                                             | `u/markup-desktop`, `e/markup`                   |     |     |
| H18 | A mark lands under the pointer at any zoom, and on a turned page turns with it                                                   | `e/markup`, `u/markup-desktop`, `u/markup`       |     |     |
| H19 | The student's photo is never changed. _Needs Colin's review_                                                                     | `u/markup-desktop`, `u/markup-data`              |     |     |
| H20 | The rubric can be used while the tools are down, and the zoom menu opens over them                                               | `u/markup-desktop`, `e/markup`                   |     |     |

## A Recording

| #   | What it does                                                                                                   | Today's proof                                                | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --- | --- |
| J1  | A recording shows as a card in place of the photos, never as Not In                                            | `e/gr-recording` (not the second half)                       |     |     |
| J2  | The line reads "Recording · 0:22 · 2 Parts · Handed In Dec 3"; over the time limit the length says by how much | `e/recording-over-teacher`, `u/recording-over` (the limit)   |     |     |
| J3  | A strip of parts sits over the waveform, each as wide as its share, named, in its speaker's colour             | `e/gr-recording`, `e/gr-recording-group`, `u/gr-audio-model` |     |     |
| J4  | With two or more people, each one's talk time shows                                                            | None found                                                   |     |     |
| J5  | A narrow part drops words, not letters                                                                         | None found                                                   |     |     |
| J6  | A part added after grading started has a banner, and Play Part 3 plays it and sends the banner away for good   | `e/gr-recording`                                             |     |     |
| J7  | Back 10 Seconds, Play or Pause, Forward 10 Seconds, and the time                                               | `e/gr-recording`                                             |     |     |
| J8  | A click on a part plays it; a click on the waveform only moves there                                           | `e/gr-recording`                                             |     |     |
| J9  | It opens where the teacher stopped, and says "Resumed at 5:06"; played to the end, it starts over next time    | `e/gr-recording` (not starting over)                         |     |     |
| J10 | The place is saved every 2 seconds, on Pause and on leaving; leaving stops it                                  | `e/gr-recording`                                             |     |     |
| J11 | At the end the keyboard goes to the first criterion with no level                                              | `e/gr-recording`                                             |     |     |
| J12 | Speeds 1×, 1.5× and 2× keep the voice's pitch                                                                  | `e/gr-recording`, `u/gr-audio-model`                         |     |     |
| J13 | Skip Silence jumps quiet of 1.5 seconds or more; Voice Boost lifts quiet voices                                | `e/gr-recording`, `u/audio-engine`                           |     |     |
| J14 | Those three are kept for the next recording, on this device                                                    | `e/gr-recording`                                             |     |     |
| J15 | A part this device can't play is converted here and plays                                                      | `e/audio-fallback`                                           |     |     |
| J16 | A part that can't be loaded or played says nothing: Play just stops. **A bug** (see Not Carried Over)          | None found                                                   |     |     |
| J17 | Keys: Space, , and ., C, L, [ and ], Shift+1 to 9, and ? for the list of them                                  | `e/gr-recording`, `u/gr-audio-model`                         |     |     |
| J18 | L loops: the start, the end (over half a second later), then off; Loop On shows, and a click ends it           | `e/gr-recording`, `u/gr-audio-model` (not the half second)   |     |     |
| J19 | Those keys do nothing in a box or under a question; the Grader's own keys keep working                         | `e/gr-recording`, `u/gr-audio-model`                         |     |     |
| J20 | It all fits at 1366 × 640, 1536 × 740 and 1920 × 950, in every font                                            | `e/gr-recording`                                             |     |     |

### Comments at a Moment

| #   | What it does                                                                                                                                                                                                                                    | Today's proof                         | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --- | --- |
| J21 | Comment at 5:06 asks which criterion, the last one used first, or No Criterion; with no rubric it asks nothing                                                                                                                                  | `e/gr-recording` (not with no rubric) |     |     |
| J22 | Escape or a click away from that menu makes no comment                                                                                                                                                                                          | `e/gr-recording`                      |     |     |
| J23 | Comments list in time order, each with its time, criterion, words and Delete, and a pin on the waveform                                                                                                                                         | `e/gr-recording`, `u/gr-audio-model`  |     |     |
| J24 | A comment's time or its pin plays from there                                                                                                                                                                                                    | `e/gr-recording`                      |     |     |
| J25 | Resting on a pin plays 1.5 seconds before to 3 after, then goes back                                                                                                                                                                            | `e/gr-recording`                      |     |     |
| J26 | They save 0.6 seconds after the last key, and on leaving; a refused save is tried again                                                                                                                                                         | `e/gr-recording` (not the retry)      |     |     |
| J27 | An empty comment with no criterion goes; one with a criterion stays                                                                                                                                                                             | `u/gr-audio-model`                    |     |     |
| J28 | Delete is at once, with no question and no Undo                                                                                                                                                                                                 | `e/gr-recording`                      |     |     |
| J29 | A recording holds 300 comments                                                                                                                                                                                                                  | None found                            |     |     |
| J30 | A level picked while it plays marks that moment on the criterion, one mark each; its time plays from there                                                                                                                                      | `e/gr-recording`, `u/gr-audio-model`  |     |     |
| J31 | Students see these comments when the grade is returned, or at once in a class that doesn't hold grades; only while Students See Your Mark Up is on, and never under Missing or Excused. A group's are the whole group's. _Needs Colin's review_ | None found                            |     |     |

### Sent as a Link, or Sent Again

| #   | What it does                                                                                                   | Today's proof                                       | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --- | --- |
| J32 | A link shows the site, when it was sent and Open in a New Tab, web addresses only, with no player              | `e/gr-recording`                                    |     |     |
| J33 | Comments at a Time takes 2:14, 1:02:10 or seconds; a time it can't read says so and adds nothing               | `e/gr-recording`, `u/gr-audio-model`                |     |     |
| J34 | Ask for the File opens Return for Revision with What to Fix filled in; nothing goes until the teacher sends it | `e/gr-recording`                                    |     |     |
| J35 | Sent again, it opens on the new one, with First Time and Sent Again over it                                    | `e/gr-recording`                                    |     |     |
| J36 | Each part says Same as Before, Redone or Added, and Play What Changed plays from the first that isn't the same | `e/gr-recording`, `u/gr-audio-model`                |     |     |
| J37 | Earlier comments move with their part, once, and say where they are now; First Time is read only               | `e/gr-recording`, `u/gr-audio-model` (not the once) |     |     |
| J38 | The levels given the first time are outlined on the rubric                                                     | None found                                          |     |     |

### By a Group

| #   | What it does                                                                                                | Today's proof                                    | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| J39 | Over 6 parts or 2 people it has the group's card: the part playing, named, and All 11 Parts to choose from  | `e/gr-recording-group`, `u/gr-audio-group-model` |     |     |
| J40 | Who Spoke has a row for each member in the group's order, with parts and time. Nobody is ranked             | `e/gr-recording-group`, `u/gr-audio-group-model` |     |     |
| J41 | A member with no part reads "Hasn't Recorded · 0:00"                                                        | `e/gr-recording-group`, `u/gr-audio-group-model` |     |     |
| J42 | Under the rubric it says "One grade for all 8.", who hasn't recorded, and Return names how many: "Return 8" | `e/gr-recording-group`                           |     |     |
| J43 | 30 parts and 12 people still fit                                                                            | `e/gr-recording-group`                           |     |     |

## The Transcript

| #   | What it does                                                                                               | Today's proof                              | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| K1  | Transcript sits under the comments; open or closed is kept on this device                                  | `e/gr-transcript`                          |     |     |
| K2  | It says where it came from: Sent by the Students, Made on Your Computer, or None Sent. With both, a switch | `e/gr-transcript`, `u/gr-transcript-model` |     |     |
| K3  | One the teacher makes is never shown to students, and says so. _Needs Colin's review_                      | `e/gr-transcript` (the words "You Only")   |     |     |
| K4  | It is made on this computer; the recording goes nowhere                                                    | `e/transcribe`                             |     |     |
| K5  | The teacher picks the language: English, French, Punjabi, Mandarin, Spanish or Hindi, kept for the class   | `e/gr-transcript` (not the keeping)        |     |     |
| K6  | The first time it says how much is still to download; then which part it is on, with Stop                  | `e/gr-transcript`, `u/gr-transcript-model` |     |     |
| K7  | Playing and grading go on meanwhile; after moving on it still saves to the right student                   | `e/gr-transcript` (not the second half)    |     |     |
| K8  | One is made at a time, and when it can't be made it says why                                               | `e/transcribe`, `u/transcribe`             |     |     |
| K9  | A finished one saves with the submission. A failed save says it shows only until the teacher leaves        | `e/gr-transcript` (not the failure)        |     |     |
| K10 | Lines are grouped by part and speaker; the one being spoken is lit and kept in view                        | `e/gr-transcript`, `u/gr-transcript-model` |     |     |
| K11 | It stops following for 3 seconds after the teacher scrolls it                                              | None found                                 |     |     |
| K12 | A click on a line plays from there; Comment on These Words makes a comment at that time                    | `e/gr-transcript`                          |     |     |

## The Rubric Side

| #   | What it does                                                                                                                                                                                                  | Today's proof                                                             | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --- | --- |
| L1  | The rubric's own name heads it, or Rubric, or Competencies with no rubric; nothing on points, Complete/Incomplete and a reading benchmark                                                                     | `u/gr-dialog-return` (not Rubric), `u/assignments-return` (the benchmark) |     |     |
| L2  | Missing, Excused and Late sit at its head; a reading benchmark has no Late                                                                                                                                    | `e/gr-layout`, `u/assignments-return` (the benchmark)                     |     |     |
| L3  | Levels run in the class's order, Extending First or Emerging First                                                                                                                                            | `u/gr-dialog-return` (not Emerging First)                                 |     |     |
| L4  | A level given on one criterion never lands on another with the same competency. _Needs Colin's review_                                                                                                        | `u/rubric`                                                                |     |     |
| L5  | With some criteria blank, the grade comes from the ones scored, with no warning. _Needs Colin's review_                                                                                                       | `u/rubric` (not the warning)                                              |     |     |
| L6  | The foot has the grade in words, new after every change: "Developing (1.7)", with a percent in a Letter class and both in a Both class; "7 of 10"; Complete, Incomplete or Not Graded. _Needs Colin's review_ | `e/gr-levels-points`, `u/gr-dialog-return` (not Letter or Both)           |     |     |

### Each Kind of Grading

| #   | What it does                                                                                                                                                                              | Today's proof                                                          | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --- | --- |
| L7  | Standard: each criterion is a card with its name, Comment and four levels in one bar                                                                                                      | `e/gr-rubric-tiles`                                                    |     |     |
| L8  | Pointing at a level gives its name and its words                                                                                                                                          | `e/gr-rubric-tiles`                                                    |     |     |
| L9  | Advanced: a criterion with checkboxes has them in a column under each level, open at first unless Hide Checklists was picked on the Assignments page on this device; Checklist folds them | `e/gr-advanced-tiles` (not Hide Checklists)                            |     |     |
| L10 | The button gives the number ticked, never "2 of 6"                                                                                                                                        | `e/gr-advanced-tiles`                                                  |     |     |
| L11 | On a narrow rubric (under 640 px) the boxes are full-width rows, and a level with none is left out                                                                                        | None found                                                             |     |     |
| L12 | A click on a box's words ticks it                                                                                                                                                         | `e/gr-checklist-ids`                                                   |     |     |
| L13 | Ticks set the highest level whose boxes are all ticked, and clearing one lowers it. _Needs Colin's review_                                                                                | `u/pin-grader-dialog-writes`, `e/gr-advanced-tiles`, `u/rubric-checks` |     |     |
| L14 | A level the teacher picked by hand stays, whatever is ticked after. There is no Suggested line. _Needs Colin's review_                                                                    | `u/pin-grader-dialog-writes`, `e/gr-advanced-tiles`                    |     |     |
| L15 | Six-Point, or a rubric's own levels: its own 2 to 6 columns, numbered and named, with no − or +                                                                                           | `e/gr-group-rows` (six columns, on group work)                         |     |     |
| L16 | Pointing at a column says what it counts as. Six-Point counts as 1, 1+, 2, 3, 3+ and 4. _Needs Colin's review_                                                                            | `u/rubric-scale` (the counting)                                        |     |     |
| L17 | Its checklists set the column they complete. _Needs Colin's review_                                                                                                                       | None found                                                             |     |     |
| L18 | Single-Point: Work On, the standard's words, and Went Beyond, with a key over them when no student work is beside it; both boxes can stay blank                                           | `e/single-point-grading`, `e/gr-layout` (the key)                      |     |     |
| L19 | Beside student work it stacks: name, codes, the words under "Proficient Standard", levels, Work On, Went Beyond                                                                           | None found                                                             |     |     |
| L20 | Its level bar never leaves the middle column at 1024 px and wider                                                                                                                         | `e/gr-layout`                                                          |     |     |
| L21 | No rubric: a card for each competency with its name, code, words, levels and a Comment (Optional) box                                                                                     | `e/gr-levels-points`, `u/gr-dialog-return` (not the code)              |     |     |
| L22 | Work linked to no competency has one card, Overall, with no comment box of its own: the Overall Comment is its one comment                                                                | `u/pin-grader-dialog-writes`                                           |     |     |
| L23 | A competency or a Single-Point criterion says Not Scored until a level is picked                                                                                                          | `e/gr-levels-points`, `u/gr-dialog-return` (Single-Point)              |     |     |
| L24 | If the piece's rubric can't be found, it is graded by competency                                                                                                                          | None found                                                             |     |     |
| L25 | Complete/Incomplete: two buttons; a click on the chosen one clears it                                                                                                                     | `e/gr-levels-points`, `u/pin-grader-dialog-writes`                     |     |     |
| L26 | Complete saves as 1 and Incomplete as 0. _Needs Colin's review_                                                                                                                           | `u/pin-grader-dialog-writes`                                           |     |     |

### Levels

| #   | What it does                                                                                                                                                                    | Today's proof                                                                                                        | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --- | --- |
| L27 | A click on a level picks it; a click on the chosen one clears it                                                                                                                | `e/gradebook-grader-dialog`, `u/pin-grader-dialog-writes`                                                            |     |     |
| L28 | − and + show only on the chosen level, are off on Emerging − and Extending +, and never clear the level. _Needs Colin's review_                                                 | `e/gradebook-grader-dialog`, `u/pin-grader-dialog-writes`, `u/gr-dialog-return` (off on Extending +; not Emerging −) |     |     |
| L29 | Pressed again, − or + comes off; another level drops it. _Needs Colin's review_                                                                                                 | `u/pin-grader-dialog-writes`                                                                                         |     |     |
| L30 | The chosen level reads its name alone, "Proficient", with its − or + pressed beside it; a screen reader hears both                                                              | `e/gr-level-words`, `e/gr-rubric-tiles`                                                                              |     |     |
| L31 | When any name would be cut, every level not chosen turns to EMG, DEV, PRF or EXT together; the chosen one turns only when its own name doesn't fit. None runs under the − and + | `e/gr-divider`, `e/single-point-grading` (the chosen one)                                                            |     |     |
| L32 | Picking or pointing at a level moves nothing else                                                                                                                               | `e/gr-layout`                                                                                                        |     |     |
| L33 | On a Standard rubric 560 px or wider, each level's words show under it, the chosen one's darker                                                                                 | `e/gr-level-words`                                                                                                   |     |     |
| L34 | ⋯ › Level Words shows or hides them at any width; it is one choice with the Assignments page's, on this device                                                                  | `e/gr-level-words`                                                                                                   |     |     |

### Points

| #   | What it does                                                                                                                      | Today's proof                                                          | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --- | --- |
| L35 | One Score box with "/ 10" after it, focused with the score selected when the Grader opens                                         | `e/gr-levels-points`, `e/gr-points-keys`                               |     |     |
| L36 | A student's own total shows in place of the piece's, where a question was dropped for them. _Needs Colin's review_                | None found                                                             |     |     |
| L37 | It saves when left. Blank clears it; 0 is a score of 0. _Needs Colin's review_                                                    | `e/gr-levels-points`, `e/gr-points-keys`, `u/pin-grader-dialog-writes` |     |     |
| L38 | Two decimal places, and a comma works as the point                                                                                | `u/pin-grader-dialog-writes` (one decimal, not the comma)              |     |     |
| L39 | Up to twice the total saves, as extra credit. Over that, or below 0, nothing saves and a message says why. _Needs Colin's review_ | `e/gr-points-keys`, `u/points-typed`                                   |     |     |
| L40 | The message names the student it was typed for, for 6 seconds, even after moving on                                               | `u/points-typed`, `e/gr-points-keys` (after moving on)                 |     |     |
| L41 | Something that doesn't start with a number saves nothing and puts the saved score back; "12/20" saves 12                          | `e/gr-points-keys`, `u/pin-grader-dialog-writes` (not the 12/20)       |     |     |
| L42 | The percent shows beside a saved score                                                                                            | `e/gr-levels-points`                                                   |     |     |
| L43 | A score typed here and changed later somewhere else reads the later one everywhere. _Needs Colin's review_                        | `u/score`                                                              |     |     |

### Reading Benchmarks (DIBELS)

| #   | What it does                                                                                                                                                                        | Today's proof                                                                 | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --- | --- |
| L44 | Beginning, Middle and End of Year each keep their own numbers; it opens on the one today falls in, but one picked by hand stays for that piece until the page is reloaded           | `u/dibels`, `u/assignments-return` (the buttons; not the one picked staying)  |     |     |
| L45 | It says "Doesn't count toward grades", and it doesn't. _Needs Colin's review_                                                                                                       | `u/dibels`, `u/assignments-return` (the words)                                |     |     |
| L46 | Oral Reading Fluency takes Words Correct and Errors, for Accuracy and Level; Maze takes Correct and Incorrect, for Adjusted (half the incorrect taken off, never below 0) and Level | `e/dibels-entry`, `u/dibels`, `u/assignments-return` (the labels)             |     |     |
| L47 | Each card has the cut points for that window; the foot has both levels in place of a grade                                                                                          | `e/dibels-entry` (the foot), `u/assignments-return` (one window's cut points) |     |     |
| L48 | A number saves when left, without its decimals, and Tab goes to the next box; anything else, or below 0, clears the saved number with no message                                    | `e/dibels-entry` (a number and Tab), `u/dibels` (the rest, not in the Grader) |     |     |
| L49 | It has no Overall Comment, reflection, Note for the Report, Return or Print                                                                                                         | `u/gr-dialog-return` (Return), `u/assignments-return` (the rest)              |     |     |

## Missing, Excused and Late

| #   | What it does                                                                                                                                                                          | Today's proof                                                | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --- | --- |
| M1  | One at a time: another takes its place, the same one again takes it off, and a double press counts once                                                                               | `u/pin-grader-dialog-writes`                                 |     |     |
| M2  | All three go on scored work too, and the score stays. _Needs Colin's review_                                                                                                          | `e/gr-status-locks`, `u/pin-grader-dialog-writes`            |     |     |
| M3  | The foot gives both: "Excused · Proficient (3.0)", "Missing · 8 of 10"                                                                                                                | `e/gr-status-locks` (Excused; not the figure, nor Missing)   |     |     |
| M4  | Missing and Excused grey the grading, and no key or click scores it; Late leaves it alone. _Needs Colin's review_                                                                     | `e/gr-status-locks`, `u/pin-grader-dialog-writes` (not Late) |     |     |
| M5  | The Overall Comment stays open under all three                                                                                                                                        | `e/gr-status-locks` (Missing only)                           |     |     |
| M6  | Missing on rubric or competency work with no score and no comment saves a 0 for each; with either one, or on points and Complete/Incomplete, the status alone. _Needs Colin's review_ | `u/pin-grader-dialog-writes` (not with a comment)            |     |     |
| M7  | Taking it off should give the Score box and Complete/Incomplete back at once. **A bug** (see Not Carried Over)                                                                        | None found                                                   |     |     |
| M8  | One slow press sets it; and a click on Late right after typing a score saves both                                                                                                     | `e/gradebook-grader-dialog`, `e/click-after-typing`          |     |     |

## Comments

### On a Criterion or a Competency

| #   | What it does                                                                                                                                                                                                               | Today's proof                                          | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --- | --- |
| N1  | Comment opens a box under the levels with the cursor in it; again closes it and keeps the words                                                                                                                            | `e/gr-rubric-tiles` (not the cursor, nor closing)      |     |     |
| N2  | Closed, the comment shows under the levels and a click on it opens the box; the button is marked                                                                                                                           | `u/gr-dialog-return` (not the click)                   |     |     |
| N3  | It saves when left, trimmed; left as it was it saves nothing; emptied, it is removed                                                                                                                                       | `e/gr-rubric-tiles`, `u/pin-grader-dialog-writes`      |     |     |
| N4  | It can come before a level, which stays unscored, and stays when the level changes or clears. _Needs Colin's review_                                                                                                       | `u/pin-grader-dialog-writes`                           |     |     |
| N5  | On Single-Point, Work On is the criterion's comment and Went Beyond a second one. _Needs Colin's review_                                                                                                                   | `e/single-point-grading`, `u/pin-grader-dialog-writes` |     |     |
| N6  | A line for one student under a group's comment shows as "Hannah Only: …", to read. In a group's view only the line of the member its grade is read from shows; a member graded separately sees theirs. Not on Single-Point | None found                                             |     |     |
| N7  | Several boxes can be open at once, and stay open for that student                                                                                                                                                          | None found                                             |     |     |

### The Overall Comment

| #   | What it does                                                                                                            | Today's proof                          | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --- | --- |
| N8  | It sits over the grade at the foot, always in view, on every kind of work but a reading benchmark                       | `e/gr-overall-comment` (not each kind) |     |     |
| N9  | It saves 0.8 seconds after typing stops and when left, trimmed; left as it was it saves nothing. _Needs Colin's review_ | `u/pin-grader-dialog-writes`           |     |     |
| N10 | It can go on work with no score, which stays unscored. _Needs Colin's review_                                           | `u/pin-grader-dialog-writes`           |     |     |
| N11 | It is one line at rest, grows to 72 px and then scrolls, and moves nothing else                                         | `e/gr-overall-comment`                 |     |     |
| N12 | A comment already there shows whole when the Grader opens, up to that height                                            | `e/gr-overall-comment`                 |     |     |

### The Comment Bank

**The Grader has no Comment Bank today,** though the bank's own file calls it "the Comment Bank in the grader". It is in the Assignments page's class list, under a criterion's comment and the Overall Comment, and listed here so the rebuild can't lose it (question 1). The Grader has the bank in one place: From the Bank, on a comment pinned to writing.

| #   | What it does                                                                                                                                                       | Today's proof                                                                                  | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | --- | --- |
| N13 | While the box is empty, Same As offers up to three comments given to others on the same criterion: those above in the class first, nearest first, then those below | `e/criterion-comment`, `u/pin` (not the three, nor the order)                                  |     |     |
| N14 | Last Time, above the box, is the student's own last comment on that competency, in plain words; a group has none                                                   | `u/rubric-comment-bank-grader`, `u/rubric-comments` (not the group)                            |     |     |
| N15 | The Bank row offers up to three kept comments at the level picked, or any level with none, most used first                                                         | `u/rubric-comment-bank-grader`                                                                 |     |     |
| N16 | Each has its count of students ("6×") and the student's first name filled in                                                                                       | `u/rubric-comment-bank-grader`, `u/rubric-comments`                                            |     |     |
| N17 | Typing narrows the row to comments with those words in them                                                                                                        | `u/rubric-comment-bank-grader`                                                                 |     |     |
| N18 | Pointing at one, or ↓ from an empty box, shows it whole in grey; Enter picks it                                                                                    | `e/comment-bank-grader`, `u/rubric-comment-bank-grader`                                        |     |     |
| N19 | A pick fills the box, takes the place of the words typed to find it, or else goes after what is written, and saves at once                                         | `u/rubric-comment-bank-grader`, `e/comment-bank-grader`                                        |     |     |
| N20 | Add to Bank shows for new words of 3 letters or more, keeps only the new part, and swaps the name for a blank                                                      | `u/rubric-comment-bank-grader`, `e/comment-bank-grader`                                        |     |     |
| N21 | With no level picked, it is kept at Proficient. Only Add to Bank keeps a comment; nothing is kept by itself                                                        | `u/rubric-comment-bank-grader`                                                                 |     |     |
| N22 | Bank opens every kept comment by level, the level picked first, with Edit Comments to the rubric                                                                   | `u/rubric-comment-bank-grader`, `e/comment-bank-grader`                                        |     |     |
| N23 | The Overall Comment has the rubric's overall comments, while it has the keyboard                                                                                   | `u/rubric-comment-bank-grader`, `e/comment-bank-grader`                                        |     |     |
| N24 | A comment holds 500 characters, a criterion 40 kept comments and a rubric 40 overall                                                                               | `u/rubric-comments` (the 500 and the overall 40), `u/rubric-comment-editor` (a criterion's 40) |     |     |
| N25 | There, Enter saves and goes to the next criterion's comment, and typing saves as it goes                                                                           | `e/criterion-comment`                                                                          |     |     |

### The Student's Reflection

| #   | What it does                                                                                                                                                                                  | Today's proof                                                             | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --- | --- |
| N26 | A reflection shows above the rubric, on that student's piece only, with when it was sent                                                                                                      | `u/gr-reflection`                                                         |     |     |
| N27 | It gives Not sure about the feedback, or The feedback makes sense, the student's question, plan and what went well                                                                            | `u/gr-reflection`                                                         |     |     |
| N28 | A question has a box, 2,000 characters, and Send Answer. Only that student sees the answer. _Needs Colin's review_                                                                            | `u/gr-reflection`, `e/markup-reflect-signed-in` (not the length)          |     |     |
| N29 | A blank answer isn't sent; one that can't be sent says so and keeps the words                                                                                                                 | `u/gr-reflection`                                                         |     |     |
| N30 | An answer half written survives a redraw and moving away and back; one that lands later isn't drawn on the next student                                                                       | `u/gr-reflection`                                                         |     |     |
| N31 | After it, the student's reply shows, with room for a second answer if they are still not sure                                                                                                 | `u/gr-reflection`                                                         |     |     |
| N32 | Save as Observation keeps the plan and what went well, once. It is never offered to a report                                                                                                  | `u/gr-reflection`, `u/reflection-observation-private` (never in a report) |     |     |
| N33 | With Reflect on Feedback off there is none                                                                                                                                                    | `u/gr-reflection`                                                         |     |     |
| N38 | On a group's grade only the reflection of the member it is read from shows. Another member's question can't be seen or answered there, even from Answer in the Grader. _Needs Colin's review_ | None found                                                                |     |     |

### The Note for the Report

| #   | What it does                                                                                                                     | Today's proof                                                       | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --- | --- |
| N34 | A closed line under the rubric, Note for the Report, Optional; open by itself for a student who has one                          | `u/report-note` (reads the code)                                    |     |     |
| N35 | It holds 300 characters, saves on Enter or when left, and is off until the work has a score or a comment                         | `u/report-note`, `u/pin-grader-dialog-writes` (not a comment alone) |     |     |
| N36 | As it is typed, "The comment will read: …" shows the sentence it makes, or how to start it so it is used. _Needs Colin's review_ | `u/report-note`                                                     |     |     |
| N37 | It isn't on Complete/Incomplete, a group's grade or a reading benchmark                                                          | `u/gr-dialog-return`, `e/group-grader` (not the benchmark)          |     |     |

## Group Work

| #   | What it does                                                                                                                        | Today's proof                           | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | --- | --- |
| P1  | Opening a member still with the group opens the group, by name                                                                      | `e/group-grader`, `u/group-grading`     |     |     |
| P2  | A level, comment, tick or points goes to every member still with the group. _Needs Colin's review_                                  | `e/group-grader`, `u/group-rows`        |     |     |
| P3  | The group has no Missing, Excused, Late, Printed mark or Note for the Report of its own                                             | `e/group-grader` (not the Printed mark) |     |     |
| P4  | Students in This Group (or Pair) lists each member after the criteria: Same as group, and their own three statuses                  | `u/group-grading`, `e/group-grader`     |     |     |
| P5  | A member marked Missing or Excused has the group's marks set aside, and they come back when it is taken off. _Needs Colin's review_ | `u/group-rows`                          |     |     |
| P6  | A member who already has a different grade is made Graded Separately, never written over. _Needs Colin's review_                    | `u/group-rows`                          |     |     |

### One Member on Their Own

| #   | What it does                                                                                                      | Today's proof                                                        | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --- | --- |
| P7  | ⋯ › Grade Separately keeps the group's grade as theirs, and leaves the group open. _Needs Colin's review_         | `e/group-grader`                                                     |     |     |
| P8  | Change One Student lists the members, separates the one chosen and opens them; off with one member left           | `u/group-grading` (not the off)                                      |     |     |
| P9  | Their row reads Graded Separately, their grade, and each criterion that differs; their name opens them            | `e/group-grader`, `u/group-grading` (not the name)                   |     |     |
| P10 | Later changes to the group leave them alone, and the group's foot never shows their grade. _Needs Colin's review_ | `e/group-grader`, `u/group-rows`                                     |     |     |
| P11 | Back to Group Grade asks first, saying what it replaces. It has no Undo. _Needs Colin's review_                   | `e/group-grader`, `u/gr-group-rows-undo` (not that there is no Undo) |     |     |
| P12 | With no one left in the group to copy, it doesn't ask and replaces nothing                                        | None found                                                           |     |     |

### A Row Graded for Each Student

| #   | What it does                                                                                                                                                     | Today's proof                             | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --- | --- |
| P13 | A row set to Graded Individually is a table: the levels once, then a line for each member. A level there is theirs alone. _Needs Colin's review_                 | `e/gr-group-rows`, `e/group-rows`         |     |     |
| P14 | The other rows still go to the whole group. _Needs Colin's review_                                                                                               | `e/gr-group-rows`, `e/group-rows`         |     |     |
| P15 | A Missing or Excused member's line is grey and takes no level                                                                                                    | `e/gr-group-rows`                         |     |     |
| P16 | A member's name shows their own pages, or Add Work for them. Not In, never Late, once the group has sent work                                                    | `e/gr-group-rows`                         |     |     |
| P17 | Each member's own grade shows in the list, and the foot shows none                                                                                               | `e/gr-group-rows`                         |     |     |
| P18 | Each can have a comment on the row, in a box that reads "Only on Leo's sheet and page" while empty, or their own Work On and Went Beyond. _Needs Colin's review_ | `e/gr-group-rows`, `u/gr-group-rows-undo` |     |     |
| P19 | On a checklist row, the member chosen has their own checklist and count                                                                                          | `e/gr-group-rows`                         |     |     |
| P20 | The Overall Comment stays the group's                                                                                                                            | `u/gr-group-rows-undo`                    |     |     |
| P21 | Until the rubric has loaded, grading is paused and the card says why. It never guesses who a level goes to. _Needs Colin's review_                               | `e/gr-group-rows`, `u/group-rows`         |     |     |
| P22 | Six members fit, every menu in view, at 1280 × 900                                                                                                               | `e/gr-group-rows`                         |     |     |

### One Member Apart on One Row

| #   | What it does                                                                                                                           | Today's proof                                             | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --- | --- |
| P23 | ⋯ on a group's row: Grade Leo Chen Separately on Roles gives him a line there; his other rows stay the group's. _Needs Colin's review_ | `e/gr-group-rows`                                         |     |     |
| P24 | The group's line reads Graded for the Group; with everyone apart, it says so                                                           | `e/gr-group-rows`                                         |     |     |
| P25 | Back to Group Grade on Roles asks, naming each thing that changes; with nothing to change it doesn't ask                               | `e/gr-group-rows`, `u/gr-group-rows-undo`                 |     |     |
| P26 | It has an Undo: level, comment, Went Beyond and ticks. _Needs Colin's review_                                                          | `e/gr-group-rows`, `u/gr-group-rows-undo` (not the ticks) |     |     |
| P27 | If either can't be done, it says so and to close the Grader and try again                                                              | None found                                                |     |     |

## Returning

| #   | What it does                                                                                                                                                                                                                                                        | Today's proof                                                                                                                  | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --- | --- |
| Q1  | In a class that holds grades, a new grade is a Draft: "Saved. Not returned yet.", with Return & Next. _Needs Colin's review_                                                                                                                                        | `u/gr-dialog-return`                                                                                                           |     |     |
| Q2  | With nothing graded, Return is grey; with only a status set, or on a reading benchmark, there is none                                                                                                                                                               | `u/gr-dialog-return`                                                                                                           |     |     |
| Q3  | In a class on As Soon As I Save there is no Return, unless a grade was waiting from before: the student sees each save. _Needs Colin's review_                                                                                                                      | `u/gr-dialog-return`, `u/gr-merged` (not one waiting from before)                                                              |     |     |
| Q4  | ▾ beside Return & Next has Return, Return for Revision and Take Back                                                                                                                                                                                                | `e/gr-layout` (Return), `e/mobile-student-work-signed-in` (Return for Revision); not Take Back                                 |     |     |
| Q5  | Return is one press and asks nothing; the foot then reads "Returned Nov 3"                                                                                                                                                                                          | `u/gr-dialog-return`                                                                                                           |     |     |
| Q6  | Return & Next, or ⌘Return or Ctrl+Enter from anywhere, saves what is being typed, returns, and opens the next student. The keys need a Draft already waiting: on a first score still in its box they save and move on, and return nothing                           | `u/gr-dialog-return` (Ctrl+Enter only, not from a box)                                                                         |     |     |
| Q7  | Changing a returned grade makes a Draft: "Leo still sees the grade you returned Nov 3."; put back as it was, it isn't one. _Needs Colin's review_                                                                                                                   | `u/gr-dialog-return`                                                                                                           |     |     |
| Q8  | Clearing a returned grade, then Return, leaves the student with no grade. _Needs Colin's review_                                                                                                                                                                    | `u/grade-state-cases`, `u/grade-return-data`                                                                                   |     |     |
| Q9  | A comment or a tick alone can be returned. Marks on a page, or comments pinned to writing, can go alone only once the piece has a returned grade; before that Return is grey. A status or a Note for the Report never makes a Draft                                 | `u/gr-dialog-return` (comment, tick, status), `u/markup-desktop` (marks on a returned grade), `u/grade-return-data` (the Note) |     |     |
| Q10 | A comment returned with no grade keeps the piece on the student's to-do list, with the comment and No Grade Yet. _Needs Colin's review_                                                                                                                             | `e/student-comment-only`, `u/student-comment-only`                                                                             |     |     |
| Q11 | A rubric with some criteria blank returns with no warning. _Needs Colin's review_                                                                                                                                                                                   | `u/gr-dialog-return`                                                                                                           |     |     |
| Q12 | Return on group work gives it to every member still with the group; one graded separately is returned alone. _Needs Colin's review_                                                                                                                                 | `u/gr-dialog-return`, `u/group-grading`                                                                                        |     |     |
| Q13 | Return ends an Undo still showing, so it can't change what was just returned                                                                                                                                                                                        | `e/assignments-return-ends-undo` (on the Assignments page)                                                                     |     |     |
| Q14 | The Return row is always in view, and follows the student as they step                                                                                                                                                                                              | `u/gr-dialog-return`                                                                                                           |     |     |
| Q15 | Missing never shows the student a grade; Excused shows the one that came back. _Needs Colin's review_                                                                                                                                                               | `u/grade-state-cases`                                                                                                          |     |     |
| Q16 | Changed on two devices, each part of a grade keeps the newer one: the score, the status, the Overall Comment, each tick, and each criterion or competency with its comments as one part. A Note for the Report keeps whichever arrives last. _Needs Colin's review_ | `u/outbox-made-ago` (only that a save says how old it is; the rule is in `migrations/local-test/mark-newer-wins-test.sql`)     |     |     |
| Q28 | A grade from before the class had its student page reads "Returned", with no date and no Take Back                                                                                                                                                                  | `u/gr-dialog-return` (the words), `u/take-back-data` (no Take Back)                                                            |     |     |

### Return N Graded

| #   | What it does                                                                            | Today's proof                                                          | Web | Mac |
| --- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --- | --- |
| Q17 | It is Show's last item while grades wait, and asks, naming three and how many others    | `u/assignments-return`, `e/assignments-return-grades` (not the others) |     |     |
| Q18 | It doesn't ask when the only one is on screen                                           | `u/assignments-return`                                                 |     |     |
| Q19 | It counts and names a partner the Gradebook's search is hiding                          | `u/assignments-return`                                                 |     |     |
| Q20 | It leaves out work out for revision, or back and not graded yet. _Needs Colin's review_ | `u/gr-revision`                                                        |     |     |

### Take Back

| #   | What it does                                                                                                       | Today's proof                                              | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | --- | --- |
| Q21 | It is on a returned grade, in a class that holds grades only: under "Returned Nov 3 ▾", or in ▾ when a Draft waits | `e/take-back`, `u/take-back-data` (not where it is)        |     |     |
| Q22 | One student's is one press, with Undo for 6 seconds; it happens when the message goes. _Needs Colin's review_      | `e/take-back` (from the Gradebook)                         |     |     |
| Q23 | A group's asks first, naming them                                                                                  | `e/take-back` (from the Gradebook's column, not the names) |     |     |
| Q24 | The student then sees nothing of the piece; the teacher's grade is a Draft again. _Needs Colin's review_           | `e/take-back`, `u/take-back-data`                          |     |     |
| Q25 | Returned again changed, the student sees Before and After; the same, it is plain New. _Needs Colin's review_       | `e/take-back`, `u/take-back-data`                          |     |     |
| Q26 | The foot and the page behind follow at once                                                                        | `u/take-back-data` (only that the foot is told to redraw)  |     |     |
| Q27 | It isn't there while a revision is open, which has its own                                                         | None found                                                 |     |     |

## Revisions

| #   | What it does                                                                                                                 | Today's proof                                                                                     | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --- | --- |
| R1  | Return for Revision is for one student's own work, where the class has the student page and takes work                       | `u/gr-revision`, `u/revision-data`                                                                |     |     |
| R2  | Work marked Missing, Excused or Late with nothing in can't be sent back                                                      | None found                                                                                        |     |     |
| R3  | It asks What to Fix (2,000 characters) and Revise By, both of which can be empty, and which criteria                         | `u/gr-revision`, `u/revision-data`                                                                |     |     |
| R4  | Sending it also returns the grade, comments and marks waiting. The student keeps the grade meanwhile. _Needs Colin's review_ | `u/revision-data` (the grade), `u/markup`, `u/gr-revision` (none with a comment or marks waiting) |     |     |
| R5  | Cancel or Escape sends nothing; a failure says so and keeps what was typed                                                   | `u/gr-revision` (not the failure)                                                                 |     |     |
| R6  | One revision at a time on a piece                                                                                            | `u/revision-data`                                                                                 |     |     |
| R7  | The foot then reads "Returned for Revision · Revise by Tue, Nov 10", with Take Back and no Return                            | `u/gr-revision`                                                                                   |     |     |
| R8  | Its Take Back is at once, with no question and no Undo; pages already sent stay                                              | `u/gr-revision` (not the pages)                                                                   |     |     |
| R9  | Out for revision counts as Returned; a revision in counts as To Grade                                                        | `u/gr-revision`                                                                                   |     |     |

### The New Version

| #   | What it does                                                                                                                      | Today's proof                                        | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --- | --- |
| R10 | The chip reads Revised Nov 9; New · Nov 9 and First · Oct 30 switch the pages, and the first is read only                         | `u/gr-revision`                                      |     |     |
| R11 | A card says when it came against Revise By, what was asked, and the student's note. Late changes no grade. _Needs Colin's review_ | `u/gr-revision`, `u/revision-data` (not the wording) |     |     |
| R12 | Each criterion says what it was; those asked about say "Pick the level for the new version."                                      | `u/gr-revision`                                      |     |     |
| R13 | Return is grey until it is graded, and the student keeps the first grade until the new one is returned. _Needs Colin's review_    | `u/gr-revision`                                      |     |     |
| R14 | Before and After lists each criterion and the Result, with No change where it stayed; on points, the Result only                  | `u/gr-revision` (not on points)                      |     |     |
| R15 | Returning it closes the revision for good                                                                                         | `u/revision-data`                                    |     |     |
| R16 | Missing or Excused on it shows in place of the revision                                                                           | `u/revision-data`                                    |     |     |

## A Quiz in the Grader

**The Grader opens on a quiz as if it were any other piece.** The answers, the suggested levels and Confirm are only on the quiz's own card on Assignments, which gets its lines with the Quizzes page.

| #   | What it does                                                                                                                                          | Today's proof                                                              | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --- | --- |
| S1  | From the Gradebook it opens the plain Grader: levels or points, status, comment and Return, with no answers (question 2)                              | None found                                                                 |     |     |
| S2  | From the Inbox and Assignments a quiz opens its own card, never the Grader, and the Inbox's run passes over it                                        | `e/dashboard-inbox-quiz`, `u/quiz-to-grade`                                |     |     |
| S3  | A grade given in the Grader is the teacher's own: Confirm leaves it alone. _Needs Colin's review_                                                     | `u/quiz-confirm`                                                           |     |     |
| S4  | The student still counts in To Grade until Confirm                                                                                                    | `u/quiz-to-grade` (the count, not from the Grader)                         |     |     |
| S5  | Return N Graded leaves out a student with an answer still to assess; the Gradebook and the card name them, the Grader doesn't. _Needs Colin's review_ | `u/quiz-bundle-piece`, `e/quiz-card-fixes` (not that the Grader is silent) |     |     |
| S6  | Return on that one student still gives the grade. _Needs Colin's review_                                                                              | None found                                                                 |     |     |

## Keys and Screen Reader

A recording's keys and Mark Up's M are with their parts, above.

| #   | What it does                                                                                                                                                                                                               | Today's proof                                                                      | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --- | --- |
| T1  | ← and → go to the previous and next student, except while typing, with a checklist box in focus, or with a question open                                                                                                   | `u/gr-queue`, `e/gr-step-scroll` (not the checklist box or the question)           |     |     |
| T2  | In the Score box they do too, until something is typed; then they move the cursor                                                                                                                                          | `u/gr-merged`, `e/gr-step-right-student`                                           |     |     |
| T3  | Return in the Score box saves and goes to the next student's box                                                                                                                                                           | `e/gr-points-keys`, `u/gr-merged`                                                  |     |     |
| T4  | Escape in the Score box puts the saved score back and a second one closes the Grader; with nothing typed the first one closes it                                                                                           | `e/gr-points-keys`, `u/gr-merged` (nothing typed)                                  |     |     |
| T5  | 1 to 4 pick a level on the card in focus, up to 6 on its own scale; the chosen one's number clears it                                                                                                                      | `u/pin-grader-dialog-writes`, `e/gr-levels-points` (not 5 and 6, nor the clear)    |     |     |
| T6  | + and − set or lift a plus or minus                                                                                                                                                                                        | `u/pin-grader-dialog-writes`                                                       |     |     |
| T7  | ↓ and ↑ go to the next and previous criterion and bring it into view                                                                                                                                                       | `e/gr-step-scroll`                                                                 |     |     |
| T8  | On rows graded for each student, ↓ ↑ and the level keys act on the line that is lit, never on another member                                                                                                               | `e/gr-group-rows`                                                                  |     |     |
| T9  | Escape closes the innermost thing first: a menu, a note, Mark Up's tools, then the Grader. With Set Dee To's menu open it closes the Grader                                                                                | `u/markup-desktop`, `e/markup`, `e/gr-group-rows` (a row's menu; not Set Dee To's) |     |     |
| T10 | Escape in a comment box does nothing                                                                                                                                                                                       | None found                                                                         |     |     |
| T11 | In Show, ⋯, the zoom and Return's ▾, ↑ ↓ go round, Home End jump, and Escape closes and gives the keyboard back. A row's menu does the same without Home and End. A member's ⋯ and Change One Student only close on Escape | `e/gr-divider` (↓), `e/gr-group-rows` (a row's menu, Escape)                       |     |     |
| T12 | On a tool bar Home and End go to its ends; ← and → still change student                                                                                                                                                    | `u/markup-desktop` (the arrows)                                                    |     |     |
| T13 | With the rubric's handle focused, ← → change the width by 16 px, and Return swaps large and small                                                                                                                          | `e/gr-divider`                                                                     |     |     |
| T14 | With the work focused, ↑ ↓ scroll it and Shift+← → move it sideways 40 px                                                                                                                                                  | `e/gr-hand`                                                                        |     |     |
| T15 | Holding Space makes any tool the Hand; H picks it while the tools are down                                                                                                                                                 | `e/gr-hand`                                                                        |     |     |
| T16 | After a level or a tick, the keyboard stays on that card or box                                                                                                                                                            | `e/gr-step-scroll` (not the tick)                                                  |     |     |
| T17 | Tab out of a new score goes to the Overall Comment                                                                                                                                                                         | `u/gr-merged` (the keyboard is kept; not where Tab goes)                           |     |     |
| T18 | Closing Mark Up, zooming or cancelling a Return gives the keyboard back to its button                                                                                                                                      | `u/markup-desktop`, `e/assignments-return-grades` (not zooming)                    |     |     |
| T19 | The window is named by the assessment's title, each page "Page 1 of 2", and the handle says its width                                                                                                                      | `u/gr-work-pane`, `e/gr-divider`, `u/gr-dialog-return` (the window)                |     |     |

### Touch and Pencil

| #   | What it does                                                                             | Today's proof  | Web | Mac |
| --- | ---------------------------------------------------------------------------------------- | -------------- | --- | --- |
| T20 | A finger marks until an Apple Pencil has; after that a finger moves the work             | `e/gr-hand`    |     |     |
| T21 | Two fingers move the work, or zoom a step at a time, and drop a line the first had begun | `e/gr-hand`    |     |     |
| T22 | The handle can be caught with a finger, 44 px wide                                       | `e/gr-divider` |     |     |

## Printing, Undo and Saving

| #   | What it does                                                                                                                                                                                                                                  | Today's proof                                     | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | --- | --- |
| U1  | ⋯ › Print Rubrics, or Print Scores, opens Print with this student ticked; closing it comes back to the Grader                                                                                                                                 | `e/gr-layout` (the label only)                    |     |     |
| U2  | Printed Oct 30 shows by the name, and turns to Changed Since Printed when a level, tick, comment or status changes; not for points, Complete/Incomplete or a group. In a class that holds grades, a changed grade turns it only once returned | `u/rubric` (not in the Grader, nor once returned) |     |     |
| U3  | Clearing a level shows "Score cleared" with Undo for 5 seconds, or ⌘Z; it puts back the level and its + or −. _Needs Colin's review_                                                                                                          | `u/pin-grader-dialog-writes` (not ⌘Z)             |     |     |
| U4  | It leaves the score alone if it has changed again since. _Needs Colin's review_                                                                                                                                                               | `u/fill-undo-cells` (the same Undo, after a fill) |     |     |
| U5  | Nothing else on the rubric has an Undo: a level changed, points, Complete, a status, a tick or a comment (question 3)                                                                                                                         | None found                                        |     |     |
| U6  | Changes from other devices wait while a box is typed in or the mouse is down, so no word and no click is lost                                                                                                                                 | `e/click-after-typing` (the click)                |     |     |
| U7  | A save that fails shows only on the sync dot                                                                                                                                                                                                  | None found                                        |     |     |

## Phone

The phone's Grade screen is its own code (`teacher-mobile/tab-grade.ts`, `grade-*.ts`, `markup.ts`) and is not held to this list. The iPhone app in `ios/` replaces it. It leans on the same shared files, so a change to these changes the phone too:

| Shared                                                  | What the phone does with it                                                                                            |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `shared/grader.ts`, `shared/grade-state.ts`             | Every save, every count and every Return                                                                               |
| `shared/markup-draw.ts`, `markup-snap.ts`               | The same marks and colours, on one full-screen page, with no Hand. It saves on Done, where the desktop saves each mark |
| `shared/writing-work.ts`, `teacher/writing-marks.ts`    | Typed writing in the phone's own reader. Comments sit under their paragraph, not in a column                           |
| `shared/kept-file.ts`, `work-thumbs.ts`, `work-kept.ts` | Office files and pictures. There are no fits, zoom menu, Side by Side or rubric's edge                                 |
| `shared/rubric-checks.ts`, `rubric-scale.ts`            | What ticks set, and a rubric's own levels                                                                              |
| `shared/grader-quiz.ts`                                 | A quiz's count. The phone doesn't open its grader on a quiz; it says to grade it on a computer                         |

## Where It Opens From, and Opens To

| From                                                                 | Who it steps through                                    | Code                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------- |
| The Gradebook: a score, Return or Space on it, Grade This Assessment | The rows on screen, in their order                      | `page-gradebook.ts` `openGrader`                                  |
| Class Results: Grade This Assessment                                 | The same (it calls the Gradebook)                       | `page-gradebook.ts` `openGrader`                                  |
| Assignments: Grade Submissions, or See the Work                      | The class by last name; To Grade first while work waits | `assign-grader-queue.ts`                                          |
| The Inbox: Start Grading, or a page in a stack                       | Those waiting, then the rest of the Inbox               | `dash-inbox-stacks.ts`                                            |
| The Inbox's roll call                                                | Those with nothing in, or one                           | `dash-inbox-rollcall.ts`                                          |
| The Work Wall: a card, or Grade in This Order                        | The wall's students, in the wall's order                | `shared/work-wall.ts`                                             |
| **Add Work for the Class**, when it finishes                         | The students just added, in the order of the scans      | `add-work-class.ts`                                               |
| The Dashboard, a student's page or Reports: Answer in the Grader     | That student only                                       | `page-dashboard.ts`, `page-student.ts`, `report-questionnaire.ts` |

The Grader opens one kind of **Add Work**: the empty work side's Choose Files, for one student or a group (`assign-grader-work.ts`, through `shared/add-work-files.ts`). Add Work for the Class opens from Assignments, never from here. It also opens Print, the Return for Revision sheet, a link in a new tab, and the student a photo is the same as.

**The same rubric side is also on the Assignments page,** inside an open card when one student is picked (`_inlineGraderHtml` in `assign-grader-parts.ts`; `e/assignments-one-student-grader`). It belongs to the Assignments list. If the rebuilt Grader takes its place, that is a decision for that page.

## What It Remembers

| Setting                                                                            | Kept for                                     |
| ---------------------------------------------------------------------------------- | -------------------------------------------- |
| `fv-grader-work-fit`, `fv-grader-work-zoom`, `fv-grader-narrow`                    | This device: the fit, the zoom, small rubric |
| `fv-grader-rubric-w-beside`, `fv-grader-rubric-w-over`, `fv-grader-rubric-place`   | This device: the rubric's width and place    |
| `rsg-words`, `rsg-checklists`                                                      | This device, with the Assignments page       |
| `fv-rec-prefs`, `fv-rec-transcript-open`, `fv-rec-lang-<class>`                    | This device: how recordings play and read    |
| `fv-rec-at-…`, `fv-rec-seen-…`, `fv-rec-earlier-…`, each `<class\|piece\|student>` | This device, for each recording              |
| `rubric-print-options`                                                             | This device                                  |
| `gb-rubric-prints-<class>`                                                         | The class: when each rubric was printed      |

Page turns, Show's choice, Mark Up's tool and a half-written answer go when the Grader closes. Open comment boxes and checklists stay until the app reloads.

## What It Saves

Every grade goes through `Grader` in `shared/grader.ts`; `tests/pin-grader-dialog-writes.test.js` pins each one and `tests/grader-guard.test.js` fails if another file writes a score.

| Edit                                                       | Function                                                                          |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| A level, + or −; a tick                                    | `setLevel`, `setPlusMinus`; `setTick`                                             |
| Points; Complete/Incomplete; a benchmark's numbers         | `setPoints`; `setMark`; `setDibels`                                               |
| Missing, Excused, Late                                     | `setStatus`                                                                       |
| Comments: criterion, one member's, Went Beyond, competency | `setCriterionComment`, `setCriterionOwn`, `setWentBeyond`, `setCompetencyComment` |
| Overall Comment; Note for the Report                       | `setOverallComment`; `setReportNote`                                              |
| Undo of a cleared level                                    | `undo`                                                                            |
| A member on their own, whole or on one row, and back       | `gradeSeparately`, `backToGroupGrade`, `apartOnRow`                               |
| Return; Take Back                                          | `returnGrades`; `takeBackReturn` (`data-take-back.ts`)                            |
| A revision sent, and taken back                            | `returnForRevision`, `cancelRevision`                                             |
| Marks on a page; comments on writing                       | `saveMarkup`; `saveWritingComments`                                               |
| Comments on a recording; a transcript                      | `RecordingData.saveComments`, `RecordingData.saveTranscript`                      |
| Set Dee To; Choose Files; Unsubmit                         | `GraderWork.setToFromPaper`; `AddWorkFiles.hand`; `GraderWork.deleteWork`         |
| An answer to a reflection; Save as Observation             | `answerReflection`; `addQuickOb`                                                  |
| Add to Bank                                                | `RubricComments.addOverallComment`, `addCriterionComment`                         |

## Help Articles

Read these again before the new Gradebook opens the new Grader: `grade-an-assessment.md`, `score-a-student-from-the-gradebook.md`, `build-and-grade-with-a-rubric.md`, `grade-group-work-two-ways.md`, `comment-on-student-writing.md`, `grade-a-quiz.md`, `keyboard-shortcuts.md`, `read-the-gradebook.md`, `print-grades.md`, `glossary.md`.

## Not Carried Over

Nothing a teacher can reach is on the first list.

- **Code nobody can reach:** `renderStatusToggles`; "This status can't be set on this work." (since December 16 it always can); `workSurface`; a rubric shown by competency in the Grader (opening it clears that choice); changing a revision after it is sent (`setRevisionRequest`); hiding the grade while a student revises.
- **The checks for the Assignments page's comment box** in the Grader's keys. Opening the Grader puts that box away.

**Bugs in today's Grader. The rebuild does the right thing instead:**

- **The Score box and the Complete/Incomplete buttons stay off after Missing or Excused is taken off,** until the teacher goes to another student and back (`assign-dibels.ts`, `assign-ledger.ts`).
- **A recording that can't be loaded or played says nothing.** The words are written, but the line they go in was never drawn. `e/audio-fallback` passes because it looks for that missing line.
- **Escape with Set Dee To's menu open** closes the Grader. It should close the menu (T9).
- **Emptying a comment on writing** brings the old words back; on the phone it deletes it. It should delete it. _Needs Colin’s review_
- **A group's hand-in can show two different days:** the chip uses the class's day and the line behind it the UTC day, which is tomorrow by evening in BC (`assign-grader-work.ts`).
- **← and → on a tool bar change the student.** The code that moves along the bar never gets the key.
- **A reading benchmark still takes numbers under Missing and Excused.** No other work does.
- **The factored score isn't in the Grader.** `docs/DECISIONS.md`, "The factored score", says "= 20 / 24" shows beside the Score box. Only the Assignments page shows it.
- **The next student's fade plays under Reduce Motion.**
- **"Submitted" and "Handed In"** both name one thing. It is Handed In.

**Changed already by a decision:** clearing a score under Missing or Excused is refused, with a message (`docs/decisions/2026-12-22-gradebook-marking-undo-and-look.md`, 1). Today the chosen level's number still clears it.

## The Size of It

Counted with `wc -l` on 2026-12-23, code and styles, no tests.

| Part                                                                    | Files | Lines  |
| ----------------------------------------------------------------------- | ----- | ------ |
| The window, top bar, queue, foot and keys                               | 10    | 5,967  |
| The work's pages, zoom, writing, files and the rubric's edge            | 11    | 3,374  |
| Mark Up                                                                 | 5     | 1,339  |
| Comments pinned to writing                                              | 4     | 1,169  |
| The rubric, levels, points and benchmarks                               | 11    | 4,836  |
| The Comment Bank and criterion comment (Assignments page)               | 3     | 1,684  |
| Recordings                                                              | 22    | 5,300  |
| The transcript                                                          | 8     | 1,882  |
| Group rows                                                              | 7     | 1,965  |
| Returning, Take Back and revisions                                      | 4     | 1,556  |
| **The screens**                                                         | 85    | 29,072 |
| What saves and counts (`grader.ts`, `grade-state.ts`, `grader-quiz.ts`) | 3     | 2,400  |
| The data files it leans on most                                         | 15    | 9,581  |

- **Lines in the list:** 411. 48 have no test today, and 73 need Colin's review.
- **The Grader's own files,** `teacher/grader*` and `teacher/assign-grader*`, are 14,633 lines in 41 files. The rest is shared, mostly with the Assignments page and the student page.
- **The 27,600 lines in the build plan** count the Grader and Add Work together, by another way of choosing files. Add Work is 9,209 lines in 14 files, and is not in the table.
- **Not counted:** the `.grader` rules inside `teacher/assignments.css`, and `shared/rubric-print.ts` (2,010), which is Print's.
- **Tests with "grader" in the name:** 13,333 lines in 47 files.
- **The last two rows are kept, not rewritten.** The rebuild reads them through the door.

## The Order to Build

Smallest first. Each slice can be used by itself, and until a slice is in, that kind of work says to open it in today's FullVision. **Door** is `data-api/`. The `data.ts` split is finished, so "leans on" names the part it became (`data-split-map.md`).

### 1. Grade One Student After Another

The window with no work beside it: every kind of grading, statuses, the Overall Comment, ‹ and ›, and the keys. A group still together is graded as one. A piece with rows graded for each student, or a member apart, waits for slice 5.

- **Lines:** A1 to A4, A9 to A19, B1 to B3, B13, B14, B23, B24, C11 to C16, L1 to L49, M1 to M8, N8 to N12, P1 to P3, T1 to T7, T9 to T11, T16, T17, T19, U3 to U7.
- **Closes in the Gradebook:** E10, E11, F1, G4 and K2, and Class Results C2. `features/gradebook/model/grader.ts` loses its "in today's FullVision" words.
- **On the door already:** levels, points, Complete/Incomplete, statuses, the Overall Comment, Undo, and a benchmark's numbers to read.
- **Missing from the door:** the rubric in full (each level's words, checkboxes, its own level names, single-point), a tick, a score on a rubric's own levels, a benchmark's numbers to save, and who is in a group.
- **Leans on:** 3 `data-lookups`, 5 `data-dibels`, 2 `data-server-baseline`, 8 `data-local-copies`, 13 `data-sync-status`, 21 `data-refused-writes`, 22 `data-server-calls`, and 15 `data-server-changes` so a change from another device waits while a box is typed in.

### 2. Comment and Return

- **Lines:** B22, C1 to C10 without To Grade and Not In, N1 to N7, N26 to N38, Q1 to Q28, U1 and U2. N13 to N25 if question 1 is yes.
- **On the door already:** return, take back, what was returned, and who waits.
- **Missing from the door:** a criterion's comment, Went Beyond, a competency's comment, the Note for the Report, the reflection and its answer, the Comment Bank, and when a rubric was printed.
- **Leans on:** 12 `data-returned-read`, 17 `data-pending-ids`, 20 `data-created`, 14 `data-other-tabs`. `rubric-comments.ts` is not loaded by the door yet.

### 3. See the Work

- **Lines:** A5 to A8, A20, B4 to B12, B15 to B21, C17 to C24, D1 to D22, E1 to E16, F1 to F16, T12 to T15, T18, T20 to T22, and the rest of C1 to C10.
- **On the door already:** which students have work in.
- **Missing from the door:** what a student handed in (pages, writing, files, links, note), the pictures' addresses, asking for the newest, adding files, Unsubmit, Set To from paper, the original file to download, and the same photo.
- **Leans on:** 8 `data-local-copies`, 13 `data-sync-status`, 22 `data-server-calls`. `data-student-work.ts` (2,362 lines) is the real weight. The door doesn't load `add-work-files.ts`, `data-teacher-writing.ts`, `writing-work.ts`, `kept-file.ts`, `work-thumbs.ts` or `work-kept.ts` yet.

### 4. Mark the Work and Send It Back

- **Lines:** G1 to G13, H1 to H20, R1 to R16.
- **Missing from the door:** marks on a page, comments on writing, and a revision: ask for it, take it back, read what came back.
- **Leans on:** 3 `data-lookups`, 12 `data-returned-read` (the first version), 17 `data-pending-ids`, 22 `data-server-calls`.

### 5. Groups, Row by Row

- **Lines:** P4 to P27, T8.
- **Missing from the door:** Grade Separately and back, a row graded for each student, one member apart on a row and back, and each member's own comment.
- **Leans on:** 2 `data-server-baseline` (who is apart), 3 `data-lookups`, 12 `data-returned-read`, 14 `data-other-tabs`, 17 `data-pending-ids`.

### 6. Recordings and the Transcript

- **Lines:** J1 to J43, K1 to K12.
- **Missing from the door:** a recording's parts and their addresses, comments at a moment, and the transcript. The door doesn't load the player or `transcribe.ts` yet.
- **Leans on:** 13 `data-sync-status`, 17 `data-pending-ids`, 22 `data-server-calls`.

**Quizzes (S1 to S6)** wait for the Quizzes page and question 2. Until then a quiz opens as any other piece, as today.

## Questions for Colin

1. **Should the Grader have the Comment Bank?** Today your saved comments, Same As and Last Time are only on the Assignments page. In the Grader you type every comment on a criterion from nothing.
   - a) Yes, all three, under each comment box. **Recommended:** it is where the comments get written.
   - b) Only the saved comments.
   - c) No, leave it on Assignments.
2. **When you click a quiz score in the Gradebook, what should open?** Today you get a plain Grader with no answers in it. From the Inbox you get the quiz's own card, with the answers and Confirm.
   - a) The quiz's card, as from the Inbox. **Recommended.**
   - b) The plain Grader, with a button to the answers.
   - c) As today.
3. **Should Undo work for everything in the Grader?** Today a cleared level can be undone, and little else. A deleted comment is gone, and so is a member's own grade after Back to Group Grade.
   - a) Yes, ⌘Z and Redo, as in the new Gradebook. **Recommended.**
   - b) Only for things that delete: comments, scores and Back to Group Grade.
   - c) As today.
4. **Return 12 Graded quietly leaves out a student whose quiz still has an answer to grade.** Return on that one student gives the grade anyway. Which is right?
   - a) Leave them out, and say who and why. On one student, ask first. **Recommended.**
   - b) Hold the grade in both places until every answer is graded.
   - c) Return it in both places.
5. **There are two Take Backs.** Taking back one student's grade gives you 6 seconds to undo, and a group's asks first. Taking back a Return for Revision happens at once. Should they match?
   - a) Yes, 6 seconds to undo on both. **Recommended.**
   - b) Ask first on the revision.
   - c) As today.
6. **What should Escape do in a comment box?** Today it does nothing, though it cancels in the Score box.
   - a) Keep the words and leave the box; a second Escape closes the Grader. **Recommended:** no typing is lost.
   - b) Put back the comment as it was.
   - c) Nothing, as today.
7. **What order should ‹ and › follow?** From the Gradebook it is the order on your screen. From Assignments it is always last name.
   - a) The order of the page you came from, everywhere. **Recommended.**
   - b) Last name, everywhere.
   - c) As today.
