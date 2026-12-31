# Saves Against a Real Database

The new web app, signed in, saving to a real database that is **not the live one**. Each test works the app's own screen, so the request is the shape the app sends, and reads the saved value back from the database, never from the screen.

They exist because a stand-in server says yes to anything. Twice it passed while the live database refused the save: students could not hand in work (Dec 10 2026), and no printed report's copy was kept for six weeks.

```bash
npm run test:saves                      # all of them
npm run test:saves -- -g "typed score"  # one
FV_CPU=4 npm run test:saves:new -- phone-markup --repeat-each=15  # over and over, the browser four times slower
```

## Where It Saves

A throwaway PostgreSQL 17 on this computer, rebuilt from the repo and gone after the run. Nothing needs a key or the internet. PostgreSQL's programs come from Postgres.app, or the folder `PG_BIN` names. `where.js` refuses to start on the live project.

The database is the real structure, with every function, rule and grant, so what it refuses is refused here. Only the web server in front of it is made up (`local-api.js`: sign-in, and calls to functions and tables). A request it doesn't know fails the test.

The class is made up too (`seed.sql`): one teacher, four students, three assessments.

`student.js` opens a student's phone beside the teacher: the real student page (`s/`), signed in with a card, answered by its real server function on the same database. `quiz.spec.js` uses it to take a quiz from the teacher making it to the printed scores, `reflect.spec.js` a reflection from its questions to its answers, and `groups.spec.js` work done in groups the students make with a code, a recorded podcast included. `files.js` stands in for the file storage. It keeps a teacher's own upload (`add-work.spec.js`) only where the database's own rule lets them put it.

`offline.spec.js` makes marks with no internet, closes the app and opens it again, makes an assignment and marks it the same way, and settles one mark between two devices. `students.spec.js` withdraws a student, re-enrols them, and deletes one for good.

## On the New Data Layer

`npm run test:saves:new` runs the same tests, their steps and answers unchanged, on the app built on `layer/`, saving to the new database (`database/`). `new/` holds what differs: the class made on the new layer (`seed.js`), the new database's marks under today's table names (`todays-names.sql`), and what a test does to the database itself (`as-today.js`). On the new layer a class opens as the device last had it and hears of other devices a moment later, so `page.goto` to a class waits for that news (`waitForNews` in `saves.js`): the steps were written for today's app, which waits for the server. What a teacher does before the news is not covered by these tests. Each layer builds into a folder of its own and has its own port, so both runs can go at once.

## In GitHub

`.github/workflows/real-saves.yml` runs after a merge to main, nightly and by hand, never on a pull request, and is not a required check. It needs no keys. It has two halves, side by side, each with its own machine and database, and is green only when both are: `live-app` is `test:saves:new`, the app fullvision.ca serves, and `old-app` is `test:saves`, the one it replaced. Each half runs to its end whatever the other does. A failure opens or updates that half's own issue, naming the tests: `real-saves-failing` for the live app, `real-saves-old-app-failing` for the old one.

## Adding a Test

Only for a save where a grade, a comment or a student's work could be lost. Give it a value new to the run, read it back with `database.rows`, and see it fail once with the save broken. `saves.onSave` stands between the page and the database, for a save that is refused, slow or sent twice. `otherDevice()` opens the same teacher's second window, with nothing kept on it; one save from another device can also be `database.call`.

No test marks Dev Elm's work in the shared class: `reports.spec.js` prints his report, and a grade not returned makes Print ask first. Type on Ada, Ben or Cleo, or on work of the test's own.

A test that changes a class's settings, students or levels makes a class of its own (`own-class.js`, new layer only), with students no other file names, and `leavesNothing(test)` takes it away after the file. `heard(page, class)` waits until a page has sent all it had in a class and taken in what is new.

A proof (`npm run prove`) whose fault is in `data-api/` or `layer/` is made, and replayed, with `FV_LAYER=new` before the command: the other layer never runs that code.

## Checks of the Live Site

`e2e-live/new-site.spec.js` checks fullvision.ca itself after each release and each night (`.github/workflows/live-site.yml`; "Live
checks" in `docs/testing.md`). To run it on a Mac: `npx playwright test --config=playwright.live.config.js`.

It signs in to a test account of its own in `gradebook-prod`, with a made-up class it makes and deletes. One run at a time:
nobody runs it at 10:30 UTC. It reads `TEST_USER_EMAIL` and `TEST_USER_PASSWORD` from `.env` at the root of the repository,
which git ignores, or from the repository's secrets on GitHub, and skips without them.
