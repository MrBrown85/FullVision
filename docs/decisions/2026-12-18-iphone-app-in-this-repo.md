# The Students' iPhone App Is Swift, in This Repo (2026-12-18)

Colin, Dec 18: a Swift student app beside the web page, its first screens judged in the simulator ("Build from these").

1. **A native SwiftUI app for iPhone and iPad, iOS 26 and later.** The web student page stays for every other device. `2026-12-11-stack-for-one-owner-and-agents.md` still holds for the web.
2. **It lives in `ios/`.** The contract, Demo Mode's class and the app change in one pull request, so they cannot drift apart.
3. **The server works out every result** (`docs/plans/student-results-on-server-design.md`). The app draws the words it is sent and works out no grade.
4. **Its types are made from `docs/api/student-app.json`** by Apple's OpenAPI generator at each build, never written by hand.
5. **Demo Mode's class is the web page's,** made by a test and held to it. The app has no sample of its own.
6. **It looks like the student page:** always light, the same colours and bands, highest level first. It uses Apple's typeface, so it follows the text size set on the phone, and Apple's own navigation, tabs and sheets. Its buttons and switches have the student page's corners (12 and 10), never Apple's full pills.
7. **It signs in with the printed card, by the web page's rules** (`2026-12-07-card-stays-signed-in.md`). The device keeps the session's token and which class is open, in the Keychain and not in a backup. The only other things it keeps are in points 9, 12 and 13. Deleting the app signs the student out of it.
8. **The birthday wheel must be moved before it counts,** so a quick Yes never uses up one of a card's five tries.
9. **Work goes in by the web page's rules, and waits on the device until it is in.** From Hand It In until the server has every page, the app keeps those pages and the note, locked while the device is locked and in no backup, so a lost connection or a closed app still finishes. They go once the work is in, after a day, and at every sign-out, which says so first. The only other student work it keeps is in point 13.
10. **The app's typed work is plain paragraphs for now.** One live hand-in of 160 had typed work, and it had no formatting. The app never rewrites a draft that does.
11. **It looks and feels like any other modern iOS app, down to every detail** (Colin, Dec 18). Apple's own controls, motion and icon style come first. The exception so far is the corners in point 6, which he asked for the same day. The tabs keep the student page's four pictures, drawn solid as Apple draws a tab's: black, and blue on the open tab.
12. **Bulletins follow the web page's rules** (`docs/DECISIONS.md`, Bulletins; `2026-12-05-bulletins-open-at-top.md`). A pinned reminder ticked away is hidden on that device until Sign Out, kept as the bulletin's id alone. The tab is always there, as an iOS app's tabs are, so a list that did not load says so and offers Try Again, where the web page shows no tab.
13. **Reflect follows the web page's rules** (`s/questionnaire.ts`). Answers not yet sent are kept on that device as the student types, locked while it is locked and in no backup, so Close, a lost connection or a closed app loses nothing. They go once sent, when the reflection is no longer open, and at Sign Out, which says so first. Demo Mode keeps them only while the app is open.
