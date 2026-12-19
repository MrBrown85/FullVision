# The Students' iPhone App

SwiftUI, iOS 26 and later, iPhone and iPad. It sits beside the web student page (`s/`), which Chromebooks and Android phones keep. Why it is built this way: `docs/decisions/2026-12-18-iphone-app-in-this-repo.md`. What works and what is left: `docs/status/student-iphone-app.md`.

Open `StudentApp.xcodeproj` in Xcode and press Run. The first time, Xcode asks to trust the OpenAPIGenerator plugin: that is Apple's, and it makes the app's types.

- `StudentAPI/`: the contract (`docs/api/student-app.json`) as Swift types, made at each build. Never write one by hand.
- `StudentApp/Model/`: what the server sent, and which list and band a piece goes in. No grade is worked out or worded here.
- `StudentApp/Server/`: the questions the app asks, the live answers, Demo Mode's answers, the Keychain, and the work waiting to go (`Outbox`).
- `StudentApp/SignIn/`: the card, the scanner and Is This You?
- `StudentApp/HandIn/`: handing in, typed work, and seeing what is in. `HandIn` and `Writing` in `Model/` hold the rules, as `Bulletins` does for bulletins, `Reflections` and `Answer` for Reflect, and `Quizzes`, `TakingQuiz` and `QuizRules` for quizzes.
- `FullVisionKit/`: a local Swift package both apps use (the students' and the teacher's): the look (`Design/`: colours, level colours, cards, buttons), the generic Keychain and the document camera. Nothing in it names a student.
- `StudentApp/Screens/`: what is drawn, and the web page's colours.
- `FullVisionShare/`: the share sheet (Share into FullVision). `Shared/`: what it and the app both compile, the shelf in the App Group `group.ca.fullvision.student` (`Entitlements/`). A build for a real iPhone needs that App Group on the Apple developer account; Xcode's automatic signing adds it.
- `StudentApp/Demo/demo.json`: Demo Mode's class. Never edit it: `npx vitest run tests/ios-demo-class.test.js -u` makes it from the web page's.

`bash ios/test.sh` builds it and runs its tests. `bash ios/lint.sh` checks the Swift with Apple's formatter and SwiftLint (400 lines a file, 50 a function), as CI does; `bash ios/lint.sh --fix` formats first. `node ios/local-server.mjs` runs `student-submit` on this Mac with sample cards, to try signing in, handing in, bulletins, Reflect and quizzes without the live server; its first lines say how, and how to make it fail.
