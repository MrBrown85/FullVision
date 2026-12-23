# Quizzes, Everything They Do

The list the rebuilt Quizzes page is held to (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`, point 9). The page is done when every line is ticked on the web and the Mac, each with its own test. Read from the code and tests on 2026-12-23.

**A change to today's quizzes adds or edits its line here in the same pull request.**

**Web** and **Mac** take a ✓ when the line works there and a test proves it. **Today's proof** is the test that holds the line now: `e/` is `e2e/` and `u/` is `tests/`. "None found" means a search found no test that holds it. "Old drawing" means the test runs with the Quiz Creator's older look: it proves what is saved, not what is drawn. The proofs were read, not run.

**(review)** ends a line that decides a grade, decides what a student sees, or deletes something.

A quiz is a way to do an assessment. It has no page of its own today: it is made in the assessment form and graded in its card on Assignments. Other lists already hold some of it, and it is not repeated here:

- `grader-parity.md`, S1 to S6: a quiz in the Grader, and what Return leaves out.
- `class-results-parity.md`, H1 to H4: Results by Question. Section Y here is only what they lack.
- `dashboard-parity.md`, K1 to K6: quizzes in the Inbox.
- `gradebook-parity.md`, D13: a fill of Missing passes over a late writer.
- `settings-parity.md`, E5: the quiz sheets in Download All My Data.

What a student does while writing a quiz is the student page's list. Colin's calls are in `docs/DECISIONS.md`, "Quizzes", and in the `docs/decisions/2026-12-*-quiz-*.md` files. What counts is in `docs/plans/quizzes-plan.md` and section W.

## Starting a Quiz

| #   | What it does                                                                                                                                                                           | Today's proof                                                          | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --- | --- |
| A1  | New Quiz is the first item of the ▾ beside + New Assessment, and + New Quiz is a button in a class with no assessments                                                                 | `u/new-quiz-button`                                                    |     |     |
| A2  | Neither is there when the class's Student Page is off. They appear when it is turned on                                                                                                | `u/new-quiz-button`, `e/quiz-builder`                                  |     |     |
| A3  | New Quiz opens the assessment form already a quiz, titled "Quiz" if the title is empty, with the Quiz card in view and the cursor in the first question                                | `u/new-quiz-button`, `e/quiz-creator`                                  |     |     |
| A4  | Where the class's scores are still loading, the form opens and becomes a quiz when they arrive, for up to 5 seconds                                                                    | None found                                                             |     |     |
| A5  | Opening the form this way is not a change: Cancel straight away asks nothing                                                                                                           | None found                                                             |     |     |
| A6  | A new quiz has one question, a Choice with two empty choices, worth 1 point, open for typing                                                                                           | `u/quiz-creator`                                                       |     |     |
| A7  | It starts on Competencies in a Proficiency or Both class, and on Points in a Letter class or one with no competencies. A scoring or rubric already chosen is left alone (review)       | `u/quiz-builder` (old drawing; not Both), `u/quiz-guards` (the rubric) |     |     |
| A8  | It starts with one try, questions and choices shuffled, right answers shown on return, Corrections off, and closed after the due date (review)                                         | `u/quiz-corrections` (Corrections only)                                |     |     |
| A9  | While the piece is a quiz the form's Student Work card is gone. Taking the quiz off brings it back                                                                                     | `u/quiz-builder` (old drawing)                                         |     |     |
| A10 | Only New Quiz makes a quiz, so only a new assessment can be one. An assessment already made is never turned into one, least of all with scores or work on it (review)                  | `u/quiz-guards` (one with scores or work)                              |     |     |
| A11 | A quiz is for students working alone. With Pair or Group chosen, Save stops: "A quiz is for students working on their own. Choose Individual under Students, or another answer above." | None found                                                             |     |     |
| A12 | A quiz is scored by Competencies, Points or Complete/Incomplete. With a rubric or a reading benchmark, Save stops and says so                                                          | `u/quiz-builder` (the rubric)                                          |     |     |
| A13 | Every part works in Demo Mode, with sample quizzes: by competencies, by points, Complete/Incomplete, and one for each kind of question                                                 | `u/quiz-overrides-demo`, `u/quiz-demo-returned`                        |     |     |
| A14 | Reset Demo Data brings the sample quizzes back                                                                                                                                         | `e/quiz-builder` (one sample)                                          |     |     |

## The Quiz Card on the Form

| #   | What it does                                                                                                                                                                                                       | Today's proof                                                       | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | --- | --- |
| B1  | The head reads "Quiz", "3 Questions, 4 Points", and "12 Answered" once students have sent it                                                                                                                       | `e/quiz-creator`                                                    |     |     |
| B2  | The head has Preview as a Student and ⋯, which holds Remove Quiz                                                                                                                                                   | `u/quiz-creator`, `e/quiz-creator` (the preview)                    |     |     |
| B3  | Remove Quiz is there until a student answers. After that it is gone (review)                                                                                                                                       | `u/quiz-creator`, `e/quiz-creator`                                  |     |     |
| B4  | On a saved quiz it asks "Take the Quiz Off?" and says the questions and their right answers go when the assessment is saved. Take It Off is red (review)                                                           | `u/quiz-builder` (old drawing)                                      |     |     |
| B5  | A quiz opened to edit reads "Reading the quiz." until its questions arrive                                                                                                                                         | None found                                                          |     |     |
| B6  | On Points the quiz sets Max Points to its total. The box can't be typed in, 10, 25, 50 and 100 are off, and a hint says why (review)                                                                               | `u/quiz-builder` (old drawing), `u/quiz-guards` (the picks are off) |     |     |
| B7  | Max Points is tied only while the piece has no scores. When it lets go, the number that was there before comes back (review)                                                                                       | `u/quiz-guards`                                                     |     |     |
| B8  | On Points a quiz needs a question worth points, and can be worth up to 9,999 in all. Otherwise Save stops and says so                                                                                              | None found                                                          |     |     |
| B9  | A quiz needs a question: "Add a question, or choose another answer above."                                                                                                                                         | None found                                                          |     |     |
| B10 | Save stops at the first question with a problem, opens it, puts the focus on the part that is wrong, and saves nothing, not even the assessment                                                                    | `e/quiz-creator`, `u/quiz-creator`                                  |     |     |
| B11 | A question's problem shows beside its field after Save was tried or the question was left, and on its row when it is closed                                                                                        | `e/quiz-creator`, `e/quiz-creator-picture` (the row)                |     |     |
| B12 | Spaces alone are empty, whatever kind of space they are                                                                                                                                                            | `u/quiz-builder` (old drawing)                                      |     |     |
| B13 | Save as Draft and Assign both save the quiz with the assessment                                                                                                                                                    | `e/quiz-creator` (Assign only)                                      |     |     |
| B14 | A question with no words, or a choice left empty, stops the save: "Write the question.", "Write each choice, or remove the empty one."                                                                             | `u/quiz-builder` (old drawing)                                      |     |     |
| B15 | While the class's scores load, Save stops: "This class's scores are still loading. Save again in a moment." With scores or student work on the piece it says a quiz can't be added; make a new assessment (review) | `u/quiz-guards` (with scores)                                       |     |     |
| B16 | Remove Quiz saved after a student has started it is refused. The quiz stays on: "A student has started this quiz, so it cannot be turned off." (review)                                                            | `u/quiz-guards`, `u/data-quizzes`                                   |     |     |

## Questions: Adding, Moving, Removing

| #   | What it does                                                                                                                                                                           | Today's proof                                                    | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --- | --- |
| C1  | Add Question has Choice, Short Answer, True or False, Number, Text, Fill in the Blanks, Matching, Ordering and Passage, each with its icon                                             | `u/quiz-creator`                                                 |     |     |
| C2  | One question is open at a time. A new one opens with the cursor in its words                                                                                                           | `u/quiz-creator`, `e/quiz-creator`                               |     |     |
| C3  | A closed question is a row: its number, its words or "New Question", its competency or "No Competency", and "2 Points" or "By Level"                                                   | `u/quiz-creator`, `e/quiz-level` (By Level) (not "New Question") |     |     |
| C4  | A new question starts on the assessment's competency with the fewest questions (review)                                                                                                | `u/quiz-builder` (old drawing)                                   |     |     |
| C5  | The competency menu lists the assessment's competencies and No Competency, the one in use ticked. A competency taken off the assessment leaves its questions on No Competency (review) | `u/quiz-creator` (the menu)                                      |     |     |
| C6  | The type menu changes a question's kind and keeps what still fits: a Choice's choices become an Ordering's items                                                                       | `u/quiz-creator`, `e/quiz-creator`                               |     |     |
| C7  | Points go up or down by 1 with − and +, or are typed: whole numbers from 0 to 100 (review)                                                                                             | `u/quiz-creator`                                                 |     |     |
| C8  | Done, or Escape, closes the question and puts the focus on its row. Escape leaves the form open                                                                                        | `e/quiz-creator`, `u/quiz-creator`                               |     |     |
| C9  | A question's ⋯, on its row and while open, has Copy, Move Up, Move Down and Remove. A move that can't be made is off                                                                   | `u/quiz-creator`                                                 |     |     |
| C10 | A bar says what was done, with Undo: "Question 2 copied.", "Question 2 moved up to 1.", "Question 2 removed."                                                                          | `u/quiz-creator`, `e/quiz-creator` (removed)                     |     |     |
| C11 | The Undo goes when another question is opened or added, or the preview is shown                                                                                                        | None found                                                       |     |     |
| C12 | Up to 100 questions. At 100, Copy and every kind in Add Question and in Add a Question Under This Passage are off. At 50 passages, Passage is off                                      | `u/data-quizzes` (the limit)                                     |     |     |
| C13 | A question's words run to 1,000 characters. An explanation runs to 500, on Choice, True or False and Number only                                                                       | `u/quiz-creator` (which kinds have one)                          |     |     |
| C14 | The explanation shows to a student with the right answers, on a question they did not get right (review)                                                                               | `u/quiz-returned`                                                |     |     |
| C15 | Rows glide to their new place in 220 ms. With Reduce Motion on, nothing slides                                                                                                         | `e/quiz-creator-polish`, `u/quiz-glide`                          |     |     |

## Choice, True or False and Number

| #   | What it does                                                                                                                                                                          | Today's proof                                                                          | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --- | --- |
| D1  | A Choice has 2 to 20 choices of up to 300 characters, lettered from A. Add Choice adds one; Remove is off at two                                                                      | `u/quiz-creator` (in part)                                                             |     |     |
| D2  | Enter in a choice goes on to a new one                                                                                                                                                | `e/quiz-creator`                                                                       |     |     |
| D3  | A round mark beside a choice makes it the right answer, tagged "Right"                                                                                                                | `e/quiz-creator`, `u/quiz-creator`                                                     |     |     |
| D4  | Single Answer or Multiple Answers. Multiple has square marks. Going back to Single keeps one right answer, the first marked (review)                                                  | `u/quiz-creator` (not going back)                                                      |     |     |
| D5  | No right answer picked stops the save: "Choose the right answer.", or "Choose the right answers." with Multiple                                                                       | `e/quiz-creator` (Single)                                                              |     |     |
| D6  | True or False needs one of them picked: "Choose True or False."                                                                                                                       | `u/quiz-builder` (old drawing)                                                         |     |     |
| D7  | A Number has Right Answer and Within. A chip says what is accepted as you type: "Accepts 12.4 to 12.6", or "Accepts 2.25 Only" (review)                                               | `e/quiz-creator`, `u/quiz-creator`                                                     |     |     |
| D8  | A Number's answer may be up to 1,000,000,000,000 either way, typed with a point, not a comma: "The right answer is a number, like 12.5." Within is 0 or more, and blank means exactly | `u/data-quizzes` (the limit), `u/quiz-builder` (old drawing; the words, not the comma) |     |     |
| D9  | A Number may have a unit of up to 20 characters, shown beside the student's box (review)                                                                                              | `u/quiz-creator`, `e/quiz-creator-number`                                              |     |     |
| D10 | Unit Required takes the unit away from the student's box, so they must type it. It shows only with a unit (review)                                                                    | `u/quiz-number`, `e/quiz-creator-number`                                               |     |     |
| D11 | With Unit Required on, Missing Unit says what happens to an answer without one: Wrong or To Assess. It starts on To Assess (review)                                                   | `u/quiz-number`, `e/quiz-creator-number`                                               |     |     |
| D12 | Units match whatever their capitals, spaces or closing full stop (review)                                                                                                             | `u/quiz-number`                                                                        |     |     |
| D13 | Fractions Accepted shows when the answer is a fraction over 2 to 16 and Within is empty. The chip then reads "Accepts 2.25, 9/4 or 2 1/4" (review)                                    | `u/quiz-number`, `u/quiz-creator`, `e/quiz-creator-number`                             |     |     |
| D14 | A student may type a decimal point or a decimal comma (review)                                                                                                                        | `u/quiz-number`                                                                        |     |     |

## Short Answer and Fill in the Blanks

| #   | What it does                                                                                                                                                                               | Today's proof                                                                     | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | --- | --- |
| E1  | A Short Answer has 1 to 20 accepted answers of up to 200 characters. Add Accepted Answer adds one and goes to it. The last can't be removed                                                | `u/quiz-creator`, `u/quiz-short-answer` (the limits)                              |     |     |
| E2  | Spelling opens to Ignore Capitals and Ignore Extra Spaces, both on, and Ignore Accents, off. Its row reads "Ignores Capitals and Extra Spaces", or "Exact Match" with none on (review)     | `u/quiz-creator`, `u/quiz-short-answer` (not "Exact Match")                       |     |     |
| E3  | Other Answers says what happens to one not on the list: Wrong or To Assess. It starts on To Assess (review)                                                                                | `u/quiz-short-answer`, `e/quiz-creator-short`                                     |     |     |
| E4  | Test an Answer marks what you type as Right, To Assess or Wrong, exactly as a student's would be                                                                                           | `u/quiz-creator`, `u/quiz-short-answer`                                           |     |     |
| E5  | Fill in the Blanks is one Sentence with each answer in [brackets]. The Blanks list fills in as it is typed                                                                                 | `u/quiz-creator`, `e/quiz-creator-blanks`                                         |     |     |
| E6  | Make a Blank puts brackets round the words selected, or round the word at the cursor                                                                                                       | `e/quiz-creator-blanks`                                                           |     |     |
| E7  | Also Accept takes more answers for a blank, split at commas: up to 20 with the blank's own word, 200 characters each, 300 in the box (review)                                              | `u/quiz-creator`, `u/quiz-blanks`                                                 |     |     |
| E8  | A blank keeps its Also Accept answers when the words around it change                                                                                                                      | `u/quiz-creator`                                                                  |     |     |
| E9  | The points are shared equally among the blanks, and a chip says so: "0.67 Points per Blank" (review)                                                                                       | `u/quiz-blanks` (the marks), `u/quiz-creator`, `e/quiz-creator-blanks` (the chip) |     |     |
| E10 | Word Bank shows the student every blank's word in alphabetical order, the same on every device (review)                                                                                    | `u/quiz-creator`, `e/quiz-creator-blanks`                                         |     |     |
| E11 | Fill in the Blanks has the same Spelling, and no Other Answers: a blank is right or not (review)                                                                                           | `u/quiz-blanks`                                                                   |     |     |
| E12 | 1 to 20 blanks. A sentence with none, an empty pair of brackets, or a bracket left open stops the save and says what to do. So does one over 4,000 characters, or 1,000 between two blanks | `u/quiz-creator`                                                                  |     |     |

## Matching and Ordering

| #   | What it does                                                                                                                         | Today's proof                                            | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | --- | --- |
| F1  | Matching starts with two pairs, a prompt and its match. It takes 2 to 20, each side up to 300 characters. Add Pair adds one          | `u/quiz-creator`, `u/quiz-match`                         |     |     |
| F2  | Extra Matches are wrong ones to choose from, added with Add Extra Match. A question has up to 20 matches in all, extras included     | `u/quiz-creator`, `e/quiz-creator-match`                 |     |     |
| F3  | Two prompts can share a match only with Matches Can Repeat on. Otherwise Save stops and says to turn it on                           | `u/quiz-creator`                                         |     |     |
| F4  | Scoring is Each Pair, a share of the points for each one right ("0.5 Points per Pair"), or All or Nothing (review)                   | `u/quiz-match`, `u/quiz-creator`, `e/quiz-creator-match` |     |     |
| F5  | An extra match can't be the same as a match, and none can be left empty                                                              | `u/quiz-creator`                                         |     |     |
| F6  | Ordering is written in the right order: 2 to 20 items of up to 300 characters. Students get them mixed, never already right (review) | `u/quiz-order`, `u/quiz-creator`                         |     |     |
| F7  | Move Up and Move Down move an item and keep the focus on it. A screen reader hears where it went, "X moved to 2 of 4."               | `u/quiz-creator`, `e/quiz-creator-order`                 |     |     |
| F8  | Scoring is Partial Credit, a share for each neighbouring pair kept in order, or All or Nothing (review)                              | `u/quiz-order`, `u/quiz-creator`                         |     |     |
| F9  | Two items can't read the same: "Two items read the same. Make each one different."                                                   | `u/quiz-creator`                                         |     |     |

## Text, by Points or by Level

| #   | What it does                                                                                                                                                                    | Today's proof                                      | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --- | --- |
| G1  | A Text answer is always marked by the teacher. Long Answer, on at first, gives a tall box; off gives one line (review)                                                          | `u/quiz-level-ui`, `e/quiz-level`                  |     |     |
| G2  | Assessed By is Points or Level. It is there only on Competencies scoring outside a Letter class, or where the question was already by level                                     | `u/quiz-level-ui`                                  |     |     |
| G3  | By Level the question is worth no points and has no points box. Points brings its points back, or 1 on a quiz saved by level (review)                                           | `u/quiz-level-ui`, `e/quiz-level`                  |     |     |
| G4  | The four Descriptors start from the competency's own wording: yours if you wrote it, then the BC bank's, then general words (review)                                            | `u/quiz-level-ui`, `e/quiz-level` (that they fill) |     |     |
| G5  | Changing the competency changes the descriptors until one is typed in. After that, or once the quiz is saved, they stay (review)                                                | None found                                         |     |     |
| G6  | An empty descriptor, or one past 300 characters, stops the save. So does By Level with no competency                                                                            | `u/quiz-level-ui`, `e/quiz-level` (no competency)  |     |     |
| G7  | A quiz moved to scoring where By Level can't count stops the save until Points is chosen: "By Level counts only on Competencies scoring outside a Letter class. Choose Points." | `u/quiz-level-ui` (that it stops, not the words)   |     |     |
| G8  | The student can open Levels under the question and read the four descriptors while writing (review)                                                                             | `u/quiz-level-ui`, `e/quiz-level-student`          |     |     |

## Passages and Pictures

| #   | What it does                                                                                                                                                                    | Today's proof                                                    | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --- | --- |
| H1  | A passage has a title of up to 200 characters, a text of up to 10,000, and its questions under it. A quiz can have 50                                                           | `u/quiz-passage`, `u/quiz-creator`                               |     |     |
| H2  | Its row says "Questions 1 to 3", or "No Questions", and its questions sit under it, numbered with the rest                                                                      | `e/quiz-creator-passage`, `u/quiz-creator` (not "No Questions")  |     |     |
| H3  | Open, it lists Questions Under This Passage. Pressing one opens it, and Add a Question Under This Passage adds one there                                                        | `e/quiz-creator-passage`                                         |     |     |
| H4  | A passage with no title, no text or no question stops the save and says which is missing                                                                                        | `u/quiz-creator`                                                 |     |     |
| H5  | A passage moves whole. A question under one moves only among that passage's questions, never out of it                                                                          | `u/quiz-creator`                                                 |     |     |
| H6  | Remove Passage keeps its questions, under no passage, with Undo: "Passage removed. Its questions stay." (review)                                                                | `u/quiz-creator`                                                 |     |     |
| H7  | Shuffled or not, students get a passage's questions together and in order (review)                                                                                              | `u/quiz-passage`                                                 |     |     |
| H8  | A passage scores nothing (review)                                                                                                                                               | `u/quiz-passage`, `u/quiz-creator`                               |     |     |
| H9  | Any question can have one picture. Add Picture opens a box to paste, drop or choose one in; Cancel puts the focus back                                                          | `e/quiz-creator-picture`                                         |     |     |
| H10 | JPEG, PNG, WebP and HEIC are taken. A HEIC the browser can't open, an empty file, one that is not a picture and one too large even made smaller are each refused in plain words | `u/quiz-picture`, `e/quiz-creator-picture`                       |     |     |
| H11 | A picture is made at most 1,600 px on its long side and at most 2 MB, never larger than it was, and what the photo says about where it was taken goes                           | `u/quiz-picture` (not the last part), `e/quiz-creator-picture`   |     |     |
| H12 | A picture needs a Description for Screen Readers, up to 300 characters. "Description Needed" shows until it has one, and Save stops without it (review)                         | `e/quiz-creator-picture`, `u/quiz-picture`                       |     |     |
| H13 | Replace Picture asks for a new description. Remove Picture takes it off and puts the focus on Add Picture                                                                       | `e/quiz-creator-picture` (Remove; Replace only that it is there) |     |     |
| H14 | View Full Size opens it large. Close or Escape shuts it, and the focus goes back                                                                                                | `e/quiz-creator-picture`                                         |     |     |
| H15 | A picture that can't load says "Picture Not Loaded", with no View Full Size, and is asked for again later                                                                       | `u/quiz-picture`                                                 |     |     |
| H16 | A passage's ⋯ has Move Up, Move Down and Remove Passage, with no Copy. A question under no passage moves past a whole passage. "Passage moved up." has Undo                     | `u/quiz-creator` (the bar)                                       |     |     |

## Evidence by Competency and Quiz Settings

| #   | What it does                                                                                                                                                                                                | Today's proof                              | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| I1  | Evidence by Competency counts, for each competency, its questions worth points or by level, and their points. The No Competency row, if any have none, and the total count every question, 0-point ones too | `u/quiz-creator`                           |     |     |
| I2  | On Competencies scoring, a competency with fewer than three reads "Needs 2 More". One with a by-level question never does (review)                                                                          | `u/quiz-creator` (not by level)            |     |     |
| I3  | Pressing a row shows only its questions, with "Showing" and its name (or "Questions With No Competency"). Show All brings the rest back and the focus to the row                                            | `u/quiz-creator`                           |     |     |
| I4  | Quiz Settings are rows that say their setting, such as "Two, Best Counts". One opens at a time                                                                                                              | `u/quiz-creator`                           |     |     |
| I5  | Tries is One, Two or Unlimited. With more than one, Try Counted is Best or Latest (review)                                                                                                                  | `u/quiz-creator`                           |     |     |
| I6  | Question Order has Shuffle Questions and Shuffle Choices, each on or off (review)                                                                                                                           | `u/quiz-creator`                           |     |     |
| I7  | Shown on Return: Grade is always shown. Total Points, Right and Wrong, and Right Answers are switches. Right Answers brings Right and Wrong on; Right and Wrong off takes Right Answers off (review)        | `u/quiz-creator`                           |     |     |
| I8  | Corrections lets students fix answers once after return. Points Back is None, Half or All, and starts on Half (review)                                                                                      | `u/quiz-corrections`, `e/quiz-corrections` |     |     |
| I9  | Allow Corrections turns Right and Wrong on. Right and Wrong off turns Corrections off (review)                                                                                                              | `u/quiz-corrections`, `e/quiz-corrections` |     |     |
| I10 | Once answers were shown to everyone, the Corrections row ends "Answers Shown". Open, it says "Answers Shown to Everyone" and the day (review)                                                               | `u/quiz-corrections`                       |     |     |
| I11 | After Due Date is Closed, Open Until a last day you choose, or Open. Open Until with no day stops the save: "Choose the last day it stays open." (review)                                                   | `u/quiz-creator`                           |     |     |
| I12 | With no due date it reads "Open, No Due Date" and has nothing to choose                                                                                                                                     | `u/quiz-creator`                           |     |     |
| I13 | "Open Until the Term Ends" shows only on a quiz that already has it (review)                                                                                                                                | `u/quiz-builder` (old drawing)             |     |     |
| I14 | Evidence and Settings sit beside the questions when the card is wider than 1,080 px, else under them in two columns, or one below 600 px                                                                    | None found                                 |     |     |

## Preview

| #   | What it does                                                                                                                                        | Today's proof                                                                        | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --- | --- |
| J1  | Preview as a Student turns the card into the quiz as a student sees it, with no right answers. Back to Questions returns, the focus on the button   | `u/quiz-creator`, `e/quiz-creator`                                                   |     |     |
| J2  | Nothing in it can be answered. Hide Passage, Levels and View Full Size work                                                                         | `u/quiz-creator`, `e/quiz-creator-passage`, `e/quiz-creator-picture`, `e/quiz-level` |     |     |
| J3  | It shows "Pick all that apply" on Multiple Answers, the Word Bank, a unit beside its box unless Unit Required is on, and an Ordering's items mixed  | `u/quiz-creator` (not "Pick all that apply")                                         |     |     |
| J4  | With no question written it says "No questions yet."                                                                                                | None found                                                                           |     |     |
| J5  | Preview as Student, on the student's page, offers Start the Quiz. Answers stay in the preview, nothing is sent or saved, and it says so             | `e/quiz-preview`, `e/quiz-creator-number`, `e/quiz-creator-order`                    |     |     |
| J6  | There a returned quiz shows what that student sees: only what Shown on Return allows, no Only Me comment, and as it was at the last return (review) | `u/preview-student-quiz-returned`                                                    |     |     |
| J7  | A late writer's quiz is dated and opens by their day there, and a classmate's right answers wait (review)                                           | `u/quiz-writes-later`                                                                |     |     |

## Editing After Students Have Answered

| #   | What it does                                                                                                                                                                              | Today's proof                                        | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --- | --- |
| K1  | An answered question says "Type and Choices Locked". Its type, and whether it has one or several answers, can't change (review)                                                           | `e/quiz-creator`, `u/quiz-creator`                   |     |     |
| K2  | Its choices, blanks, pairs, matches and items can be reworded or moved, not added or removed. Save says so if you try. An Ordering has no Add Item, and Remove is off (review)            | `u/quiz-creator`                                     |     |     |
| K3  | Its unit can be reworded but not removed, and Fractions Accepted stays on once saved on, so no answer turns wrong (review)                                                                | `u/quiz-creator`                                     |     |     |
| K4  | Its right answer can change. Done says how many scores it moves: "Question 4 key changed. 3 scores change.", or "No scores change.", with Undo (review)                                   | `e/quiz-creator`, `u/quiz-creator`                   |     |     |
| K5  | Points work the same way: "Question 1 points changed." (review)                                                                                                                           | `e/quiz-creator`, `u/quiz-creator`                   |     |     |
| K6  | The row then reads "Key Changed" or "Points Changed" until it is saved or undone                                                                                                          | `e/quiz-creator`                                     |     |     |
| K7  | If the answers have not been read yet, the bar gives no count of scores                                                                                                                   | None found                                           |     |     |
| K8  | Removing an answered question asks "Remove Question 1?" and says how many students' answers stop counting. Cancel has the focus. Remove Question is red, and Undo brings it back (review) | `e/quiz-creator`, `u/quiz-creator`                   |     |     |
| K9  | A changed key moves only suggestions. A confirmed score stays until it is updated (section U) (review)                                                                                    | `u/quiz-confirm`                                     |     |     |
| K10 | A student writing the quiz when its words change is told, and may keep their answer. Changed points alone tell no one (review)                                                            | `u/quiz-changed`, `e/quiz-changed-card` (the points) |     |     |
| K11 | An answer is tagged "Answered Before the Change" when the question changed while that try was open and the student sent it without answering again or keeping theirs (review)             | `e/quiz-changed-card`                                |     |     |
| K12 | A question added while a student is writing joins their quiz. One added after they sent it shows in their returned quiz with no right answer (review)                                     | `u/quiz-passage`, `u/preview-student-quiz-returned`  |     |     |
| K13 | Once answered, two pairs sharing a match must keep one wording, or Save stops: "pairs 1 and 2 keep the match they share. Word both matches the same." (review)                            | `u/quiz-match`                                       |     |     |

## Saving, Two Computers and Copies

| #   | What it does                                                                                                                                                               | Today's proof                                                    | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --- | --- |
| L1  | The quiz is saved after its assessment, and only if something in it changed                                                                                                | `u/quiz-guards` (the order)                                      |     |     |
| L2  | Offline, the quiz is kept and sent when the connection is back, after its assessment and any new competency                                                                | `u/data-quizzes`, `u/quiz-guards`                                |     |     |
| L3  | A quiz changed on another computer or tab is never overwritten. It says so, keeps yours on screen, and Save stops until you choose Keep Mine or Use the Other One (review) | `u/data-quizzes`, `u/quiz-builder` (old drawing)                 |     |     |
| L4  | Keep Mine asks "Keep Your Questions?" before yours replace the others at the next save (review)                                                                            | `u/quiz-builder` (old drawing)                                   |     |     |
| L5  | A quiz the server refused keeps your questions and says why when you open it again: "Your last change to this quiz was not saved.", then the reason                        | `u/data-quizzes`, `u/quiz-guards`                                |     |     |
| L6  | While its last save has not been answered, a quiz opens with the questions kept here: "These questions are kept on this computer and are not saved yet."                   | `u/quiz-guards`                                                  |     |     |
| L7  | The right answers are kept apart from the questions and never go to a student's device before return (review)                                                              | `u/data-quizzes`, `e/quiz-builder` (kept apart)                  |     |     |
| L8  | A picture goes up after the quiz is saved. Offline it waits, and Sign Out counts it as not sent yet                                                                        | `u/quiz-picture`                                                 |     |     |
| L9  | A link to a picture works for 10 minutes. A picture no quiz uses is deleted from the server overnight, once it is a day old (review)                                       | None found                                                       |     |     |
| L10 | Duplicate, Copy to Another Class and Add From Another Class take the questions, right answers, settings, passages and pictures. No student's answers go (review)           | `u/quiz-copy`, `e/quiz-copy`, `u/quiz-picture`, `u/quiz-passage` |     |     |
| L11 | In another class each question finds its competency by name. With no match it counts toward none, and a message says how many did (review)                                 | `u/quiz-copy`                                                    |     |     |
| L12 | A class that can't take quizzes gets the assessment without it: "The quiz did not come along because" that class "can’t take quizzes right now."                           | `u/quiz-copy`                                                    |     |     |
| L13 | A copy does not take the class's drops, full points or answers counted as right (review)                                                                                   | None found                                                       |     |     |
| L14 | Each class's quiz stands alone. Changing one never changes a copy (review)                                                                                                 | None found                                                       |     |     |
| L15 | A deleted assessment keeps its quiz and answers for a restore. Delete Forever takes them (review)                                                                          | `u/quiz-guards`                                                  |     |     |
| L16 | Quizzes are not in a class backup or a restored file, and both say so (review)                                                                                             | `u/backup-photos`                                                |     |     |
| L17 | A copied picture whose source can't be read is tried again after 10 and 60 seconds, then let go, shown only on the sync dot                                                | `u/quiz-picture`                                                 |     |     |

## The Line on Assignments and the Card's Bar

| #   | What it does                                                                                                                                    | Today's proof                                                         | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --- | --- |
| M1  | A quiz's card on Assignments has a line: "18 Answered · Confirm Levels", or Confirm Scores on points. With none in, "No Answers Yet"            | `e/quiz-results`, `u/quiz-card-line-signed-in` (not "No Answers Yet") |     |     |
| M2  | With nothing to confirm it reads all that apply: "2 Sent Fixes · 1 Changed · 3 to Assess"                                                       | `u/quiz-card-update`, `u/quiz-corrections`, `u/quiz-card-fixes`       |     |     |
| M3  | Pressing it opens the card on the grading. From Changed or Sent Fixes it opens on just those students                                           | `e/quiz-card`, `e/quiz-card-competency`, `e/quiz-corrections`         |     |     |
| M4  | A Draft has no line and no grading in its card                                                                                                  | `u/quiz-card-grade`, `u/quiz-card-line-signed-in`                     |     |     |
| M5  | Signed in, the lines fill in as the answers are read, three cards at a time from the top                                                        | `u/quiz-card-line-signed-in`, `e/quiz-card-line-signed-in`            |     |     |
| M6  | The bar has By Student, By Question and, except on points, By Competency; then Results Screen and Confirm                                       | `u/quiz-card-grade`, `e/quiz-card`                                    |     |     |
| M7  | Under Assignments' To Grade, Submitted and Not In, the card lists only the students that filter means. If that leaves no one it lists the class | `e/quiz-g8-fixes` (the first part)                                    |     |     |
| M8  | To Grade on Assignments, the Dashboard and the Gradebook follow what is done in the card at once, Undo included                                 | `e/quiz-g8-fixes`, `u/quiz-demo-returned`                             |     |     |

## By Student

| #   | What it does                                                                                                                                                                                    | Today's proof                                                       | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --- | --- |
| N1  | Students are down the left, one student's grade and answers on the right. It opens on the first who sent it                                                                                     | `u/quiz-card-grade`, `e/quiz-card`                                  |     |     |
| N2  | Each name has a figure: "8 / 10", To Assess, Complete, Incomplete or "2 Blanks"                                                                                                                 | `u/quiz-card-grade`, `e/quiz-card-fixes` (not the blanks)           |     |     |
| N3  | Or why there is none: Excused, Missing, "Writes Dec 9", Reopened, Answering Now, Not Sent                                                                                                       | `e/quiz-writes-later` (Missing, Writes, Not Sent)                   |     |     |
| N4  | The head has the name, the total (with its percent on points), and "Best of 2 Tries" or "Latest of 2 Tries"                                                                                     | `u/quiz-card-grade` (the total and percent)                         |     |     |
| N5  | Next Student and Previous Student skip those who have not sent it                                                                                                                               | `e/quiz-card`, `u/quiz-card-grade`                                  |     |     |
| N6  | ↑ and ↓ move through the names                                                                                                                                                                  | None found                                                          |     |     |
| N7  | Each competency has the four levels. The suggestion is dashed, a saved level solid, with the points behind it beside it, "3 / 4" (review)                                                       | `u/quiz-card-grade`, `e/quiz-card`, `u/quiz-level-ui`               |     |     |
| N8  | Pressing a level saves it at once. Pressing it again takes it away. On a level with + or −, the press gives the plain level (review)                                                            | `e/quiz-card`, `u/quiz-card-grade` (not + or −)                     |     |     |
| N9  | A competency with too little to go on says "Too Few Questions", and you can still pick its level (review)                                                                                       | `u/quiz-suggestions` (that nothing is suggested), `u/quiz-level-ui` |     |     |
| N10 | While a written answer waits, its competency, or the Score on a points quiz, says "Assess Question 8", the student's first one waiting. Pressing it goes to that answer (review)                | `e/quiz-card`, `u/quiz-card-fixes-c` (not on points)                |     |     |
| N11 | A points quiz has one Score, dashed until confirmed, out of the student's own total, with the percent. It can't be typed in (review)                                                            | `e/quiz-card`, `e/quiz-card-fixes`                                  |     |     |
| N12 | A Complete/Incomplete quiz has Complete and Incomplete, the suggestion dashed. Each saves at once, and pressing it again takes it off (review)                                                  | `e/quiz-card`, `u/quiz-card-grade`                                  |     |     |
| N13 | There, C and I mark the student and go on to the next one not marked, except while typing (review)                                                                                              | `e/quiz-card`, `u/quiz-card-grade`                                  |     |     |
| N14 | A student who has not sent it has Missing, Excused and Writes Later. One who sent a points or Complete/Incomplete quiz has Excused and Late. On Competencies, one who sent it has none (review) | `e/quiz-card`, `u/quiz-card-grade` (not the last part)              |     |     |
| N15 | The try shown is the one that counts. While Best waits on an answer it is the latest try with one waiting (review)                                                                              | `u/quiz-card-fixes-c`                                               |     |     |

## Marking an Answer

| #   | What it does                                                                                                                                                                     | Today's proof                                                         | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --- | --- |
| O1  | Questions are numbered and ordered as you wrote them, whatever order the student saw                                                                                             | `u/quiz-card-grade`, `e/quiz-results`                                 |     |     |
| O2  | Each answer shows its mark, its points out of the question's, what the student answered and, if it was not right, "Right Answer" and the answer                                  | `u/quiz-card-grade` (in part), `e/quiz-corrections`                   |     |     |
| O3  | A written answer has a points box with − and +, half a point a step, or typed. It is dashed until it has points (review)                                                         | `u/quiz-card-grade`, `e/quiz-card`                                    |     |     |
| O4  | Typed points take a comma for a decimal, are held between 0 and the question's points, and go to the nearest half. Blank takes them away. Words put the old points back (review) | `u/quiz-card-grade`, `u/quiz-card-fixes` (not blank)                  |     |     |
| O5  | Enter in a points box saves it and goes to the first one still empty                                                                                                             | `e/quiz-card` (that Enter saves)                                      |     |     |
| O6  | A Short Answer, or a Number with no unit, that is To Assess has the same points box (review)                                                                                     | `u/quiz-short-answer`, `u/quiz-number`                                |     |     |
| O7  | A by-level answer has the four levels, and under the one picked its descriptor. A press saves at once; again takes it off (review)                                               | `e/quiz-level`, `u/quiz-level-ui`                                     |     |     |
| O8  | Add a Comment opens a box, up to 1,000 characters. It saves half a second after typing stops, and when it is left                                                                | `u/quiz-card-fixes`, `e/quiz-card-fixes`                              |     |     |
| O9  | A comment is For the Student unless switched to Only Me. An Only Me comment never reaches a student (review)                                                                     | `e/quiz-card`, `u/quiz-card-grade`, `u/preview-student-quiz-returned` |     |     |
| O10 | Remove Comment deletes it at once, with no question and no Undo (review)                                                                                                         | `u/quiz-card-grade` (that it goes)                                    |     |     |
| O11 | Change Points gives one student other points on an answer the key marked. Back to the Key takes it off (review)                                                                  | `e/quiz-card-question`, `u/quiz-card-fixes`                           |     |     |
| O12 | Doesn't Count takes one question out of one student's total. "Count It for" that student puts it back (review)                                                                   | `e/quiz-card-question`                                                |     |     |
| O13 | Neither is offered on a question dropped for everyone, or one the student has no saved answer to. Change Points is not offered on an answer marked by hand or by level (review)  | `u/quiz-card-fixes` (dropped, Doesn't Count only)                     |     |     |
| O14 | On a Complete/Incomplete quiz nothing is marked right or wrong. An empty answer says "Left Blank"                                                                                | `u/quiz-card-grade` (nothing to assess)                               |     |     |
| O15 | With a mouse, an answer's links show on the one pointed at or tabbed to. On a touch screen they always show                                                                      | `e/quiz-card-look` (pointed at)                                       |     |     |

## Writes Later and Reopen

| #   | What it does                                                                                                                                                                                | Today's proof                                                    | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --- | --- |
| P1  | Writes Later gives a student who has not sent it a day, tomorrow at first, with a date to change it. Pressing it again takes the day off (review)                                           | `e/quiz-writes-later`, `u/quiz-writes-later`                     |     |     |
| P2  | Writes Later takes Missing or Excused off, and either of those takes the day off (review)                                                                                                   | `e/quiz-writes-later`, `u/quiz-writes-later`                     |     |     |
| P3  | A day before today, or an emptied date, puts the old day back                                                                                                                               | `u/quiz-writes-later` (before today)                             |     |     |
| P4  | The quiz is closed to that student until their day. From then the After Due Date rule runs with the day as their due date (review)                                                          | `u/quiz-writes-later`                                            |     |     |
| P5  | While they can still write it, classmates given it back see their grade and own answers, with no right or wrong (review)                                                                    | `u/quiz-writes-later`, `e/quiz-writes-later-student`             |     |     |
| P6  | The bar says who the answers wait for: "Answers Wait for Kim and Lee"                                                                                                                       | `e/quiz-writes-later` (one name)                                 |     |     |
| P7  | Pressing it offers, for each: mark them Missing, excuse them, or take the day off, and the answers go at once. If they sent a try, Show Their Answers opens it instead, to confirm (review) | `e/quiz-writes-later`, `u/quiz-writes-later`                     |     |     |
| P8  | Escape or a click elsewhere shuts that menu. Escape puts the focus back on the button                                                                                                       | `e/quiz-writes-later` (Escape)                                   |     |     |
| P9  | The question before a Return says who the answers wait for (review)                                                                                                                         | `u/quiz-writes-later`                                            |     |     |
| P10 | Reopen gives a student who sent it one more try, even after it closes. It asks first, and warns if they have already seen which were right (review)                                         | `e/quiz-results` (the question, for a student who never sent it) |     |     |
| P11 | After that the student reads "Reopened". The new try is the one that counts on a one-try quiz (review)                                                                                      | `u/quiz-suggestions` (which counts), `e/quiz-results`            |     |     |

## Confirm

| #   | What it does                                                                                                                                                                              | Today's proof                                  | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --- | --- |
| Q1  | Nothing counts in a grade until Confirm, or a level picked by hand (review)                                                                                                               | `u/quiz-confirm`                               |     |     |
| Q2  | The one filled button is "Confirm 12 Students". It is gone when there is nothing to confirm                                                                                               | `u/quiz-card-grade`, `e/quiz-card-competency`  |     |     |
| Q3  | It asks first: how many levels, how many replace what you confirmed before, for how many students, on which quiz, and that they count toward each grade (review)                          | `u/quiz-confirm`, `e/quiz-card-competency`     |     |     |
| Q4  | It says "They stay drafts until you return them.", or "Students see them at once." where the class doesn't hold grades (review)                                                           | `u/quiz-confirm`                               |     |     |
| Q5  | It says how many levels of yours stay, how many students are Missing or Excused, and how many wait for an answer to be assessed. Those are left out (review)                              | `u/quiz-confirm`, `u/quiz-card-fixes`          |     |     |
| Q6  | It fills only cells with no score, and ones that still hold exactly what an earlier Confirm put there once the suggestion has moved. A level or score of yours is never replaced (review) | `u/quiz-confirm`, `e/two-devices-quiz-confirm` |     |     |
| Q7  | Undo, in the bar, puts every score back exactly. One scored again since stays (review)                                                                                                    | `u/quiz-confirm`, `e/quiz-card-competency`     |     |     |
| Q8  | The Undo goes once one of those drafts is returned (review)                                                                                                                               | `u/quiz-card-fixes`, `e/quiz-card-fixes`       |     |     |
| Q9  | What Confirm wrote is known on your other computers, so a second Confirm there is as careful (review)                                                                                     | `e/two-devices-quiz-confirm`                   |     |     |
| Q10 | A confirmed points score keeps the student's own total, such as 8 out of 9 (review)                                                                                                       | `u/quiz-overrides-demo`, `u/quiz-card-fixes`   |     |     |
| Q11 | The question box never opens with its button under the pointer that opened it                                                                                                             | `e/quiz-results`                               |     |     |

## By Question

| #   | What it does                                                                                                                                                              | Today's proof                                                                                                   | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --- | --- |
| R1  | Questions are down the left, each with "2 to Assess", "7 / 10" right, Dropped or Full Points                                                                              | None found                                                                                                      |     |     |
| R2  | ↑ and ↓ move through them. Previous Question and Next Question step                                                                                                       | `e/quiz-card-question`                                                                                          |     |     |
| R3  | Over the answers: "7 of 10 right", the picture, and the passage's title with Show Passage                                                                                 | `e/quiz-creator-passage`, `e/quiz-creator-picture` (not "7 of 10 right")                                        |     |     |
| R4  | The same answer from several students is one row, with a bar and how many gave it. Excused students and those who have not sent it are left out                           | `u/quiz-card-question`, `e/quiz-card-question`                                                                  |     |     |
| R5  | What is the same: a Number's value and unit, a Choice's set of choices, a Short Answer or blanks as Spelling reads them, a Matching's pairs, an Ordering's order (review) | `u/quiz-card-question`, `u/quiz-number`, `u/quiz-short-answer`, `u/quiz-blanks`, `u/quiz-match`, `u/quiz-order` |     |     |
| R6  | Two Text answers are the same whatever their capitals and extra spaces, never whatever their accents: "été" and "ete" are two rows (review)                               | `u/quiz-card-question`                                                                                          |     |     |
| R7  | The right answers are one row, first. The rest go by points, then by how many gave them                                                                                   | `u/quiz-card-question`, `u/quiz-card-fixes-c`                                                                   |     |     |
| R8  | Two or more wrong answers given once fold into "4 Other Answers". Opened, each has its student and points box                                                             | `e/quiz-card-question` (in part)                                                                                |     |     |
| R9  | Text and Short Answer answers given once stand apart, under "3 Answers Given Once", each with its student, points box and comment                                         | `u/quiz-card-question`, `u/quiz-short-answer`                                                                   |     |     |
| R10 | On a by-level question every student has their own row with the four levels                                                                                               | `e/quiz-level`                                                                                                  |     |     |
| R11 | Points on a row go to everyone who gave that answer (review)                                                                                                              | `e/quiz-card-question`, `u/quiz-card-question`                                                                  |     |     |
| R12 | A student with Change Points, or Doesn't Count, of their own keeps it, whatever the row is given (review)                                                                 | `u/quiz-card-question`                                                                                          |     |     |
| R13 | A bar says what a row's points did, with Undo: "1.5 of 2 for all 4 who wrote" that answer. The next thing you do in the card takes it away (review)                       | `u/quiz-card-fixes`, `u/quiz-card-update`, `e/quiz-card-competency`                                             |     |     |
| R14 | Back to the Key on a row takes off the row's points, points given by hand, and each student's own Change Points in it. Doesn't Count stays. It is never on Text (review)  | `e/quiz-card-question`, `u/quiz-card-question`, `u/quiz-card-fixes-c` (not a student's own Change Points)       |     |     |
| R15 | A row says when it isn't the key's: "Changed for This Answer", "Changed for Some", or "Counted As Right"                                                                  | `u/quiz-card-question` (in part)                                                                                |     |     |
| R16 | Pointing at a row lights its students in the class list beside the page                                                                                                   | `e/quiz-card-question`                                                                                          |     |     |
| R17 | Pointing at the count shows up to 12 names, then Show All. It stays on the screen near an edge                                                                            | `e/quiz-card-question` (that names show)                                                                        |     |     |
| R18 | Pressing the count opens the row: its comment, Record an Observation, and every name. A name opens that student                                                           | `e/quiz-card-competency`, `u/quiz-card-question` (in part)                                                      |     |     |
| R19 | A row's comment goes to each student who has none, or whose is still the row's. A comment of their own stays (review)                                                     | `u/quiz-card-question`                                                                                          |     |     |
| R20 | Rows glide to their new place; with Reduce Motion on they don't                                                                                                           | None found                                                                                                      |     |     |

## Full Points, Drop, Count As Right and Observing

| #   | What it does                                                                                                                                                                                                                                        | Today's proof                                                                         | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --- | --- |
| S1  | Give Everyone Full Points asks first: "Give everyone 2 of 2 on Question 3, whatever they answered? You can put it back." (review)                                                                                                                   | `e/quiz-card-question`, `u/quiz-card-question` (that it asks, not the words)          |     |     |
| S2  | Then the question says "Full Points for Everyone" and has Put It Back. Rows still show what the key would have said (review)                                                                                                                        | `e/quiz-card-question`, `u/quiz-card-question`                                        |     |     |
| S3  | Full points leave the quiz's total alone. They aren't offered on a by-level question (review)                                                                                                                                                       | `u/quiz-card-question`, `e/quiz-level`                                                |     |     |
| S4  | Drop This Question asks first. It says it counts for no one, what the quiz is now out of, and that every student keeps their answer (review)                                                                                                        | `e/quiz-card-question`, `u/quiz-card-question` (not what it is out of)                |     |     |
| S5  | It also warns when a competency would be left with two questions, too few for a level, so you pick it yourself (review)                                                                                                                             | None found                                                                            |     |     |
| S6  | A drop lowers the total for everyone at once, in the Gradebook too: a 13-point quiz is out of 12. Put It Back makes it 13 (review)                                                                                                                  | `u/quiz-bundle-piece`, `u/quiz-card-question`, `e/quiz-card-fixes`                    |     |     |
| S7  | Count As Right adds an answer to the key. It asks first, with how many students get the points, and it holds for anyone who answers it later (review)                                                                                               | `u/quiz-card-question` (that it joins the key, not the question)                      |     |     |
| S8  | It is there on every answer that isn't right, except Text and blank ones. A question can have 50 (review)                                                                                                                                           | `u/quiz-overrides-data` (the limit, and not on Text)                                  |     |     |
| S9  | Stop Counting, in the right answers' opened row, takes it out of the key again (review)                                                                                                                                                             | `u/quiz-card-question`                                                                |     |     |
| S10 | None of these moves a confirmed score by itself (section U) (review)                                                                                                                                                                                | `u/quiz-confirm`, `u/quiz-card-update`                                                |     |     |
| S11 | A returned quiz tells the student a question was dropped or doesn't count, and shows the other answers counted as right (review)                                                                                                                    | `u/quiz-returned`                                                                     |     |     |
| S12 | When two of these meet, the first wins: doesn't count or dropped; the student's changed points; full points for everyone; points by hand; the row's points; the key, with answers counted as right. A by-level answer takes only its level (review) | `u/quiz-overrides-golden` (each pair but a points-by-hand answer against full points) |     |     |
| S13 | Record an Observation for These 4 opens a box with the words filled in: "Question 3 of", the quiz, and the answer they gave                                                                                                                         | `e/quiz-card-competency`                                                              |     |     |
| S14 | Record for 4 Students puts one private note on each student, tied to the quiz and the question's competency. With no words the button is off                                                                                                        | `u/quiz-card-update`, `e/quiz-card-competency` (not that it is off)                   |     |     |
| S15 | Tab stays in the box. Cancel, Escape or a click outside shuts it, and the focus goes back to the link                                                                                                                                               | `e/quiz-card-competency` (in part)                                                    |     |     |

## By Competency

| #   | What it does                                                                                                                                      | Today's proof                                             | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --- | --- |
| T1  | A table: a student a row, a competency a column, and the total. A level is solid once saved and dashed while suggested, with its points beside it | `u/quiz-card-update`, `e/quiz-card-competency`            |     |     |
| T2  | A name, a level or "Assess Question 4" opens that student By Student                                                                              | `u/quiz-card-update`, `e/quiz-card-competency` (the name) |     |     |
| T3  | A cell says "Assess Question 4" or "Too Few Questions". A row says Excused, Missing, "Writes Dec 9" or Not Sent                                   | `u/quiz-card-fixes-c` (the first)                         |     |     |
| T4  | A points or Complete/Incomplete quiz has no By Competency                                                                                         | `e/quiz-card`, `u/quiz-card-grade`                        |     |     |

## When a Confirmed Grade Changes

| #   | What it does                                                                                                                                           | Today's proof                                            | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | --- | --- |
| U1  | After a new key, a drop, new points or a better try, a confirmed score stays and the student reads as Changed. They count in To Grade again (review)   | `u/quiz-confirm`, `u/quiz-to-grade`, `u/quiz-card-fixes` |     |     |
| U2  | Beside the level it says "Now Proficient", with Use It, which writes that one level and gives Undo (review)                                            | `u/quiz-card-update`, `e/quiz-card-competency`           |     |     |
| U3  | With two or more moved, the student has Update 2 Levels. On points it is "Update to 8 / 10", or Update to Complete (review)                            | `u/quiz-card-update` (levels)                            |     |     |
| U4  | The bar has Update and Return 3 where the class holds grades, else Update 3 Levels, or Update 3 Students when only marks changed (review)              | `u/quiz-card-update`, `e/quiz-card-competency`           |     |     |
| U5  | It asks first and lists up to four moves, "Kim, Data Patterns: Developing to Proficient.", then how many more (review)                                 | `u/quiz-card-update`, `e/quiz-card-competency`           |     |     |
| U6  | Update and Return also returns every other draft waiting on this quiz among those who sent it, and its count says so (review)                          | `u/quiz-card-update`                                     |     |     |
| U7  | When no level moved, it says only the marks change, and when students will see them (review)                                                           | `u/quiz-card-fixes`                                      |     |     |
| U8  | Afterwards the bar says "Levels updated for 3 students, and 3 students returned." There is no Undo for that; there is when only marks changed (review) | `u/quiz-card-fixes`, `u/quiz-card-update` (in part)      |     |     |
| U9  | A level or score you set yourself is never moved by an update (review)                                                                                 | `u/quiz-confirm`, `u/quiz-card-update`                   |     |     |
| U10 | Where the class holds grades, the student sees the last return, its marks and comments included, until the next one (review)                           | `u/quiz-copy-data`, `u/preview-student-quiz-returned`    |     |     |
| U11 | Where it doesn't, a changed comment or marking reaches the student at once (review)                                                                    | `u/preview-student-quiz-returned`, `u/quiz-copy-data`    |     |     |
| U12 | A new try marked the same still reads Changed until its own Confirm (review)                                                                           | `u/quiz-card-update`, `u/quiz-to-grade-review`           |     |     |
| U13 | "Changed Since Returned" is beside the name of a returned student whose grade has changed                                                              | `e/quiz-corrections`, `u/quiz-corrections`               |     |     |
| U14 | The list of changed students says how many and has Show All                                                                                            | `u/quiz-card-update`, `e/quiz-card-competency`           |     |     |
| U15 | Taking back a return takes the quiz's marks back too (review)                                                                                          | None found                                               |     |     |

## Corrections

| #   | What it does                                                                                                                                                                         | Today's proof                                     | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | --- | --- |
| V1  | A returned student may fix answers marked Not Right, once for each try returned, on Choice, True or False, Number and Short Answer questions worth points (review)                   | `u/quiz-corrections` (not a second try)           |     |     |
| V2  | An answer given points by hand or its own Change Points, a partly right one, or a question dropped or given full points can't be fixed. One whose row was given 0 still can (review) | `u/quiz-corrections`, `u/quiz-corrections-golden` |     |     |
| V3  | Until a student sends their fixes they see no right answers, whatever Shown on Return says, unless they had nothing to fix or you pressed Show Answers to Everyone (review)          | `u/quiz-corrections`                              |     |     |
| V4  | A right fix earns half or all of the points missed, or none, as Points Back says (review)                                                                                            | `u/quiz-corrections`                              |     |     |
| V5  | The answer then has "Half Back", "All Back", "Fixed" or "Fix Not Right", with Fixed To and What Went Wrong under it                                                                  | `e/quiz-corrections` (Half Back, Fix Not Right)   |     |     |
| V6  | The card's line says how many sent fixes, and opens on them: "3 Students Sent Fixes"                                                                                                 | `e/quiz-corrections`, `u/quiz-corrections`        |     |     |
| V7  | A fix changes a grade only through Update, like any other change (review)                                                                                                            | `e/quiz-corrections`, `u/quiz-corrections`        |     |     |
| V8  | Show Answers to Everyone ends fixing for good. It asks first; fixes already sent still count (review)                                                                                | `e/quiz-corrections`, `u/quiz-corrections`        |     |     |
| V9  | Turning Corrections off and on again does not let students fix again after that (review)                                                                                             | None found                                        |     |     |

## What Counts

Every line is the grade math's (`shared/calc.ts`), and the new page only shows its answer.

| #   | What it does                                                                                                                                                                          | Today's proof                                                             | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --- | --- |
| W1  | A competency needs three questions worth points before a level is suggested (review)                                                                                                  | `u/quiz-suggestions`                                                      |     |     |
| W2  | The level comes from the class's own Points to Proficiency table, Extending included, and is always a plain one, with no + or − (review)                                              | `u/quiz-suggestions` (not + or −)                                         |     |     |
| W3  | A question worth 0 points is no evidence. One with no competency counts only in the total (review)                                                                                    | `u/quiz-suggestions`                                                      |     |     |
| W4  | A Choice with several right answers takes all of them and no others. No part marks (review)                                                                                           | `u/quiz-suggestions`                                                      |     |     |
| W5  | A blank answer earns 0 and doesn't wait for you (review)                                                                                                                              | `u/quiz-suggestions`                                                      |     |     |
| W6  | On Points, a score is suggested however few the questions, and every competency reads the level the total reaches (review)                                                            | `u/quiz-suggestions`                                                      |     |     |
| W7  | Complete is suggested when nothing that counts is blank. With Best, any one sent try with nothing blank is enough; with Latest, the last one decides. It never waits for you (review) | `u/quiz-overrides-demo`, `u/quiz-overrides-golden` (one try)              |     |     |
| W8  | Best is the try with the higher percent, the later one on a tie. It waits while any try has an answer to assess. Latest is the last one sent (review)                                 | `u/quiz-suggestions`, `u/quiz-to-grade-review`                            |     |     |
| W9  | One by-level answer is enough to suggest its competency's level. Several are averaged, a half going up (review)                                                                       | `u/quiz-level`                                                            |     |     |
| W10 | With three or more points questions beside it, the level they reach is one more piece in that average. With fewer they are left out (review)                                          | `u/quiz-level`                                                            |     |     |
| W11 | A blank by-level answer is no evidence, and one not yet given a level holds its competency (review)                                                                                   | `u/quiz-level`                                                            |     |     |
| W12 | A question taken out for one student lowers only that student's total (review)                                                                                                        | `u/quiz-overrides-golden`, `u/quiz-overrides-demo`, `u/quiz-bundle-piece` |     |     |
| W13 | Points given above what a question is worth now count only what it is worth (review)                                                                                                  | `u/quiz-suggestions`                                                      |     |     |
| W14 | A student is in To Grade while a sent quiz has an answer to assess on any try, isn't confirmed, or has changed since. Missing, Excused and Drafts are not (review)                    | `u/quiz-to-grade`, `u/quiz-to-grade-review`                               |     |     |

## The Results Screen

An older full screen for the same answers, opened by Results Screen in the card's bar. Colin's call on Dec 5: it stays until he says (question 1).

| #   | What it does                                                                                                                                                            | Today's proof                             | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --- | --- |
| X1  | It is titled with the quiz and says "18 of 27 sent · 1 short answer to assess", with the class. It opens on By Competency                                               | `e/quiz-results`                          |     |     |
| X2  | Escape or Close shuts it, and the focus goes back to the button. Escape in a question box shuts only the box                                                            | `e/quiz-card`, `e/quiz-results` (in part) |     |     |
| X3  | While answers load it says "Reading the answers…". If they can't be read, it says to check the connection and open it again                                             | None found                                |     |     |
| X4  | Pick a suggested level, then Step Down or Step Up moves it through all ten, Emerging to Extending with + and −, before Confirm. The card can't do this (review)         | `e/quiz-results`, `u/quiz-confirm`        |     |     |
| X5  | A stepped level has a dot. Use the Suggestion puts it back. Closing the screen loses steps not confirmed (review)                                                       | `e/quiz-results` (the dot)                |     |     |
| X6  | With two or more tries, each has its own row with its own suggestions, and the one that counts is tagged Counts. The card shows only one try                            | `e/quiz-results`                          |     |     |
| X7  | By Student has a button for each try, "Try 1 · 7 / 10", to read any of them                                                                                             | `e/quiz-results`                          |     |     |
| X8  | By Question lists every question on one page, with each Text answer of every try to assess down one column                                                              | `e/quiz-results`                          |     |     |
| X9  | Points up to 4 are buttons, each half; above 4 a box: "Points are 0 to 6 on this question." (review)                                                                    | `e/quiz-results` (the buttons)            |     |     |
| X10 | An answer given points when its question was worth more says so until you assess it again (review)                                                                      | None found                                |     |     |
| X11 | It names the wrong choice picked most: "4 picked", and the choice                                                                                                       | None found                                |     |     |
| X12 | Reopen is there for a student who never sent it. The card has it only for one who has (review)                                                                          | `e/quiz-results`                          |     |     |
| X13 | A confirmed score whose suggestion moved says "Now" and the level, and the student is tagged "Changed Since Confirmed"                                                  | `u/quiz-confirm`                          |     |     |
| X14 | Confirm asks the same question as the card's and has its own Undo. With nothing ready it is off and reads "Nothing to Confirm Yet" (review)                             | `e/quiz-results`                          |     |     |
| X15 | A Draft says "This piece is a Draft: students cannot answer it until you assign it." It can't be opened from a Draft's card                                             | None found                                |     |     |
| X16 | A competency waiting on an answer reads "Short Answer to Assess", or "Waiting for a Short Answer" when Best can't be told yet. Pressing it opens that student's answers | `e/quiz-results` (that it opens)          |     |     |

## Results by Question, What Its List Lacks

`class-results-parity.md` H1 to H4 hold the rest.

| #   | What it does                                                                                                                                                         | Today's proof                                                           | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --- | --- |
| Y1  | It counts each student's counted try. An answer that doesn't count is left out                                                                                       | `u/class-results-quiz`                                                  |     |     |
| Y2  | A dropped question shows only "Dropped". One with full points still counts what students really answered                                                             | `u/class-results-quiz`                                                  |     |     |
| Y3  | Most Picked Wrong names a word in a blank, a pair ("Chloroplast → Stores water") or two steps in the wrong order, never a Text answer. An answer To Assess isn't one | `u/class-results-quiz`, `u/quiz-blanks`, `u/quiz-match`, `u/quiz-order` |     |     |
| Y4  | A question with nothing assessed has "–" for the share right                                                                                                         | `u/class-results-quiz`                                                  |     |     |
| Y5  | A by-level question counts each level by name, and No Answer, with no share right                                                                                    | `e/class-results-quiz`, `u/quiz-level-ui`                               |     |     |
| Y6  | A legend names every mark and colour used                                                                                                                            | `u/quiz-level-ui`, `e/class-results-quiz`                               |     |     |
| Y7  | A passage's title sits above the first of its questions                                                                                                              | `u/quiz-passage` (the title)                                            |     |     |
| Y8  | A screen reader hears the row as one sentence, ending "Open this question"                                                                                           | `e/class-results-quiz` (in part)                                        |     |     |
| Y9  | Nothing shows until the answers are read. Then the panel draws again with them                                                                                       | None found                                                              |     |     |

## Keys, Screen Reader, Screens and Phone

| #   | What it does                                                                                                                                                                    | Today's proof                                                                   | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --- | --- |
| Z1  | A whole quiz can be made with the keyboard alone                                                                                                                                | `e/quiz-creator`                                                                |     |     |
| Z2  | In a menu ↑ and ↓ go round. Escape shuts it and puts the focus back on its button. A click elsewhere shuts it                                                                   | `u/quiz-creator` (Escape)                                                       |     |     |
| Z3  | After every change the focus is on the thing changed, or on what took its place                                                                                                 | `e/quiz-creator`, `u/quiz-creator`, `e/quiz-card`                               |     |     |
| Z4  | Every link on an answer is named with its question, "Change Points for Question 3", as each answer has the same ones. − and + are "Half a Point Less" and "Half a Point More"   | `u/quiz-card-fixes-c`                                                           |     |     |
| Z5  | Marks are named, not colour alone: Right, Partly Right, Not Right, Not Assessed Yet, Doesn't count                                                                              | `u/quiz-returned` (the student's), `u/quiz-card-question` (Right and Not Right) |     |     |
| Z6  | Each Undo bar is read out as it appears                                                                                                                                         | `u/quiz-card-fixes` (one bar)                                                   |     |     |
| Z7  | No box has grey words inside it in the Quiz Creator. Its name is above or beside it                                                                                             | `u/quiz-no-placeholder`, `u/quiz-creator`                                       |     |     |
| Z8  | No words in the card are grey: names, answers and figures are all full ink. Only the side of a switch not picked is                                                             | `e/quiz-card-look`                                                              |     |     |
| Z9  | Every button with words has an icon                                                                                                                                             | `u/quiz-creator`, `u/quiz-card-grade`                                           |     |     |
| Z10 | Most buttons, rows and menu items are at least 44 px to press. The − and + and the points box are 40, the day field and "Answers Wait For" 32, and the links under an answer 24 | `e/quiz-creator`, `e/quiz-creator-picture`, `e/class-results-quiz` (in part)    |     |     |
| Z11 | The form and the card fit at 1,280 and 769 px wide, in a wide font too                                                                                                          | `e/quiz-creator`, `e/quiz-writes-later`, `e/quiz-level`                         |     |     |
| Z12 | The student's name, or the question's words, stay at the top while the answers scroll                                                                                           | None found                                                                      |     |     |
| Z13 | Level colours follow light and dark                                                                                                                                             | None found                                                                      |     |     |
| Z14 | On the teacher's phone a quiz is in To Grade with its count. Its sheet says "A quiz is graded in its card on Assignments, on a computer.", and offers Grade Everyone            | `u/mobile-grade-quiz`, `e/quiz-g8-fixes`                                        |     |     |

## What It Remembers

| Setting                                                                                              | Kept for                                         |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| The quiz's own settings                                                                              | The quiz, on every computer                      |
| `gb-quiz-written-<class>`: what Confirm wrote                                                        | The quiz, on every computer (also on the server) |
| `gb-quiz-unsent-<class>`: a quiz the server has not answered for, or refused                         | This device, until it is saved or let go         |
| `gb-quiz-pictures-<class>`: each picture's description, type and size, and which still have to go up | This device, while its quiz is there             |
| `fv-quiz-seen-<class>`: which assessments are quizzes                                                | This device, for each class, until Sign Out      |
| `gb-quizzes-`, `gb-quiz-keys-`, `gb-quiz-tries-` and `gb-quiz-extras-<class>`                        | Demo Mode only, this device                      |
| The view, student and question open in a card; the rows and comments opened                          | Until the page reloads                           |
| The question, setting or competency open in the form                                                 | Until the form closes                            |
| Levels stepped on the Results Screen and not confirmed                                               | Until it closes                                  |

A quiz's questions and answers are not kept on the device of a signed-in teacher. Offline, a card whose quiz was not read this visit has no line.

## What It Saves

Every save shows at once. Offline it waits in line after the assessment's own saves and goes when the connection is back; one that is refused shows only on the sync dot. Each can be sent twice and count once.

| Edit                                                             | Function                                                                                                 |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| The quiz: questions, right answers, passages and settings, whole | `save_quiz`, with the time it was last read, so an older copy is refused                                 |
| Taking the quiz off                                              | `save_quiz` with nothing                                                                                 |
| A picture                                                        | `start_quiz_picture_upload`, the file, `finish_quiz_picture_upload`                                      |
| A picture's description                                          | `set_quiz_picture_description`                                                                           |
| Points for a Text, Short Answer or unit answer                   | `mark_quiz_answer`                                                                                       |
| A level for a by-level answer                                    | `level_quiz_answer`                                                                                      |
| Change Points, Doesn't Count, a row's points, Back to the Key    | `review_quiz_answer`                                                                                     |
| A comment on an answer                                           | `note_quiz_answer`                                                                                       |
| Full points or drop, for everyone                                | `set_quiz_question_for_everyone`                                                                         |
| Count As Right, Stop Counting                                    | `set_quiz_accepted`                                                                                      |
| Reopen                                                           | `reopen_quiz`                                                                                            |
| Writes Later                                                     | `set_quiz_write_later`; refused, the old day comes back                                                  |
| Show Answers to Everyone                                         | `close_quiz_fixes`; refused, the button comes back                                                       |
| Confirm, Update and their Undo                                   | The ordinary score saves, then `confirm_quiz` (the marking) and `note_quiz_written` (what Confirm wrote) |
| A level, mark or status picked in the card                       | The Grader's own saves                                                                                   |
| An observation                                                   | The ordinary observation save, one for each student                                                      |
| Read only                                                        | `list_quiz`, `list_quiz_tries`, `list_quiz_written`, `list_quiz_pictures`                                |

Against the live server these are held by `quiz-collab`, `quiz-marking` and `quiz-types` in `e2e-real/persistence/`.

## Help Articles

Read these again before the new page replaces today's.

- **About quizzes:** `make-a-quiz.md`, `grade-a-quiz.md`, `quiz-results-by-question.md`, `let-a-student-write-a-quiz-later.md`, `let-students-fix-quiz-answers.md`
- **A mention only:** `whats-new.md`

No article explains by-level answers in a quiz, Record an Observation from a row, or keeping a quiz changed on two computers.

## Not Carried Over

- The Quiz card's older look and the first four kinds of question on their own. Both are behind switches a teacher can't reach.
- Opening the Results Screen straight from the card's line. That too is only with a switch off.
- The switches themselves: `quizCard`, `quizCreator2`, `quizTypes` and `quizBlocks`.

**Bugs today, not to copy:**

- On any question no student has answered, saved or not, change Short Answer to Fill in the Blanks and back, or the other way round and back. The quiz is then refused. The assessment saves without it. In Demo Mode nothing says so; signed in, the reason shows only when the quiz is opened again.
- The Results Screen marks an answer that Doesn't Count, and every answer to a dropped question, with ✗ Not Right. They also count against "7 of 10 right" there, as do by-level answers and Excused students.
- On the Results Screen the list of students shows the last try's points. When the best try was the first, the list and the panel beside it disagree.
- The Results Screen says "A competency needs 3 questions for a suggestion", though one by-level answer is enough.
- A row's Undo bar says "for all 4 who wrote" even when one of the four kept points of their own, and says "wrote" of a choice they picked.
- "1 Sent Fixes" for one student.
- In an open passage's list of questions, a by-level one reads "0 Points", not "By Level".
- When a question's points are lowered after an answer was marked, By Student's points box still shows the old points, "5" beside "/ 2". Only 2 count.
- Dropping the last question that counts asks as usual, with "the quiz becomes out of 0."
- Preview as a Student can put accented Word Bank words in another order than the student gets.

## The Size of It

Counted with `wc -l` on 2026-12-23.

| Part                                                                      | TypeScript   | Lines      |
| ------------------------------------------------------------------------- | ------------ | ---------- |
| Making a quiz: `quiz-builder.ts`, `quiz-creator*.ts`, `quiz-glide.ts`     | 16 files     | 5,217      |
| Grading in the card: `quiz-card*.ts`                                      | 19 files     | 4,538      |
| The Results Screen                                                        | 1 file       | 1,063      |
| Results by Question                                                       | 1 file       | 398        |
| The data and shared rules: `data-quiz*.ts`, `quiz-*.ts`, `grader-quiz.ts` | 22 files     | 4,550      |
| **All of it**                                                             | **59 files** | **15,766** |

- **Styles:** seven files, 4,019 lines.
- **Old drawing, not to rebuild:** `quiz-card-draw.ts`, 682 lines, less two small helpers the new cards use.
- **Not counted:** Confirm itself (in `shared/grader.ts`), the math (`shared/calc.ts`), `teacher/preview-student.ts` (1,105) and `teacher-mobile/grade-quiz.ts` (110).
- **Tests:** 49 files in `tests/` (19,945 lines) and 43 in `e2e/` (8,284), by name, the student page's included.
- **Lines in this list:** 331, of which 27 have no test at all.

## The Order to Build

Grading comes first: it is smaller, teachers use it more often than they make quizzes, and the old form can go on making them. No slice touches the grade math. `shared/data-quizzes.ts` (1,164 lines) is over the new code's limit and splits before slice 4 (`docs/plans/data-split-map.md`).

### 1. By Student and Confirm

- **Lines:** M, N, O, Q and W.
- **In the door already:** the students; setting a level, points, a mark and a status; which students wait on a quiz; asking for quiz answers; Return, which leaves out who is still to assess.
- **Missing from the door:** one quiz with its questions, tries and suggestions; what Confirm would do, Confirm and its Undo; points, a level, a comment and Change Points on an answer.
- **`ui/`:** has the segments, the status marks and the message with Undo. New: the dashed level, the points box with halves, the comment with its switch.
- **Parts of `data.ts`:** 12 (Draft and Returned) and 15 (changes from the server).

### 2. By Question

- **Lines:** R and S. The class list beside the page has to light up rows (R16).
- **In the door already:** adding an observation.
- **Missing from the door:** answers folded into rows; points and a comment for a row; full points, drop, Count As Right.
- **`ui/`:** has the hover card and the box. New: the answer row.
- **Parts of `data.ts`:** none of its own. **Colin's review:** drop and full points.

### 3. By Competency, Changed Grades and the Results Screen

- **Lines:** T, U and X, as question 1 decides.
- **In the door already:** returning grades and taking them back.
- **Missing from the door:** which confirmed grades have moved, and from what to what; Update, and Update and Return; steps with + and −; each try's own suggestions; Reopen.
- **`ui/`:** has the level badge. New: the table of levels.
- **Parts of `data.ts`:** 12. **Colin's review:** changing the key after a return.

### 4. Making a Quiz

- **Lines:** A, B, C, D, G1, I1 to I7, I11 to I14, J1 to J4, K and L. It needs the new assessment form.
- **In the door already:** the assessments and competencies.
- **Missing from the door:** reading and saving a quiz, with the refusal of an older copy; what stops a save, in words; how many scores a new key moves.
- **`ui/`:** has the menus, the fields, the segments and the message with Undo. New: the question list, the points stepper, a switch.
- **Parts of `data.ts`:** 13 (saves under way), 15 and 23 (loading a class).

### 5. The Other Kinds, Passages and Pictures

- **Lines:** E, F, G2 to G8 and H.
- **Missing from the door:** each kind's rules and problems; the descriptors for a competency; pictures, made smaller and sent.
- **`ui/`:** new: the list whose items move, the picture box.
- **Parts of `data.ts`:** the photo queue, shared with Add Work.

### 6. Late Writers and Corrections

- **Lines:** P, V, I8 to I10. A quiz with either on stays in the old card until this is done.
- **Missing from the door:** a student's day; who the answers wait for; Show Answers to Everyone; the fixes sent.
- **`ui/`:** has the menu. New: a date in the status row.
- **Parts of `data.ts`:** 15.

Results by Question (Y) goes with the new Class Results page. J5 to J7 go with Preview as Student.

## Questions for Colin

Three grade-math calls are still waiting in `docs/plans/quizzes-plan.md` and are not asked again here. What a quiz score opens, and what Return leaves out, are questions 2 and 4 in `grader-parity.md`.

1. **The Results Screen.** Grading is now in the card, but six things are only on the old full screen: moving a suggestion to + or − before Confirm, each try's levels side by side, reading a try that doesn't count, every Text answer from every try in one column, Reopen for a student who never sent it, and the note on an answer marked when its question was worth more. Where should they live?
   - **a.** In the card, all six, with no second screen. _Recommended: one place to grade, and nothing is lost._
   - **b.** On a full screen beside the card, as now.
2. **The Score on a points quiz.** The quiz adds up to 7 and you want to give 7.5. In the card the Score can't be typed in. You change one answer's points, or go to the Gradebook. Should you be able to type it?
   - **a.** Yes. Confirm and Update then leave it alone, as they do any score of yours. _Recommended: levels in the card already work this way._
   - **b.** No. The score is always what the answers add up to.
3. **Excused and Late on a Competencies quiz.** Once a student has sent a points quiz the card has Excused and Late. On a Competencies quiz it has neither, so a student who was ill during it has to be excused from the Gradebook. Should both be the same?
   - **a.** Yes, Excused and Late on every quiz that was sent. _Recommended: the reason a student is excused has nothing to do with how it is scored._
   - **b.** No, leave Competencies as it is.
