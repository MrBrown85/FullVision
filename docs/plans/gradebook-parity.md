# The Gradebook, Everything It Does

The list the rebuilt Gradebook is held to (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`, point 9). The page is done when every line is ticked on the web and the Mac, each with its own test. Read from the code and tests on 2026-12-22.

**A change to today's Gradebook adds or edits its line here in the same pull request.**

**Its tests:** `e2e/new-gradebook*.spec.js`, `e2e/new-add-observation.spec.js`, `features/{gradebook,grades-print}/tests/*.ts`, `tests/{gradebook,gradebook-export,grades-print}-old-vs-new.test.js`, `tests/gradebook-odd-*.test.js`, `tests/door.test.js`, `ios/TeacherDesk/Tests/TeacherDeskTests/{Gradebook,PrintGrades}*.swift`.

**Web** and **Mac** take a ✓ when the line works there and a test proves it. **Today's proof** is the test that holds the line now: `e/` is `e2e/`, `u/` is `tests/`, and `gb-` stands for `gradebook-`. "None found" means a search found no test that holds it, so the new one is likely the first.

The grader, Class Results, Add Observation and the student page open from here and get lists of their own.

## Opening the Page

| #   | What it does                                                                                                                         | Today's proof                        | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ | --- | --- |
| A1  | Opens on Scores every time, even after Competencies was used. On a Mac it is built and has no test                                   | `e/gradebook`                        | ✓   |     |
| A2  | A link can name a class, a set of students and one competency (`course`, `students`, `section`)                                      | `e/gb-toolbar`                       | ✓   |     |
| A3  | Always the year so far: no term picker, and a term chosen in Reports does not carry over                                             | `e/gb-toolbar-steady`, `u/gradebook` | ✓   | ✓   |
| A4  | Draft assessments are left out. On a Mac it is built and has no test                                                                 | None found                           | ✓   |     |
| A5  | Changing class clears the filters and Show. On a Mac it is built and has no test                                                     | `u/gb-draft-cells`                   | ✓   |     |
| A6  | Leaving the page, changing class or changing a filter saves a score still being typed                                                | None found                           | ✓   | ✓   |
| A7  | Filters, search and sort start fresh on each visit. On a Mac it is built and has no test                                             | None found                           | ✓   |     |
| A8  | No students, no assessments, or neither: says so, with Add Students or how to add work. On a Mac it is built and has no test         | `e/gb-empty-states`                  | ✓   |     |
| A9  | Filters that match nothing offer Clear Filters; a search that finds no one offers Clear Search. On a Mac it is built and has no test | `e/gb-empty-states`                  | ✓   |     |
| A10 | Students from a link who are no longer in the class: says so, with Show All Students                                                 | None found                           | ✓   |     |
| A11 | Works the same in Demo Mode, signed in, and offline                                                                                  | `u/pin-gb-writes`                    | ✓   | ✓   |

## The Toolbar

| #   | What it does                                                                                                                             | Today's proof                                    | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| B1  | Class picker, without archived classes, unless the one open is archived. On a Mac it is built and has no test                            | `u/picker-courses`                               | ✓   |     |
| B2  | Scores and Competencies switch; the sort and filters hold across it. On a Mac it is built and has no test                                | `e/pin-gb-sort-filter`                           | ✓   |     |
| B3  | Search by first name, last name, shown name or student number                                                                            | `e/pin-gb-sort-filter`                           | ✓   | ✓   |
| B4  | Search keeps the focus and the text as typed; × or Escape clears it. On a Mac it is built and has no test                                | `e/gb-search-focus`, `u/gb-search-class-average` | ✓   |     |
| B5  | Class Average stays the whole class's during a search                                                                                    | `u/gb-search-class-average`                      | ✓   | ✓   |
| B6  | Filter opens a panel over the grid: Category, Competencies, Modules, each only if the class has it. On a Mac it is built and has no test | `e/gb-toolbar`, `u/gb-toolbar`                   | ✓   |     |
| B7  | A folder's box ticks all its competencies and shows a dash for some; its chevron opens it. On a Mac it is built and has no test          | `e/gb-toolbar`                                   | ✓   |     |
| B8  | The panel stays open while ticking, with the same row focused and the same scroll. On a Mac it is built and has no test                  | `e/gb-toolbar`                                   | ✓   |     |
| B9  | Panel keys: ↑ ↓ move, → opens a folder, ← closes it, Escape closes the panel and returns to Filter. On a Mac it is built and has no test | `e/gb-toolbar`                                   | ✓   |     |
| B10 | The panel never runs off the window. On a Mac it is built and has no test                                                                | `e/gb-toolbar`                                   | ✓   |     |
| B11 | A chip for each filter that is on, one for a whole folder, and "Showing N Students"; × removes it. On a Mac it is built and has no test  | `e/gb-toolbar`                                   | ✓   |     |
| B12 | A chip that doesn't fit is left off whole, never cut. On a Mac it is built and has no test                                               | `e/gb-toolbar`                                   | ✓   |     |
| B13 | Show: All, To Grade, To Return, Questions, one at a time, each only when its count is above 0. On a Mac it is built and has no test      | `e/gb-toolbar`, `u/gb-toolbar`                   | ✓   |     |
| B14 | Show's counts follow a score at once and don't change as options are pressed. On a Mac it is built and has no test                       | `e/gb-toolbar`, `u/gb-redraw-one-row`            | ✓   |     |
| B15 | Resting on a Show option dims what it would hide (Scores view). On a Mac it is built and has no test                                     | `e/gb-toolbar`                                   | ✓   |     |
| B16 | ⋯ holds Print Grades and Export. On a Mac it is built and only part of it has a test                                                     | `e/gb-toolbar`                                   | ✓   |     |
| B17 | + New Assessment opens the assessment form. On a Mac it is built and has no test                                                         | `u/gb-toolbar`                                   | ✓   |     |
| B18 | One row, nothing moving between views, down to small windows and in wide fonts. On a Mac it is built and has no test                     | `e/gb-toolbar`, `e/gb-toolbar-steady`            | ✓   |     |

## The Grid

| #   | What it does                                                                                                                                           | Today's proof                                                               | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- | --- | --- |
| C1  | The names and the titles stay put while the scores scroll, always in line. On a Mac it is built and has no test                                        | `e/gb-names-in-step`, `e/gb-grid-overflow`                                  | ✓   |     |
| C2  | A redraw keeps the scroll, the selected cell and the focus. On a Mac it is built and has no test                                                       | `e/gb-keep-scroll`, `u/gb-focus-stays-on-cell`                              | ✓   |     |
| C3  | Newest First is on at first, works in both views, and is remembered. On a Mac it is built and has no test                                              | `e/gb-headers`                                                              | ✓   |     |
| C4  | Student sorts four ways in turn: last A–Z, last Z–A, first A–Z, first Z–A, and says which. On a Mac it is built and has no test                        | `e/pin-gb-sort-filter`, `u/gb-sort-buttons`                                 | ✓   |     |
| C5  | Overall sorts lowest first, then highest; by % in a Letter class, by level in the others                                                               | `e/pin-gb-sort-filter`, `u/gb-sort-buttons`                                 | ✓   | ✓   |
| C6  | The names column fits the longest name, up to 320 px or a third of the grid. On a Mac it is built and has no test                                      | `e/gb-name-width`                                                           | ✓   |     |
| C7  | Its edge drags or moves by arrow key (140 to 480 px, remembered); a double-click fits it again. On a Mac it is built and has no test                   | `e/gb-name-width`                                                           | ✓   |     |
| C8  | The title row fits the longest title, up to 170 px, or 120 px in a window 700 px high or less. On a Mac it is built and has no test                    | `e/gb-header-height`, `e/gb-short-window`                                   | ✓   |     |
| C9  | Its edge drags (80 to 400 px, remembered). On a Mac it is built and has no test                                                                        | `e/gb-header-height`                                                        | ✓   |     |
| C10 | Rows are 40 px, or 32 px in a short window                                                                                                             | `e/gb-short-window`                                                         | ✓   | ✓   |
| C11 | Pointing at a cell lights its row, its name and its column. On a Mac it is built and has no test                                                       | `e/gb-column-hover`                                                         | ✓   |     |
| C12 | Every column is as wide as its title, whatever marks its cells hold. On a Mac it is built and has no test                                              | `e/gb-columns-line-up`, `e/gb-audit-nov3`                                   | ✓   |     |
| C13 | A key under the grid: the four levels, Missing, Excused, Late, No Score; the rest only where the class uses them. On a Mac it is built and has no test | `e/gb-key`                                                                  | ✓   |     |
| C14 | Level colours readable in light and dark                                                                                                               | `e/gb-dark-tiles`                                                           |     |     |
| C15 | A score redraws only what it changes; scrolling reads no layout. On a Mac it is built and has no test                                                  | `u/gb-redraw-one-row`, `u/gb-draw-lays-out-once`, `u/gb-hover-scroll-light` | ✓   |     |

## A Student's Name

| #   | What it does                                                                                                                                          | Today's proof                                   | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --- | --- |
| D1  | The Overall beside each name follows the grading style: the level and its word, the letter and %, or both stacked                                     | `e/gb-scores-grade-setting`, `u/gb-views-agree` | ✓   | ✓   |
| D2  | A name is never cut to make room for the grade; the grade shortens first. On a Mac it is built and has no test                                        | `e/gb-basis-keeps-name`                         | ✓   |     |
| D3  | Designations show as small tags, with the full name, IEP and Modified on hover (Scores). On a Mac it is built and has no test                         | None found                                      | ✓   |     |
| D4  | Resting on a name for 0.4 s, or focusing it, opens a card: the grade, its change in a month, a line of the year. On a Mac it is built and has no test | `e/gb-name-tooltip`                             | ✓   |     |
| D5  | The card lists categories and up to five missing pieces, with what each would add if handed in. On a Mac it is built and has no test                  | `e/gb-student-menu`                             | ✓   |     |
| D6  | A click or right-click opens the name's menu; a ⌘, Ctrl or Shift click opens the student page in a new tab. On a Mac it is built and has no test      | `u/gb-student-menu`                             | ✓   |     |
| D7  | Menu: Open Student Page, Show Only This Student (or Show All Students), Add Observation. On a Mac it is built and only part of it has a test          | `u/gb-student-menu`, `e/gb-name-links`          | ✓   |     |
| D8  | Menu: Copy Missing Work List, with its count. On a Mac it is built and has no test                                                                    | `u/gb-student-menu`                             | ✓   |     |
| D9  | Menu: Mark Missing on every blank cell, or a category's, or a month's, each with its count                                                            | `u/gb-student-menu`                             | ✓   | ✓   |
| D10 | Menu: Excuse blank cells, Missing cells or both, or a category's or a month's                                                                         | `u/gb-student-menu`                             | ✓   | ✓   |
| D11 | Menu: Clear every Missing, Excused or Late from the row                                                                                               | `u/gb-student-menu`                             | ✓   | ✓   |
| D12 | Only columns on screen count. A cell with a score, mark, comment or status is not blank                                                               | `u/gb-student-menu`                             | ✓   | ✓   |
| D13 | A student writing a quiz on a later day is not marked Missing by a fill                                                                               | `u/quiz-writes-later`                           | ✓   | ✓   |
| D14 | Undo Last Marking, kept on the device, skips a cell changed since                                                                                     | `u/gb-student-menu`                             | ✓   | ✓   |

## Scores View

| #   | What it does                                                                                                                                                              | Today's proof                                                            | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --- | --- |
| E1  | Slanted titles, each with its date, Out of N, Pair or Group, and Needs a Category. On a Mac it is built and has no test                                                   | `e/gb-key`, `e/gb-group-marks`                                           | ✓   |     |
| E2  | A cell shows what the printed sheet and the export show, from one rule in `calc.ts`                                                                                       | `e/pin-gb-edits-reload`, `u/gb-views-agree`                              | ✓   | ✓   |
| E3  | A class that shows both grades stacks the level over its %                                                                                                                | `e/gb-scores-grade-setting`                                              | ✓   | ✓   |
| E4  | M and EXC replace the score; L follows it; S follows it for a member graded separately                                                                                    | `e/gradebook`, `e/gb-group-marks`                                        | ✓   | ✓   |
| E5  | Complete and Incomplete show ✓ and ✗; a DIBELS benchmark shows its reading level                                                                                          | None found for the cell                                                  | ✓   | ✓   |
| E6  | A score out of range is outlined, with a warning mark. On a Mac it is built and only part of it has a test                                                                | `u/gradebook` (the rule, not the look)                                   | ✓   |     |
| E7  | A draft grade has a dashed outline and no fill. On a Mac it is built and only part of it has a test                                                                       | `e/gb-draft-cells`, `u/gb-draft-cells`                                   | ✓   |     |
| E8  | Marks in the cell: To Grade tray, camera for photos, returned for revision, question waiting, each with a hover line. On a Mac it is built and only part of it has a test | `u/to-grade-everywhere`, `u/reflect-teacher-places`, `u/grader-revision` | ✓   |     |
| E9  | Class Average under every column, stacked on two lines when it is long                                                                                                    | `e/gb-scores-average`                                                    | ✓   | ✓   |
| E10 | A click selects the cell and opens the grader; it never changes a score                                                                                                   | `e/gb-grader-dialog`                                                     | ✓   |     |
| E11 | The grader steps through the students shown, in their order, and closes on the last one's cell                                                                            | `u/gb-column-menu-keys`                                                  | ✓   |     |
| E12 | A digit starts Edit Score: any on points, 1 to 4 on a level. Other work says what to press. On a Mac it is built and only part of it has a test                           | `u/gb-scores-type-digit`                                                 | ✓   |     |
| E13 | Edit Score: Return saves and moves down, Tab right, Shift+Tab left, Escape cancels, clicking away saves. On a Mac it is built and only part of it has a test              | `e/gb-escape-cancels`, `u/pin-gb-writes`                                 | ✓   |     |
| E14 | A level typed here goes to every competency, even the level it held. Untyped, no save                                                                                     | `u/pin-gb-writes`                                                        | ✓   | ✓   |
| E15 | A double-click on a title types down the column: Return saves and opens the next student's box. Shift+Tab goes back up (Colin, 2026-12-26; web only so far)               | None found                                                               | ✓   | ✓   |

### The Cell Menu

A right-click, Shift+F10 or the Menu key. On the Mac, here and in H16 and H17: a right-click, a Control-click, or VoiceOver's menu on a score.

| #   | What it does                                                                                                                                         | Today's proof                                    | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| F1  | Edit Score; on rubric and Complete/Incomplete work it opens the grader                                                                               | `e/gb-edit-score-guards`                         | ✓   |     |
| F2  | Clear Score takes the score and any rubric ticks and keeps the comments; off when there is none. On a Mac it is built and only part of it has a test | `u/pin-gb-writes`, `u/gb-clear-score-undo-ticks` | ✓   |     |
| F3  | Mark Missing, Excuse and Mark Late, or their Undo, on scored work too. The score is kept                                                             | `e/gradebook`, `u/pin-gb-writes`                 | ✓   | ✓   |
| F4  | Add Observation, with the student and the work filled in                                                                                             | `e/observations-capture-strip`                   | ✓   | ✓   |
| F5  | Take Back, on a returned grade                                                                                                                       | `e/take-back`                                    | ✓   | ✓   |

### The Column Menu

A click or right-click on a title, or Return, Space, Shift+F10 or the Menu key.

| #   | What it does                                                                                              | Today's proof                              | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| G1  | A click on a slanted title acts on the column it leans along                                              | `e/gb-scores-average`                      | ✓   | ✓   |
| G2  | The column stays lit while its menu is open                                                               | None found                                 | ✓   | ✓   |
| G3  | Return N Graded, naming who is waiting, in one click. On a Mac it is built and only part of it has a test | `u/gb-draft-cells`                         | ✓   |     |
| G4  | Grade This Assessment opens the grader on the first student shown                                         | `u/gb-column-menu-keys`                    | ✓   |     |
| G5  | View Class Results, with the column's average beside it. On a Mac it is built and has no test             | `e/class-results`                          | ✓   |     |
| G6  | Edit Assessment Details. On a Mac it is built and has no test                                             | None found                                 | ✓   |     |
| G7  | Print Rubrics, or Print Scores. On a Mac it is built and has no test                                      | `e/reports-print-drafts`                   | ✓   |     |
| G8  | Mark Blank Cells Missing or Excused: the rows on screen only                                              | `u/gradebook`, `u/pin-gb-writes`           | ✓   | ✓   |
| G9  | Undo Marking Blank Cells, kept on the device, skips a cell changed since                                  | `e/pin-gb-edits-reload`                    | ✓   | ✓   |
| G10 | Take Back Returned Work… asks first                                                                       | `e/take-back`                              | ✓   | ✓   |
| G11 | Delete Assessment asks first and moves it to Recently Deleted, with Undo                                  | `e/pin-gb-edits-reload`, `u/pin-gb-writes` | ✓   | ✓   |

## Competencies View

| #   | What it does                                                                                                                                            | Today's proof                                | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | --- | --- |
| H1  | A column for each competency under its assessment's title, date, category, total and factor. On a Mac it is built and has no test                       | `e/gb-headers`, `u/gb-criterion-name-header` | ✓   |     |
| H2  | Rubrics by Criterion (at first) or Rubrics by Competency, remembered for each class. On a Mac it is built and has no test                               | `e/pin-gb-sort-filter`, `u/gradebook`        | ✓   |     |
| H3  | A long title takes two lines and shows whole on hover or focus; a click opens the assessment. On a Mac it is built and has no test                      | `e/gb-headers`                               | ✓   |     |
| H4  | A code's tip has its wording, its group and its I Can statements, on hover, focus or tap. On a Mac it is built and has no test                          | `e/gb-header-ican`                           | ✓   |     |
| H5  | A points column names the competencies it feeds, or says No Competency. On a Mac it is built and has no test                                            | `u/gb-points-column-competency`              | ✓   |     |
| H6  | Points cells show the score, the total and the %                                                                                                        | None found for the cell                      | ✓   | ✓   |
| H7  | Under Rubrics by Competency, criteria that disagree show the lowest, marked. On a Mac it is built and only part of it has a test                        | `e/gb-rubric-competency-cells`               | ✓   |     |
| H8  | Return N Graded under a title asks first, naming who gets a grade                                                                                       | `u/gb-draft-cells`                           | ✓   | ✓   |
| H9  | 1 to 4 save at once and move down. 5 to 9 do nothing                                                                                                    | `u/pin-gb-writes`                            | ✓   | ✓   |
| H10 | + and − set or lift a plus or minus; never on Extending with +, or on an empty cell                                                                     | `u/pin-gb-writes`                            | ✓   | ✓   |
| H11 | A digit on points opens the box with the % beside it as you type. On a Mac it is built and only part of it has a test                                   | `u/pin-gb-writes`                            | ✓   |     |
| H12 | C or 1 marks Complete, I or X Incomplete, and moves down. On a Mac it is built and only part of it has a test                                           | `u/pin-gb-writes`                            | ✓   |     |
| H13 | 0, Backspace and Delete clear a level, with an Undo toast. On points 0 is a score                                                                       | `u/pin-gb-writes`, `u/gradebook`             | ✓   | ✓   |
| H14 | On work scored by a rubric's competency, typing says where to score it. On a Mac it is built and only part of it has a test                             | `e/gb-keyboard`                              | ✓   |     |
| H15 | A score, its student's Overall and the Class Average change together                                                                                    | `e/gb-competencies-entry`                    | ✓   | ✓   |
| H16 | A right-click, Shift+F10 or Menu key on a score: the menu of Scores. Edit Score says what to press. On a Mac it is built and only part of it has a test | None: only in Scores                         | ✓   |     |
| H17 | A right-click, Shift+F10 or Menu key on a heading: the menu a title has in Scores. On a Mac it is built and only part of it has a test                  | None: only in Scores                         | ✓   |     |

## Rules for Every Score

| #   | What it does                                                                                      | Today's proof           | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------- | ----------------------- | --- | --- |
| I1  | A typo leaves the saved score alone; only an empty box clears                                     | `u/gb-typo-keeps-score` | ✓   | ✓   |
| I2  | Points below 0 or above twice the total are not saved, and a message says why                     | `e/grader-points-keys`  | ✓   | ✓   |
| I3  | Up to twice the total saves, as extra credit                                                      | `u/gradebook`           | ✓   | ✓   |
| I4  | Missing or Excused work takes no score from any key or view                                       | `u/pin-gb-writes`       | ✓   | ✓   |
| I5  | A student's own total is used where a question was dropped for them                               | `u/score-out-of-golden` | ✓   | ✓   |
| I6  | Bulk marks never touch a scored or commented cell                                                 | `u/gb-student-menu`     | ✓   | ✓   |
| I7  | Work with no date is scored on the class's own today                                              | `u/pin-gb-writes`       | ✓   | ✓   |
| I8  | A save that fails shows only on the sync dot. On a Mac it is built and only part of it has a test | `e/gb-save-problem-dot` | ✓   |     |
| I9  | A returned grade changed since is a draft again; pairs and groups return together                 | `u/gb-draft-cells`      | ✓   | ✓   |

## Undo

| #   | What it does                                                                                                       | Today's proof                          | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | --- | --- |
| J1  | ⌘Z or Ctrl+Z undoes the last of 50 edits in this class: a score, a clear, a bulk mark or a deleted assessment      | `u/gradebook`, `e/pin-gb-edits-reload` | ✓   | ✓   |
| J2  | It still works after leaving the page and coming back, until the app reloads                                       | None found                             | ✓   | ✓   |
| J3  | It never undoes an edit whose own score has changed since. Another competency's change does not stop it            | `u/gradebook`                          | ✓   | ✓   |
| J4  | It never undoes another class's edit                                                                               | `u/gradebook`                          | ✓   | ✓   |
| J5  | It puts back comments and rubric ticks with the score. On Missing or Excused work it waits until the status is off | `u/gb-clear-score-undo-ticks`          | ✓   | ✓   |
| J6  | A clear or a bulk mark shows a ten-second toast whose Undo does the same; ⌘Z closes it                             | `u/gb-clear-undo-toast`, `u/gradebook` | ✓   | ✓   |
| J7  | In a text box ⌘Z and ⌘⇧Z are the box's own                                                                         | None found                             | ✓   | ✓   |
| J8  | ⌘⇧Z, Ctrl+Shift+Z or Ctrl+Y puts back what Undo took, one at a time, until a new edit. Never over newer work       | None: new                              | ✓   | ✓   |

## Keyboard and Screen Reader

| #   | What it does                                                                                                                                                 | Today's proof                               | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | --- | --- |
| K1  | The grid is one Tab stop; the arrows move the selected cell                                                                                                  | `e/gb-keyboard`                             | ✓   | ✓   |
| K2  | Return or Space opens the grader; Escape lets the cell go                                                                                                    | `e/gb-keyboard`                             | ✓   |     |
| K3  | → on a name goes to the first score, and ← comes back                                                                                                        | `e/gb-keyboard`                             | ✓   | ✓   |
| K4  | The titles, and the competency codes, are each one Tab stop: ← → Home End. On a Mac it is built and has no test                                              | `u/gb-column-menu-keys`, `e/gb-header-ican` | ✓   |     |
| K5  | Menus: ↑ ↓ Home End move, Return or Space picks, → and ← open and close a list, Escape closes and gives the focus back. On a Mac it is built and has no test | `e/gb-menus`, `u/gb-student-menu`           | ✓   |     |
| K6  | The click that closes a menu does nothing else                                                                                                               | `e/gb-menus`                                | ✓   |     |
| K7  | Menus and tips stay inside the window, and Escape closes a tip. On a Mac it is built and has no test                                                         | `e/gb-name-tooltip`                         | ✓   |     |
| K8  | A cell says its student, work, score in words, and its marks                                                                                                 | `u/gb-competency-cell-names`                | ✓   | ✓   |
| K9  | Tab past a row's end, or Shift+Tab before its start, leaves the grid. In Competencies → goes to the next row. On a Mac it is built and has no test           | None found                                  | ✓   |     |

## Class Average

| #   | What it does                                                                                                    | Today's proof     | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------- | ----------------- | --- | --- |
| L1  | Every average comes from `calc.ts`: each student counts once, Excused is out, Missing follows the grading style | `u/gradebook`     | ✓   | ✓   |
| L2  | The class's own Overall sits at the foot of the Overall column                                                  | `u/gradebook`     | ✓   | ✓   |
| L3  | Pointing at an average, or focusing it, shows its card; a click or Return opens Class Results                   | `e/class-results` | ✓   | ✓   |

## Print Grades and Export

| #   | What it does                                                                                                                          | Today's proof                      | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | --- | --- |
| M1  | One box with a picture of the page, a live page count and Print N Pages. On a Mac it is built and has no test                         | `e/grades-print`                   | ✓   |     |
| M2  | Sheet: Grades, Blank Gradebook or Blank Attendance                                                                                    | `e/grades-print`, `u/grades-print` | ✓   | ✓   |
| M3  | Term: All Time, each term's Year to Date, or Custom Dates with From, To and Undated Assessments. On a Mac it is built and has no test | `e/grades-print`, `u/grades-print` | ✓   |     |
| M4  | Assessments: All, Shown in the Gradebook (when a filter is on), or Pick. On a Mac it is built and has no test                         | `e/grades-print`, `u/grades-print` | ✓   |     |
| M5  | Scores: Proficiency, Percentages or Points, opening on the class's grading style                                                      | `u/grades-print`                   | ✓   | ✓   |
| M6  | Students: Pupil # and Name, Name Only or Pupil # Only; sorted by last name, first name or number                                      | `e/grades-print`, `u/grades-print` | ✓   | ✓   |
| M7  | Letter or Legal (remembered for each class), Normal or Compact                                                                        | `e/grades-print`                   | ✓   | ✓   |
| M8  | Final Grade, Class Average Row and Late Marks, each on or off                                                                         | `u/grades-print`                   | ✓   | ✓   |
| M9  | The pages fill the paper, and the count on screen is the count printed                                                                | `e/grades-print`, `u/grades-print` | ✓   | ✓   |
| M10 | A class with no assessments prints a blank grid. On a Mac it is built and has no test                                                 | `e/grades-print`                   | ✓   |     |
| M11 | Attendance starts on this week's Monday, or the next one at a weekend, Monday to Friday                                               | `u/grades-print`                   | ✓   | ✓   |
| M12 | The saved PDF is named for the sheet, the class and the term                                                                          | `u/grades-print`                   | ✓   | ✓   |
| M13 | Export saves a CSV of the whole class, last name A–Z, newest work first, whatever is filtered                                         | `e/pin-gb-edits-reload` (one row)  | ✓   | ✓   |
| M14 | Export has folders, competencies, Overall, Final %, the letter, every score and a Class Average row                                   | `u/gb-csv-grades`                  | ✓   | ✓   |

## What It Remembers

| Setting                                                          | Kept for                        |
| ---------------------------------------------------------------- | ------------------------------- |
| `gb_newestFirst`, `gb_nameWidth`, `gb_headerHeight`              | The teacher, on every computer  |
| `gb_rubricColumns_<class>`, `gb-report-paper-<class>`            | The teacher, for each class     |
| `gb_bulkStatus_<class>_<work>`, `gb_rowStatus_<class>_<student>` | This device: the two menu undos |
| `grades-print-options`                                           | This device                     |

## What It Saves

Every save goes through `shared/grader.ts`, and `tests/pin-gradebook-writes.test.js` pins each one. `RecentlyDeleted` has the assessments.

| Edit                         | Function                                                  |
| ---------------------------- | --------------------------------------------------------- |
| A level, or its + or −       | `typeLevel`, `typePlusMinus`                              |
| Points; Complete/Incomplete  | `setPoints`; `setMark`                                    |
| One cell's status            | `setStatus`                                               |
| A column's or a row's blanks | `markBlankCells`, `markStudentCells`, and their undos     |
| Clear Score, and undo        | `clearScore`, `clearScoreOnServer`, `setTick`, `undoCell` |
| Return                       | `returnGrades`                                            |

## Help Articles

The articles in `help/articles/` that a change to this page can make wrong. Read them again before the new Gradebook replaces today's.

- **About the Gradebook:** `read-the-gradebook.md`, `score-a-student-from-the-gradebook.md`, `print-grades.md`, `keyboard-shortcuts.md`
- **Steps that pass through it:** `grade-an-assessment.md`, `grade-a-quiz.md`, `quiz-results-by-question.md`, `let-a-student-write-a-quiz-later.md`, `build-and-grade-with-a-rubric.md`, `grade-group-work-two-ways.md`, `comment-on-student-writing.md`, `record-observations.md`, `getting-ready-for-report-cards.md`, `fill-in-the-term-questionnaire.md`, `glossary.md`
- **A mention only:** `create-your-first-assessment.md`, `whats-new.md`, `where-your-data-lives.md`

## Not Carried Over

Nothing a teacher can reach is on this list.

- The New Assignment pop-up (`showAddAssessPopover`). No button opens it; + New Assessment replaced it.
- Sorts with no button: `coverage`, `grade`, `grp-`, `sec-` and `avg-`.
- The locked look on Mark Missing and Excuse. Since December 16 they are never locked.
- The scroll shadows (`gb-scroll-wrap`). Nothing draws the element they need.
- IE and No Letter Grade in place of a grade. The Gradebook always shows the year so far (November 3), and only a report's term has either, so they never appear. The one test that shows them sets a term by hand.
- **A bug:** a double-click on a rubric column's title opens the grader, then leaves the column lit after it closes, until the next click.

## The Five Questions, Answered

Colin answered them on 2026-12-22 (`docs/decisions/2026-12-22-gradebook-marking-undo-and-look.md`).

1. **Menus in Competencies:** the same cell and column menus as Scores (H16, H17).
2. **Tab at the end of a row:** leaves the grid in both views (K9).
3. **Typing down a column (E15):** a double-click on the title, and nothing else, as today. Shift+Tab goes back up the column (Colin, 2026-12-26).
4. **Redo:** ⌘⇧Z on both (J8).
5. **Slanted titles on the Mac:** kept.

Decided the same day: Undo looks only at the score that was edited (J3), and a number typed over the same number is saved (E14).
