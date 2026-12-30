# The Students' iPhone App

SwiftUI, iOS 26 and later, iPhone and iPad. It sits beside the web student page (`s/`), which Chromebooks and Android phones keep. Why it is built this way: `docs/decisions/2026-12-18-iphone-app-in-this-repo.md`. What works and what is left: `docs/status/student-iphone-app.md`.

Open `StudentApp.xcodeproj` in Xcode and press Run. The first time, Xcode asks to trust the OpenAPIGenerator plugin: that is Apple's, and it makes the app's types.

- `StudentAPI/`: the contract (`docs/api/student-app.json`) as Swift types, made at each build. Never write one by hand.
- `StudentApp/Model/`: what the server sent, and which list and band a piece goes in. No grade is worked out or worded here.
- `StudentApp/Server/`: the questions the app asks, the live answers, Demo Mode's answers, the Keychain, and the work waiting to go (`Outbox`).
- `StudentApp/SignIn/`: the card, the scanner and Is This You?
- `StudentApp/HandIn/`: handing in, typed work, and seeing what is in. `HandIn` and `Writing` in `Model/` hold the rules, as `Bulletins` does for bulletins, `Reflections` and `Answer` for Reflect, and `Quizzes`, `TakingQuiz` and `QuizRules` for quizzes.
- `FullVisionKit/`: a local Swift package both apps use (the students' and the teacher's): the look (`Design/`: colours, level colours, cards, buttons), the generic Keychain and the document camera, and the parts that read what a student made (`Pages/`, `Files/`, `Writing/`, `Recording/`, `Rubric/`, `Bulletins/`). Nothing in it names a student, and it never imports `StudentAPI`: the students' app converts the server's types to the Kit's.
- `StudentApp/Screens/`: what is drawn, and the web page's colours.
- `FullVisionShare/`: the share sheet (Share into FullVision). `Shared/`: what it and the app both compile, the shelf in the App Group `group.ca.fullvision.student` (`Entitlements/`). A build for a real iPhone needs that App Group on the Apple developer account; Xcode's automatic signing adds it.
- `StudentApp/Demo/demo.json`: Demo Mode's class. Never edit it: `npx vitest run tests/ios-demo-class.test.js -u` makes it from the web page's.

## On a Real iPhone

**What the old teacher app had yet to send goes to the old tables, and nothing brings it over to FullVision from there,** though the dot says All changes saved. So before the update, open the old app once with internet and wait for those words. Whoever looks after the database counts what reached the old tables since December 29, before that, after it and after the new app has opened, and what is found is entered again by hand.

1. For the teacher's app, run `npm ci` once in the repository's folder, in Terminal. It downloads the packages the app is built with, and needs Node 24 (nodejs.org) on the Mac.
2. On the iPhone, turn on Settings › Privacy & Security › Developer Mode. The phone restarts. The switch is there once the phone has been plugged into a Mac with Xcode.
3. Open `ios/TeacherApp.xcodeproj` or `ios/StudentApp.xcodeproj`. In the menu at the top, beside the iPhone's name, choose which app to build (its scheme): `TeacherApp` or `StudentApp`.
4. Each app is made of parts, which Xcode calls targets. Click the project's name at the top of the left column, then Signing & Capabilities, and choose the same Team for each part: `TeacherApp` and `TeacherShare`, or `StudentApp`, `FullVisionShare` and `FullVisionWidgets`. Use the Team that signed the app already there: with another, Xcode can't update it. An app's id (Bundle Identifier, on the same page) belongs to one Team, so another teacher with a Team of their own changes the id of each part, keeping endings such as `.share`. The App Group, `group.ca.fullvision.teacher`, belongs to one Team too: change it in `Entitlements/TeacherApp.entitlements`, `Entitlements/TeacherShare.entitlements` and `TeacherApp/AddWork/SharedShelf.swift` (the students' app: its three entitlements files and `Shared/Shelf.swift`). Xcode writes the Team's id into `project.pbxproj`. Never commit any of this.
5. Choose the iPhone at the top and press Run. The new app goes over the old one and keeps what it held. Never delete the app first: that deletes what it has not sent.
6. If the phone says the developer isn't trusted, open Settings › General › VPN & Device Management on it, tap your Apple Account and then Trust, and open the app.

With Apple's free Personal Team an app stops opening after seven days, until it is run from Xcode again, and a phone holds three such apps.

## The Tests

`bash ios/test.sh` builds both apps and runs their tests. `bash ios/lint.sh` checks the Swift with Apple's formatter and SwiftLint (400 lines a file, 50 a function), as CI does; `bash ios/lint.sh --fix` formats first. `node ios/local-server.mjs` runs `student-submit` on this Mac with sample cards, to try signing in, handing in, bulletins, Reflect and quizzes without the live server; its first lines say how, and how to make it fail.

## The Teachers' iPhone App

`TeacherApp.xcodeproj`, iPhone only so far; iPad and Mac join the same app later (`docs/decisions/2026-12-20-one-teacher-app-iphone-ipad-mac.md`). It runs the phone web page's own data layer (reads, saves, the offline queue, Demo Mode, grade math) in JavaScriptCore and draws the screens in SwiftUI (`docs/decisions/2026-12-19-teacher-app-web-data-layer.md`). Every screen reads and saves through the door the web and the Mac use (`teacher.door`, `docs/data-api.md`). The plan: `docs/plans/swift-teacher-app-plan.md`; what is left: `docs/status/teacher-iphone-app.md`. Its build runs `node scripts/build-teacher-pack.mjs`, so run `npm ci` once first. That packs the new data layer (`layer/`, `door/`), with nothing to set; the Mac app's build still packs today's.

- `TeacherKit/`: a local Swift package that hosts the data layer, for the iPhone, the Mac and the iPad (`Engine/`). `Engine` runs the pack; `Store` is its storage (one SQLite file); `Network` sends its requests with the teacher's token. `Account/`: sign-in with Supabase Auth (password, Google) and the session in the Keychain.
- `TeacherApp/Frame/`: the tabs, the top bar, the sync dot and Settings. `AppStart` opens the app once the phone can read the sign-in and the store, which it can't while it is locked. There is never a second store. Each later stage fills its own folder.
- `TeacherKit/Sources/TeacherReports/`: crash and error reports to Sentry for every teacher app, scrubbed as `shared/sentry-init.js` scrubs the web's, off in debug builds. The Mac and iPad's Sentry address is in `TeacherDesk/Sources/TeacherDesk/Reports/`; while it is empty they send nothing.
- `TeacherApp/AddWork/`: Add Work for one student or the class, and Split a Scan, on the Mac's rules (`features/add-work/mac/`; `phone.ts` and `phoneOne.ts` hold what is the phone's alone). Names and sticker codes are read on the phone with Vision.
- `TeacherShare/`: the teacher app's share extension. Files shared from any app wait on the App Group's shelf (`group.ca.fullvision.teacher`) until Add Work opens them.

How a screen is built:

- **It reads** with `teacher.door.read…` or, for what a whole screen says, a page rule: `teacher.door.rules.read…` (`features/<page>/model/`, listed in its `mac/rules.ts`). It reads in `.task(id: teacher.version)`, which goes up when the data layer, or another device, changes something. Nothing in Swift works out a grade, a count or an order.
- **It writes** with the door's or the rules' own calls. The queue, undo on the server and the sync dot come with it. One that saves is listed in `TeacherKit`'s `Door/Saves.swift`.
- **An id it keeps** (the assessment on screen) goes through `teacher.current(id)`, because a new item's local id becomes the server's.
- **Pictures:** `door.hold(data)` keeps one for the data layer, `door.picture(address)` gives the bytes at an address it answers.
- **Another tab** is opened by setting the `td-mobile-tab` key.

## The Teachers' Mac App

The `TeacherMac` scheme in `TeacherApp.xcodeproj`, macOS 26 and later. It signs in, or opens in Demo Mode, and hears of changes made on other devices; the pages come next. It reads and saves only through the door (`docs/data-api.md`).

- `TeacherKit/`: the engine above, and the door in Swift. `Door/Door+Made.swift` has every type, read and save, and `Door/Rules+Made.swift` every page rule, made from `data-api/` and `features/`. They are not in git: `npm ci`, Xcode, `ios/test-mac.sh`, `ios/test.sh`, and a checkout, merge or pull make them. Before a bare `swift build` or `swift test`, run `node scripts/door-swift.mjs`, or a new name is "not found".
- `TeacherDesk/`: the large screens, which the iPad will show too. `Desk` is the open app; `Frame/` is what is round every page. `Look/Look+Made.swift` has the web's colours, sizes and spacing: run `node scripts/tokens-swift.mjs` after changing `shared/tokens.css`.
- `TeacherMac/`: the app itself, which only opens the window.

A screen reads with `try await desk.door.readStudents(classId, order: .lastName)` in `.task(id: desk.version)`, and saves with a call such as `setLevel`. The door says when to read again.

**It is on ice since Dec 29 2026: nothing builds or tests `TeacherDesk/` or `TeacherMac/`, so they may no longer build** (`docs/decisions/2026-12-29-mac-app-on-ice.md`). Leave the whole script below alone until Colin takes it up again. `bash ios/test-mac.sh TeacherKit` is the part still in use: the engine's tests alone, for the teachers' iPhone app, on every pull request that reaches it.

`bash ios/test-mac.sh` tests both packages and builds the app. No simulator is needed. It runs four tests at once; a run of your own with many suites needs the same (`SWT_EXPERIMENTAL_MAXIMUM_PARALLELIZATION_WIDTH=4 xcrun swift test …`), or the system's JavaScript library can stop it (the script says why). The speed tests (`GradebookSpeedTests`) run by themselves afterwards: beside other tests their times are not the app's.
