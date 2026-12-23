# The Teacher App's Apple Parts

Which part of Apple's iOS each screen and asset of the phone page (`teacher-mobile/`) becomes in the Swift teacher app, and what Apple offers that FullVision has not used yet. Companion to `docs/plans/swift-teacher-app-plan.md` and the feature checklist `docs/status/teacher-iphone-app.md`, whose screens and lines this follows. Written Dec 19 2026; Stages 1 to 6 are built since (the checklist says what is left).

Part 1 and Part 2 are parity: the same features, drawn with Apple's own parts. Part 3 is what Apple's parts make possible that the web page can't do; Colin put all of it in the app on Dec 19.

## The Rules That Carry Over

From the students' app (`ios/StudentApp/`) and `docs/design.md`:

- **Light only**, in the web page's colours. The students' `Design/Look.swift` holds them (`Color.page`, `.ink`, `.action`, `LevelLook` for the four levels); the teacher app uses the same file, moved into a small Swift package both apps share, so a colour changes once.
- **Buttons squared** to the web page's 12-point corners, not Apple's pills (Colin, Dec 18: round one only with a reason, and say so).
- **San Francisco, not Inter.** The students' app already uses Apple's system font, which follows the iPhone's Text Size (Dynamic Type). The phone page's Inter file (`/assets/fonts/InterVariable-4.1.woff2`) is not bundled.
- **An icon beside every button and menu item** (Colin, Nov 30 and Dec 1). In SwiftUI that is a `Label` with an SF Symbol, which also grows with Text Size.
- **Motion** stays fast and plain: Apple's own transitions for sheets and pushed screens, custom ones ease out in 150 to 250 ms, no bounce. A symbol may change with `.contentTransition(.symbolEffect(.replace))`, as the students' app does, never `.bounce`. Apple's transitions already fade under Reduce Motion.
- **Extending first** in every list of levels. **No names hidden** anywhere, the app switcher included.
- **Not an AI app** (Colin, Oct 29): Apple Intelligence's Writing Tools stay off in every field a teacher writes feedback in, as they are in the students' Write It Here.

## Part 1: The Assets

### Icons to SF Symbols

Every icon the phone page draws is an inline SVG in the file that uses it. Each has an SF Symbol of the same meaning; none needs a custom drawing.

| Web icon (file)                                                                              | SF Symbol                                            |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `chevronLeft`, `chevronRight` (`components.ts`)                                              | `chevron.left`, `chevron.right`                      |
| `plus` (`components.ts`), New Observation's button                                           | `plus`                                               |
| `settings`, `more` (`components.ts`)                                                         | `gearshape`, `ellipsis`                              |
| `sort` (`components.ts`), Filter (`tab-grade.ts`)                                            | `line.3.horizontal.decrease`                         |
| the student switcher's arrows (`student-card.ts`)                                            | `chevron.up.chevron.down`                            |
| A Private Note's lock (`student-detail.ts`)                                                  | `lock.fill`                                          |
| Sweep's people (`tab-observe.ts`)                                                            | `person.3.sequence`                                  |
| Sweep's tick, All Caught Up's tick (`sweep.ts`, `grade-look.ts`)                             | `checkmark.circle.fill`                              |
| Grade the N Waiting (`tab-grade.ts` `check`)                                                 | `checkmark`                                          |
| Add Work, the To Grade pill's camera (`tab-grade.ts`, `grade-photos.ts`, `tab-bulletins.ts`) | `camera`                                             |
| Split a Scan (`tab-grade.ts` `scan`)                                                         | `doc.viewfinder`                                     |
| Work Wall (`tab-grade.ts` `grid`)                                                            | `square.grid.2x2`                                    |
| Grade Everyone, Edit (`tab-grade.ts`, `bulletins-edit.ts`, `team-phone.ts` `pencil`)         | `pencil`                                             |
| Full Screen (`grade-photos.ts`)                                                              | `arrow.up.left.and.arrow.down.right`                 |
| Mark Up (`grade-photos.ts`, `grade-reader.ts`)                                               | `pencil.tip.crop.circle` (Apple's own Markup symbol) |
| Mark Up's tools (`markup.ts`: pen, highlight, eraser, undo, redo)                            | PencilKit's tool picker draws its own                |
| Mark Up's note, tick, cross (`markup.ts`)                                                    | `text.bubble`, `checkmark`, `xmark`                  |
| play, back 10, forward 10 (`grade-audio.ts`)                                                 | `play.fill`, `gobackward.10`, `goforward.10`         |
| Comment at a moment: Again, Save, Delete (`grade-audio-comment.ts`)                          | `arrow.counterclockwise`, `checkmark`, `trash`       |
| a kept file and Download (`grade-kept.ts`)                                                   | `doc`, `arrow.down.circle`                           |
| Turn a page (`split-scan.ts`)                                                                | `rotate.right`                                       |
| pin, delete, share (`bulletins-edit.ts`)                                                     | `pin`, `trash`, `square.and.arrow.up`                |
| All Seen (`bulletins-bubbles.ts`)                                                            | `checkmark`                                          |
| Groups Asking: people, OK, Say No, Change (`team-phone.ts`)                                  | `person.2`, `checkmark`, `xmark`, `pencil`           |
| a quiz graded on a computer (`grade-quiz.ts`)                                                | `laptopcomputer`                                     |
| the shutter (`add-work.ts`)                                                                  | none: Apple's document camera has its own            |

### Tab Icons

The students' app draws its tabs from the web page's own pictures, filled when chosen (Colin, Dec 18), in `Assets.xcassets` (`tab-assignments`, `tab-learning`, `tab-reflect`, `tab-bulletins`). The teacher app does the same. Bulletins in both apps is a speech bubble, as Messages has it (Colin, Dec 19), not the web page's picture; Students, Observe and Grade are drawn from `teacher-mobile/index.html`'s tab pictures. To Grade's count on the Grade tab is Apple's `.badge`.

### Everything Else

- **App icon:** `/assets/icons/apple-touch-icon.png` becomes one 1024-point `AppIcon`. iOS 18 also takes a dark and a tinted version for the Home Screen; supplying them costs two drawings and makes the icon look right on every teacher's phone.
- **Launch screens:** the 24 `/assets/launch/*.png` images (12 sizes, light and dark) become one `UILaunchScreen` entry: the page colour and nothing else. iOS draws it at every size.
- **`manifest.json`, `favicon.svg`, Add to Home Screen:** web only.

## Part 2: The Screens

### The Frame

- **Tabs:** `TabView` with Students, Observe, Grade and Bulletins; Grade's `.badge` is To Grade's count. Pull to refresh is `.refreshable`; a page kept when drawn again and one tab sliding to the next are `TabView`'s own (`tab-room.ts`, `tab-slide.ts`, `screen-keep.ts`, `pin-page.ts` are not rebuilt).
- **Choose a Class:** the class name at the top is a `toolbarTitleMenu`, Apple's menu under a screen's title, with a checkmark on the open class.
- **⋯:** a `Menu` of icon rows, as every ⋯ in the app.
- **The sync dot:** a small view of FullVision's own (Apple has none). It stays the only place a failure shows.
- **Undo toast:** an overlay at the bottom that never covers the next step; Apple's `UndoManager` holds what Undo puts back, which also makes Shake to Undo work (see Part 3).

### Sign In

- **Email and password:** `SecureField` and `TextField` with `textContentType(.username)`, `.password` and `.newPassword`, so iCloud Keychain and any password manager fill them in and offer a strong password on Create Account. The session goes in the Keychain (`Server/SessionStore.swift`).
- **Continue with Google:** `ASWebAuthenticationSession`, Apple's sign-in sheet for a website's login. **App Review:** an app that offers Google sign-in must also offer Sign in with Apple or an equal private login (guideline 4.8), unless its education exemption covers it. Supabase Auth supports Apple. Colin, Dec 19: offer it, later, before App Review (`docs/plans/swift-teacher-app-plan.md`, Before App Review): Apple's own button (`SignInWithAppleButton`), with Continue with Apple on the web's sign-in pages too, so an account made in the app opens on fullvision.ca.
- **Restore Account, Leave Demo Mode, Reset Demo Data:** `.confirmationDialog`, destructive buttons in red.

### Students

- **The card stack:** a horizontal `ScrollView` paging one card at a time (`.scrollTargetBehavior(.paging)`), so a swipe feels like Photos.
- **All Students:** a sheet with a `List` in alphabetical order, `.searchable` to type a few letters of a name, and Apple's letter index down the side.
- **Sort Students:** a `Menu` with a `Picker` inside (Name, Proficiency, Missing Work, Last Observed).
- **Profile:** a pushed `List` with sections (About Me, Goal, What You've Noticed, Reflections, All Work, Competencies). An observation row has `.swipeActions` (Follow Up, Delete) and a `.contextMenu`.
- **Empty states** (No Students, None Answered): `ContentUnavailableView`, Apple's empty-state view, with an SF Symbol and the web page's words.

### Observe

- **The feed:** a `List` in sections by day; the All, Strength, Growth, Concern and Note filter is a segmented `Picker` in FullVision's track. Each card swipes to Follow Up or Delete, and presses for Edit.
- **New Observation:** a sheet with `.presentationDetents([.medium, .large])`, a `Form`: the kind as a segmented `Picker`, Student as a searchable picker, the words in a `TextField(axis: .vertical)`, Context and Assessment as `Menu`s, Tags as a checklist, Also Save as Starter as a `Toggle` row.
- **Sweep:** a pushed screen paging student to student; Save and Next gives a light tap (`.sensoryFeedback(.success)`).

### Grade

- **The assessment list:** a `List`; To Grade, To Return and All as a segmented `Picker`; an assessment's ⋯ is a `Menu` of icon rows (Grade the N Waiting, Add Work for the N Not In, Split a Scan, Work Wall, Grade Everyone). **Filter:** a sheet `Form` of checklists, Clear All in its toolbar. **All Caught Up:** `ContentUnavailableView`.
- **The grader:** a paging `ScrollView`, one student per page. Level buttons stay FullVision's own (squared, level colours, Extending first), with `.sensoryFeedback(.selection)` on each tap.
- **Press and hold a level** (`level-sheet.ts`): `.contextMenu(menuItems:preview:)`, Apple's press-and-hold, whose preview shows what the level asks, as the rubric prints it.
- **Late, Missing, Excused:** a `Menu` of icon rows.
- **Comments:** `TextField(axis: .vertical)`; From the Bank is a `Menu`, or a row of suggestions on the keyboard's `.toolbar(.keyboard)`.
- **The student's pages:** zoomed with pinch in a `ScrollView`; a PDF in `PDFView`; Full Screen is `.fullScreenCover`.
- **Mark Up:** PencilKit's `PKCanvasView` over the page, with Apple's `PKToolPicker` (pen, highlighter, eraser, lasso, colours, undo and redo) and finger drawing on (`drawingPolicy = .anyInput`). Numbered notes, ticks and crosses stay FullVision's own marks on top. The marks are saved as the web page's `save_markup` shape, so both read them; the students' `MarkedPage.swift` already draws that shape.
- **A file kept as it is** (Word, Pages, PowerPoint, Excel, Keynote, Numbers): **Quick Look** (`QLPreviewController`) opens every one of them on the phone. The web page can only offer Download.
- **A recording:** `AVPlayer`, with the students' waveform and parts (`Recording/RecordingParts.swift`, `ListenView.swift`); comments at moments as on the students' Listen to Your Work.
- **Return for Revision:** a sheet `Form`; Revise By is a `DatePicker(.graphical)`.
- **Take Back, Return N:** `.confirmationDialog`.
- **Work Wall:** a `LazyVGrid` of first pages; a tap grows the page into the grader with iOS 18's zoom transition (`.navigationTransition(.zoom)`), as Photos opens a picture.

### Bulletins

- **The feed:** the students' `Screens/BulletinsView.swift`, the pinned reminder kept at the top with `.safeAreaInset`. **A link** shows as Apple's link preview (`LPLinkView`, the page's title and picture, as in Messages).
- **Write a Bulletin:** a sheet `Form`: Announcement or Reminder as a segmented `Picker`, Words, Add a Link, Add a File (`.fileImporter` and `PhotosPicker`), Linked To as a `Menu`, Stays Pinned Until as a `DatePicker`, Let Students React as a `Toggle` row.
- **Post a Photo:** Apple's document camera (`VNDocumentCameraViewController`), which finds the board, squares it and lets the teacher check it, as the students' `HandIn/PageCamera.swift` does for pages. `docs/status/phone-new-look.md` notes the web page needs a new library for this.
- **Edit or Delete This Bulletin:** a `Menu`; Delete in a `.confirmationDialog`. **Share:** `ShareLink`. **Show Who Has Seen It:** a sheet `List`.

### Add Work

- **Pages:** the document camera, `PhotosPicker` and `.fileImporter`, as the students' Check and Hand In takes them. Photos chosen from the library are not straightened yet in the students' app; Vision's rectangle detection (`VNDetectDocumentSegmentationRequest`) does it, for both apps.
- **Split a Scan:** PDFKit reads the pile and draws each page; the blank-page check stays the web model's rule.
- **Uploads:** `URLSession` background transfers, so a class's pages keep going up with the app closed.

### Settings

- A `Form`; Help opens fullvision.ca/help in Safari's sheet (`SFSafariViewController`); Sign Out in a `.confirmationDialog`.
- **App Icon Count:** iOS's own badge (`UNUserNotificationCenter.setBadgeCount`), set by the app from To Grade, kept current with the app closed by Background Refresh and by `badge-push` through Apple's push service. Each notice has its own switch beside it (Colin, Dec 19; `docs/plans/swift-teacher-app-plan.md`, Notifications, the App Icon Count and Widgets).
- **Switch to Desktop:** becomes Handoff (Part 3).

## Part 3: What Apple Offers That FullVision Hasn't Used

All fourteen are in (Colin, Dec 19 2026; `docs/decisions/2026-12-19-teacher-app-apple-features.md`). Ordered by how much a teacher gains in a day of teaching; the stage each is built in is in `docs/plans/swift-teacher-app-plan.md`, Beyond the Web Page.

1. **Speak an observation.** A microphone on New Observation and Sweep writes the words out on the phone with Apple's `SpeechAnalyzer`, as the students' transcripts do: nothing is sent to Apple, nothing is summarised. An observation in the hallway in five seconds.
2. **Observe from outside the app.** A Control Center control and a Lock Screen button for New Observation, the Action Button, and Siri: "Observe Cece in FullVision" opens New Observation with Cece chosen (App Intents, with the class's students as Siri's list). A widget lists who hasn't been observed this week; a tap opens Sweep on them. Widgets show names, which Colin allows everywhere.
3. **Quick Look for every kept file** (Part 2). The teacher reads a student's PowerPoint or Pages file on the phone instead of downloading it.
4. **Mark Up with PencilKit** (Part 2): Apple's pens, highlighter, lasso and ruler for free, with undo and redo.
5. **Read the name on a page.** Split a Scan asks the teacher to type a few letters of each piece's name while looking at its first page. Vision's text recognition reads the top of the page on the phone and suggests the student; Vision's barcode reader reads the desktop's sticker codes (`teacher/add-work-split-stickers.ts`), which the phone page never loaded. Neither is an AI model writing anything.
6. **Live Activities for long jobs:** a class's pages going up, or Return 24 grades, shown on the Lock Screen and Dynamic Island until done. The students' app already has the pieces (`Live/`).
7. **Handoff to the Mac.** In place of Switch to Desktop, the screen open on the phone (an assessment, a student) is offered in the Mac's Dock and opens on fullvision.ca at the same place (`NSUserActivity` with its web address).
8. **Spotlight (dropped, Colin, Dec 19: no student names in the iPhone's search).** Typing a student's name in the iPhone's search opens their Profile (`CoreSpotlight`, kept on the phone and emptied at Sign Out, as the students' app does with assignments).
9. **Shake to Undo** the last marking (`UndoManager`). Missing and Excused change grades, so the pull request that builds it waits for Colin's review.
10. **A sparkline for a competency's change** on the Profile (Swift Charts), in place of "Sep 15 · Developing, Dec 1 · Proficient": `docs/design.md` already asks for "a sparkline for change". The phone's rule that breakdowns by competency stay on the desktop applies; this only redraws what the phone page shows now.
11. **Share into FullVision.** A PDF from the Scanner, Files or a photocopier email, shared from any app, opens Split a Scan or Add Work, as the students' share extension does (`FullVisionShare/`).
12. **A Focus filter (dropped, Colin, Dec 19).** In a Teaching Focus, the app opens on the class of the block being taught.
13. **Face ID to open the app** (the plan's open item): `LocalAuthentication`, off unless the teacher turns it on.
14. **Help in place** with TipKit: one tip the first time a teacher meets a hidden gesture (press and hold a level). It runs against "no grey helper text", so at most a handful, each shown once.

**Added the same day (Colin, Dec 19):** notifications, the App Icon Count with the app closed, and To Grade, Not Observed and Groups Asking widgets (`docs/decisions/2026-12-19-teacher-app-notifications.md`). A push carries only an id and a kind; the phone fetches the words from the server, so no name passes through Apple.

**Not used, on purpose:** Apple Intelligence (Writing Tools, summaries, Genmoji), because FullVision is not an AI app; iCloud and CloudKit, because student data stays in Canada and the server is the only store; dark mode, light only like the students' app unless Colin says otherwise.
