# Observations and Bulletins, Everything They Do

The list the rebuilt Observations and Bulletins pages are held to (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`, point 9). A page is done when every line is ticked on the web and the Mac, each with its own test. Read from the code and tests on 2026-12-22 and 2026-12-23.

**A change to today's Observations or Bulletins adds or edits its line here in the same pull request.**

**Its tests:** `e2e/new-observations*.spec.js`, `e2e/new-bulletins*.spec.js`, `e2e/new-starters.spec.js`, `features/observations/tests/*.ts`, `features/bulletins/tests/*.ts`, `tests/changed-observations.test.js`, `tests/observations-on-their-way.test.js`, `tests/bulletin-box.test.js` and `tests/bulletin-changes.test.js`.

**Web** and **Mac** take a ✓ when the line works there and a test proves it. **Today's proof** is the test that holds the line now: `e/` is `e2e/` and `u/` is `tests/`. "None found" means a search found no test that holds it. The proofs were read, not run. **(review)** marks a line that decides a grade, what a student sees, or what is deleted.

Add Observation, the box for one note, is already built in both new apps. `gradebook-parity.md` D7 and F4 and `class-results-parity.md` F3 hold where it opens from there. This list has only what the page adds to it (section C). The Dashboard's Bulletins card is `dashboard-parity.md` U, V and W. Observations written by the grader are `grader-parity.md` N32.

Colin's calls are in `docs/DECISIONS.md`: "Observations", "Sentence starters belong to the teacher", "Observation follow-ups", "Observations off the Dashboard", "The Observations feed's bar and filter", "Bulletins" and "The Bulletins write bar". In `docs/decisions/`: `2026-12-06-no-level-on-observations.md`, `2026-12-10-bulletin-kind-and-files.md` and `2026-12-19-bulletin-reactions-are-emoji.md`.

No grade shows on Observations and none is set on either page, so both work the same in Proficiency, Letter and Both classes.

# Observations

## Opening the Page

| #   | What it does                                                                                                                                                               | Today's proof                                                                               | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --- | --- |
| A1  | Observations is the fourth tab, after Bulletins and before Gradebook. The browser tab reads "FullVision — Observations"                                                    | `e/clean-urls` (that it opens), `u/bulletins-data` (the order); not the browser tab's words | ✓   |     |
| A2  | The page opens at the top, with the class list showing even after a page that has none                                                                                     | `e/sidebar-stays`, `e/top-bar-stays` (neither checks the scroll)                            | ✓   |     |
| A3  | From the top down: the note box, one row of Search, Show and filters, then the feed                                                                                        | `e/observations-toolbar` (the row), `e/page-spacing`                                        | ✓   |     |
| A4  | Every visit starts with no search, no filter and nobody picked                                                                                                             | `e/sidebar-stays` (nobody picked only)                                                      | ✓   | ✓   |
| A5  | A link can name a student. They are then in the note box, picked in the list, and the feed shows only them                                                                 | `e/observations-capture` (not the class list)                                               | ✓   |     |
| A6  | A link can name an observation. Its card opens to its follow-ups, moves to the middle of the screen and gets a blue edge. Not found within about a second, nothing happens | `e/observation-follow-ups` (not the blue edge)                                              | ✓   |     |
| A7  | See All in Class Results opens this page for the class, with no filter                                                                                                     | None found                                                                                  | ✓   |     |
| A8  | The page covers the year so far. A term picked in Reports never narrows it                                                                                                 | None found                                                                                  | ✓   |     |
| A9  | Changing class empties the search, the filters and the students in the box, shuts the filter panel, turns off Not Observed in 3+ Weeks, and shows the new class            | None found                                                                                  | ✓   |     |
| A10 | A class with thousands of notes opens on its newest 500. The older ones are fetched after, and the page draws again with them                                              | `u/data-class-bundle` (the fetch, not the page)                                             | ✓   | ✓   |

## The Class List Beside It

| #   | What it does                                                                                                                                                    | Today's proof                                         | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --- | --- |
| B1  | In place of a grade, each name shows days since the last observation: "Today", "12d", or "None"                                                                 | `e/observations-roster`, `u/dashboard`                | ✓   |     |
| B2  | Pointing at the days says "Last observed today", "Last observed yesterday", "Last observed 12 days ago" or "Not observed yet"                                   | `u/dashboard`, `e/observations-roster`                | ✓   |     |
| B3  | 21 days or more, or None, is amber. A class with no observations at all shows nothing beside any name                                                           | `u/dashboard`                                         | ✓   |     |
| B4  | A delete waiting on Undo no longer counts, so the days change at once and change back with Undo                                                                 | None found                                            | ✓   |     |
| B5  | The menu that picks which grade the list shows is hidden here                                                                                                   | `e/observations-roster`                               | ✓   |     |
| B6  | When someone is at 3 weeks, "Not Observed in 3+ Weeks" sits over the names with how many. Pressed, only those names stay                                        | `e/observations-roster`                               | ✓   |     |
| B7  | Students already picked stay in the list while it is on, even when they are not overdue                                                                         | `e/observations-roster`                               | ✓   |     |
| B8  | It turns itself off when nobody is overdue any more. Pressing it keeps the keyboard on it                                                                       | None found                                            | ✓   |     |
| B9  | A click on a name puts that student in the note box and narrows the feed to them. It does not open their page                                                   | `e/observations-toolbar`, `u/observations-feed-speed` | ✓   | ✓   |
| B10 | Shift-click adds a student to those picked, or takes one off. The feed shows notes about any of them                                                            | `e/observations-toolbar`                              | ✓   |     |
| B11 | Every picked name looks selected, whether picked in the list or by a link. Adding or removing a student inside the note box moves neither the list nor the feed | None found                                            |     |     |
| B12 | Leaving the page puts the grades back and makes a click on a name open the student again                                                                        | `e/observations-roster`, `e/sidebar-stays`            | ✓   |     |

## The Note Box on the Page

Already in both new apps: typing with `@` for a student, `#` for a tag, `!` for a type and `/` for a starter; type, context, tags, a new tag, the link to an assessment and a competency; Save as Starter; Edit My Starters…; and "Concern added." with Flag and Not Now. `u/obs-capture` holds those rules today.

| #   | What it does                                                                                                                                                                                                        | Today's proof                                                              | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --- | --- |
| C1  | The box sits open at the top of the page, not in a window. Its placeholder is "What did you notice?"                                                                                                                | `e/observations-capture-strip`                                             | ✓   |     |
| C2  | It opens with no students. + Student lists the class, and any number can be chosen                                                                                                                                  | `e/observation-cards`, `u/obs-capture`                                     | ✓   |     |
| C3  | Add is off until there is a student and words. Enter with nobody chosen opens the student list. Enter with no words marks the box as wrong                                                                          | `e/observation-cards` (Add off), `u/obs-capture` (the list)                | ✓   |     |
| C4  | Enter adds, and Shift+Enter starts a new line                                                                                                                                                                       | `e/observations-capture`                                                   | ✓   |     |
| C5  | One note for several students becomes one observation for each of them, with the same words                                                                                                                         | `u/obs-capture`                                                            | ✓   |     |
| C6  | After Add, the words, students, type, context, tags and links all clear, and the keyboard stays in the box for the next note                                                                                        | `e/observations-capture-strip`                                             | ✓   | ✓   |
| C7  | After Add, the class list and the feed stay on the student who was picked there                                                                                                                                     | `e/observations-roster`                                                    | ✓   | ✓   |
| C8  | The new card is in the feed at once, the days beside the name become "Today", and a new concern adds one to Open Concerns                                                                                           | `u/observations-feed-speed` (the card), `e/observations-roster` (the days) | ✓   |     |
| C9  | A new note that the filters leave out is saved but not shown until they are cleared                                                                                                                                 | None found                                                                 | ✓   |     |
| C10 | Words not yet added are kept for that class through a trip to another page or class, until the page reloads. Only the words are kept                                                                                | `e/observations-capture-strip` (another page)                              | ✓   |     |
| C11 | If the sign-in runs out, a window headed "Session Expired" asks for the password over the page, with the note still behind it. Not now leaves "Session expired. Copy your draft before it is lost." with Copy Draft | `e/new-expired-sign-in`                                                    | ✓   |     |
| C12 | Edit My Starters… in the / menu goes to My Sentence Starters                                                                                                                                                        | `e/observation-starters`                                                   | ✓   |     |
| C13 | Flag on a concern flags the student in the class list at once and says "NAME flagged" with Undo                                                                                                                     | `u/obs-capture`                                                            | ✓   | ✓   |
| C14 | Tags offered are the Learning Dispositions, Relational and Identity, the Core Competencies and this class's own custom tags                                                                                         | `u/obs-capture`                                                            | ✓   |     |

**Where else a note is written today.** The new page must leave each of these working.

| Where                                         | What is filled in                                                         | Its list                     |
| --------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------- |
| Gradebook, a cell                             | The student and the assessment                                            | `gradebook-parity.md` F4     |
| Gradebook, a student's name                   | The student                                                               | `gradebook-parity.md` D7     |
| Class Results, a group of students            | Those students and the assessment                                         | `class-results-parity.md` F3 |
| Assignments, a student's comment              | The student and the assessment, both fixed. The box says "Add a comment…" | The Assignments list         |
| The student page, Evidence                    | The student. The box says "Add an observation…"                           | The Student list             |
| The student page, one competency's evidence   | The student and the competency                                            | The Student list             |
| The quiz answers board, Record an Observation | The students, the quiz and the competency, as a Note. Its own small box   | The quiz results             |
| The grader, Save as Observation               | What a student wrote in a reflection                                      | `grader-parity.md` N32       |
| The phone app                                 | Anything, or the class one by one                                         | Already in Swift             |

## Search, Show and Filter

| #   | What it does                                                                                                                                                                                                                                   | Today's proof                                                          | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --- | --- |
| D1  | One row: Search, Show, then the filters that are on. It wraps on a narrow window, and pressing anything moves nothing else                                                                                                                     | `e/observations-toolbar`, `e/assignments-toolbar-keeps`                | ✓   |     |
| D2  | Search looks in the note, the student's name, the tags, the context and the title of the linked assessment. Capitals don't matter                                                                                                              | `u/observations-feed-speed` (note and name), `e/observations-toolbar`  | ✓   |     |
| D3  | The feed follows about an eighth of a second after typing stops                                                                                                                                                                                | `u/observations-feed-speed` (not the wait)                             | ✓   |     |
| D4  | Search is 280 px wide, down to 160 px when room is short. Every control in the row is 32 px tall and every filter chip 24 px. In a window under 600 px the controls are 44 px                                                                  | `e/observations-toolbar`, `e/toolbar-consistency` (not under 600 px)   | ✓   |     |
| D5  | Show has All and Open Concerns. Only one is on                                                                                                                                                                                                 | `e/observations-toolbar`                                               | ✓   |     |
| D6  | An open concern is a Concern with no Resolved follow-up. Pointing at the button says "Show only the concerns with no Resolved follow-up."                                                                                                      | `e/observation-follow-ups`, `u/observation-follow-ups` (not the words) | ✓   |     |
| D7  | While it is on, pointing says "Showing only the open concerns. Click to show everything." Pressing it again, or All, shows everything                                                                                                          | `e/observations-toolbar` (not the words)                               | ✓   |     |
| D8  | An amber badge on Open Concerns counts those in the whole class, whatever the filters. At none it is hidden but keeps its room                                                                                                                 | `e/observations-toolbar`                                               | ✓   |     |
| D9  | Resting on Open Concerns, or reaching it by keyboard, fades the cards that are not open concerns. Under Reduce Motion the fade is still eased                                                                                                  | `e/observations-toolbar`                                               | ✓   |     |
| D10 | A Filter button sits inside the right end of Search. It is blue while a filter or a student is on, not for a search or Open Concerns                                                                                                           | `e/observations-toolbar`                                               | ✓   |     |
| D11 | Filter opens a panel under Search with three columns: Tag, Type, then Date over Context. Rows are 34 px tall                                                                                                                                   | `e/observations-toolbar`                                               | ✓   |     |
| D12 | The panel stays inside the window, and scrolls inside itself when the window is short                                                                                                                                                          | `e/observations-toolbar` (at 1280 × 720)                               | ✓   |     |
| D13 | Tag has a Search Tags… box and headings: Learning Dispositions, Relational and Identity, Core Competencies, Custom Tags. A heading with no match goes                                                                                          | `e/observations-toolbar`                                               | ✓   |     |
| D14 | Type offers Strength, Growth, Concern and Note, each with its colour dot                                                                                                                                                                       | `e/observations-toolbar`, `e/observation-note-type`                    | ✓   |     |
| D15 | Context offers Whole Class, Small Group, Independent, Presentation and Discussion                                                                                                                                                              | `e/observations-toolbar`                                               | ✓   |     |
| D16 | Date offers This Week, This Term and Custom Dates, one at a time. Choosing the one that is on lets it go                                                                                                                                       | `e/observations-toolbar`                                               | ✓   |     |
| D17 | This Week is Monday to today                                                                                                                                                                                                                   | `u/observations-feed`                                                  | ✓   |     |
| D18 | This Term is the reporting term today falls in, or the latest one that has started. It is offered only when the class has terms                                                                                                                | `u/observations-feed` (not when it is offered)                         | ✓   |     |
| D19 | Custom Dates shows From and To and puts the keyboard in From. Either may be left empty. Choosing another date clears both                                                                                                                      | `e/observations-toolbar`                                               | ✓   |     |
| D20 | Any number of tags, types and contexts can be on. A note needs one of each kind chosen, and must pass every kind                                                                                                                               | `e/observations-toolbar`                                               | ✓   |     |
| D21 | Ticking a row keeps the panel open and the keyboard on that row                                                                                                                                                                                | `e/observations-toolbar`                                               | ✓   |     |
| D22 | Each kind that is on shows one chip: a name or "3 students", a tag or "2 tags", "2 types", "2 contexts", and the date                                                                                                                          | `e/observations-toolbar`                                               | ✓   |     |
| D23 | A custom range reads "Nov 2 – Nov 9", "From Nov 2" or "Until Nov 9". With neither date it reads "Custom Dates" and every note shows                                                                                                            | `e/observations-toolbar` (a full range)                                | ✓   |     |
| D24 | A chip's × takes that filter off, then the keyboard goes to Filter. Pointing says "Remove Filter". The students' chip also clears the class list, but the note box keeps its students. On a Mac, this follows the Keyboard Navigation setting. | `e/observations-toolbar`                                               | ✓   |     |
| D25 | A chip that doesn't fit is left off whole, never cut                                                                                                                                                                                           | `e/observations-toolbar`                                               | ✓   |     |
| D26 | Clear Filters takes off every filter and the picked students, but the note box keeps them. The search and Open Concerns stay. It is grey when no filter is on                                                                                  | `e/observations-toolbar` (not that the search and Open Concerns stay)  | ✓   |     |
| D27 | ↑ and ↓ move through a column and wrap round. From Search Tags…, ↓ goes to the first row and ↑ to the last                                                                                                                                     | `e/observations-toolbar`                                               | ✓   |     |
| D28 | Escape shuts the panel and goes back to Filter. A click anywhere else shuts it too                                                                                                                                                             | `e/observations-toolbar`                                               | ✓   |     |

## The Feed

| #   | What it does                                                                                                                            | Today's proof                                   | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --- | --- |
| E1  | The newest 50 notes show. Under them: "Showing the newest 50 of 212." and Show More                                                     | `u/observations-feed-speed`                     | ✓   | ✓   |
| E2  | Show More adds 50 and puts the keyboard on the first new card, even when a late note was dated earlier                                  | `u/observations-feed-speed`                     | ✓   | ✓   |
| E3  | A new search or filter starts again at the newest 50                                                                                    | None found                                      | ✓   |     |
| E4  | Notes sit under their day, newest day first: "Today", "Yesterday", then "Friday, Oct 16"                                                | `u/observations-feed`, `e/observations-capture` | ✓   |     |
| E5  | Each day says how many notes it has, "1 observation" or "3 observations". It counts all that pass the filters, even those not shown yet | `u/observations-feed` (not those not shown)     | ✓   |     |
| E6  | With none in the class: "No Observations Yet" and "Select a student and capture what you notice."                                       | None found                                      | ✓   | ✓   |
| E7  | With none that match: "No matching observations" and "Try adjusting your filters"                                                       | `u/observations-feed-speed` (the first)         | ✓   | ✓   |
| E8  | The feed is one column, 860 px at most, in line with the box, with 12 px between cards                                                  | `e/page-spacing` (not the 860)                  | ✓   |     |
| E9  | A withdrawn student's notes are kept but not shown                                                                                      | `u/persistence`                                 | ✓   |     |
| E10 | A note still on its way to the server can be opened, edited and deleted. When it lands, the card stays where it is                      | `u/observations-feed-speed`                     | ✓   |     |

## An Observation's Card

| #   | What it does                                                                                                                                                                                                                 | Today's proof                                                        | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --- | --- |
| F1  | A solid block, 74 px wide, names the type: Strength green, Growth blue, Concern amber, Note yellow with dark words. With no type it is an empty outline, so names line up                                                    | `e/observation-cards`, `e/observation-note-type`                     | ✓   |     |
| F2  | The student's name, then the time alone, "12:00 p.m.". The day is in the heading                                                                                                                                             | `u/observations-feed`, `e/observations-capture`                      | ✓   |     |
| F3  | A note written for several names the others: "with A", "with A and B", "with A, B and C", or "with A, B and 2 others"                                                                                                        | `u/observations-feed`                                                | ✓   |     |
| F4  | "With" means the same words in the same minute. A student whose copy is waiting on Undo is not named                                                                                                                         | `u/observations-feed` (not Undo)                                     | ✓   |     |
| F5  | A Concern or a Note says "Private", with a lock. Pointing at it says "Private: never printed or sent home" (review)                                                                                                          | `u/private-observations`                                             | ✓   | ✓   |
| F6  | One from a student's reflection says "From a reflection. Not used in reports." whatever its type (review)                                                                                                                    | `u/reflection-observation-private`                                   | ✓   |     |
| F7  | Under the note: context, linked assessment, linked competency, and tags with their dots. A level saved with an old one is not shown                                                                                          | `u/observations-feed` (context and tags), `u/obs-capture` (no level) | ✓   |     |
| F8  | One used in a report comment is stamped "Quoted in Report 1", "Quoted in Reports 1 and 2", or "Quoted" in a class with no terms                                                                                              | `u/observations-feed`                                                | ✓   |     |
| F9  | The type block is a button, "Filter by Concern". It turns that filter on or off and does not open the card                                                                                                                   | `e/observations-toolbar`                                             | ✓   |     |
| F10 | Each tag is a button too, "Filter by this tag". After either, the keyboard stays on it, or goes to Filter if the card has gone. On a Mac, this follows the Keyboard Navigation setting. On a Mac it is built and has no test | `e/observations-toolbar` (not the move to Filter)                    | ✓   |     |
| F11 | Only this page's cards have those buttons                                                                                                                                                                                    | `e/observations-toolbar`                                             | ✓   |     |
| F12 | A bin, "Delete" when pointed at and "Delete observation" to a screen reader, shows when the card is pointed at or has the keyboard. On a touch screen it always shows                                                        | `e/observations-capture` (not touch)                                 | ✓   |     |
| F13 | A click on the card, or Enter or Space when it has the keyboard, opens it for editing                                                                                                                                        | `u/observations-feed-speed` (the click)                              | ✓   |     |

## Editing an Observation

| #   | What it does                                                                                                                                                                              | Today's proof                                   | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --- | --- |
| G1  | The edit window has the four types along the top. Choosing the one that is on clears it                                                                                                   | `e/observation-cards`                           | ✓   |     |
| G2  | At the right of the types: "Fri, Oct 16 · 12:00 p.m.", with the year when it is not this year                                                                                             | `u/observations-feed` (the words, not the year) | ✓   |     |
| G3  | Then the name and "with …". The words are in a box 104 px tall that grows to 280 px, with the cursor at the end                                                                           | None found                                      |     |     |
| G4  | One used in a report warns "Quoted in Report 1. Changes here show in that report." For several it says "those reports". In a class with no terms it starts "Quoted in a report." (review) | `e/observation-cards`                           | ✓   |     |
| G5  | Tags each have an ×. + Add Tag opens a list with Search tags… and stays open for several, with a ✓ on those chosen                                                                        | `e/observation-tag-search` (the search)         | ✓   |     |
| G6  | Context opens Whole class, Small group, Independent, Presentation, Discussion and None. ↑, ↓, Home and End move in it                                                                     | `e/observation-cards` (not the keys)            | ✓   |     |
| G7  | One from a reflection has a fixed label where Context would be, and stays private whatever else changes (review)                                                                          | `u/reflection-observation-locked`               | ✓   |     |
| G8  | Nothing is written until Save or Enter. Shift+Enter starts a new line. The foot says "Enter saves · Shift+Enter new line · Esc cancels"                                                   | `e/observation-cards` (not the foot's words)    | ✓   | ✓   |
| G9  | Save with the note emptied does nothing but go back to the note. Save with nothing changed just closes                                                                                    | None found                                      | ✓   |     |
| G10 | Cancel and Escape leave the note as it was, without asking. Escape shuts an open menu first                                                                                               | `e/observation-cards` (not the menu)            | ✓   | ✓   |
| G11 | A click outside closes it only when nothing has changed                                                                                                                                   | None found                                      | ✓   |     |
| G12 | It fades in once and out once. Tab stays inside it                                                                                                                                        | None found                                      |     |     |
| G13 | For one written for several, a change is to this student's copy only                                                                                                                      | None found                                      | ✓   |     |
| G14 | The student, date, assessment and competency can't be changed here                                                                                                                        | None found                                      |     |     |
| G15 | Saving puts the change in the feed at once. If it no longer passes the filters, the card goes                                                                                             | `u/observations-feed-speed` (the first)         | ✓   |     |
| G16 | The same window opens over the student page, from a card in Evidence. That page is told of a save or a delete                                                                             | None found                                      | ✓   |     |

## Follow-Ups

| #   | What it does                                                                                                                                                                                               | Today's proof                                                                    | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --- | --- |
| H1  | A card with follow-ups says "2 follow-ups · last Nov 15", with the year when it is not this year. Pressing it opens or shuts the list, without opening the card                                            | `e/observation-follow-ups`, `u/observation-follow-ups`                           | ✓   |     |
| H2  | The list is oldest first: the day, what happened and the words. Pressing one opens it to edit                                                                                                              | `e/observation-follow-ups`, `u/observation-follow-ups`                           | ✓   |     |
| H3  | A Concern with a Resolved follow-up says "Resolved" in green. It leaves the Open Concerns count at once                                                                                                    | `e/observation-follow-ups`, `e/observations-toolbar`                             | ✓   | ✓   |
| H4  | With Open Concerns on, a concern just resolved stays on screen until the feed is next filtered                                                                                                             | None found                                                                       | ✓   | ✓   |
| H5  | + Follow Up on any card opens a window headed Follow Up, or Edit Follow-Up, with the student, the type, the day and the note's first line                                                                  | `e/observation-follow-ups` (the window)                                          | ✓   |     |
| H6  | It offers Called Home, Spoke With Student, Still Happening and Resolved. One at most, and pressing it again clears it                                                                                      | `u/observation-follow-ups`, `e/observation-follow-ups`                           | ✓   |     |
| H7  | "What happened?" takes words. Save is off until there is a choice or words                                                                                                                                 | `e/observation-follow-ups` (off at first), `u/observation-follow-ups` (the rule) | ✓   |     |
| H8  | Enter saves. Escape, Cancel or a click outside closes it without saving and without asking, and leaves the edit window behind it open                                                                      | `e/observation-follow-ups` (Escape)                                              | ✓   |     |
| H9  | Saving opens the card's list to show it. The keyboard goes back to the button that opened the window                                                                                                       | `e/observation-follow-ups` (the list)                                            | ✓   |     |
| H10 | Delete asks "Delete this follow-up?" and says "It is taken off the observation for good." There is no Undo (review)                                                                                        | `u/observation-follow-ups` (that it goes, not the question)                      | ✓   | ✓   |
| H11 | The edit window has a Follow-Ups panel, "None yet." when empty. What is saved there stays, even if the edit is then cancelled                                                                              | `u/observation-follow-ups` (the panel)                                           | ✓   |     |
| H12 | For a note written for several students and saved as one, a follow-up belongs to every copy                                                                                                                | `u/observation-follow-ups`                                                       | ✓   |     |
| H13 | Follow-ups are for the teacher only. They are never in a report, a comment or a student's page (review)                                                                                                    | `u/observation-follow-ups`                                                       | ✓   |     |
| H14 | A new follow-up opens with the keyboard on the first choice, an edit with it in the words. After a choice it goes to the words. The note's first line is cut at 140 characters, and a private note says so | None found                                                                       | ✓   |     |

## Deleting an Observation

| #   | What it does                                                                                                                                                                                                 | Today's proof                                                                               | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | --- | --- |
| J1  | Delete, on the card or in the edit window, takes the card away and shows "Observation deleted" with Undo for 6 seconds (review)                                                                              | `e/observations-capture`, `e/observation-cards`                                             | ✓   | ✓   |
| J2  | Undo puts it back as it was, follow-ups and all                                                                                                                                                              | `e/observations-capture` (not follow-ups)                                                   | ✓   | ✓   |
| J3  | It is deleted for good when the message goes: time runs out, another message replaces it, or the teacher signs out or closes the tab. Going to another page keeps the message, and Undo still works (review) | `e/observations-capture` (time)                                                             | ✓   |     |
| J4  | One with follow-ups asks first: "Delete this observation and its follow-up?" or "…and its 3 follow-ups?", then "Its follow-up is deleted with it." or "Its follow-ups are deleted with it." (review)         | `e/observation-follow-ups`, `u/observation-follow-ups`                                      | ✓   | ✓   |
| J5  | Deleting one of several copies leaves the other students' notes, and they stop saying "with" that student (review)                                                                                           | None found                                                                                  | ✓   |     |
| J6  | If the note reaches the server while Undo is showing, it is still deleted                                                                                                                                    | `u/observations-feed-speed`                                                                 | ✓   | ✓   |
| J7  | An assessment put in Recently Deleted takes its linked observations with it, and brings them back (review)                                                                                                   | `u/pin-gradebook-writes` (that the server keeps them; not the page, nor bringing them back) | ✓   |     |

## My Sentence Starters

| #   | What it does                                                                                                                                                                                                                                                    | Today's proof                                                       | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --- | --- |
| K1  | My Sentence Starters is a page under Observations. "Observations" at its top goes back. An old Dashboard link to starters lands here                                                                                                                            | `e/observation-starters`, `e/clean-urls`                            | ✓   |     |
| K2  | It has no class list, and no button to show one. On a Mac it is built and has no test                                                                                                                                                                           | `e/observation-starters`                                            | ✓   |     |
| K3  | Under the title: "Used in all your classes. Type / in any observation box to use one; on the phone, tap a student."                                                                                                                                             | None found                                                          | ✓   |     |
| K4  | A blue note says the / menu and the phone list the most-used first, and to choose Save as Starter in an observation to add one while working                                                                                                                    | None found                                                          | ✓   |     |
| K5  | It is one list for the teacher, the same in every class. No class's custom tags are in it                                                                                                                                                                       | `u/data-observation-templates`                                      | ✓   |     |
| K6  | Each row has the words, its type, context and tags, Times Used across every class, ↑, ↓, Edit and ✕                                                                                                                                                             | `e/observation-starters`                                            | ✓   |     |
| K7  | ↑ and ↓ move it one place. They are off at the ends, and the keyboard follows the row                                                                                                                                                                           | `e/observation-starters` (the move), `u/data-observation-templates` | ✓   |     |
| K8  | This order is only for this page. The menus sort by use. A line under the list says so                                                                                                                                                                          | `u/data-observation-templates` (not the line)                       |     |     |
| K9  | Add Starter opens a form at the top; Edit opens one in the row. Words (placeholder "e.g. Explained their thinking to a partner"), Type or No Type, Context or No Context, and tags                                                                              | `e/observation-starters`                                            | ✓   |     |
| K10 | Add Starter, or Save, is off until there are words. In the words, Enter saves and Escape cancels                                                                                                                                                                | `e/observation-starters` (that Enter saves)                         | ✓   |     |
| K11 | ✕ asks "Delete “…” from all your classes? Observations already written with it stay as they are." (review)                                                                                                                                                      | `e/observation-starters` (not the words)                            | ✓   |     |
| K12 | With none: "No sentence starters yet. Here are six to begin with.", the six, and Add These Starters                                                                                                                                                             | `e/observation-starters`                                            | ✓   |     |
| K13 | The six: Strong collaboration with peers; Asked a great question in class; Focused and on-task during independent work; Needed additional support to stay on task; Showed resilience working through a challenge; Demonstrated respect for diverse perspectives | `e/observation-starters` (that there are six)                       | ✓   |     |
| K14 | Each of the six carries a type and a tag: five Strength, and Needed additional support is Growth                                                                                                                                                                | None found                                                          | ✓   |     |
| K15 | When this device can't keep it: "Couldn’t save on this device. Its storage is full."                                                                                                                                                                            | None found                                                          | ✓   |     |
| K16 | One starter is edited at a time. Pressing Edit or Add Starter on another, or leaving the page, drops the unsaved one without asking                                                                                                                             | None found                                                          | ✓   |     |
| K17 | Starters: Add Starter shows once the list has loaded; today's page offers it even when the list didn't load.                                                                                                                                                    | New                                                                 | ✓   |     |

## Observations: Keyboard, Screen Readers, iPad and Dark Mode

| #   | What it does                                                                                                                                                                                     | Today's proof                               | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | --- | --- |
| L1  | After a click on a name, ↑ and ↓ go to the next name and pick it. The box and the feed follow                                                                                                    | None found                                  | ✓   |     |
| L2  | A screen reader hears the edit window as "Edit observation for NAME", its words as "Observation text", the note box at the top as "Observation note", and each × as "Remove" and what it removes | None found                                  | ✓   |     |
| L3  | On My Sentence Starters the buttons are read with their starter: "Move up:", "Move down:", "Edit:" and "Delete:", then its words                                                                 | `e/observation-starters` (the first word)   | ✓   |     |
| L4  | Filter rows are read as ticked or not, dates as one choice, and Open Concerns and Not Observed as pressed or not                                                                                 | `e/observations-toolbar`                    | ✓   |     |
| L5  | On an iPad held upright the page fits with nothing off the side                                                                                                                                  | `e/ipad-portrait`, `e/observations-toolbar` |     |     |
| L6  | At a phone's width the desktop page still fits with nothing off the side                                                                                                                         | `e/phone-width-desktop-pages`               |     |     |
| L7  | Every colour follows light and dark. Note keeps dark words on yellow in both                                                                                                                     | `e/observation-note-type`                   |     |     |
| L8  | Add is the only solid blue button on the page                                                                                                                                                    | `e/primary-actions`                         |     |     |
| L9  | Everything on the page and My Sentence Starters works in Demo Mode, kept on this device                                                                                                          | `u/data-observation-templates` (starters)   | ✓   |     |

# Bulletins

## Opening the Page, and Its Links

| #   | What it does                                                                                                                       | Today's proof                                    | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| M1  | Bulletins is the third tab, after Assignments                                                                                      | `e/bulletins-teacher`                            | ✓   |     |
| M2  | The class list shows beside it with its usual grades, and a click on a name opens that student                                     | None found                                       | ✓   |     |
| M3  | From the Dashboard, Write a Bulletin opens the page with the box open and the keyboard in it                                       | `e/dashboard-bulletins-tile`                     | ✓   |     |
| M4  | From a bulletin on the Dashboard, the page scrolls to that one and outlines it for 4 seconds. The keyboard goes to it              | `e/dashboard-bulletins-tile` (not the 4 seconds) | ✓   |     |
| M5  | From a count on the Dashboard, the list of who has seen it is open too, with the keyboard on its button                            | `e/dashboard-bulletins-tile`                     | ✓   |     |
| M6  | Those links work once. Reloading the page doesn't repeat them                                                                      | None found                                       | ✓   |     |
| M7  | Bulletins are read again on opening, after every change, every 15 seconds while the page is in view, and on coming back to the tab | `u/bulletins-data` (the 15 seconds)              | ✓   | ✓   |
| M8  | When nothing has changed, nothing is drawn again. When something has, the keyboard stays where it was                              | `e/bulletins-teacher`                            | ✓   |     |
| M9  | Until the first answer the feed is blank. If it fails: "Bulletins could not be read. Try again in a moment."                       | None found                                       | ✓   | ✓   |
| M10 | A server without bulletins says "Bulletins are not available yet." and shows no box                                                | `u/bulletins-data` (that nothing is offered)     | ✓   |     |
| M11 | With none: "Nothing posted yet. Write the first bulletin above."                                                                   | None found                                       | ✓   |     |

Bulletins: a failed load says "Bulletins Didn't Load" on the new page (Colin's title rule, Dec 23: "Comments Didn't Load"). Under it, "Try again in a moment." is not his: he has not been asked about it.

Bulletins: with none, the new page's title is "Nothing Posted Yet"; today's page says "Nothing posted yet." It follows the project's Title Case rule for headings.

## The Header

| #   | What it does                                                                                                                                                                                                                             | Today's proof                                 | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --- | --- |
| N1  | With the Student Page off: "Students cannot see Bulletins until the Student Page is turned on. Class Settings →". Posting still works (review)                                                                                           | `e/bulletins-teacher`, `e/bulletins-bar`      | ✓   | ✓   |
| N2  | With it on, "4 Have No Card Yet" counts students with no sign-in card and opens Class Settings at Student Page                                                                                                                           | `u/bulletins-page-helpers`, `e/bulletins-bar` | ✓   |     |
| N3  | One or two students whose page is paused are named: "NAME and NAME Not Counted (Page Paused)". For more: "3 Not Counted (Page Paused)"                                                                                                   | `u/bulletins-page-helpers`, `e/bulletins-bar` | ✓   |     |
| N4  | View as Student is at the right when the Student Page is on and the class has a student                                                                                                                                                  | `e/view-as-student`                           | ✓   | ✓   |
| N5  | It opens the student page on Bulletins, as the first student by last name, or the one selected in the list if there is one: whoever’s page was open last. Escape comes back to the button (review). On a Mac it is built and has no test | `e/view-as-student` (not which student)       | ✓   |     |
| N6  | There is no count of students beside the title                                                                                                                                                                                           | `e/bulletins-bar`                             | ✓   |     |

## Writing a Bulletin

| #   | What it does                                                                                                                                            | Today's proof                                                  | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --- | --- |
| P1  | Closed, the box is one bar: "Write to CLASS…", Add a File and Add a Link                                                                                | `e/bulletins-bar`                                              | ✓   |     |
| P2  | Write to opens it with the keyboard in the words. Add a File opens it and the file chooser. Add a Link opens it at Link Address                         | `e/bulletins-bar` (the keyboard at Link Address only)          | ✓   |     |
| P3  | Open, it has Announcement or Reminder at the top. Announcement is first chosen                                                                          | `e/bulletins-bar`, `e/bulletins-teacher`                       | ✓   |     |
| P4  | Words can be 2,000 characters. From 1,800 it counts, "1900 of 2000". Past the limit it says "Over by 12 characters" and Post is off                     | `e/bulletins-teacher`, `u/bulletins-data`                      | ✓   |     |
| P5  | Post is off until there are words, a link or a file, and while anything is wrong                                                                        | `e/bulletins-bar`, `u/bulletins-data`                          | ✓   |     |
| P6  | Let Students React is a switch, off for each new bulletin. On, it shows the six: ❤️ 👍 👎 😂 ‼️ ❓ (review)                                             | `e/bulletins-bar`                                              | ✓   |     |
| P7  | Cancel empties the box and shuts it, without asking. The keyboard goes to the bar                                                                       | `e/bulletins-bar`, `e/bulletins-teacher` (not that it empties) | ✓   | ✓   |
| P8  | What is in the box is kept for its class through other pages and other classes, until the page reloads, which FullVision can do by itself for an update | `e/bulletins-teacher` (other classes)                          | ✓   |     |
| P9  | A bulletin goes to one class: the one that is open (review)                                                                                             | None found                                                     | ✓   |     |
| P10 | The box is never emptied by the page drawing itself again                                                                                               | `e/bulletins-teacher`                                          | ✓   |     |

## Reminders, Links and Files

| #   | What it does                                                                                                                                                                                                            | Today's proof                                                                           | Web | Mac |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --- | --- |
| Q1  | A Reminder also has Stays Pinned Until and Linked To. An Announcement has neither. Choosing Reminder again before Post brings back what was in them; posting an Announcement drops it                                   | `e/bulletins-teacher`, `u/bulletins-data`                                               | ✓   |     |
| Q2  | A date before the class's today is refused, whatever the device's own date. Post is grey, with no reason shown (see Bugs today). The rule's words are "Stays Pinned Until cannot be before today."                      | `u/bulletins-data` (the rule, not the page)                                             | ✓   |     |
| Q3  | A reminder is always posted pinned. After its last day it is no longer pinned. With no date it stays until unpinned (review)                                                                                            | `u/bulletins-data` (not one with no date)                                               | ✓   |     |
| Q4  | Linked To lists None, then the class's assessments, newest first. One still being saved is not offered                                                                                                                  | `u/bulletins-data` (the rule)                                                           | ✓   |     |
| Q5  | Link Address and Link Name (Optional) open together. Only http and https are taken: "A link must start with http:// or https://."                                                                                       | `e/bulletins-teacher`, `u/bulletins-data`                                               | ✓   |     |
| Q6  | Also refused: "A link cannot hold hidden characters." and "A link cannot hold a user name or a password."                                                                                                               | `u/bulletins-data`                                                                      | ✓   |     |
| Q7  | A link name can be 200 characters. Longer, Post is grey, with no reason shown                                                                                                                                           | `u/bulletins-data` (the rule, not the page)                                             | ✓   |     |
| Q8  | Photos (HEIC too) and PDFs, several at once. Each becomes a chip with its name, its pages and Remove                                                                                                                    | `e/bulletins-teacher`, `u/bulletins-page-helpers` (HEIC refused where it can't be read) | ✓   | ✓   |
| Q9  | A file is named from its file name, without the ending and with underscores as spaces, 200 characters at most (review)                                                                                                  | None found                                                                              | ✓   | ✓   |
| Q10 | 20 pages at most in one bulletin: "A bulletin can hold up to 20 pages in all."                                                                                                                                          | `u/bulletins-data`                                                                      | ✓   |     |
| Q11 | With a new photo: "Check the photo for students' faces before you post." (review)                                                                                                                                       | `e/bulletins-teacher`                                                                   | ✓   |     |
| Q12 | A file that can't be used is refused; the others stay. A PDF: "That PDF has more than 20 pages.", "…is too large. Save a smaller copy, then add it.", or "…has a password. Save a copy without one, then add it."       | `u/bulletins-page-helpers` (pages and password)                                         | ✓   |     |
| Q13 | A photo: "Save that photo as a JPEG first, then add it." A Word file: "Save it as a PDF first." Anything else: "Choose a photo or a PDF."                                                                               | `u/bulletins-page-helpers` (not the last)                                               | ✓   |     |
| Q14 | When the reader didn't load: "The PDF reader couldn't load. Check the connection and try again.", or "The file reader couldn't load…" for a photo. A broken file: "That file couldn't be read. Try another copy of it." | `u/bulletins-page-helpers` (the first)                                                  | ✓   |     |

## Posting, With and Without a Connection

| #   | What it does                                                                                                                                                                                                               | Today's proof                                    | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| R1  | With words or a link alone, Post shuts the box at once and the bulletin is in the feed                                                                                                                                     | `e/bulletins-teacher`                            | ✓   | ✓   |
| R2  | With a file, the button says "Posting…" and the box waits. Students never see a bulletin whose file is not all there (review)                                                                                              | `u/bulletins-data` (the order)                   | ✓   |     |
| R3  | With no connection, a bulletin of words waits in the feed: "Not Sent Yet", with Take It Back. It goes by itself later, once                                                                                                | `u/bulletins-data`                               | ✓   | ✓   |
| R4  | Take It Back removes it for good and never sends it (review)                                                                                                                                                               | `u/bulletins-data`                               | ✓   | ✓   |
| R5  | With no connection a file is refused: "A file needs a connection. Your draft is kept; post it when you are back online."                                                                                                   | `u/bulletins-data`                               | ✓   | ✓   |
| R6  | A page that fails to go up is tried again. If it still fails, nothing is posted, the draft stays, and it says "A file did not go up. Check the connection and post it again."                                              | `u/bulletins-data`                               | ✓   |     |
| R7  | A bulletin the server turned down comes back into an empty box: "Your bulletin from 12:17 p.m. wasn't posted, so its words are back in the box." and why. From then it is only in the box, no longer kept on the device    | `e/bulletins-teacher`, `u/bulletins-data`        | ✓   |     |
| R8  | An older one says "yesterday at 12:17 p.m.", "Monday at …" or "Fri, May 1 at …"                                                                                                                                            | `u/bulletins-page-helpers`                       | ✓   |     |
| R9  | If the box has words, a link or a file, or an edit is open, it waits under the box with Put It Back in the Box and Dismiss. While it waits there it survives a reload. On a Mac it is built and only part of it has a test | `e/bulletins-teacher`, `u/bulletins-data`        | ✓   |     |
| R10 | Put It Back in the Box then asks, "The box holds words you have not posted. Put the other bulletin there instead? What is in the box now is replaced.": Put It Back, or Keep What I Have                                   | `e/bulletins-teacher` (not the question's words) | ✓   |     |
| R11 | A refusal is always a plain sentence, never the server's own words                                                                                                                                                         | `u/bulletins-refusals`, `u/bulletins-data`       | ✓   |     |
| R12 | A class can hold 2,000 bulletin pages. Past that: "This class holds as many bulletin pages as it can. Delete some bulletins with files, then try again."                                                                   | `u/bulletins-refusals`                           | ✓   |     |
| R13 | If the tab is closed while it says "Posting…", the words are kept on a bulletin that says "Its file didn't finish uploading. Delete it and post again." The file is not kept, and students never see it (review)           | None found                                       | ✓   |     |

## The Bulletins Feed

| #   | What it does                                                                                                                 | Today's proof                             | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --- | --- |
| S1  | Pinned ones come first under "Pinned", newest first. The rest follow by day, newest first (review)                           | `e/bulletins-teacher`, `u/bulletins-data` | ✓   |     |
| S2  | Days read "Today", "Yesterday", the weekday for the last six days, then "Mon, Nov 9", with the year when it is not this year | `u/bulletins-page-helpers`                | ✓   |     |
| S3  | A new bulletin glides in. Under Reduce Motion it fades in place                                                              | `e/bulletins-teacher`                     | ✓   |     |
| S4  | The column is 680 px at most, and nothing scrolls sideways                                                                   | `e/bulletins-teacher`, `e/bulletins-bar`  | ✓   |     |
| S5  | A bulletin deleted or changed on another device goes or changes here within 15 seconds                                       | `u/bulletins-data` (the read)             | ✓   |     |

## A Bulletin's Card

| #   | What it does                                                                                                                            | Today's proof                                                                           | Web | Mac |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --- | --- |
| T1  | A small label: "Announcement", "Reminder", "Reminder · Until Thu, Nov 19", or "Photo" for one photo with no link, with or without words | `u/bulletins-page-helpers`                                                              | ✓   |     |
| T2  | The time beside it: "10:15 a.m." today, "Yesterday 10:15 a.m.", then the day and time                                                   | `u/bulletins-page-helpers`                                                              | ✓   |     |
| T3  | A link is a card with its name (or the site), the site, and "Students are asked before it opens". It opens in a new tab                 | `e/bulletins-teacher`                                                                   | ✓   | ✓   |
| T4  | The site shown is where the link really goes, with any user name in it dropped                                                          | `u/bulletins-data`                                                                      | ✓   | ✓   |
| T5  | A file shows "PDF · name" or the photo's name, "3 pages", up to four small pictures, and "+2 more"                                      | `e/bulletins-teacher` (the name and pictures; not "3 pages" or "+2 more")               | ✓   |     |
| T6  | A picture opens full size in a new tab. Until it loads it is a grey box                                                                 | `e/bulletins-teacher` (a photo added in Demo Mode doesn't open; its sample pictures do) | ✓   |     |
| T7  | Under it: "Seen by 18 of 26 · 8 Not Seen", "Seen by All 26" or "Not Seen Yet", with a bar                                               | `u/bulletins-data`, `e/bulletins-teacher`                                               | ✓   |     |
| T8  | Only students who can open their page are counted. A paused page or no card leaves a student out                                        | `u/bulletins-data`                                                                      | ✓   |     |
| T9  | With reactions on, each one given shows with its count: "❤️ 4 · 👍 2". With them off, none show                                         | `u/bulletins-data`, `e/bulletins-teacher`                                               | ✓   |     |
| T10 | "Linked to ASSESSMENT" opens Assignments at it                                                                                          | `e/bulletins-teacher` (the words and the address)                                       | ✓   |     |
| T11 | One whose file never finished says "Its file didn't finish uploading. Delete it and post again." and offers only Delete                 | `u/bulletins-data` (the state)                                                          | ✓   |     |
| T12 | What went wrong with one bulletin is said on that bulletin, until something else is done to it                                          | None found                                                                              | ✓   |     |
| T13 | Students see "Edited" on a changed bulletin. This page doesn't say so                                                                   | None found                                                                              | ✓   |     |

## Its ⋯ Menu

| #   | What it does                                                                                                                                                        | Today's proof                             | Web | Mac |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --- | --- |
| U1  | ⋯ has Edit, Pin or Unpin, and Delete. A reminder with words or a link also has Share. One not sent yet has no menu                                                  | `e/bulletins-teacher` (not Share)         | ✓   |     |
| U2  | The menu opens with the keyboard on its first item. ↑, ↓, Home and End move, and Escape goes back to ⋯. A click or Tab away shuts it                                | `e/bulletins-teacher` (not Home and End)  |     |     |
| U3  | Pin works on an announcement too. Unpin puts a bulletin back under its day. Both show at once (review)                                                              | `e/bulletins-teacher`, `u/bulletins-data` | ✓   |     |
| U4  | Pinning a reminder again drops its old last day, so it stays until unpinned (review)                                                                                | None found                                | ✓   |     |
| U5  | Share gives a reminder's words, then its link as "NAME: address", to the device's share sheet. Without one it copies them and says "Copied" for a second and a half | None found                                | ✓   |     |
| U6  | Delete asks: "Delete this bulletin? Students will no longer see it, and who has seen it is deleted too." The choices are Keep It and Delete (review)                | `e/bulletins-teacher`                     | ✓   |     |
| U7  | With a file it adds "Its file is deleted and can't come back." There is no Undo (review)                                                                            | `e/bulletins-teacher`                     | ✓   |     |
| U8  | After Delete, once the server answers, the keyboard goes to the top bar if the box is shut and nothing else has it. After Keep It, to ⋯                             | `e/bulletins-teacher` (Keep It)           | ✓   |     |
| U9  | With no connection, Pin, Unpin and Delete show at once and go later. If the server says no, it goes back to how it was and says why                                 | `u/bulletins-data` (going back)           | ✓   |     |

## Editing a Bulletin

| #   | What it does                                                                                                                                                                                         | Today's proof                                                                    | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --- | --- |
| V1  | Edit fills the box at the top with everything the bulletin has, scrolls there, and the button says Save. A half-written one is set aside, and is back in the box when the edit is saved or cancelled | `e/bulletins-teacher` (not the scroll)                                           | ✓   | ✓   |
| V2  | Edit can change the kind, words, link, date, linked assessment, reactions and files (review)                                                                                                         | `e/bulletins-teacher`, `u/bulletin-files-data`                                   | ✓   |     |
| V3  | Made an announcement, it is unpinned and linked to no assessment. Made a reminder, it is pinned (review)                                                                                             | `u/bulletin-files-data`, `e/bulletins-teacher`                                   | ✓   |     |
| V4  | A reminder that has been unpinned shows no date to edit                                                                                                                                              | None found                                                                       |     |     |
| V5  | Remove on a file it already has takes effect at Save. Cancel keeps the file (review)                                                                                                                 | `e/bulletins-teacher`, `u/bulletin-files-data` (not Cancel)                      | ✓   | ✓   |
| V6  | A new file is added before an old one is taken off, so students never see it empty (review)                                                                                                          | `u/bulletin-files-data`                                                          | ✓   |     |
| V7  | The last thing in it can't be taken out. Save is grey, with no reason shown. The rule's words are "Write something, add a link or add a file."                                                       | `u/bulletin-files-data` (the rule, not the page)                                 | ✓   |     |
| V8  | Who has seen it, and their reactions, are kept (review)                                                                                                                                              | None found                                                                       | ✓   |     |
| V9  | Only what changed is sent. Save with nothing changed just shuts the box                                                                                                                              | `u/bulletin-files-data` (that nothing is sent; not the box shutting)             | ✓   |     |
| V10 | With no connection a change of files is refused and kept: "A file needs a connection. Your changes are kept; save them when you are back online."                                                    | `u/bulletin-files-data`                                                          | ✓   |     |
| V11 | A refused edit puts back what was there and says why; the box keeps the changes                                                                                                                      | `u/bulletins-data`, `u/bulletin-files-data` (not that the box keeps the changes) | ✓   |     |
| V12 | A file that doesn't go up is taken off again, and the teacher is told                                                                                                                                | `u/bulletin-files-data`                                                          | ✓   |     |

## Who Has Seen It

| #   | What it does                                                                                                                                               | Today's proof                             | Web | Mac |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --- | --- |
| W1  | Pressing "Seen by …" opens a list under the bulletin, and pressing again shuts it. "Reading…" shows while it loads                                         | `e/bulletins-teacher` (not Reading…)      | ✓   |     |
| W2  | At its top: "18 of 26 have seen it", or "Everyone who can see it has seen it", with a bar                                                                  | `e/bulletins-teacher` (the first)         | ✓   |     |
| W3  | Not Seen Yet comes first, then Seen, each with a count and every name with initials                                                                        | `e/bulletins-teacher`                     | ✓   | ✓   |
| W4  | Remind All 8 puts the bulletin back at the top of those students' pages. It sends nothing to a phone. For one student it says Remind Them (review)         | `e/bulletins-teacher`, `u/bulletins-data` | ✓   |     |
| W5  | With two or more, names can be picked. The button then says "Remind 1 Student" or "Remind 3 Students" and reminds only them (review)                       | None found                                | ✓   | ✓   |
| W6  | Beside it: "Pick names to remind only them. It goes back to the top of their student page." After: "Back at the top of their student page."                | `e/bulletins-teacher` (after)             | ✓   |     |
| W7  | With reactions on, each one given has its emoji, its name, a count and who gave it: Heart, Thumbs Up, Thumbs Down, Ha Ha, Exclamation Marks, Question Mark | `e/bulletins-teacher` (Heart only)        | ✓   |     |
| W8  | Who has seen it and who reacted are for the teacher only (review)                                                                                          | None found                                | ✓   |     |
| W9  | At the foot: "1 student is not counted (page paused)." or "2 students are not counted (page paused)." and "4 Have No Card Yet", which opens Class Settings | None found                                | ✓   |     |
| W10 | An open list is read again whenever the bulletins change                                                                                                   | None found                                | ✓   |     |
| W11 | If it fails: "Who has seen it could not be read. Try again in a moment."                                                                                   | None found                                | ✓   |     |
| W12 | A bulletin deleted a moment before leaves the page when Remind is pressed                                                                                  | `u/bulletins-data`                        | ✓   |     |

## Bulletins: Keyboard, Screen Readers, iPad and Dark Mode

| #   | What it does                                                                                                                                                                                       | Today's proof                                           | Web | Mac |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --- | --- |
| X1  | The keyboard stays put when the page draws again. If what it was on has gone, it goes to that bulletin's ⋯                                                                                         | `e/bulletins-teacher`                                   |     |     |
| X2  | A screen reader hears the reactions as a switch, the menu as a menu, ⋯ as "More", and "Seen by" as open or shut                                                                                    | `e/bulletins-bar` (the switch)                          | ✓   |     |
| X3  | Problems, and a bulletin that came back, are read out as they appear                                                                                                                               | None found                                              |     |     |
| X4  | Each small picture is read as "Page 2 of NAME"                                                                                                                                                     | None found                                              | ✓   |     |
| X5  | On an iPad every button and field in the box is 44 px tall, and so is the Let Students React row. The words are at least 84 px. The switch itself stays 38 by 22, and Remove on a file stays small | `e/bulletins-bar` (not the words, the switch or Remove) |     |     |
| X6  | In a narrow window the page keeps to its width, with 12 px at the sides under 700 px                                                                                                               | `e/phone-width-desktop-pages` (not the 12)              | ✓   |     |
| X7  | Every colour follows light and dark, but for the grey box of a picture still loading                                                                                                               | None found                                              |     |     |
| X8  | Everything works in Demo Mode. It starts with three bulletins, and a photo added there keeps a small copy on the device                                                                            | `e/bulletins-teacher`, `u/bulletins-data`               | ✓   |     |

## What It Remembers

| Setting                                                                   | Kept for                                 |
| ------------------------------------------------------------------------- | ---------------------------------------- |
| Words in the note box                                                     | This class, until the page reloads       |
| Everything in the bulletin box, files too                                 | This class, until the page reloads       |
| Which cards have their follow-ups open                                    | Until the page reloads                   |
| Search, Show, filters, picked students, Not Observed in 3+ Weeks          | This visit only                          |
| Which lists of who has seen it are open                                   | This visit only                          |
| `quick-obs`, `custom-tags` (each class) and `obs-templates` (the teacher) | This device, as part of the class copy   |
| `gb-bulletins-pending-<class>`: bulletins not sent yet                    | This device, until sent or taken back    |
| `gb-bulletins-returned-<class>`: bulletins that came back, 20 at most     | This device, until put back or dismissed |
| `gb-bulletins-<class>`: Demo Mode's bulletins                             | This device                              |

## What It Saves

Each goes through the outbox. With no connection it waits, shows on the page at once, and goes later once. A write that fails shows only on the sync dot, except on Bulletins, where the page says why.

| Edit                        | Server call                                                           | With no connection                      |
| --------------------------- | --------------------------------------------------------------------- | --------------------------------------- |
| Add an observation          | `create_observation`, one for each student                            | Waits                                   |
| Change one                  | `update_observation`                                                  | Waits, after its add                    |
| Delete one, or a follow-up  | `delete_observation`                                                  | Waits                                   |
| Add or change a follow-up   | `create_observation_follow_up`, `update_observation_follow_up`        | Waits, and keeps the day it was written |
| Add, change, move a starter | `upsert_observation_template`                                         | Waits                                   |
| Delete a starter            | `delete_observation_template`                                         | Waits                                   |
| A new custom tag            | `create_custom_tag`                                                   | Waits                                   |
| Post a bulletin             | `post_bulletin`, then for a file its pages and `finish_bulletin_file` | Words wait; a file is refused           |
| Change, pin or unpin one    | `edit_bulletin`                                                       | Waits                                   |
| Add or remove its files     | `add_bulletin_file`, `finish_bulletin_file`, `remove_bulletin_file`   | Refused, and the edit is kept           |
| Delete one                  | `delete_bulletin`                                                     | Waits                                   |
| Remind                      | `show_bulletin_again`                                                 | Waits                                   |

Reading: `get_observations` (200 at a time), `list_bulletins` and `list_bulletin_seen`. A file's pages are in private storage and open through a link that lasts 5 minutes.

## Help Articles

Read these again before the new pages replace today's.

- **About these pages:** `record-observations.md`, `post-bulletins.md`
- **Steps that use them:** `getting-ready-for-report-cards.md`, `score-a-student-from-the-gradebook.md`, `grade-a-quiz.md`, `use-fullvision-on-your-phone.md`
- **A mention only:** `fill-in-the-term-questionnaire.md`, `keyboard-shortcuts.md`, `print-report-cards.md`, `read-the-gradebook.md`, `whats-new.md`, `where-your-data-lives.md`

**Wrong today:** `record-observations.md` still says a competency can take a Level (gone since December 6) and that the code beside a name is the overall level (it is days). `post-bulletins.md` calls the button "Show It Again on These 2 Phones" (it is Remind) and leaves out Share.

## Not Carried Over

- A level on an observation. An old one stays in the database and is not shown.
- The sticky-note view, gone since October. Today's page still deletes its old setting.
- The Observations card on the Dashboard, and the Student, Assessment and Quoted filters.
- The name "Show It Again". The button is Remind.
- The count of students beside the Bulletins title.

**Decided or planned, but not in today's pages:** a Quick Poll and a Whiteboard as kinds of bulletin (`docs/DECISIONS.md`, "Bulletins"), and posting to another class, which gets a board first.

**Bugs today, not to copy: losing a typed bulletin.** The words, link, kind and dates in the box are kept on the device for each class until it is posted or cancelled, so a reload or an update brings them back (`e/bulletins-teacher`). Its files are not, nor is an edit of one already posted. It can still be lost:

- **Cancel** empties the box with no warning. It can't be got back. See question 1.
- **Save on a bulletin deleted on another device.** If this page has already heard, Save shuts the box and the changes are gone. If not, Save says "That bulletin is no longer there." and keeps them, but a second Save loses them. They can't be got back.
- **Signing out** with one half written, or one waiting to be put back. It is wiped, and the warning about unsent work doesn't count it. It can't be got back. (When the sign-in ends by itself it stays for that teacher, since 2026-12-30.)
- **Post before a chosen file has become a chip.** The words go without the file, and nothing says so. Nothing is lost for good: press Edit and add the file again.

**Other bugs today, not to copy:**

- Names picked to remind are lost when anything on the page changes, such as a student opening the bulletin. The button goes back to Remind All.
- After reminding a few, the button is gone until the list is shut and opened again, so the rest can't be reminded.
- Post or Save goes grey and doesn't say why: for a last day before today, a link name over 200 characters, an edit left empty, or old and new files past 20 pages together.
- An edit that adds two files, where the second doesn't go up, keeps both in the box. Save again adds the first a second time.
- An edit saved with no connection greys the whole box, Cancel too, until the connection is back.
- A problem with a file, found after a change of class, is said in the other class's box.
- In the edit window's tag list, the rows can't be reached by keyboard. Choosing one draws the list again, which clears its search.
- Closing the edit window on Observations leaves the keyboard nowhere, because its card has been drawn again. The same after a delete.
- An observation written with no connection takes the day it reaches the server. One from Friday, sent on Monday, moves to Monday at the next load. A follow-up keeps its own day.
- Opened with no connection, the page says bulletins could not be read, or stays blank, and hides those waiting to be sent. One posted then seems to vanish.
- A concern deleted with Undo still showing counts in Open Concerns until the message goes.
- Help on the Bulletins page is headed Dashboard and lists the Dashboard's articles.
- A link to an observation past the newest 50 finds nothing. Nothing in the app makes one today.
- After Add, Shift-click starts from nobody, so the students still shown as picked are dropped.
- Small words: "Over by 1 characters" and "1 Have No Card Yet".

## The Size of It

Counted with `wc -l` on 2026-12-23.

| Part                                        | TypeScript   | Lines      |
| ------------------------------------------- | ------------ | ---------- |
| The Observations page, its bar and its list | 4 files      | 2,024      |
| Its cards and follow-ups                    | 2 files      | 1,068      |
| The note box                                | 1 file       | 1,845      |
| My Sentence Starters                        | 1 file       | 431        |
| The Bulletins page                          | 5 files      | 2,087      |
| Bulletins' data                             | 5 files      | 2,222      |
| Observations' data                          | 1 file       | 1,451      |
| View as Student                             | 1 file       | 142        |
| **All of it**                               | **20 files** | **11,270** |

- **Styles:** `bulletins.css` 841, `observations.css` 732 and `obs-capture.css` 1,139, or 2,712 lines. My Sentence Starters' are in `teacher/dashboard.css`.
- **The build plan** says 6,300 for this stage. That is about the pages without their data.
- **Not counted:** `shared/data-bulletins-queue.ts` (890), which only the phone app loads.
- **Already built:** the note box, 3,198 lines in `features/observations/` with its tests, and in Swift. The iPhone app has the feed, the edit sheet, follow-ups, the composer and most of Bulletins.
- **Lines in this list:** 262, of which 48 have no test at all.

## The Order to Build

Observations first: its box is built. Each slice is useful by itself.

### 1. The Feed, to Read

- **Lines:** A, B1 to B5 and B9 to B12, E, F1 to F8 and F12, and D1 to D4.
- **In the door already:** tags, the learning map, the students, and the notes on one assessment.
- **Missing from the door:** all of a class's observations, with their day, links, tags, follow-ups, private and quoted; days since each student was last observed.
- **`ui/`:** has the search box, the segments and the class list. New: the observation card, which the student page needs too.

### 2. Writing on the Page

- **Lines:** C, and L8. The box is built; it needs a form that sits open with nobody chosen, and to follow the class list.
- **In the door already:** everything it saves.
- **Mac:** write one from any page with ⇧⌘O, as the build plan says.

### 3. Changing One

- **Lines:** G, J and F13.
- **Missing from the door:** edit and delete an observation, with Undo.
- **`ui/`:** has the window and the Undo message.

### 4. Follow-Ups, Concerns and Filters

- **Lines:** H, B6 to B8, the rest of D, and F9 to F11.
- **Missing from the door:** add, change and delete a follow-up; whether a concern is open.
- **`ui/`:** New: the filter panel with three columns, if the Gradebook's can't be used.

### 5. My Sentence Starters

- **Lines:** K.
- **In the door already:** the starters by use, and adding one.
- **Missing from the door:** the teacher's own order, Times Used, change, move and delete.

### 6. Bulletins, to Read and Write

- **Lines:** M, N, P, S, T, Q1 to Q7, and R1, R3, R4 and R7 to R11.
- **Missing from the door:** all of it. There is no bulletins file yet. `shared/data-bulletins.ts` is split here (`docs/plans/data-split-map.md`).
- **`ui/`:** New: the bulletin card, a switch, a date field. The Dashboard's card can use the first.
- **Mac:** write one from any page with ⇧⌘B.

### 7. Files on a Bulletin

- **Lines:** Q8 to Q14, R2, R5, R6, R12 and R13.
- **Missing from the door:** making pages from photos and PDFs, sending them, and showing them.

### 8. Changing One, and Who Has Seen It

- **Lines:** U, V, W and X.
- **Missing from the door:** edit, pin, delete, who has seen it, and Remind.

L is checked with slices 1 to 5, and X with 6 to 8.

## Questions for Colin

Answered on 2026-12-23, with the same numbers: `docs/decisions/2026-12-23-how-the-other-pages-work.md`, "Observations and Bulletins".
