# The New Data Layer

What the screens read and save through, on the new database (`database/`), live since December 29 2026. They reach it only through `door/` (`docs/data-api.md`). The design's decision is `docs/decisions/2026-12-26-a-new-data-layer-and-database.md`.

- `change.ts`: what a change is, and what the server is sent and answers.
- `view.ts`: the server's copy with the waiting changes laid over it.
- `aside.ts`: a change the server can't take: how it is told from the server's own trouble, what waits with it, when it is let go.
- `changes.ts`: the one list of waiting changes and the one sender. Every part of the app saves through it.
- `things.ts`: everything of a class that isn't a mark: the class and its settings, categories, units, courses, folders and competencies. `fields.ts` lists what each holds, with `work-fields.ts` for students' work; the database's list is `database/tables/095-field.sql`.
- `no-school.ts`: a class's No School days, and the dates each one moved.
- `students.ts`: a class's students. Each is a person, kept once for the teacher, in a place in the class.
- `stickers.ts`: the codes on students' sticker sheets, which name their papers in a scanned pile.
- `assessments.ts`: a class's work, Drafts and quizzes too, and what the marks need to know of each piece. `quizzes.ts` has a quiz's questions.
- `handins.ts`: work handed in, and Add Work, Replace, Handed In on Paper and Unsubmit. `files.ts` sends its files: this device's copy goes only when the server has the file whole.
- `handouts.ts`: the files and links given out with a piece of work, and copying them with it.
- `teams.ts`: who works together on a piece: the teacher's pairs and groups, and those students make with a code, with the teacher's OK or No.
- `markups.ts`: marks on that work: ink on a page, comments on writing or a recording. Each is kept by itself.
- `tries.ts`: students' tries at a quiz, what a teacher does to their answers, and Confirm.
- `returns.ts`: Return, Take Back and Return for Revision. `revision.ts` reads what was asked for.
- `reports.ts`: what a student's report says that isn't a mark: the comment and its approval, habits, attendance. `report-fields.ts` lists what is kept.
- `printed.ts`: a copy of each report as it was printed, and which rubrics have gone out. A copy's pages are fetched when it is opened.
- `observations.ts`: what a teacher notices about a student, and the follow-ups. One written about several students is one for each.
- `progress.ts`: a student on one competency (their goal, what they say, a level the teacher set by hand) and their Core Competencies each term. `slot.ts` works out the id of a thing there is only one of.
- `forms.ts`: reflection forms and what students sent. `feedback.ts`: what they say about feedback, and the teacher's one answer.
- `bulletins.ts`: posts to a class. Students see one once every page of its files is stored.
- `own.ts`: a teacher's own starters, sentences, wording and choices, in no class. `note-fields.ts` lists what all of these keep.
- `rubrics.ts`: rubrics, each whole with its rows and boxes. A mark is kept under its row's `origin`, the same in every copy in the class, so a change to a rubric never moves a mark.
- `whole.ts`: saving things that are edited together: only what differs is sent.
- `class-list.ts`: a teacher's classes, opened here or not.
- `each-student.ts`: pair and group work with some rows graded for each student.
- `backup.ts`: a class as one file, and the changes that make a new class of it. `from-rows.ts` reads a backup the old app made, with what `old-file.ts` finds in it that the old app's own reading leaves out. `new-ids.ts` gives both their new ids, the work's in the order it was made.
- `store.ts`: where a device keeps both. `browser-store.ts` is the browser's (`at-once.ts` keeps a change safe while it is being written), `memory-store.ts` the tests' and Demo Mode's.
- `app/`: the same files for the iPhone app's pack, which has no browser: the store, Demo Mode's log and a file's hash, over what the app keeps (`app/shelf.ts`; `scripts/new-door.mjs` puts them in place).
- `demo/`: Demo Mode's server, in the page, by the database's rules. The database's own tests are run on it too (`npm run test:demo-server`), so a rule changed in one and not the other fails.
- `student-page/`: what a student's page would be sent, for Preview as Student.
- `grades/`: every grade a teacher sees, by the rules of `shared/calc.ts`, which the student page keeps (`docs/decisions/2026-12-27-grade-code-rewritten.md`): a rule changed in one is changed in both. Nothing else in `layer/` works out a grade.
  - `for-class.ts`: where a screen starts. `gradesOf` gives a class's grades as they are now; when anything changes, ask again.
  - `grades.ts`: a student's levels, overall, course % and letter, each worked out once. The same class can be asked as a report has it, as returned, or with a setting tried and not saved.
  - `scale.ts`, `marked.ts`, `piece.ts`, `evidence.ts`: from the scale, to a mark, to one piece, to a competency.
  - `overall.ts`, `cell.ts`, `column.ts`, `results.ts`, `worth.ts`, `over-time.ts`, `reading.ts`: what the screens show of them. `words.ts` writes them out.
  - `quiz-key.ts`, `quiz.ts`, `quiz-scores.ts`: an answer against its key, a try, and the scores a quiz suggests.
- `marks.ts`: marks as a screen gives them. One press is one change and one step to undo, however many it reaches.
  - `work.ts`: what it needs to know of the work. `limits.ts`: what may be given, and why not.
  - `group.ts`: who else a press reaches on pair and group work. `press.ts`: a press as it is put together.
  - `steps.ts`: the steps to undo and redo.

A change comes off the list only when the server has answered for it. One that put files in and was refused is kept beside it, with why, until the teacher has dealt with it. No answer, a fault or being signed out all mean: send it again.

An error of the server's own that is about what was sent is different (`aside.ts`). The changes are sent in halves until the one at fault is found, the rest go in, and that one is set aside. It stays on the device and on screen, the sync dot says so, Sign Out counts it, and it is tried again at each opening, every ten minutes and when the dot is pressed. Whatever needs it (a mark for a student it makes, its Undo) waits with it. It is let go only when later changes made here have set everything it set. Tried again, it goes as a device of its own with its own time, so it never comes back over a newer mark, and it isn't shown over one either.
