# The Door

`data-api/` is the only way a new screen reads or saves anything (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`). Behind it is the data layer and grade math the app has always had, in `shared/`. React imports it. The Mac and iPad app runs it in Apple's JavaScript engine, as `FullVisionDoor` (`scripts/teacher-pack/door.mjs`).

| File                                                         | Holds                                                                                                                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open.ts`                                                    | Starting, opening a class, Demo Mode                                                                                                                                                  |
| `classes.ts`, `students.ts`, `assessments.ts`, `grades.ts`   | Reads                                                                                                                                                                                 |
| `readClassState` (`classes.ts`)                              | Whether a class has loaded, for every page. Only `here` lets one say there is none; the other four can't                                                                              |
| `classDetails.ts`                                            | Every class, archived ones too, read without opening it: its details, and saving what is typed there                                                                                  |
| `competencies.ts`                                            | The competencies in their folders, and the modules                                                                                                                                    |
| `overall.ts`                                                 | The Gradebook's Overall column and Class Average row                                                                                                                                  |
| `figures.ts`                                                 | A class's grades as its spreadsheet takes them, for the Gradebook's Export (the web only, so far)                                                                                     |
| `printGrades.ts`                                             | What Print Grades prints of a class, and how the teacher last printed it (the web only, so far)                                                                                       |
| `waiting.ts`                                                 | Work to grade, grades to return and questions: a class's, and a cell's                                                                                                                |
| `columns.ts`, `rowGrades.ts`                                 | The Competencies view's columns, and what each of its cells shows                                                                                                                     |
| `gradebook.ts`                                               | How the teacher keeps the grid: newest first, rubrics, and its two edges                                                                                                              |
| `typed.ts`                                                   | A score typed into the grid or cleared, and why it can't be saved                                                                                                                     |
| `card.ts`                                                    | What the card on a student's name says                                                                                                                                                |
| `undo.ts`, `blanks.ts`, `rowMarks.ts`                        | Taking back the last change; marking a column's blank cells, or a student's row, Missing or Excused                                                                                   |
| `results.ts`, `resultRows.ts`, `scoreSpread.ts`, `copies.ts` | Class Results: an assessment's average, spread and lists; by rubric or competency; on points; in other classes                                                                        |
| `benchmark.ts`                                               | A reading benchmark's windows, and who moved                                                                                                                                          |
| `returns.ts`                                                 | Returning a piece of work's grades, and taking them back (one student's waits, to be undone)                                                                                          |
| `marks.ts`                                                   | A student's mark on one assessment: reading and saving                                                                                                                                |
| `observations.ts`                                            | Adding an observation, with its tags and links; sentence starters and a class's own tags                                                                                              |
| `classObservations.ts`                                       | Everything noticed in a class, by the class's own days (the web only, so far)                                                                                                         |
| `useUncovered.ts`                                            | Which private notes the teacher is showing (the web's screens)                                                                                                                        |
| `addWork.ts`                                                 | Work a teacher adds for many students: who it can be added for, what each has in, whose name a file has, and a file made into pages (that last on the web only). Nothing is saved yet |
| `changes.ts`                                                 | The one signal that something changed                                                                                                                                                 |
| `saving.ts`                                                  | What the sync dot shows; no internet; keeping a new release out while typed words are unsaved (the web only)                                                                          |
| `updated.ts`                                                 | The card for a copy too old to save, by today's own rules (`shared/app-old.ts`; the web only)                                                                                         |
| `iconCount.ts`                                               | The App Icon Count: its switch, and loading every class so each is counted (the web only)                                                                                             |
| `access.ts`                                                  | What the person signed in may do in a class                                                                                                                                           |
| `ids.ts`, `check.ts`                                         | An id type for each kind of thing; checking what the data layer gives                                                                                                                 |
| `signIn.ts`, `account.ts`                                    | Signing in and making an account (the web only); who is signed in, and signing out                                                                                                    |
| `accountChanges.ts`                                          | Changing the teacher's own name, email and password, and hearing of a change made in another tab (the web only)                                                                       |
| `allMyData.ts`                                               | Download All My Data: the Excel file of every class, made by `shared/all-my-data.ts` (the web only; loaded when asked for)                                                            |
| `report.ts`                                                  | Report a Problem: a report, sent as a save is, and whether the server has it                                                                                                          |
| `layer.ts`                                                   | The one file that imports `shared/`                                                                                                                                                   |

## How It Works

- **Reads** are plain functions that answer at once from what is on the device. The same read gives the same object back until its own answer changes, whatever else does, so React can compare them. A component reads with `useDoor(() => readStudents(classId, 'lastName'))` (`useDoor.ts`). A count over a whole class waits for typing to rest (`useRest`), so a score shows at once.
- **Saves** answer at once: saved, or why not (`Refusal`). The outbox does the sending, and `readSaving()` says when the server has it. A screen never waits for the server.
- **Demo Mode** opens only in a page or engine that has opened nothing yet. Anything already read stays in memory, real students included.
- **`onChange`** hears of every change, whoever made it: this screen, another tab, the server. Changes made together are told once. It says whether data changed, whether the saves moved, and which new items got their real id.
- **Signing in** in `signIn.ts` is the web's alone, so `door.mjs` leaves it out. The Mac signs in as the iPhone app does ("On the Mac"). Each step answers where the teacher goes next (`SignInStep`) and what to say; the page follows it. Emails, Google and Sign Out all come back to `/login.html`, as they do today, so nothing at the server changes. Signing out and leaving Demo Mode first answer with what would be lost, and do it only when asked again with `force`.
- **Access.** No screen assumes the teacher owns the class. It asks `may(classId, 'edit')`. The answer is always yes today, and every save asks too. When classes can be shared, only `access.ts` changes.

## Adding to It

The door grows with each page, because the rules fail unused code. A page adds what it reads and saves, in the file for that subject:

1. Export the `shared/` function from `layer.ts`.
2. Wrap it. Take what it gives as `unknown` and build the door's own type with `check.ts`. Use `kept` for a read. A save asks for its `refusal` first.
3. Add it to `scripts/teacher-pack/door.mjs` for the Mac, run `node scripts/door-swift.mjs`, and add it to `tests/door.test.js`.

Every value must cross to Swift as JSON: no `Map`, `Set` or `Date`.

## On the Mac

There is no page, so `scripts/teacher-pack/window.mjs` stands in for what the data layer touches of one, and `host.mjs` for the network and sign-in. The app has to:

- say when the internet comes and goes (`FullVisionTeacher.setOnline`), and say so once as it starts;
- say when its window is shown again, so the class is checked for news;
- say when the teacher's token is renewed (`FullVisionTeacher.sessionChanged`), so saves that waited for one go;
- hold a line open to the server for live changes from other devices (`FullVisionHost.live`, `Engine+Live.swift`). The web's own `supabase-js` listens on it (`scripts/teacher-pack/live.mjs`), so what a change does is the same as on the web page. The iPhone app has none and reads again when it opens.

The app keeps the session, in the Keychain, and asks Supabase Auth itself (`TeacherKit`'s `Account` and `Auth`, which the iPhone app uses too). The door does the rest: `readDeletionDay` and `restoreAccount` after signing in, `openSignedIn`, and `signOut`, which first says what would be lost. When the server ends a session, `forgetClasses` removes the classes kept on the Mac, and unsent changes stay for that teacher's next sign-in. Every sign-in and sign-out gets a fresh engine. The old one is stopped first, so nothing still on its way is written. Demo Mode has a store of its own, so trying it never touches a teacher's classes or unsent changes.

Swift asks the door through `Door` (`ios/TeacherKit/`). Its types and calls are made from `data-api/` by `node scripts/door-swift.mjs`, and a test fails when they are out of date. So a read or save given to the Mac must name the type of everything it takes and gives. `bash ios/test-mac.sh` runs the door in the Mac's own engine.

**Page rules** cross the same way, so the Mac and the web can't drift apart. `scripts/teacher-pack/rules.mjs` packs the rules a Mac screen asks (`FullVisionRules`), and Swift asks them through `door.rules` (`Rules`, made into `Rules+Made.swift` by the same script). A page that draws many things at once gets one rule that answers the whole screen: the Gradebook's is `readSheet` (`features/gradebook/model/sheet.ts`), which gives every row, column, word and spoken label for the choices the teacher made. A page's labels and tips live in its `model/labels.ts`, which the web imports and the script makes into `Rules.<Page>Labels`. No Swift screen works out a grade, a count, an order or a word.
