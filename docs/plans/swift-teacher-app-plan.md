# The Teacher Phone App in Swift

A native iPhone app for teachers, beside the phone page (`teacher-mobile/`), not in place of it. iPhone only: an iPad app will be more like the desktop app than the phone, so it is designed later from `teacher/`, not stretched from this one (Colin, 2026-12-19). Planned with Colin on 2026-12-19, from what building the students' app taught (`swift-student-app-plan.md`, `docs/status/student-iphone-app.md`). Nothing is built.

`docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md` still holds for the web. This is a second app, as the students' is.

## Decided First

1. **Grade math.** Not yet decided. A teacher grades offline and expects the student's summary to change at once, so the server can't be the only one doing the math. The pick: the app runs the web's own `shared/calc.ts` in Apple's JavaScript engine (JavaScriptCore), so it stays the only place a grade is worked out and works offline. The other choice is results worked out by the server, as `student-submit` does for students, which fails offline. Grade math is never written again in Swift. **Needs Colin's call before Stage 1.**
2. **Scope.** The phone page's features first: its tabs Students, Observe, Grade and Bulletins, with Sign In, Add Work and Settings (`docs/status/teacher-iphone-app.md`; `tab-room.ts` and `tab-slide.ts` are the tab bar's, not screens). A desktop feature comes later, one at a time, only when Colin asks.

## The Stages

Each ends with something Colin can hold and test in the simulator. A stage is a few pull requests, related screens together.

| Stage              | What gets built                                                                                                                                                                           | Done when                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 0. The List        | Every screen, button and server call of `teacher-mobile/`, read by a script; every server change the app needs                                                                            | Each row has its screen, its call, Demo Mode and offline                                        |
| 1. Foundations     | The contract, sign-in, Face ID, the offline queue, the grade-math bridge, Demo Mode, the fake server, Handoff, the required CI check                                                      | A mark saved offline in Demo Mode survives a restart                                            |
| 2. Grade           | The card stack, levels, comments, photos with PencilKit markup, kept files in Quick Look, quizzes, audio comments, revisions, Take Back, Shake to Undo, the App Icon Count                | A class's work is graded on the phone on bad Wi-Fi, nothing lost                                |
| 3. Students        | The list, the student card, the student's page with its competency sparklines, Spotlight                                                                                                  | The phone and the web show the same results for every student                                   |
| 4. In the Room     | Observe and Sweep, spoken observations                                                                                                                                                    | One lesson is run from the phone                                                                |
| 5. Bulletins       | Write, edit, pin, who has seen it                                                                                                                                                         | A bulletin written on the phone reaches students                                                |
| 6. Add Work        | Scanning a class's papers and splitting them by student, names and sticker codes read from the pages, Share into FullVision, uploads as Live Activities                                   | A stack of paper becomes each student's pages                                                   |
| 7. Outside the App | New Observation from Control Center, the Lock Screen, the Action Button and Siri; the To Grade and Not Observed widgets; returns as Live Activities; the Teaching Focus filter; help tips | A teacher observes without opening the app, and each piece works in Demo Mode                   |
| 8. Notifications   | Apple's push beside the web's: the App Icon Count with the app closed, and notices for work handed in, a revision sent, short answers to assess, groups asking and a question on feedback | A student hands in on the web and the locked phone shows it, with no name passing through Apple |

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

## Beyond the Web Page

Colin, Dec 19 2026: all fourteen of Apple's parts the web page can't use are in (`docs/decisions/2026-12-19-teacher-app-apple-features.md`; what each is: `docs/plans/swift-teacher-app-apple-parts.md`, Part 3). Each is built in the stage that owns its screen, and works in Demo Mode like everything else:

- **Stage 1:** Face ID to open the app, off until the teacher turns it on (13). Handoff: each screen says where it is, so the Mac offers fullvision.ca at the same place, in place of Switch to Desktop (7).
- **Stage 2:** Mark Up with PencilKit (4). Quick Look for every file kept as it is (3). Shake to Undo the last marking (9); a mark put back changes a grade, so that pull request waits for Colin's review (CLAUDE.md rule 2).
- **Stage 3:** a sparkline for each competency's change on the Profile, redrawing only what the phone page shows (10). Spotlight finds a student by name, kept on the phone and emptied at Sign Out (8).
- **Stage 4:** speak an observation, written out on the phone by `SpeechAnalyzer`, nothing sent to Apple (1).
- **Stage 6:** the name on each scanned page read on the phone and suggested, and the desktop's sticker codes read by Vision (5). Share into FullVision from any app (11). A class's pages going up as a Live Activity (6).
- **Stage 7:** New Observation from Control Center, the Lock Screen, the Action Button and Siri, and a widget of who hasn't been observed this week (2). Return N as a Live Activity (6). A Teaching Focus filter that opens the class being taught (12). A handful of help tips with TipKit, each shown once (14).

## Notifications, the App Icon Count and Widgets

Colin, Dec 19 2026: in (`docs/decisions/2026-12-19-teacher-app-notifications.md`). What the web already has: `badge-push` (`supabase/functions/badge-push/`, `migrations/2026113002_app_icon_push.sql`) works out each teacher's To Grade every 2 minutes and sends it by Web Push as `{count}` and nothing else, so no name, class or title leaves Canada. The app keeps that rule.

- **The App Icon Count (Stage 2).** The app sets the number itself (`setBadgeCount`) whenever To Grade changes, from the same count the Grade tab shows (`GraderWork.classWorkCounts`), and at each Background Refresh. Settings' App Icon Count switch asks iOS once, the first time it is turned on.
- **Widgets (Stage 7)**, drawn from what the app last read, kept in its App Group as the students' widgets are (`ios/Shared/Glance.swift`): **To Grade**, small (the count) and medium (the three assessments with the most waiting, each opening the grader on it), and on the Lock Screen (the count); **Not Observed This Week** (names; a tap opens Sweep on them); **Groups Asking** when any are. Names show, as everywhere in the app.
- **Push (Stage 8).** Needs, before its screen:
  1. `push_subscription` takes an APNs device token beside a Web Push endpoint, and `save_push_subscription` takes the token (a migration, tested on a branch).
  2. `badge-push` also sends through APNs, with a key from Colin's developer account kept as a function secret: a badge-only push `{aps: {badge: N}}`, silent, when the number goes up with the app closed.
  3. A notice is a push carrying only its id and kind. The app's Notification Service Extension, on the phone, asks the server for its words with the teacher's own session and shows them ("6 handed in Light Refraction Lab"). Names and titles reach the phone from Canada only, never through Apple's servers. A notice it can't read shows "New work in FullVision".
  4. The notices, each its own switch in Settings, all on: **Work Handed In** (one notice per assessment, gathered over 10 minutes), **Revision Sent**, **Short Answers to Assess**, **Groups Asking**, **A Question on Feedback**. No hours of the app's own (Colin, Dec 19): a notice goes when its event happens, and the iPhone's Focus, Do Not Disturb and Scheduled Summary decide when it shows. A tap opens the screen it is about.
  5. A notice is never sent to the web page: the web keeps the count alone (Colin, Nov 30: push is for teachers only).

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

- **Remind These 8:** needs a server change; the teacher's notifications (Stage 8) don't reach students, so it would need the students' app's too.

## Before App Review

- **Sign in with Apple** beside Continue with Google (Colin, Dec 19: yes, and later, not in Stage 1). App Review's guideline 4.8 asks for it, so it is done before the app is sent, not before any stage. It needs, in order: Apple turned on in Supabase Auth (a Services ID and key from Colin's developer account); Continue with Apple beside Continue with Google on `login.html` and `teacher-mobile/index.html`, so an account made in the app opens on fullvision.ca; FullVision's sending address registered with Apple, so sign-in emails reach a teacher who hid their address; then Apple's button (`SignInWithAppleButton`) in the app.

## Traps From the Students' App

- The simulator has no speech model; transcripts need a real iPhone.
- App Groups (share sheet, widgets) need Colin's developer account on a device.
- The simulator's Files picker reads one of several `File Provider Storage` folders: the one already holding a file.
- A pull request can merge before its last pushes: check it is still open before pushing more.
- A change to shared web code breaks the tests that pin the released screens (`e2e/fixtures/send-released/`).
