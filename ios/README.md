# The Students' iPhone App

SwiftUI, iOS 26 and later, iPhone and iPad. It sits beside the web student page (`s/`), which Chromebooks and Android phones keep. Why it is built this way: `docs/decisions/topics/phone-and-iphone-apps.md`. What works and what is left: `docs/status/student-iphone-app.md`.

Open `StudentApp.xcodeproj` in Xcode and press Run. The first time, Xcode asks to trust the OpenAPIGenerator plugin: that is Apple's, and it makes the app's types.

- `StudentAPI/`: the contract (`docs/api/student-app.json`) as Swift types, made at each build. Never write one by hand.
- `StudentApp/Model/`: what the server sent, and which list and band a piece goes in. No grade is worked out or worded here.
- `StudentApp/Server/`: the questions the app asks, the live answers, Demo Mode's answers, the Keychain, and the work waiting to go (`Outbox`).
- `StudentApp/SignIn/`: the card, the scanner and Is This You? A card read by the phone's own Camera comes in through `Model/Session+Scanned.swift`; the website's file for it is written by `scripts/app-links.mjs`.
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

## Sending a Build to TestFlight

`FV_TEAM=<team id> bash ios/send.sh teacher build` builds the teachers' app for the App Store into `ios/build/send/`, and sends nothing. `FV_TEAM=<team id> bash ios/send.sh teacher send` sends that build to App Store Connect, each time only on Colin's yes. `student` is the other app. The team id is at developer.apple.com/account, under Membership details, and is never committed. Xcode must be signed in to that account. Apple takes a while to process a build before TestFlight offers it.

The build number is the time it was made, so each is higher than the last. The version people see is `MARKETING_VERSION` in `project.pbxproj`. Both apps say in `Info.plist` that they hold no encryption Apple needs told about: that stops being true if an app ever encrypts anything itself.

## The Tests

`bash ios/test.sh` builds both apps and runs their tests. `bash ios/lint.sh` checks the Swift with Apple's formatter and SwiftLint (400 lines a file, 50 a function), as CI does; `bash ios/lint.sh --fix` formats first. `node ios/local-server.mjs` runs `student-submit` on this Mac with sample cards, to try signing in, handing in, bulletins, Reflect and quizzes without the live server; its first lines say how, and how to make it fail.

## The Teachers' iPhone App

`TeacherApp.xcodeproj`, iPhone only. It runs the phone web page's own data layer (reads, saves, the offline queue, Demo Mode, grade math) in JavaScriptCore and draws the screens in SwiftUI (`docs/decisions/topics/phone-and-iphone-apps.md`). Every screen reads and saves through the door (`teacher.door`, `docs/data-api.md`). What holds for it and what is left: `docs/status/teacher-iphone-app.md`. Its build runs `node scripts/build-teacher-pack.mjs`, so run `npm ci` once first. That packs the new data layer (`layer/`, `data-api/`), with nothing to set.

- `TeacherKit/`: a local Swift package that hosts the data layer (`Engine/`). `Engine` runs the pack; `Store` is its storage (one SQLite file); `Network` sends its requests with the teacher's token. `Account/`: sign-in with Supabase Auth (password, Google) and the session in the Keychain. `Door/` is the door in Swift: `Door/Door+Made.swift` has every type, read and save, and `Door/Rules+Made.swift` every page rule, made from `data-api/` and `features/`. They are not in git: `npm ci`, Xcode, `ios/test-kit.sh`, `ios/test.sh`, and a checkout, merge or pull make them. Before a bare `swift build` or `swift test`, run `node scripts/door-swift.mjs`, or a new name is "not found".
- `TeacherApp/Frame/`: the tabs, the top bar, the sync dot and Settings. `AppStart` opens the app once the phone can read the sign-in and the store, which it can't while it is locked. There is never a second store. Each later stage fills its own folder.
- `TeacherKit/Sources/TeacherReports/`: crash and error reports to Sentry, scrubbed as `shared/sentry-init.js` scrubs the web's, off in debug builds.
- `TeacherApp/AddWork/`: Add Work for one student or the class, and Split a Scan, on the rules in `features/add-work/mac/`. Names and sticker codes are read on the phone with Vision.
- `TeacherShare/`: the teacher app's share extension. Files shared from any app wait on the App Group's shelf (`group.ca.fullvision.teacher`) until Add Work opens them.

How a screen is built:

- **It reads** with `teacher.door.read…` or, for what a whole screen says, a page rule: `teacher.door.rules.read…` (`features/<page>/model/`, listed in its `mac/rules.ts`). It reads in `.task(id: teacher.version)`, which goes up when the data layer, or another device, changes something. Nothing in Swift works out a grade, a count or an order.
- **It writes** with the door's or the rules' own calls. The queue, undo on the server and the sync dot come with it. One that saves is listed in `TeacherKit`'s `Door/Saves.swift`.
- **An id it keeps** (the assessment on screen) goes through `teacher.current(id)`, because a new item's local id becomes the server's.
- **Pictures:** `door.hold(data)` keeps one for the data layer, `door.picture(address)` gives the bytes at an address it answers.
- **Another tab** is opened by setting the `td-mobile-tab` key.

## The Engine's Tests

`bash ios/test-kit.sh` tests `TeacherKit`, on the Mac itself; no simulator is needed. CI runs it on every pull request that reaches it. It runs four tests at once; a run of your own with many suites needs the same (`SWT_EXPERIMENTAL_MAXIMUM_PARALLELIZATION_WIDTH=4 xcrun swift test …`), or the system's JavaScript library can stop it (the script says why).
