# Class Results, Everything It Does

The list the rebuilt Class Results is held to, as `gradebook-parity.md` is for the Gradebook (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`, point 9). Read from the code, its tests and its commits on 2026-12-22. It holds today's panel to `docs/DECISIONS.md` (Class Results, 2026-11-06) and `docs/decisions/2026-12-18-class-averages-in-percent.md`.

**A change to today's Class Results adds or edits its line here in the same pull request.** **Web** and **Mac** take a ✓ when the line works there and a test proves it. `e/` is `e2e/` and `u/` is `tests/`. n/a: the Mac's Help is the help site (B10), and it prints the grades table by itself (B11). The rebuilt panel leaves out Grade This Assessment (C2) until the grader is built, and Print (C3) until printing is.

**Its tests:** `e2e/new-class-results*.spec.js`, `features/class-results/tests/*.ts`, `tests/class-results-*.test.js`, `ios/TeacherDesk/Tests/TeacherDeskTests/{ClassResults,AddObservation}*.swift`.

## The Average Card

| #   | What it does                                                                                                                           | Today's proof          | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --- | --- |
| A1  | Pointing at a Class Average, or choosing it with a key, shows its card at once. On a Mac it is built and only part of it has a test    | `e/class-results`      | ✓   |     |
| A2  | The average in its level's colour, with its word in a Proficiency class, and "N of M scored"                                           | `u/class-results-calc` | ✓   | ✓   |
| A3  | The level bar with a count for each level; median and range, or median, lowest and highest on points                                   | `u/class-results-calc` | ✓   | ✓   |
| A4  | Complete/Incomplete: how many are Complete, Incomplete and Unmarked                                                                    | None found             | ✓   | ✓   |
| A5  | How many are Missing, Excused and Late, each only if there are any                                                                     | `u/class-results-calc` | ✓   | ✓   |
| A6  | None on a reading benchmark, or on the column whose results are open. On a Mac it is built and has no test                             | `u/class-results-calc` | ✓   |     |
| A7  | Over the cell, or under it where there is no room, always inside the window; Escape puts it away. On a Mac it is built and has no test | None found             | ✓   |     |

## Opening and Closing

| #   | What it does                                                                                                                                  | Today's proof                          | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --- | --- |
| B1  | A click, Return or Space on a Class Average opens it; the same again closes it. On a Mac it is built and has no test                          | `e/class-results`                      | ✓   |     |
| B2  | View Class Results in the title's menu opens it, with the column's average beside the line. On a Mac it is built and has no test              | `e/class-results`                      | ✓   |     |
| B3  | It opens beside the page and the page narrows; at 1,100 px or less it opens over the page. On a Mac it is built and has no test               | None found                             | ✓   |     |
| B4  | It slides in and out, or fades under Reduce Motion. On a Mac it is built and has no test                                                      | None found                             | ✓   |     |
| B5  | Its title takes the focus. × or Escape closes it and gives the focus back to what opened it. On a Mac it is built and has no test             | `e/class-results`                      | ✓   |     |
| B6  | Escape closes an open menu or dialog first, and does nothing while the teacher is elsewhere on the page. On a Mac it is built and has no test | `e/class-results`                      | ✓   |     |
| B7  | The column whose results are open is marked. On a Mac it is built and has no test                                                             | `u/class-results-refresh-when-changed` | ✓   |     |
| B8  | A score or a mark changes it at once, and it keeps what is picked                                                                             | `u/class-results-refresh-when-changed` | ✓   | ✓   |
| B8a | It keeps its scroll and its focus as it changes                                                                                               | none                                   |     | ✓   |
| B9  | Another class closes it. So does its assessment going away. On a Mac it is built and has no test                                              | None found                             | ✓   |     |
| B10 | Help and Class Results share the side: one at a time                                                                                          | `e/class-results`                      | ✓   | n/a |
| B11 | It is left out of print                                                                                                                       | None found                             | ✓   | n/a |
| B12 | The Assignments page opens it from a card                                                                                                     | `e/class-results`                      |     |     |

## The Top

| #   | What it does                                                                                                                                                   | Today's proof                                  | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --- | --- |
| C1  | The title, then its category, total, share of the course grade and due date, each only if it has one. On a Mac it is built and has no test                     | `e/class-results`, `u/class-results-calc`      | ✓   |     |
| C2  | Grade This Assessment, Edit Assessment Details                                                                                                                 | None found                                     | ✓   |     |
| C3  | Print Rubrics, or Print Scores; none on a reading benchmark. On a Mac it is built and has no test                                                              | `e/reports-print-drafts`                       | ✓   |     |
| C4  | Levels: Class Average, Median, Range and Scored, then the level bar and counts                                                                                 | `u/class-average-percents`                     | ✓   | ✓   |
| C5  | Points: Class Average with its %, Median, Lowest and Highest; just the % where students' totals differ                                                         | `u/class-average-percents`, `u/score-out-of-*` | ✓   | ✓   |
| C6  | Complete/Incomplete: a ring of the five kinds round the average, and a count for each                                                                          | `e/class-results`                              | ✓   | ✓   |
| C7  | Missing, Excused and Late counts, each only if there are any                                                                                                   | `u/class-results-calc`                         | ✓   | ✓   |
| C8  | Other Classes: the same work's average in each class it was copied to; a class's name opens its Gradebook. On a Mac it is built and only part of it has a test | None found                                     | ✓   |     |
| C9  | Earlier in the category: up to three averages before this one, on a line. On a Mac it is built and has no test                                                 | `u/class-results-calc`                         | ✓   |     |
| C10 | Colour means a level and nothing else. No group of students is compared with the class. On a Mac it is built and has no test                                   | None found                                     |     |     |

## Results by Rubric or Competency

| #   | What it does                                                                                                                   | Today's proof          | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | --- | --- |
| D1  | A row for each criterion or competency: how many got each level, and the average                                               | `u/class-results-calc` | ✓   | ✓   |
| D2  | by Rubric or by Competency where the work has both; the choice holds while it stays open. On a Mac it is built and has no test | `e/class-results`      | ✓   |     |
| D3  | A count lists its students; the same again, or Clear, brings Below Proficient back                                             | `e/class-results`      | ✓   | ✓   |

## Score Spread, on Points

| #   | What it does                                                                                              | Today's proof          | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------- | ---------------------- | --- | --- |
| E1  | as Bars: a tenth of the total to each, stacked by level, with the median marked; a bar lists its students | `e/class-results`      | ✓   | ✓   |
| E2  | as a Donut: each level's count, share and points; a level lists its students                              | `e/class-results`      | ✓   | ✓   |
| E3  | as Dots: a dot for each student, which opens their page                                                   | None found             | ✓   | ✓   |
| E4  | It runs the way the class orders its levels                                                               | `u/class-results-calc` | ✓   | ✓   |

## The Lists

| #   | What it does                                                                                                                                     | Today's proof                      | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- | --- | --- |
| F1  | Below Proficient, weakest first, with each score and level: six, then Show All                                                                   | `e/class-results`                  | ✓   | ✓   |
| F2  | A name opens the student's page, with designations beside it as tags. On a Mac it is built and has no test                                       | None found                         | ✓   |     |
| F3  | Record an Observation for These N: one note, added to each of them, with the work filled in                                                      | None found                         | ✓   | ✓   |
| F4  | Missing                                                                                                                                          | None found                         | ✓   | ✓   |
| F5  | Feedback Written: how many scored students have a comment, and Show the N Without Comments. On a Mac it is built and has no test                 | `u/class-results-calc`             | ✓   |     |
| F6  | Observations about the work: the newest three, and See All. On a Mac it is built and has no test                                                 | `u/class-results-calc`             | ✓   |     |
| F7  | Complete/Incomplete: Incomplete, Unmarked, Missing or Excused, and Complete with Show Names. On a Mac it is built and only part of it has a test | `e/class-results`                  | ✓   |     |
| F8  | Mark Missing or Mark Excused on every unmarked student, with Undo; a cell with anything in it is left                                            | `u/pin-class-results-mark-missing` | ✓   | ✓   |

## Reading Benchmarks

| #   | What it does                                                                                              | Today's proof          | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------- | ---------------------- | --- | --- |
| G1  | The latest window's median words, median accuracy if errors were entered, tested, and reading levels      | `u/class-results-calc` | ✓   | ✓   |
| G2  | By Window: each window's levels; one lists its students with their words                                  | None found             | ✓   | ✓   |
| G3  | How many Moved Up, stayed the Same and Moved Down since the window before                                 | `u/class-results-calc` | ✓   | ✓   |
| G4  | Lists: Intensive, fewest words first, and Moved Down. On a Mac it is built and only part of it has a test | None found             | ✓   |     |

## Quizzes

These come with the Quizzes page, whose rules they use. Until then the rebuilt panel leaves them out.

| #   | What it does                                                                         | Today's proof                                  | Web | Mac |
| --- | ------------------------------------------------------------------------------------ | ---------------------------------------------- | --- | --- |
| H1  | Results by Question: Right, Partly Right and Not Right for each, and the share right | `u/class-results-quiz`, `e/class-results-quiz` | ✓   | ✓   |
| H2  | The wrong answer picked most, and how many are still to assess                       | `u/class-results-quiz`                         | ✓   |     |
| H3  | Questions by level, dropped, with full points, under a passage or with a picture     | `u/class-results-quiz`                         | ✓   |     |
| H4  | A question opens the quiz on it                                                      | `e/class-results-quiz`                         | ✓   | ✓   |
