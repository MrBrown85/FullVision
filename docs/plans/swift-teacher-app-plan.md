# The Teacher Phone App in Swift

A native iPhone app for teachers, beside the phone page (`teacher-mobile/`), not in place of it. iPhone only: an iPad app will be more like the desktop app than the phone, so it is designed later from `teacher/`, not stretched from this one (Colin, 2026-12-19). Planned with Colin on 2026-12-19, from what building the students' app taught (`swift-student-app-plan.md`, `docs/status/student-iphone-app.md`). Nothing is built.

`docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md` still holds for the web. This is a second app, as the students' is.

## Decided First

1. **Grade math.** Not yet decided. A teacher grades offline and expects the student's summary to change at once, so the server can't be the only one doing the math. The pick: the app runs the web's own `shared/calc.ts` in Apple's JavaScript engine (JavaScriptCore), so it stays the only place a grade is worked out and works offline. The other choice is results worked out by the server, as `student-submit` does for students, which fails offline. Grade math is never written again in Swift. **Needs Colin's call before Stage 1.**
2. **Scope.** The phone page's features first: its tabs Students, Observe, Grade and Bulletins, with Sign In, Add Work and Settings (`docs/status/teacher-iphone-app.md`; `tab-room.ts` and `tab-slide.ts` are the tab bar's, not screens). A desktop feature comes later, one at a time, only when Colin asks.

## The Stages

Each ends with something Colin can hold and test in the simulator. A stage is a few pull requests, related screens together.

| Stage          | What gets built                                                                                                    | Done when                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| 0. The List    | Every screen, button and server call of `teacher-mobile/`, read by a script; every server change the app needs     | Each row has its screen, its call, Demo Mode and offline         |
| 1. Foundations | The contract, sign-in, the offline queue, the grade-math bridge, Demo Mode, the fake server, the required CI check | A mark saved offline in Demo Mode survives a restart             |
| 2. Grade       | The card stack, levels, comments, photos with markup, quizzes, audio comments, revisions, Take Back                | A class's work is graded on the phone on bad Wi-Fi, nothing lost |
| 3. Students    | The list, the student card, the student's page                                                                     | The phone and the web show the same results for every student    |
| 4. In the Room | Observe and Sweep                                                                                                  | One lesson is run from the phone                                 |
| 5. Bulletins   | Write, edit, pin, who has seen it                                                                                  | A bulletin written on the phone reaches students                 |
| 6. Add Work    | Scanning a class's papers and splitting them by student                                                            | A stack of paper becomes each student's pages                    |
| 7. iPhone Only | Each on Colin's word: Pencil markup, widgets, Live Activities for uploads, Siri and Shortcuts, notifications       | Colin picks which                                                |

## Stage 0: The List

- A script reads `teacher-mobile/` and lists every screen, button and server call (`scripts/feature-inventory.mjs --teacher`, its list in `docs/status/teacher-iphone-app.md`); each becomes a row checked off as it is built. Building the students' app found its gaps late (whose rows, Choose a File, Show My Script, Word and Office files); this finds them first.
- Every server change the app needs is listed, made and applied before its screen. Edge function deploys go to Colin as one batch.

## Stage 1: Foundations

- **The contract:** every database call the phone makes, written down and made into Swift types by Apple's generator, and tested against the rebuilt database (`tests/db`), as the students' contract is tested against `student-submit`.
- **Sign-in:** the ways the web offers, the session kept in the Keychain.
- **The offline queue,** built and tested before any screen: every save kept on the phone until the server has it, one request id on every try (`p_idempotency_key`), the time each change was made on every save (the newer mark wins, `docs/decisions/2026-12-18-newer-mark-wins.md`), a local id re-keyed to the server's (CLAUDE.md rule 6), and a failure shown only on the sync dot (rule 5).
- **One store:** the class copies and the queue in one database file the system never empties, protected while the phone is locked. Nothing kept only on the phone: every piece of teacher data is the server's, and the phone keeps a copy (`docs/status/device-only-to-server.md`).
- **The grade-math bridge:** proved against `tests/fixtures/golden-grades.json`, so the phone and the web give the same grade every time.
- **Demo Mode:** made from `shared/seed-data.js` by a test, as the students' app's sample is, so the two never differ. Every feature works there.
- **The fake server,** built on the Demo server, for tests.
- **CI:** the app's check is required on `main` from its first pull request. Files kept small from the start (400 lines a file, 250 a type, 50 a function), enforced by SwiftLint.

## Better Than the Web

What the phone page does less well, and the app does from the start:

- **Saved work that can't be lost.** The web moved its queue and class copies from localStorage (5 MB for the whole site) to IndexedDB, and a page that can't read its queue may send an older mark over a newer one (`docs/status/outbox-in-indexeddb.md`). The app's one store can't be emptied by the browser.
- **Opens offline every time,** with no page cache to wait on.
- **Apple's own parts** for what the web built by hand: the card stack, pull to refresh, the tab bar, keeping the screen on, the scan splitter.
- **The board photo squared up** by Apple's document scanner (`docs/status/phone-new-look.md` says the web needs a new library for it).
- **Audio comments** recorded and played with AVFoundation, as the students' app records.
- **Pencil markup** on student work.
- **Help made from the real screens** at the start, not pictures that go out of date.
- **Clean code from day one:** small files, one owner for each piece of data, nothing on a shared global table.

Not wanted: hiding or blurring names or grades, in the app switcher or anywhere else (Colin, 2026-12-19).

## For Colin to Decide When It Comes Up

- **Notifications:** work handed in, a revision sent, a quiz to check. Which, if any.
- **Face ID** to open the app.
- **Undo Last Marking:** never built on the web, because Missing and Excused change grades and need Colin's review. Shake to undo would suit the phone.
- **Remind These 8:** needs a server change; with notifications it could remind those students directly.

## Traps From the Students' App

- The simulator has no speech model; transcripts need a real iPhone.
- App Groups (share sheet, widgets) need Colin's developer account on a device.
- The simulator's Files picker reads one of several `File Provider Storage` folders: the one already holding a file.
- A pull request can merge before its last pushes: check it is still open before pushing more.
- A change to shared web code breaks the tests that pin the released screens (`e2e/fixtures/send-released/`).
