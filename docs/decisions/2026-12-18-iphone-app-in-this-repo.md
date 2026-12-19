# The Students' iPhone App Is Swift, in This Repo (2026-12-18)

Colin, Dec 18: a Swift student app beside the web page, its first screens judged in the simulator ("Build from these").

1. **A native SwiftUI app for iPhone and iPad, iOS 26 and later.** The web student page stays for every other device. `2026-12-11-stack-for-one-owner-and-agents.md` still holds for the web.
2. **It lives in `ios/`.** The contract, Demo Mode's class and the app change in one pull request, so they cannot drift apart.
3. **The server works out every result** (`docs/plans/student-results-on-server-design.md`). The app draws the words it is sent and works out no grade.
4. **Its types are made from `docs/api/student-app.json`** by Apple's OpenAPI generator at each build, never written by hand.
5. **Demo Mode's class is the web page's,** made by a test and held to it. The app has no sample of its own.
6. **It looks like the student page:** always light, the same colours and bands, highest level first. It uses Apple's typeface, so it follows the text size set on the phone, and Apple's own navigation, tabs and sheets.
