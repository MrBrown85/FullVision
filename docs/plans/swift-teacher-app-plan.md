# The Teacher Phone App in Swift

A native iPhone app for teachers, beside the phone page (`teacher-mobile/`), not in place of it. This plan is the iPhone part of one teacher app for iPhone, iPad and Mac (Colin, 2026-12-20; `docs/decisions/2026-12-20-one-teacher-app-iphone-ipad-mac.md`). The iPad and Mac share large screens designed from `teacher/`, not stretched from these, and get a plan of their own. Planned with Colin on 2026-12-19, from what building the students' app taught (`swift-student-app-plan.md`, `docs/status/student-iphone-app.md`). Stage 0 is done (PR 2854); nothing else is built.

`docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md` still holds for the web. This is a second app, as the students' is.

## Decided First

1. **Grade math runs on the phone** (Colin, Dec 19; `docs/decisions/2026-12-19-teacher-app-grade-math.md`). The app runs the web's own `shared/calc.ts` in Apple's JavaScript engine (JavaScriptCore), with the rest of the data layer (7), so it stays the only place a grade is worked out, the phone and the web always agree, and grading works offline. Grade math is never written again in Swift. The app carries a copy; from Stage 9 on, when online, it also fetches the current one from fullvision.ca, checks it against `tests/fixtures/golden-grades.json` on the phone, and uses it only if every grade matches.
2. **Scope.** The phone page's features first: its tabs Students, Observe, Grade and Bulletins, with Sign In, Add Work and Settings (`docs/status/teacher-iphone-app.md`; `tab-room.ts` and `tab-slide.ts` are the tab bar's, not screens). A desktop feature comes later, one at a time, only when Colin asks.
3. **An installed app keeps working when the server changes.** The web changes a server call the day it deploys; an iPhone keeps the app it has until the teacher updates it. So a call the app uses only ever gains optional arguments with defaults, and its answer only new fields. Anything else is a new call beside the old one, and the old one stays until no app in use calls it. A test on every web pull request holds the server to this (Stage 1). If something has to break anyway, the app reads a minimum version at each open (Stage 9, before any other teacher installs it) and below it shows Update FullVision and nothing else, keeping its unsent saves for the updated app to send.
4. **Two apps, one set of shared parts.** The teacher app is its own Xcode project (`ios/TeacherApp.xcodeproj`, `ca.fullvision.teacher`, its own App Group `group.ca.fullvision.teacher`). What both apps use (the look, the Keychain, recording and transcribing, PencilKit marking, the widget and Live Activity plumbing) moves into a local Swift package, `ios/FullVisionKit`, all at once in Stage 1: every part the checklist names, so the stages built side by side never edit the same files. The students' app's tests must still pass after the move. Nothing is copied. The `iphone-app` check builds and tests both apps.
5. **iOS 26 and later,** as the students' app; spoken observations need it. These stages build the iPhone's screens only.
6. **Apple only for now.** Android teachers use the phone web page (`teacher-mobile/`); no Android app, native or wrapped, until Colin asks (Colin, Dec 19).
7. **The web's whole data layer runs on the phone** (Colin, Dec 19; `docs/decisions/2026-12-19-teacher-app-web-data-layer.md`): reads, saves, the offline queue, Demo Mode and the grade math, as the phone page runs them, in JavaScriptCore. Swift draws the screens and supplies storage, the network and sign-in underneath. A screen reads and saves only through it.

## The Stages

Each ends with something Colin can hold and test in the simulator and on his own iPhone; other teachers get the app at Stage 9 (Colin, Dec 20; `docs/decisions/2026-12-20-one-teacher-app-iphone-ipad-mac.md`). A stage is one pull request. Every stage's screens meet the accessibility rules in Stage 1 before it is done.

After Stage 1, Stages 2 to 6 are built side by side, one session each in its own worktree. Each owns its tab's folder (`ios/TeacherApp/Grade/`, `Students/`, `Observe/`, `Bulletins/`, `AddWork/`), and Stage 1 leaves them nothing shared to change: the whole contract, Demo Mode, the frame and every shared part are already in. A stage that needs a shared change keeps it to a line or two that only add, and names it in its pull request; anything larger it asks for first. How a screen is built: `ios/README.md`, The Teachers' App. Stages 7, 8 and 9 follow in order once 2 to 6 are in, since each reaches across every screen.

| Stage              | What gets built                                                                                                                                                                                                                                                    | Done when                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| 0. The List        | Every screen, button and server call of `teacher-mobile/`, read by a script (done, PR 2854); every server change the app needs                                                                                                                                     | Each row has its screen, its call, Demo Mode and offline                                        |
| 1. Foundations     | The whole contract and its test on the web, the shared parts moved into `ios/FullVisionKit`, sign-in, the offline queue, the grade-math bridge, Demo Mode, the fake server, the frame (tab bar, top bar, sync dot, Settings), crash reports, the required CI check | A mark saved offline in Demo Mode survives a restart                                            |
| 2. Grade           | The card stack, levels, comments, photos with PencilKit markup, kept files in Quick Look, quizzes, audio comments, revisions, Take Back, Shake to Undo, the App Icon Count                                                                                         | A class's work is graded on the phone on bad Wi-Fi, nothing lost                                |
| 3. Students        | The list, the student card, the student's page with its competency sparklines                                                                                                                                                                                      | The phone and the web show the same results for every student                                   |
| 4. In the Room     | Observe and Sweep, spoken observations                                                                                                                                                                                                                             | One lesson is run from the phone                                                                |
| 5. Bulletins       | Write, edit, pin, who has seen it                                                                                                                                                                                                                                  | A bulletin written on the phone reaches students                                                |
| 6. Add Work        | Scanning a class's papers and splitting them by student, names and sticker codes read from the pages, Share into FullVision                                                                                                                                        | A stack of paper becomes each student's pages                                                   |
| 7. Outside the App | Face ID; Handoff to the Mac; New Observation from Control Center, the Lock Screen, the Action Button and Siri; the To Grade, Not Observed and Groups Asking widgets; uploads and Return N as Live Activities; help tips                                            | A teacher observes without opening the app, and each piece works in Demo Mode                   |
| 8. Notifications   | Apple's push beside the web's: the App Icon Count with the app closed, and notices for work handed in, a revision sent, short answers to assess, groups asking and a question on feedback                                                                          | A student hands in on the web and the locked phone shows it, with no name passing through Apple |
| 9. Release         | TestFlight for other teachers, the version check, the current grade math fetched, Sign in with Apple, Apple's privacy details, App Review                                                                                                                          | It is on the App Store                                                                          |

## Stage 0: The List (Done)

- `scripts/feature-inventory.mjs --teacher` reads `teacher-mobile/` and lists every screen, button and server call; its list is `docs/status/teacher-iphone-app.md`, each row checked off as it is built. Rerun it with `--swift ios/TeacherApp` at the end of each stage.
- Every server change the app needs is in Server Changes below, made and applied before its screen. Edge function deploys go to Colin as one batch.

## Stage 1: Foundations

- **The contract:** every database call the phone makes, all of it now so the stages after don't edit it, written down (`docs/api/teacher-app.json`, made from `types/database.d.ts` by a script) and made into Swift types by Apple's generator, and tested against the rebuilt database (`tests/db`), as the students' contract is tested against `student-submit`.
- **The contract's test on the web:** `tests/teacher-app-contract.test.js` fails any web pull request that drops a call the app uses, removes or renames an argument, adds one without a default, or takes a field out of an answer (Decided First, 3).
- **The shared parts,** moved from the students' app into `ios/FullVisionKit` in one go: every part the checklist's Reuse lines name. The students' app's tests pass after the move.
- **The frame:** the tab bar with its four tabs empty, the top bar, the sync dot, and Settings with a place for each stage's switches, so each later stage fills only its own folder.
- **Sign-in:** the ways the web offers, the session kept in the Keychain.
- **The engine:** the phone page's data layer packed into one file at each app build (`scripts/build-teacher-pack.mjs`) and run in JavaScriptCore (`ios/TeacherApp/Engine`), with the offline queue, grade math and Demo Mode the web has: every save kept on the phone until the server has it, one request id on every try (`p_idempotency_key`), the newer mark wins (`docs/decisions/2026-12-18-newer-mark-wins.md`), a local id re-keyed to the server's (CLAUDE.md rule 6), a failure shown only on the sync dot (rule 5). Proved against `tests/fixtures/golden-grades.json` in Node and on the phone.
- **One store:** what the data layer keeps, in one SQLite file the system never empties, protected while the phone is locked. Nothing kept only on the phone: every piece of teacher data is the server's, and the phone keeps a copy (`docs/status/device-only-to-server.md`).
- **Demo Mode:** the web's own (`shared/seed-data.js`), so the two never differ. Every feature works there.
- **The fake server:** `tests/helpers/teacher-pack.js` answers the pack's requests in Node; the Swift tests run with no server at all.
- **Crash reports:** Sentry's Apple SDK, in the same Sentry account as the web, in a project of its own made at Stage 9 (Colin, Dec 19). Reports go to Sentry's EU region, so the app scrubs them as `shared/sentry-init.js` does: no names, no work, no ids, nothing a teacher typed, and a test feeds the scrubber every kind of student data, as `tests/sentry-scrub.test.js` does. A failed save still shows only on the sync dot (rule 5).
- **Accessibility,** for every screen from the first: VoiceOver reads every control by its label, text grows to the largest accessibility sizes without being cut off, Reduce Motion is followed, every target is at least 44 points. The UI tests don't run Apple's accessibility audit (Colin, Dec 19: it failed on GitHub's machines and not on ours).
- **CI:** the app's check is required on `main` from its first pull request. Files kept small from the start (400 lines a file, 250 a type, 50 a function), enforced by SwiftLint.

## Beyond the Web Page

Colin, Dec 19 2026: all fourteen of Apple's parts the web page can't use are in (`docs/decisions/2026-12-19-teacher-app-apple-features.md`; what each is: `docs/plans/swift-teacher-app-apple-parts.md`, Part 3). Each is built in the stage that owns its screen, and works in Demo Mode like everything else:

- **Stage 2:** Mark Up with PencilKit (4). Quick Look for every file kept as it is (3). Shake to Undo the last marking (9); a mark put back changes a grade, so that pull request waits for Colin's review (CLAUDE.md rule 2).
- **Stage 3:** a sparkline for each competency's change on the Profile, redrawing only what the phone page shows (10).
- **Stage 4:** speak an observation, written out on the phone by `SpeechAnalyzer`, nothing sent to Apple (1).
- **Stage 6:** the name on each scanned page read on the phone and suggested, and the desktop's sticker codes read by Vision (5). Share into FullVision from any app (11).
- **Stage 7:** Face ID to open the app, off until the teacher turns it on (13). Handoff: each screen says where it is, so the Mac offers fullvision.ca at the same place, in place of Switch to Desktop (7). New Observation from Control Center, the Lock Screen, the Action Button and Siri, and a widget of who hasn't been observed this week (2). A class's pages going up, and Return N, as Live Activities on the Lock Screen (6). A handful of help tips with TipKit, each shown once (14).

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

## Stage 9: Release

Sent to the App Store only on Colin's word, as every release.

- **A real iPhone:** Colin's Apple developer team set in the project, then TestFlight for his own iPhone first: a real-account sign-in, Google sign-in and spoken transcripts tried there. For other teachers when he says, and only once the two below are in.
- **Its own Sentry project,** made in the same account, and the app pointed at it.
- **The version check,** in the first version any other teacher installs: `fullvision.ca/teacher-app.json` holds the lowest version that still works; the app reads it at each open and, below it, shows Update FullVision with a button to the App Store. Raised only when Decided First, 3 can't be kept, which takes a release.
- **The current grade math, alone** (Colin, Dec 19): `shared/calc.ts` and its one import served at fullvision.ca with its version; when online, the app fetches it, runs the golden grades through it on the phone, and switches to it only if every one matches; otherwise it keeps what it has. Allowed by App Review (guideline 2.5.2: code run in JavaScriptCore that doesn't change what the app does). A grade-math change still waits for Colin's review (rule 2), and reaches the phone the day it ships, with no app update.
- **Sign in with Apple** beside Continue with Google (Colin, Dec 19: yes, and here, not in Stage 1). App Review's guideline 4.8 asks for it. In order: the first three Stage 9 rows of Server Changes, so an account made in the app opens on fullvision.ca and sign-in emails reach a teacher who hid their address; then Apple's button (`SignInWithAppleButton`) in the app.
- **Apple's privacy details:** what the app keeps (the teacher's name and email, their classes and students' work), all of it for the app to work, none for tracking or ads; written from the contract, not from memory.
- **App Review's way in:** Demo Mode from the sign-in screen, needing no account, named in the review notes.
- **Export compliance:** standard encryption only (`ITSAppUsesNonExemptEncryption` set to NO).

## Server Changes

Everything the app needs that the server doesn't do yet, in the order the stages need it. Each migration is tested on a Supabase branch first (rule 1).

| Stage | Change                                                                                                                                                          | Kind                                 |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1     | `tests/teacher-app-contract.test.js`, holding the server to the app's calls                                                                                     | A web test                           |
| 1     | `ca.fullvision.teacher://sign-in` added to Supabase Auth's allowed redirect URLs, for Continue with Google in the app                                           | Supabase settings; done Dec 19       |
| 8     | `push_subscription` and `save_push_subscription` take an APNs device token                                                                                      | A migration                          |
| 8     | What happened, kept for notices: work handed in, a revision sent, short answers waiting, a group asking, a question on feedback, each with its teacher and time | A migration                          |
| 8     | A notice's words, read by the phone with the teacher's own session                                                                                              | A migration (a new RPC)              |
| 8     | `badge-push` sends through APNs: the count, and each notice as its id and kind, with an APNs key from Colin's developer account                                 | An edge function deploy and a secret |
| 9     | Apple turned on in Supabase Auth, with a Services ID and key from Colin's developer account                                                                     | Supabase settings                    |
| 9     | Continue with Apple on `login.html` and `teacher-mobile/index.html`                                                                                             | A web pull request; a release        |
| 9     | FullVision's sending address registered with Apple's email relay                                                                                                | Apple developer settings             |
| 9     | `teacher-app.json` on fullvision.ca, the lowest working app version                                                                                             | A web file; a release                |
| 9     | The current grade math alone (`calc.ts` and its one import) and its version served on fullvision.ca                                                             | A web pull request; a release        |

The three calls the list found only by hand (`save_push_subscription`, `delete_push_subscription`, `update_observation_follow_up`) are already on the server.

## Better Than the Web

What the phone page does less well, and the app does from the start:

- **Saved work that can't be lost.** The web moved its queue and class copies from localStorage (5 MB for the whole site) to IndexedDB, and a page that can't read its queue may send an older mark over a newer one (`docs/status/outbox-in-indexeddb.md`). The app's one store can't be emptied by the browser.
- **Opens offline every time,** with no page cache to wait on.
- **Apple's own parts** for what the web built by hand: the card stack, pull to refresh, the tab bar, keeping the screen on.
- **The board photo squared up** by Apple's document scanner (`docs/status/phone-new-look.md` says the web needs a new library for it).
- **Audio comments** recorded and played with AVFoundation, as the students' app records.
- **Help made from the real screens** at the start, not pictures that go out of date.
- **Clean code from day one:** small files, one owner for each piece of data, nothing on a shared global table.

Not wanted: hiding or blurring names or grades, in the app switcher or anywhere else (Colin, 2026-12-19).

## For Colin to Decide When It Comes Up

- **Remind These 8:** needs a server change; the teacher's notifications (Stage 8) don't reach students, so it would need the students' app's too.

## Traps From the Students' App

- The simulator has no speech model; transcripts need a real iPhone.
- App Groups (share sheet, widgets) need Colin's developer account on a device.
- The simulator's Files picker reads one of several `File Provider Storage` folders: the one already holding a file.
- A pull request can merge before its last pushes: check it is still open before pushing more.
- A change to shared web code breaks the tests that pin the released screens (`e2e/fixtures/send-released/`).
