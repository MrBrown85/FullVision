# Add Work for the Class, Everything It Does

The list the rebuilt Add Work for the Class is held to, on the web and in the Mac app, as `gradebook-parity.md` is for the Gradebook (`docs/decisions/topics/how-we-build.md`, "Moving and Removing Old Code"). Read from the code and tests on 2026-12-23. Nothing is built from it until Colin has answered the questions at the end.

**A change to today's Add Work for the Class adds or edits its line here in the same pull request.**

**Web** and **Mac** take a ✓ when the line works there and a test proves it. **Today's proof** is the test that holds the line now: `e/` is `e2e/`, `u/` is `tests/`. "None found" means a search found no test that holds it, so the new one is likely the first. Words in brackets after a test say what it doesn't hold, or the only part it does. The proofs were read, not run. **(review)** marks a line that decides a grade, what a student sees, or what is deleted.

This page puts a teacher's scans, photos and PDFs on an assessment that already exists, for many students at once. Adding work for one student is the Grader's own Add Work (`grader-parity.md` F10). The Inbox's targets and its drop are `dashboard-parity.md` M and N, and printing sticker sheets is `class-settings-parity.md` I21 to I25. The phone page and the iPhone app have an Add Work of their own, not listed here.

Colin's calls are in `docs/DECISIONS.md`, "Add Work for the Class (2026-11-17)". The new Dashboard keeps Add Work in the Inbox at all times (`docs/decisions/topics/classes-gradebook-and-settings.md`, "The Inbox").

No grade shows here and none is set, so it works the same in Proficiency, Letter and Both classes.

## Opening It

| #   | What it does                                                                                                                                                        | Today's proof                                                                                               | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --- | --- |
| A1  | From an open assessment's ⋯ menu on Assignments, Add Work for the Class. Not while one student is picked                                                            | `e/add-work-class`, `e/assignments-cards`; `u/assignments-return` (the item itself, not the picked student) |     |     |
| A2  | From the Work Wall's Add Work. Closing it comes back to the wall, drawn again, with the keyboard on that button. The wall opened from the Grader has no such button | `e/add-work-class` (not the wall opened from the Grader)                                                    |     |     |
| A3  | From the Dashboard's Inbox: Add Work, a target, Choose Files…, Choose a Folder… or Split a Scan… (`dashboard-parity.md` M4, M6, M7, N3)                             | `e/dashboard-inbox-empty`, `u/dash-inbox-targets`, `u/dash-inbox-drop`                                      |     |     |
| A4  | Files or a folder dropped on the Dashboard's Inbox arrive with it, each matched as if dropped here. Nothing is saved (`dashboard-parity.md` N2, N5, N8)             | `e/dashboard-inbox-drop`, `u/add-work-class-open-files`                                                     |     |     |
| A5  | One PDF dropped there that names no student opens Split the Scan at once                                                                                            | `u/add-work-class-open-files`                                                                               |     |     |
| A6  | In every class, on any assessment, with the Student Page and Send Work on or off, and when the assessment takes no work from students                               | `u/add-work-class`, `e/add-work-every-class`                                                                |     |     |
| A7  | Never on a draft or a reading benchmark (DIBELS), or on group work where every student is graded with a group                                                       | `u/add-work-class` (not the last)                                                                           | ✓   |     |
| A8  | It covers the page it was opened from. The top says Add Work for the Class, then the assessment, the class and how many students                                    | `u/add-work-class`                                                                                          | ✓   |     |
| A9  | The arrow at the top left goes back to the page underneath, as Cancel does                                                                                          | `u/add-work-class`                                                                                          | ✓   |     |
| A10 | Closing it draws the page underneath again, so the new work shows, with the keyboard back on what opened it                                                         | `e/add-work-class` (from Assignments and the Work Wall)                                                     |     |     |
| A11 | Works in Demo Mode, where the pages stay on the device                                                                                                              | `e/add-work-class`, `u/add-work-class`                                                                      | ✓   |     |

## The Page

| #   | What it does                                                                                                             | Today's proof                                 | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | --- | --- |
| B1  | Column: one row for each student, with Student, Work to Add and Already In. The headings stay in view                    | `u/add-work-class` (not the headings)         |     |     |
| B2  | Grid: a card for each student, with the first page's picture large                                                       | `u/add-work-class` (not the picture)          | ✓   |     |
| B3  | Column or Grid is kept for next time on this device                                                                      | `u/add-work-class`                            | ✓   |     |
| B4  | Students are in last-name order. One who has left the class is not listed                                                | `u/add-work-class` (the order)                | ✓   |     |
| B5  | On pair and group work, a student graded with a group is not listed. One who works alone, or is graded separately, is    | `u/add-work-class` (not graded separately)    | ✓   |     |
| B6  | Already In says Nothing in, "2 photos, Oct 30", "1 link", Handed In, or Handed in on paper **(review)**                  | `u/add-work-class` (not a link, or Handed In) | ✓   |     |
| B7  | Waiting for a Student is beside the students in Column, and a strip above the cards in Grid                              | `u/add-work-tray`                             |     |     |
| B8  | The foot counts: "3 ready to add · 2 files waiting · 1 to decide · 12 students with nothing to add stay Not In"          | `u/add-work-class`, `u/add-work-tray`         | ✓   |     |
| B9  | "Nothing is added until you press Add Work." is always at the foot                                                       | `u/add-work-class`                            | ✓   |     |
| B10 | The main button says how many: Add Work for 3 Students. It is off at 0                                                   | `u/add-work-class`, `e/add-work-class`        |     |     |
| B11 | A student whose only choice is Skip, or who still has a choice to make, is not in that count                             | `u/add-work-class`                            | ✓   |     |
| B12 | At 1,000 px or less the waiting files go above the students and it all scrolls as one. At 760 px or less each row stacks | None found                                    |     |     |
| B13 | Where the page and the waiting list were scrolled to holds as things change                                              | None found                                    |     |     |

## A Student's Row

| #   | What it does                                                                                                                                                     | Today's proof                                         | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --- | --- |
| C1  | With nothing placed it says "Drop here, or click to choose". A click opens the file chooser, several at once                                                     | `u/add-work-class`, `e/add-work-class` (one file)     |     |     |
| C2  | With something placed the button says Add More…                                                                                                                  | None found                                            | ✓   |     |
| C3  | Files held over the row: "Drop to Add for Mia". A file already placed, held over another row: "Drop to Move to Mia"                                              | `u/add-work-tray` (the first)                         |     |     |
| C4  | Each file shows its first page, its name and "3 pages"                                                                                                           | `u/add-work-class`, `e/add-work-class`                |     |     |
| C5  | Files on one student join in order, as one piece of work, up to 30 pages. Past that: "A piece of work can have 30 pages at most." and the file isn't placed      | `u/add-work-class`, `u/add-work-tray`                 | ✓   |     |
| C6  | Files dropped on a student are read one at a time and are that student's, whatever they are called. The row says Reading…                                        | `u/add-work-class`, `u/add-work-tray`                 | ✓   |     |
| C7  | × takes one file off. Its picture is let go                                                                                                                      | `u/add-work-class`                                    | ✓   |     |
| C8  | A file moves to another student by dragging, or with Move to… and a list of the class. It goes after what waits there                                            | `u/add-work-class` (Move to…; the dragging not found) | ✓   | ✓   |
| C9  | A moved file glides to its new row. With Reduce Motion it fades                                                                                                  | None found                                            |     |     |
| C10 | A move that would pass 30 pages doesn't happen, and the row says why                                                                                             | `u/add-work-class` (the rule, not the words)          | ✓   |     |
| C11 | A file that can't be used says why beside that student, and doesn't wait                                                                                         | `u/add-work-class`                                    | ✓   |     |
| C12 | A folder dropped on a student is not that student's: its files are matched by name                                                                               | None found                                            | ✓   | ✓   |
| C13 | On Paper is there only with nothing in and nothing placed. It waits, "Handed in on paper when you press Add Work", and a second press takes it back **(review)** | `u/add-work-class` (not the words)                    | ✓   |     |
| C14 | A file placed on a student set to On Paper takes its place                                                                                                       | `u/add-work-class`                                    | ✓   |     |

## A Student Who Already Has Work

| #   | What it does                                                                                                                                                                                                    | Today's proof                        | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | --- | --- |
| D1  | Photos, a link or writing in: Add as More Pages (chosen), Replace Them or Skip Mia **(review)**                                                                                                                 | `u/add-work-class` (photos only)     | ✓   | ✓   |
| D2  | Handed in on paper: Replace Them (chosen) or Skip Mia. Never Add as More Pages **(review)**                                                                                                                     | `u/add-work-class`                   | ✓   |     |
| D3  | The choices show only once a file is placed                                                                                                                                                                     | `u/add-work-class`                   | ✓   |     |
| D4  | Replace Them over photos warns "Deleted photos can’t come back." There is no second question **(review)**                                                                                                       | `u/add-work-class`                   | ✓   |     |
| D5  | Skip keeps the file waiting on the row and changes nothing                                                                                                                                                      | `u/add-work-class`                   | ✓   |     |
| D6  | Split the Scan says "Already has work in" on a piece named for that student                                                                                                                                     | None found                           |     |     |
| D7  | Work that came in while the page was open is found when Add Work is pressed: the pages stay, the row says "Work came in for this student meanwhile. It is shown now.", and the teacher must choose **(review)** | `u/add-work-class`, `u/teacher-work` | ✓   |     |
| D8  | Set to on paper meanwhile: "This was handed in on paper. Use Replace Them to add photos.", with Replace Them or Skip                                                                                            | `u/add-work-class`                   | ✓   |     |
| D9  | Work deleted meanwhile: "That work was taken away meanwhile. Add it again as new work." The next press adds it as new                                                                                           | `u/add-work-class` (not the words)   | ✓   |     |
| D10 | Work still going up from this device: "That work is still uploading. Try again when it's in."                                                                                                                   | `u/add-work-class`                   |     |     |
| D11 | More pages on what is in can't pass 30 in all                                                                                                                                                                   | `u/add-work-class`, `u/teacher-work` | ✓   |     |

## What Files Are Taken

| #   | What it does                                                                                                                                                                    | Today's proof                                                   | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | --- | --- |
| E1  | JPEG, PNG, HEIC, WebP and PDF, known by type, or by name where the browser gives no type                                                                                        | `u/photo-shrink`                                                |     |     |
| E2  | A file's first bytes decide what it is, not its name                                                                                                                            | `u/photo-shrink`                                                |     |     |
| E3  | Word and PowerPoint: "Save it as a PDF first."                                                                                                                                  | `u/add-work-class`, `u/add-work-tray`, `u/photo-shrink`         | ✓   |     |
| E4  | A PDF with a password: "That PDF has a password. Save a copy without one, then add it."                                                                                         | `u/add-work-split` (in Split the Scan)                          |     |     |
| E5  | A PDF over 20 pages or 20 MB, outside Split the Scan: "That PDF is too long to add here."                                                                                       | `u/add-work-split` (21 pages), `u/photo-shrink` (not the words) |     |     |
| E6  | The PDF reader didn't load: "The PDF reader couldn't load. Check the connection and try again."                                                                                 | `u/add-work-split` (in Split the Scan)                          | ✓   |     |
| E7  | A HEIC this browser can't open: "Save that photo as a JPEG first, then add it."                                                                                                 | `u/heic-refusal-mobile` (the phone's page)                      |     |     |
| E8  | Anything else that can't be read: "That file couldn't be used. Try another photo."                                                                                              | None found                                                      |     |     |
| E9  | A phone photo comes out upright, about 2,000 px on its long side, on white, near 500 KB and never over 2 MB, with a small picture beside it. A small photo is never made larger | `u/photo-shrink`, `e/photo-modules`                             |     |     |
| E10 | Where, when and with what a photo was taken is removed                                                                                                                          | `u/photo-shrink`, `e/photo-modules`                             | ✓   |     |
| E11 | Each page of a PDF becomes one page of work, in order. The PDF itself isn't kept                                                                                                | `u/photo-shrink`                                                | ✓   |     |
| E12 | The PDF reader and the sticker reader are fetched the first time they are needed                                                                                                | `u/on-demand-imports`, `u/scan-label-read`                      |     |     |

## Waiting for a Student

| #   | What it does                                                                                                              | Today's proof                                                                          | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --- | --- |
| F1  | Its drop space says "Drop the Scan, a Folder or Files" and "Photos or PDFs. Files are matched to students by name."       | `u/dash-inbox-drop` (the second line, on the Dashboard), `e/add-work-tray` (the first) |     |     |
| F2  | Choose Files…, Choose a Folder… and Split a Scan…                                                                         | `u/add-work-tray`                                                                      |     |     |
| F3  | Files dropped anywhere off a student come here. The space lights up                                                       | `u/add-work-tray`                                                                      | ✓   |     |
| F4  | A dropped file is never opened by the browser in place of the page                                                        | `u/add-work-class` (dropped on a student)                                              | ✓   |     |
| F5  | A folder is read with the folders inside it                                                                               | `u/add-work-tray`, `e/dashboard-inbox-drop`                                            |     |     |
| F6  | Hidden files are skipped without a word. Others are counted: "2 files that aren’t photos or PDFs were passed over."       | `u/add-work-tray`                                                                      | ✓   |     |
| F7  | 300 files at a time: "Only the first 300 files were read. Add the rest after these."                                      | `u/add-work-tray`                                                                      | ✓   |     |
| F8  | Files are read one at a time in the order of their names, 2 before 10. Two files for one student go on in that order      | `u/add-work-tray`, `u/name-match`                                                      | ✓   |     |
| F9  | "Reading 3 of 28…" shows here and on the main button, which waits                                                         | `u/add-work-tray`                                                                      | ✓   |     |
| F10 | More files dropped while some are being read join the end                                                                 | None found                                                                             |     |     |
| F11 | A certain name goes on its student. The rest wait here with their first page, their name and why (the next table)         | `u/add-work-tray`, `e/add-work-tray`                                                   | ✓   | ✓   |
| F12 | A file that can't be used is listed with the reason and a Dismiss. It isn't counted as waiting                            | `u/add-work-tray`                                                                      | ✓   |     |
| F13 | A waiting file's picture opens its pages full size                                                                        | None found                                                                             |     |     |
| F14 | A waiting file can be dragged onto a student, or taken off with ×                                                         | `u/add-work-tray`                                                                      |     |     |
| F15 | A waiting file doesn't stop Add Work for the others, and is still here after                                              | `u/add-work-tray`                                                                      | ✓   | ✓   |
| F16 | A file for a student with no room for it waits, saying "A piece of work can have 30 pages at most."                       | `u/add-work-tray`                                                                      | ✓   |     |
| F17 | Empty, it says "Files that don't match a student wait here." or, in Grid, "Nothing is waiting."                           | None found                                                                             | ✓   |     |
| F18 | "File names are read on this computer to find each student. Only the pages upload, made smaller; the names are not kept." | `u/add-work-tray`                                                                      |     |     |

## Matching by a File's Name

| #   | What it does                                                                                                                                                           | Today's proof                     | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | --- | --- |
| G1  | Placed at once: a first and last name in either order, with other words beside them                                                                                    | `u/name-match`                    | ✓   | ✓   |
| G2  | Placed at once: a name with the other's initial, or one name alone, when only one student fits and nothing else in it could be a name                                  | `u/name-match`                    | ✓   |     |
| G3  | A preferred name counts as a first name, and so does the legal one                                                                                                     | `u/name-match`                    |     |     |
| G4  | Capitals, accents, apostrophes, numbers, folders and words like scan, page and copy are ignored. A two-part name fits together or apart                                | `u/name-match`                    | ✓   |     |
| G5  | A spelling one letter off, two in a long name, is only offered: "The spelling is close, not the same. Is this Mateo?" with Yes, Mateo and Someone Else                 | `u/name-match`, `u/add-work-tray` | ✓   |     |
| G6  | Another word, or another student's name, in it is only offered: "The file name also says …", "Another student's name is in it too."                                    | `u/name-match` (not the words)    | ✓   |     |
| G7  | Two or more fit: "Two students are named Chen." with a button for each, and Someone Else                                                                               | `u/name-match`, `u/add-work-tray` | ✓   |     |
| G8  | Two students with the same full name are never told apart                                                                                                              | `u/name-match`                    | ✓   |     |
| G9  | Nobody fits: "No student here has that name." or "No name in the file name.", with Choose a Student                                                                    | `u/add-work-tray`                 | ✓   |     |
| G10 | Every name is read against the whole class, so a student graded with a group is never taken for a classmate: "That student is graded with a group on this assessment." | `u/add-work-tray`                 | ✓   |     |

## Choosing the Student by Hand

| #   | What it does                                                                                                                                                    | Today's proof                        | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | --- | --- |
| H1  | Choose a Student, or Someone Else, opens a box to type in and the class under it                                                                                | `u/add-work-tray`, `e/add-work-tray` | ✓   |     |
| H2  | Any part of the name that starts with the letters fits, with accents ignored                                                                                    | `u/add-work-tray` (not the accents)  | ✓   |     |
| H3  | Return places it only when exactly one student fits                                                                                                             | `u/add-work-tray`                    | ✓   | ✓   |
| H4  | Two or more fit: nothing is placed. "Two students are named Mia Kaur. Choose one." or "More than one student could fit. Choose one." It clears as more is typed | `u/add-work-tray`, `e/add-work-tray` | ✓   | ✓   |
| H5  | An empty box places nobody                                                                                                                                      | `u/add-work-tray`                    | ✓   |     |
| H6  | The arrows move in the list and Return takes the one they are on                                                                                                | `u/add-work-tray` (Return)           |     |     |
| H7  | No one fits: "No student by that name."                                                                                                                         | None found                           |     |     |
| H8  | Space in the empty box shows the pages full size                                                                                                                | None found                           |     |     |
| H9  | Escape closes the list, not the page                                                                                                                            | `u/add-work-tray`                    |     |     |

## Opening a Scan

| #   | What it does                                                                                                                                              | Today's proof                        | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | --- | --- |
| I1  | Split a Scan… takes one PDF of the whole pile, whatever it is called                                                                                      | `u/add-work-tray`                    |     |     |
| I2  | One PDF alone, dropped or chosen as a file, opens it too unless its name is certain for one student. Two or more PDFs are matched by name                 | `u/add-work-tray`                    | ✓   | ✓   |
| I3  | 150 pages and 20 MB at most, here only: "This scan is too big to split here: 150 pages or 20 MB at most. Scan the pile in two halves and split each one." | `u/add-work-split`                   |     |     |
| I4  | While it is read: "Opening the Scan…", "Reading Page 3 of 56…", "Looking for Blank Pages…" and a bar                                                      | None found                           |     |     |
| I5  | "The scan is read on this computer and is not uploaded whole."                                                                                            | None found                           |     |     |
| I6  | Closing stops the reading                                                                                                                                 | `u/add-work-split`                   |     |     |
| I7  | A scan that can't be used says why and offers Back                                                                                                        | `u/add-work-split`                   |     |     |
| I8  | The scan's file name is never shown                                                                                                                       | `e/add-work-split`                   |     |     |
| I9  | It covers Add Work. Closing it comes back there, with the keyboard on Choose Files…                                                                       | `u/add-work-tray` (not the keyboard) | ✓   |     |

## Cutting It into Pieces

| #   | What it does                                                                                                                                                            | Today's proof                                               | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --- | --- |
| J1  | Pages per Student, 1 to 30, starts at the pages divided by the students when that is a whole number, and at 1 when it isn't                                             | `u/add-work-split`                                          | ✓   |     |
| J2  | "56 pages make 28 pieces of 2." or "55 pages make 28 pieces: 27 of 2 and 1 of 1."                                                                                       | `u/add-work-split`, `e/add-work-split`                      | ✓   |     |
| J3  | Changing it cuts the whole scan again. The last piece takes what is left                                                                                                | `u/add-work-split`                                          | ✓   | ✓   |
| J4  | ‹ and › on a piece give it one page fewer or one more, and every piece after it is cut again. So do [ and ]                                                             | `u/add-work-split` (not the keys)                           | ✓   |     |
| J5  | A piece is never empty and never over 30 pages                                                                                                                          | `u/add-work-split`                                          | ✓   |     |
| J6  | Set Up Like Last Time puts back Pages per Student and the blank-pages choice, and says which assessment they came from. A scan that divides evenly keeps its own number | `u/add-work-split`, `e/add-work-touches`                    | ✓   |     |
| J7  | Start Fresh goes back to the usual start                                                                                                                                | `u/add-work-split`, `e/add-work-touches` (that it is there) | ✓   |     |
| J8  | Last time's order is never brought back, and no student is kept with it                                                                                                 | `u/add-work-split`, `e/add-work-touches`                    | ✓   |     |

## Blank Pages and Turned Pages

| #   | What it does                                                                                                            | Today's proof                                      | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --- | --- |
| K1  | Blank backs are found and left out before the scan is cut. They stay in view, dimmed, "Blank · Left Out"                | `u/add-work-split` (not the words)                 | ✓   | ✓   |
| K2  | "3 blank pages left out. Click one to keep it." A click keeps it, and Leave Out Again puts it back                      | `u/add-work-split` (not the words)                 | ✓   |     |
| K3  | Leave Out Blank Pages is a switch, on to start                                                                          | `u/add-work-split`                                 | ✓   |     |
| K4  | With every page left out it says so: "Every page is left out as blank. Keep a page, or turn off Leave Out Blank Pages." | None found                                         |     |     |
| K5  | Turn on a page turns that page a quarter turn. Its place and its piece's name hold                                      | `u/add-work-split` (not the turning itself)        |     |     |
| K6  | Turn Every Page turns the whole scan upside up, "Turning page 3 of 56…". Pressed again it turns it back                 | `u/add-work-split`, `e/add-work-touches`           |     |     |
| K7  | Nothing can be moved or matched while every page is turning                                                             | `u/add-work-split` (moving)                        |     |     |
| K8  | A page that can't be turned: "That page couldn’t be turned. Try again."                                                 | None found                                         |     |     |
| K9  | A page is only called upside down when its sticker says so: "Upside down?" It is never turned by itself                 | `u/add-work-split-stickers`, `e/add-work-stickers` |     |     |

## Naming the Pieces

| #   | What it does                                                                                                                                        | Today's proof                                  | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --- | --- |
| L1  | A piece shows the top of its first page, large enough to read a name, then its number and pages: "Piece 5 · Pages 9–10"                             | `e/add-work-split`                             |     |     |
| L2  | No Order: I’ll Type Names is where it starts                                                                                                        | `e/add-work-touches`                           | ✓   |     |
| L3  | Class List Order names every piece from the class list, only when there is one piece for each student. Otherwise it names none and says both counts | `u/add-work-split`                             | ✓   |     |
| L4  | "Check the first and last pieces against their pages." shows in Class List Order                                                                    | None found                                     |     |     |
| L5  | A name typed on a piece wins over the list, and an emptied box is nobody                                                                            | `u/add-work-split`                             | ✓   |     |
| L6  | Typing lists up to 6 students: first, last, full or preferred name. A student already on a piece is last, "· on piece 5"                            | `u/add-work-split` (not the six, or the words) | ✓   |     |
| L7  | Return takes the student and goes to the next piece with no name                                                                                    | `e/add-work-split`                             | ✓   |     |
| L8  | Two students with that very name: Return takes neither. "Two students are named Mia Kaur. Choose one with the arrow keys."                          | `e/add-work-two-classes`                       | ✓   |     |
| L9  | Letters typed and never taken are not a name: the box goes back to what it was                                                                      | None found                                     | ✓   |     |
| L10 | Tab goes to the next piece, taking the student when only one fits. Shift+Tab goes back                                                              | None found                                     | ✓   | ✓   |
| L11 | A name belongs to the first page it was read from. If a cut, a moved page or a kept blank page changes that first page, the name comes off          | `u/add-work-split`                             | ✓   |     |
| L12 | One student on two pieces: "Mia is on pieces 5 and 9", and nothing can be matched until one changes                                                 | `u/add-work-split` (not the words)             | ✓   | ✓   |
| L13 | The side counts named, to name, on two pieces, and blank pages left out                                                                             | `e/add-work-split` (named)                     | ✓   |     |
| L14 | Space on a piece shows its pages full size                                                                                                          | `e/add-work-touches`                           | ✓   |     |
| L15 | ↓ goes from the name to the piece's pages and buttons, the arrows move among them, and ↑ from the first goes back to the name                       | None found                                     |     |     |

## Moving a Page to Another Piece

| #   | What it does                                                                                                                | Today's proof                                            | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --- | --- |
| M1  | A page drags onto another piece, which says where it will go: "Drop to Make It Mia’s Page 3"                                | `u/add-work-split`, `e/add-work-touches` (not the words) |     |     |
| M2  | Each page's ⋯ has See Full Size and the same moves: "Make It Mia’s Page 3", or "Page 3 of Piece 6" for a piece with no name | `e/add-work-touches` (moving one)                        | ✓   |     |
| M3  | It goes last in the new piece, never first, so that piece keeps its name                                                    | `u/add-work-split`, `e/add-work-touches`                 | ✓   |     |
| M4  | A line says what happened: "Page 5 is now Mia’s Page 3."                                                                    | `e/add-work-touches`                                     | ✓   |     |
| M5  | A piece whose first page left has no name. A piece whose only page left is gone                                             | `u/add-work-split`, `e/add-work-touches`                 | ✓   |     |
| M6  | A piece of 30 pages takes no more                                                                                           | `u/add-work-split`                                       |     |     |
| M7  | Only a page dragged from this scan moves. A file, a picture or words dropped here do nothing                                | `u/add-work-split`                                       |     |     |

## Stickers

| #   | What it does                                                                                                                                                                                        | Today's proof                                      | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --- | --- |
| N1  | If the class has sticker sheets (`class-settings-parity.md` I21 to I25), every page is read for one, on this computer. No sheets, or no answer from the server: nothing is read and nothing is said | `u/add-work-split-stickers`                        |     |     |
| N2  | "Reading stickers: 4 of 56", then "26 pieces named by sticker, 2 left to type." Typing goes on meanwhile                                                                                            | `u/add-work-split-stickers`, `e/add-work-stickers` |     |     |
| N3  | A piece is named by its sticker only when all its pages have been read. It says By Sticker                                                                                                          | `u/add-work-split-stickers`, `e/add-work-stickers` | ✓   |     |
| N4  | A name typed, or a box emptied, is never changed by a sticker. If they disagree it says "The sticker says Dee." and offers Use Sticker                                                              | `u/add-work-split-stickers` (not Use Sticker)      | ✓   |     |
| N5  | Another student's sticker on a later page: "Page 2 of this piece has Dee’s sticker. Check where this piece ends." The sticker doesn't name the piece                                                | `u/add-work-split-stickers`, `e/add-work-stickers` | ✓   |     |
| N6  | The same sticker on two pieces names neither, and each says where the other is                                                                                                                      | `u/add-work-split-stickers`, `u/scan-label-read`   | ✓   |     |
| N7  | A sticker from a replaced sheet, another class, or a student who has left is said and never used                                                                                                    | `u/add-work-split-stickers`, `u/scan-label-read`   | ✓   |     |
| N8  | Two students' stickers on one page name no one. A handout's own code is passed over                                                                                                                 | `u/scan-label-read`, `e/scan-label-worker`         | ✓   |     |
| N9  | A sticker for a student typed on another piece: both pieces say so, and neither changes                                                                                                             | `u/add-work-split-stickers`                        | ✓   |     |
| N10 | In Class List Order a sticker counts as typed. If it disagrees with the list, nothing can be matched                                                                                                | `u/add-work-split-stickers`                        | ✓   |     |
| N11 | Closing, or a new scan, stops the reading, and nothing is named after                                                                                                                               | `u/add-work-split-stickers`                        |     |     |

## From the Scan to the Class

| #   | What it does                                                                                                         | Today's proof                                          | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --- | --- |
| O1  | Match the Named Pieces puts each named piece on its student as "Scan, pages 3–4". Nothing is saved yet               | `u/add-work-split`, `e/add-work-split`                 | ✓   | ✓   |
| O2  | Pieces with no name stay: "4 pieces went to the class page. 2 pieces have no name yet." It closes when none are left | `u/add-work-split`, `e/add-work-split` (not the words) | ✓   | ✓   |
| O3  | In Class List Order, the pieces left never take the list's names again                                               | `u/add-work-split`                                     | ✓   |     |
| O4  | A piece that can't go on its student waits with the files, so no page is lost                                        | `u/add-work-tray`                                      | ✓   |     |
| O5  | Closing with pieces left asks "Leave without using this scan?", "4 pieces are waiting.", Leave or Keep Splitting     | `e/add-work-split`                                     |     |     |

## Two Classes in One Pile

| #   | What it does                                                                                                                                                                                  | Today's proof                                                     | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | --- |
| P1  | This Pile Has Two Classes shows only when another of the teacher's classes has an assessment with the same title. It is never on by itself                                                    | `u/add-work-tray`, `e/add-work-two-classes`                       | ✓   |     |
| P2  | Capitals and spaces in the title don't matter. An archived class, one still saving, or a draft doesn't count                                                                                  | `e/add-work-two-classes` (the title)                              |     |     |
| P3  | With several such classes, a menu picks one. Two classes at most                                                                                                                              | None found                                                        |     |     |
| P4  | Turning it on reads the other class. "Reading Block B…" shows, and Add Work waits                                                                                                             | `u/add-work-tray`                                                 |     |     |
| P5  | If it can't be read: "Block B can’t be read right now. Check the connection and try again." Still saving: "Block B is still saving. Try again in a moment."                                   | None found                                                        |     |     |
| P6  | Both classes are listed, each under its name. A name offered anywhere says its class                                                                                                          | `e/add-work-two-classes`, `u/add-work-tray`                       | ✓   |     |
| P7  | A name in both classes is never placed. The teacher picks                                                                                                                                     | `u/add-work-tray`, `e/add-work-tray`, `e/add-work-two-classes`    | ✓   |     |
| P8  | Turned on after files were placed, every file placed by its name is matched again. One no longer certain goes back to waiting and is never moved to another student. The line says what moved | `u/add-work-tray`, `e/add-work-two-classes`                       | ✓   |     |
| P9  | A file the teacher placed or moved, or a piece from the scan, stays where it is                                                                                                               | `u/add-work-tray`                                                 | ✓   |     |
| P10 | Turned off, the second class's files go back to waiting, never onto a student of the first                                                                                                    | `u/add-work-targets`, `u/add-work-tray`, `e/add-work-two-classes` | ✓   |     |
| P11 | Class List Order isn't offered. Both classes' stickers are read                                                                                                                               | `e/add-work-two-classes`, `u/add-work-split-stickers`             |     |     |
| P12 | Each student's pages, and On Paper, go to their own class                                                                                                                                     | `u/add-work-targets`, `u/add-work-tray`, `e/add-work-two-classes` | ✓   |     |

## A Late Paper for Another Assessment

| #   | What it does                                                                                                                                           | Today's proof                                                              | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | --- | --- |
| Q1  | Each file has For, with this assessment chosen and the class's others under it                                                                         | `e/add-work-two-classes`                                                   |     |     |
| Q2  | A file set For another shows apart, with what is in for that one and its own choices                                                                   | `u/add-work-targets`, `e/add-work-two-classes` (not the choices on screen) | ✓   |     |
| Q3  | "Changing which assessment a file is for doesn’t set Late." **(review)**                                                                               | `e/add-work-two-classes`                                                   |     |     |
| Q4  | The student is still Not In for the page's assessment, and is counted once                                                                             | `u/add-work-targets`                                                       |     |     |
| Q5  | The choice goes with the file to waiting and back. If it can't hold, on a student of the other class or one graded with a group there, the row says so | `u/add-work-tray`, `e/add-work-two-classes`                                | ✓   |     |

## Pressing Add Work

| #   | What it does                                                                                                                                                                      | Today's proof                                               | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --- | --- |
| R1  | It waits until every file is read                                                                                                                                                 | `u/add-work-class`, `u/add-work-tray`                       | ✓   |     |
| R2  | "Adding 2 of 28…" One student at a time, in the list's order, then On Paper for everyone set to it **(review)**                                                                   | `u/add-work-class` (not the words)                          | ✓   |     |
| R3  | Nothing on the page can be changed or closed while it runs                                                                                                                        | `u/add-work-class` (not the closing)                        | ✓   |     |
| R4  | One student that can't be added keeps their pages and says why. The rest go on                                                                                                    | `u/add-work-class`                                          | ✓   |     |
| R5  | "This class has no room for more photos." stops that class, and "This computer is full. Free some space, then try again." stops it all. The students not reached keep their files | `u/add-work-class`, `u/add-work-targets` (one class of two) | ✓   |     |
| R6  | When pages can't be kept, or no plain reason comes back: "The photos couldn't be kept. Try again."                                                                                | `u/add-work-class` (not the words)                          |     |     |
| R7  | Only the files that were added leave the page. One placed since stays                                                                                                             | `u/add-work-class`                                          | ✓   | ✓   |
| R8  | If anything is left, the page stays open and says "Added Work for 3 Students. 1 set to Handed in on paper."                                                                       | `u/add-work-tray`                                           |     |     |
| R9  | Pressed again, it adds only what is left. Nothing goes twice                                                                                                                      | `u/add-work-class` (the rule)                               | ✓   |     |

## When It Is Done

| #   | What it does                                                                                                                                  | Today's proof                                  | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --- | --- |
| S1  | Added Work for 3 Students, with "1 set to Handed in on paper" under it. With only paper, Set 1 Student to Handed In on Paper                  | `u/add-work-class`, `e/add-work-class`         | ✓   |     |
| S2  | Still Not In (4) lists who has nothing, each with On Paper and Leave Not In. On Paper saves at once **(review)**                              | `u/add-work-class` (the list and Leave Not In) | ✓   | ✓   |
| S3  | With two classes each name there says its class                                                                                               | `e/add-work-two-classes`                       |     |     |
| S4  | Leave Not In only takes the student off this list. Nobody is ever set to Missing or given a zero **(review)**                                 | `u/add-work-class`                             | ✓   |     |
| S5  | On Paper there says Saving…, then Handed in on paper. If it can't be saved, the buttons come back and the top says why                        | None found                                     | ✓   |     |
| S6  | Grade in Scan Order opens the Grader on the students just added, in the scan's order, then any added from files                               | `u/add-work-class`, `e/add-work-touches`       | ✓   | ✓   |
| S7  | It shows only when something came off a scan. With two classes, one button for each: Grade Block B in Scan Order, which changes to that class | `u/add-work-class`, `e/add-work-two-classes`   | ✓   |     |
| S8  | Done closes it                                                                                                                                | `e/add-work-class`                             |     |     |

## Leaving

| #   | What it does                                                                                                                                     | Today's proof                         | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | --- | --- |
| T1  | Back, Cancel or Escape with files placed, waiting or still being read asks "Leave without adding?", "3 files are waiting.", Leave or Keep Adding | `u/add-work-class`, `u/add-work-tray` | ✓   | ✓   |
| T2  | With no files it closes at once                                                                                                                  | `u/add-work-class`                    | ✓   |     |
| T3  | Closing or reloading the browser tab with files waiting or still being read, or while it is adding, asks first                                   | None found                            | ✓   |     |
| T4  | Leaving lets every file go. None is kept for next time                                                                                           | `u/add-work-class`                    |     |     |

## Saving and Sending

| #   | What it does                                                                                                                                                                                                                                                      | Today's proof                              | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| U1  | Each page is kept on the device first, then goes up by itself, so the teacher can carry on                                                                                                                                                                        | `u/student-work-server`, `u/photo-queue`   | ✓   | ✓   |
| U2  | A page goes up once, its small picture after it, and is deleted from the device only when the server has the whole piece                                                                                                                                          | `u/photo-queue`                            | ✓   | ✓   |
| U3  | Work appears to the student, and on other devices, only when every page is up **(review)**                                                                                                                                                                        | `u/photo-queue`                            | ✓   |     |
| U4  | With no connection the work shows here at once and goes when it is back, even after a reload                                                                                                                                                                      | `u/student-work-server`, `u/photo-queue`   | ✓   | ✓   |
| U5  | A failed upload tries again after 1, 5, 30 and 60 seconds, for as long as it takes                                                                                                                                                                                | `u/photo-queue`                            | ✓   | ✓   |
| U6  | Trouble after the page has said Added shows only on the sync dot: "Offline — photos are saved on this device", "Some photos couldn't be sent", "Some photos couldn't be added"                                                                                    | `u/student-work-server` (not every one)    |     |     |
| U7  | The class is full after the page has said Added: the pages are kept and tried again on the next visit or a click on the dot                                                                                                                                       | `u/student-work-server`                    | ✓   |     |
| U8  | The student handed in first, after the teacher has left the page: the student's work stays, and so do the teacher's pages, on this computer. The dot shows a problem, and the row has the files and why the next time Add Work opens (Colin, Dec 23) **(review)** | `u/student-work-server`                    | ✓   | ✓   |
| U9  | An upload not finished in two hours is dropped by the server and started again by the device                                                                                                                                                                      | `u/student-work-server`                    | ✓   |     |
| U10 | Two tabs never send the same page twice                                                                                                                                                                                                                           | `u/photo-queue`, `e/photo-modules`         | ✓   |     |
| U11 | Sign Out counts pages still waiting as unsent, and keeps them if the teacher stays. Another teacher on this computer never sees or sends them                                                                                                                     | `u/signout-offline-queue`, `u/photo-queue` | ✓   |     |
| U12 | A new student or assessment still saving: the pages wait for it                                                                                                                                                                                                   | `u/photo-queue`, `u/teacher-work`          | ✓   |     |

## Where the Work Shows

| #   | What it does                                                                                                                                                                   | Today's proof                                                                  | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | --- | --- |
| V1  | On the Work Wall and in the Grader at once, there as "Added by You" and the day (`grader-parity.md` B6)                                                                        | `e/add-work-class`, `e/add-work-every-class`                                   | ✓   |     |
| V2  | Pointing at the score in the Gradebook says Added by you. The Inbox's You Added list went when the Inbox was redrawn (#1718)                                                   | `features/gradebook/tests/cellWords`                                           | ✓   |     |
| V3  | In a class with the Student Page off, it still shows to the teacher. Nothing is turned on                                                                                      | `u/add-work-class`, `e/add-work-every-class`                                   |     |     |
| V4  | The student goes from Not In to in, and the work is counted in To Grade                                                                                                        | None found                                                                     |     |     |
| V5  | On the student's own page the assessment is Handed In, with the pages or "Handed in on paper" **(review)**                                                                     | None found                                                                     |     |     |
| V6  | The student can't change or take back pages the teacher added. Where the assessment still takes work they can add their own, which go first (`student-parity.md`) **(review)** | `u/demo-student-work` (can't change), `u/student-send-wired` (theirs go first) |     |     |
| V7  | Replace Them takes away every page that was in, the student's too, and lets go of writing back to the student's draft **(review)**                                             | `u/teacher-work` (not the writing)                                             |     |     |
| V8  | Grades, comments and statuses don't change. Work added is never marked Late, and Missing stays until the teacher takes it off **(review)**                                     | `u/add-work-class` (not Missing staying)                                       | ✓   | ✓   |

## Keys, Screen Reader and Privacy

| #   | What it does                                                                                                                                            | Today's proof                                                     | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | --- |
| W1  | Everything can be done with no mouse: Move to… for each file, Choose a Student, and in Split the Scan the keys listed at the foot under No Mouse Needed | `e/add-work-split` (naming), `e/add-work-touches` (a page's menu) |     |     |
| W2  | Escape closes what is on top first: a list, a menu, the full-size page, then Split the Scan, then the page. Never the Work Wall under it                | `u/add-work-tray`, `e/add-work-class`                             |     |     |
| W3  | Full size: ← and → step the pages, "Page 3 · 1 of 2". Space, Escape, Close or a click outside closes it, and the keyboard goes back                     | `e/add-work-touches` (not a click outside)                        |     |     |
| W4  | The keyboard stays on the same thing when the page is drawn again, and goes to the next student after On Paper                                          | None found                                                        |     |     |
| W5  | What changes is read out: counts, refusals, what was matched                                                                                            | None found                                                        |     |     |
| W6  | It reads in light and dark, and with wide letters                                                                                                       | None found                                                        |     |     |
| W7  | A file's name never leaves the computer: not to the server, not to the photos waiting to go                                                             | `u/add-work-class`, `u/add-work-tray`, `e/add-work-split`         | ✓   |     |
| W8  | A name with odd characters in it shows as plain text                                                                                                    | `u/add-work-tray`                                                 |     |     |

## Where It Opens From, and Opens To

From an assessment's ⋯ menu on Assignments, the Work Wall, and the Dashboard's Inbox (Add Work, a target, or files dropped on one). It opens Split the Scan and the full-size page over itself, and the Grader through Grade in Scan Order. It has no web address of its own: a reload goes back to the page underneath. Files can't be dropped on an assessment's card.

## What It Remembers

| Setting                                                                                                   | Kept for                                         |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Column or Grid                                                                                            | This device, all classes                         |
| Pages per Student and Leave Out Blank Pages, with the class and assessment they came from, and no student | This device, for Set Up Like Last Time           |
| Files placed, waiting files, choices, On Paper before Add Work, the second class, a half-named scan       | Until it closes. Never saved                     |
| The scan's order, for Grade in Scan Order                                                                 | Until it closes                                  |
| Pages of added work still going up                                                                        | This device, for this teacher, until they are in |

## What It Saves

| Edit                                  | Server call                                                                                                                      | With no connection                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Work for a student with nothing in    | `start_work_upload` (`new`), the pages to the `student-photos` store, then `finish_work_upload`                                  | Waits its turn; the pages stay on the device |
| Add as More Pages                     | The same, with `add`                                                                                                             | The same                                     |
| Replace Them                          | The same, with `replace`. The server deletes what was in when the new pages are all up, and `student-submit` clears the pictures | The same                                     |
| On Paper                              | `mark_handed_in_paper`, one call for all the students of a class                                                                 | Waits its turn; shown at once                |
| What is in now, and the sticker codes | Read only: `list_course_submissions_since`, `list_scan_labels`                                                                   | What is on the device; no stickers           |

One write at a time for a class, each with its own key, so a repeat does nothing twice. The page waits up to 8 seconds for the server's answer, then says Added and leaves the rest to the sync dot. The server allows 30 pages a piece, 2 MB a page, and 10,000 pages or 5 GB a class. In Demo Mode the pages stay in the browser.

## Help Articles

None is about this page. `print-sticker-sheets`, `where-your-data-lives` and `whats-new` mention it. The Help list for the rebuilt page should say so if one is written.

## What Can't Run on the Mac as It Is Written

The Mac app runs the shared code with no browser under it. The rules below have no screen in them and can be used as they are: `shared/name-match.ts`, `teacher/add-work-stage.ts`, `teacher/add-work-targets.ts`, `teacher/add-work-split-model.ts`, and the deciding half of `teacher/add-work-split-stickers.ts`. The iPhone app already uses them (`scripts/teacher-pack/add-work.mjs`), but that file is not in the Mac's pack (`scripts/build-door-pack.mjs`).

| Written for the browser                                                                                          | What stands in for it                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Making a photo smaller and upright, and its small picture (canvas, `shared/photo-shrink.ts`)                     | Core Graphics and ImageIO. The iPhone's `WorkPage` does it with UIKit, so it needs a Mac version with the same sizes, and location still removed                                                                                                                                                 |
| Reading a PDF's pages (pdf.js)                                                                                   | PDFKit, as the iPhone's `PageReading.swift` does. The same limits: 20 pages, or 150 for a scan, and 20 MB                                                                                                                                                                                        |
| Opening HEIC (a decoder fetched when needed)                                                                     | ImageIO opens it. The "Save that photo as a JPEG" words are not needed                                                                                                                                                                                                                           |
| Finding blank pages (`sharpness`, measured on a canvas)                                                          | `WorkPage` measures it too. Blank means under 2.6, so both must give the same number for the same page: test with real blank backs                                                                                                                                                               |
| Turning a page, and the crop of its top (canvas)                                                                 | Core Graphics. The iPhone has both, and turns from the page's first picture                                                                                                                                                                                                                      |
| Reading stickers (jsQR in up to four Web Workers)                                                                | Vision's barcode reader, with the codes passed in through `Stickers().configure`. The iPhone doesn't pass which way up the code is, so "Upside down?" needs its own answer                                                                                                                       |
| A page's fingerprint (`crypto.subtle`)                                                                           | CryptoKit's SHA-256                                                                                                                                                                                                                                                                              |
| Files held as Blobs, and picture addresses                                                                       | `scripts/teacher-pack/files.mjs` and `Engine+Files.swift`: the app keeps the bytes and the code holds a name                                                                                                                                                                                     |
| Pages kept until they are up (IndexedDB)                                                                         | `photoStore` in `files.mjs`; the Mac's pack already points the photo queue at it                                                                                                                                                                                                                 |
| Choose Files…, Choose a Folder… (`<input type="file">`, `webkitdirectory`)                                       | `fileImporter` or `NSOpenPanel` for files and folders, and `FileManager` to walk the folder. A chosen folder needs the sandbox's permission held while it is read                                                                                                                                |
| Dropping files and folders (`DataTransfer`, `webkitGetAsEntry`), dragging a file or a page                       | `dropDestination` and `draggable`. A page's drag must carry a type of its own, so a file dropped from Finder is never taken for it, nor the other way                                                                                                                                            |
| "Leave this page?" when the tab closes                                                                           | A question when the window closes or the app quits                                                                                                                                                                                                                                               |
| `localStorage` for the settings above                                                                            | The Mac app's own store                                                                                                                                                                                                                                                                          |
| Everything drawn as HTML: the page, the waiting files, Split the Scan, the full-size page, the two-classes strip | SwiftUI. The page and its state are in one file each today (`teacher/add-work-class.ts`, `add-work-tray.ts`, `add-work-split.ts`), so the deciding parts (`_splits`, `placeOrHold`, Return's rules, the rematch in `add-work-two-classes.ts`) must be lifted out before both apps can share them |

## What Is Risky

**One student's work on another student's page is the worst thing this page can do.** The student sees it at once, and so may a parent. These are the guards today. Each needs its own test in the rebuild. The file is in `teacher/` unless it says otherwise.

| Guard                                                                                                                        | Where                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Nothing is saved until Add Work is pressed, and each file shows its first page beside the name                               | `add-work-class.ts` 340-362, 835-839                                              |
| Only a certain match is placed. Close, shared and partial names are offered                                                  | `shared/name-match.ts` 341-401; `add-work-tray.ts` 271-285                        |
| A name is matched against the whole class, with the students graded in a group                                               | `add-work-tray.ts` 177-187                                                        |
| Return never takes the first of several students, or anyone from an empty box                                                | `add-work-tray.ts` 589-599, 925-937                                               |
| A lone PDF that names nobody for certain opens Split the Scan and is never given to one student                              | `add-work-tray.ts` 330-350                                                        |
| A folder is matched by name wherever it lands                                                                                | `add-work-class.ts` 1190-1207; `add-work-tray.ts` 381-387                         |
| A file from the computer is never taken for a file being moved, and a drag whose file has gone is let go                     | `add-work-class.ts` 1155, 632-633, 1406                                           |
| A page that can't go on its student waits. It is never put on the next one                                                   | `add-work-tray.ts` 416-440                                                        |
| Add Work waits for every file being read, and nothing can be placed while it runs                                            | `add-work-class.ts` 838, 704, 780                                                 |
| Reading that ends after the page has closed, or opened for something else, is dropped                                        | `add-work-class.ts` 717, 737; `add-work-tray.ts` 339, 390                         |
| Each write carries its own class, assessment and student                                                                     | `add-work-class.ts` 798-812, 855-870; `add-work-targets.ts`                       |
| Only the pieces in a write leave the page when it is done                                                                    | `add-work-stage.ts` 238-262, 325-340                                              |
| Class List Order works only with one piece for each student                                                                  | `add-work-split-model.ts` 201-216                                                 |
| Last time's order is never brought back                                                                                      | `add-work-split-setup.ts`                                                         |
| A typed name is held to the first page it was read from, and comes off when that page changes                                | `add-work-split-model.ts` 206-289, 370-401                                        |
| A student on two pieces stops the matching                                                                                   | `add-work-split-model.ts` 470-505                                                 |
| After some pieces have gone, the pieces left don't take the list's names                                                     | `add-work-split-model.ts` 536-538                                                 |
| Letters typed and not taken are never a name. The same name twice is never taken by Return                                   | `add-work-split.ts` 1118-1125, 904-909, 1156-1163                                 |
| A page moved to a piece goes last, so the piece's first page and its name hold. A drag must carry this page's own mark       | `add-work-split-model.ts` 370-401; `add-work-split-move.ts` 222-289               |
| A sticker names a piece only when all its pages are read, no other student's sticker is in it, and it isn't used twice       | `add-work-split-model.ts` 231-264; `add-work-split-stickers.ts` 216-231, 337-363  |
| A sticker is an exact code from a live sheet of this class. Two on one page name nobody                                      | `shared/scan-label-read.ts`                                                       |
| With two classes, a name in both is never placed, every offered name says its class, and matched files are matched again     | `add-work-two-classes.ts` 236-268                                                 |
| Turning the second class off sends its files back to waiting                                                                 | `add-work-two-classes.ts` 346-352                                                 |
| Only a class and an assessment with their saved ids can be the second one                                                    | `add-work-two-classes.ts` 65-90, 190-196                                          |
| Work that came in meanwhile takes the choice away until the teacher makes it again                                           | `add-work-stage.ts` 336-343                                                       |
| On the Dashboard, a drop goes to the target under it, and a list drawn again can't change which one that is                  | `dash-inbox-drop.ts` 404, 495; `dash-inbox-targets.ts` 252-262                    |
| One write at a time in a class, checked again after the pages are kept on the device                                         | `shared/data-student-work.ts` 670-700                                             |
| A page's address on the server must be the one the device holds for that student. If not, nothing goes                       | `shared/data-student-work.ts` 1727 and after; `shared/photo-queue.ts` (`pathFor`) |
| The server checks that the class is the teacher's, the student is in the assessment's class, and the pages are this upload's | `start_work_upload`, `finish_work_upload` (`schema.sql`)                          |

**Other risks.**

- **Deleting a student's own work.** Replace Them is one press with a line of warning. Fault 1 below is the case where it deletes something nobody saw.
- **Losing pages.** A page leaves the device only when the server has the whole piece. The Mac must not tidy its kept pages before that.
- **Memory.** 150 pages at full size can end a browser tab. Today's code reads one page at a time and lets each go.
- **Privacy.** File names stay on the device, and location is removed from every photo. A Mac version made fresh must do both.
- **A measured number that drifts.** Blank pages and sticker reading depend on the picture. A different picture engine gives different answers, so both need real copier scans. That check is still owed for today's page too (`docs/ROADMAP.md`).

## Faults in Today's Add Work

The rebuild does the right thing instead. None is fixed here. The file is in `teacher/` unless it says otherwise.

| #   | What goes wrong                                                                                                                                                                                                                         | Where                                                                                 | How sure                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------- |
| 1   | **Replace Them pressed with no connection says nothing of which work it meant to replace.** If the student hands in newer work before it goes, that newer work is deleted, and nobody has seen it **(review)**                          | `shared/data-student-work.ts` 1700-1708                                               | Sure of the code. Not tried             |
| 2   | After 8 seconds the page says Added. If the server then refuses, because the student handed in first, it was on paper or there were too many pages, the teacher's pages are dropped. Only the sync dot says so, and it names no student | `shared/data-student-work.ts` 1727-1745, 2025                                         | Sure                                    |
| 3   | A late paper set For another assessment that can't be added, or needs a choice, stays with no words saying why                                                                                                                          | `add-work-two-classes.ts` 446-517                                                     | Sure                                    |
| 4   | Replace Them on a late paper gives no "Deleted photos can’t come back." **(review)**                                                                                                                                                    | `add-work-two-classes.ts` 485-514                                                     | Sure                                    |
| 5   | A student taken out of the class while the page is open loses the row and its pages when Add Work is pressed, with nothing said. It can end on "Added Work for 0 Students"                                                              | `add-work-stage.ts` 350-353                                                           | Sure of the code                        |
| 6   | Students set to On Paper, with no files, don't count when leaving or closing the tab. Nothing asks, and the choices are lost                                                                                                            | `add-work-class.ts` 1028, 1273                                                        | Sure                                    |
| 7   | A file called "May 12.pdf" or "Scan May 12.pdf" is certain for a student named May, and is placed. A date can be a name                                                                                                                 | `shared/name-match.ts` 341-401                                                        | Sure: tried with the matcher            |
| 8   | In Split the Scan, Return takes the first student in the list when several fit what was typed. In Choose a Student it takes nobody                                                                                                      | `add-work-split.ts` 1165                                                              | Sure                                    |
| 9   | Several files dropped straight on a student go on in the order the browser gives them, not by name, so page 10 can come before page 2                                                                                                   | `add-work-class.ts` 700-749                                                           | Sure of the code                        |
| 10  | When several of those files can't be used, only the last reason shows, with no file named                                                                                                                                               | `add-work-class.ts` 713-746                                                           | Sure                                    |
| 11  | While a large dropped folder is being looked through, nothing shows and Add Work can be pressed. If it is adding when the folder is ready, the folder's files are dropped with nothing said                                             | `add-work-tray.ts` 339, 365-377                                                       | Likely                                  |
| 12  | "Only the first 300 files were read" cuts before the files are put in order, so which 300 isn't clear. That line, and the one for files passed over, go at the next drop                                                                | `add-work-tray.ts` 344-353                                                            | Sure                                    |
| 13  | A piece of the scan with too many pages for its student waits saying "No student here has that name." as well, and loses its place for Grade in Scan Order                                                                              | `add-work-tray.ts` 430-436                                                            | Sure of the code                        |
| 14  | Turning two classes off sends files back saying "No name in the file name." when there was one, and forgets what they were For                                                                                                          | `add-work-two-classes.ts` 346-352                                                     | Sure                                    |
| 15  | Match the Named Pieces can be pressed while one page is still turning. The page goes unturned                                                                                                                                           | `add-work-split.ts` 345, 991                                                          | Sure of the code                        |
| 16  | "That file couldn't be moved to that assessment." doesn't say why                                                                                                                                                                       | `add-work-two-classes.ts` 553-557                                                     | Sure                                    |
| 17  | A late paper's file can't be moved to another student without setting it back first                                                                                                                                                     | `add-work-two-classes.ts` 446-517                                                     | Sure                                    |
| 18  | GIF, BMP and TIFF pictures are taken as readable, then refused with "That file couldn't be used. Try another photo."                                                                                                                    | `add-work-tray.ts` 63-66                                                              | Sure of the code                        |
| 19  | More pages than fit are refused with no word of how many would                                                                                                                                                                          | `add-work-class.ts` 725                                                               | Sure                                    |
| 20  | Back is read out as "Back to Assignments" when it goes to the Work Wall or the Dashboard                                                                                                                                                | `add-work-class.ts` 205                                                               | Sure                                    |
| 21  | Tab can leave the page, and Split the Scan, for what is hidden behind. Only the full-size page holds it                                                                                                                                 | `add-work-class.ts` 203, `add-work-split.ts` 328; compare `add-work-page-view.ts` 107 | Likely: nothing in either file holds it |

- Fault 1: Replace Them waits for internet and asks once more.
- Fault 2: a late refusal turns the row from Added to Not Added, and the files are kept until the server answers (Colin, Dec 23: "Yes, fix today's app"). After the teacher has left the page, they stay on that computer: the sync dot shows a problem, and the row says so the next time Add Work opens for that assessment there (Colin, Dec 23: "Keep them on this computer").
- D2: photos for a student marked as handed in on paper wait for internet too (Colin, Dec 23: "Yes, wait too").
- The words for a refused save, Replace Photos and a name that could be a date are approved (Colin, Dec 23, shown each in full: "Approve"). Any change needs his yes again.

Files dropped on one of the Inbox's own controls being lost is a Dashboard fault, in `dashboard-parity.md`.

## The Size of It

14 files, 9,209 lines: `teacher/add-work-class.ts` (1,461), `add-work-split.ts` (1,448), `add-work-tray.ts` (977), `add-work-split-model.ts` (648), `add-work-two-classes.ts` (579), `add-work-targets.ts` (451), `add-work-stage.ts` (424), `add-work-split-stickers.ts` (412), `add-work-split-move.ts` (320), `add-work-split-turn.ts` (233), `add-work-page-view.ts` (172), `add-work-split-setup.ts` (153), and the two style sheets (1,931). It leans on `shared/add-work-files.ts`, `name-match.ts`, `photo-shrink.ts`, `photo-readers.ts`, `photo-queue.ts`, `data-scan-labels.ts`, the four `scan-label` files, and `data-student-work.ts` (2,362).

## The Order to Build

Every step leans on the one before it. The door (`data-api/`) loads the code that shrinks and sends pages, but has no call for any of this yet.

| Step                               | Lines             | Missing from the door                                                                                 | Leans on                                                                              |
| ---------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 1. What is in, and sending work    | U, V              | Who can be added to and what each has in; add, replace, on paper; the sync dot's words for photos     | A way to make pages on each side (web: `photo-shrink.ts`; Mac: a new `WorkPage`)      |
| 2. The page, one student at a time | A to E, R to T, W | Where Add Work is offered, for the menus that open it                                                 | Assignments' menu, the Work Wall and the Inbox opening it. Take the Inbox's drop last |
| 3. Named files                     | F to H            | Matching a file's name; the rules for a lone PDF and for what waits, lifted out of `add-work-tray.ts` | Step 2                                                                                |
| 4. Split the Scan                  | I to M, O, S6, S7 | The cutting and naming rules                                                                          | A page view, blank pages, turning                                                     |
| 5. Stickers                        | N                 | The class's sticker codes                                                                             | Sticker sheets in Class Settings (`class-settings-parity.md` I)                       |
| 6. Two classes, and a late paper   | P, Q              | The class with the same assessment, and the matching again                                            | Steps 3 to 5                                                                          |

## Questions for Colin

Not answered here. Each changes what is built.

**Losing or replacing work**

1. Replace Them with no connection: should it wait for a connection, check that the work is still the same one before it deletes it, or stay as it is (fault 1)?
2. Should Replace Them ask once more before it deletes a student's own photos, or is the line of warning enough?
3. When the server refuses after the page has said Added, should the teacher be told which student, and be able to keep the pages? Today only the sync dot speaks, by rule.
4. If the page or the app closes half-way, should the placed files or a half-named scan still be there next time? Today nothing is kept, so no student's work is left on the computer.

**Matching**

5. In Split the Scan, should Return take the first of several students who fit, as now, or nobody until there is only one, as Choose a Student does?
6. The iPhone app reads the handwriting at the top of a page, on the phone, and suggests a name. Should the Mac do so? The November call was no handwriting reading on this page.
7. Should a file name that could be a date or a common word ("May 12") be only offered?

**What is taken**

8. Should Word files be taken here? Today it says to save as a PDF first.
9. Should the limits stay the same on the Mac: 150 pages and 20 MB a scan, 300 files at a time, 20 pages in any other PDF?
10. Should several scans at once be split one after another? Today only one can be open.
11. Should the Mac and iPad take pages from a camera or from Share, as the iPhone app does?

**Who and what is told**

12. Group work: students graded with a group aren't listed at all today. Should one scan go to the whole group from here?
13. Should a student be told when a teacher adds or replaces their work? Today nothing is sent. It just shows on their page.
14. Should adding work take Missing off? Today it stays until the teacher takes it off.
15. When a late paper is added, should the page offer to mark it Late? Today it only says that it doesn't.
16. Stickers went ahead with the district privacy officer not asked. Is that still the call for the new apps?
