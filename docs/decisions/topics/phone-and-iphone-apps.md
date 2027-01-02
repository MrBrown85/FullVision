# Phone and iPhone Apps

What holds now. It replaces 23 older entries; `DECISIONS.md` lists them. What is built and what is left is in `docs/status/teacher-iphone-app.md` and `docs/status/student-iphone-app.md`. How bulletins and observations work on a phone is in `docs/decisions/topics/observations-and-bulletins.md`.

The teacher's phone page is on the web. The students' and the teachers' iPhone apps are Swift. The Mac and iPad apps are set aside. The student page on the web is in `docs/decisions/topics/student-page.md`.

## The Teacher's Phone Page: Look and Movement

Colin: "the phone is a tool to be used", and "bring them into design alignment as much as possible" of the phone page and the student page. They differ only where the jobs differ.

1. One token file, `shared/tokens.css`, holds every colour, size, radius and motion for the computer, the phone page and the student page. The phone page follows the phone's dark mode. The student page stays light.
2. Buttons go by role. A screen's one main action is 50 px tall, an action inside a card 44 px. A second button is blue-tinted. No full pills.
3. Statuses are coloured words ("16 Not In"), not chips that look like buttons.
4. Cards stand on a shadow alone, with no hairline edge.
5. No grey lines of explanation on these screens. A control's name is fine; a sentence explaining it is not.
6. Settings is one sheet: a grabber, the title at the left and Done at the right.
7. The word for signing out is Sign Out, on the phone page and the student page.
8. A day reads Today, Yesterday, the weekday, then "Fri, Dec 4", with the year when it is not this year. The phone page, the student page and the computer's Bulletins all word it so.
9. A pressed button dips (scale 0.97, 100 ms). A screen opens and closes in 220 ms.
10. The first screen of each tab has the class name at the left of its top bar, with the Demo pill, the sync dot and ⋯. A screen opened over a tab keeps Back and its centred title.
11. The top bar is solid (`--surface`), with no blur: the frosted one blurred its text. Content scrolls under it, out of sight.
12. The tab bar is floating glass, inset from the sides and clear of the Home bar, with content running under it. In Safari the page runs on under Safari's own toolbar, and the tab bar stays above that.
13. The lit tab is a white lens, its label bold and its icon filled. It glides to the new tab. A pressed tab swells instead of dimming. In dark mode the glass is dark and a little thicker, so grey labels read over white work.
14. A tap on another tab slides the page (280 ms) under a still top bar. There is no swipe between tabs: a sideways swipe already means the next student.
15. With Reduce Motion the lit tab just changes. With Reduce Transparency the tab bar is solid.
16. Kept different from the student page on purpose: figures on teacher screens and words for students; no unread dots for the teacher; the teacher's own tools (sync dot, ⋯, filter, Demo pill).

## The Teacher's Phone Page: Grading and Students

1. The levels read EMG, DEV, PRF and EXT on the phone grader ("teachers know those terms"). The chosen one takes its + or − ("PRF +").
2. Missing, Excused and Late are under ⋯ on work that is handed in. A status that is set shows on the card. A card with nothing handed in keeps all three on the card.
3. For Revision sits beside Return and Next.
4. A return is held seven seconds, so Undo never takes a grade back from a student. Leaving the screen or the app sends a held return at once.
5. The phone gets an Undo button after a grade, because one tap grades a student and a wrong tap must be one tap to take back. This was the orchestrator's ruling, and Colin can reverse it. **Not built** for a level: in the grader only a status, a return, a take back and some group and paper changes have Undo.
6. The phone grades in the same order as the computer. The orchestrator ruled roster order. Both go by last name today, and `docs/ROADMAP.md` holds the question for Colin.
7. The Students card is the student's My Learning, with its headline drawn the same way and no "This Year So Far" line. There is no row per competency. To Grade is on the card, not the profile.
8. The profile leads with what the student said and what the teacher noticed. The private note is behind a tap.
9. A Concern, a Note and the Private Note are hidden until Show, "on the phone too" (Colin, December 23, in his answers for the rebuilt pages). The Private Note is behind a tap.
10. A list a teacher finds a student in by position never reorders itself. Observe's faces stay alphabetical.
11. The phone page can't make assessments. The iPhone app can (New Assessment, below).

## The Home Screen Copy

These hold for the teacher's phone page and the student page, added to a Home Screen.

1. Both ask iOS for its default status bar, not `black-translucent`, so the page starts below the clock. iOS 26 blurs a web app's top under `black-translucent`, and no page can turn that off.
2. The phone page keeps a fixed strip across its top edge, 11 px tall, in the top bar's colour, above the screens and below every sheet (`#m-top-edge`). Without a fixed or sticky box there to take a solid colour from, iOS 26 blurs the top anyway.
3. iOS reads the status bar setting only when the icon is added. An older icon keeps the blur until it is deleted and added again. Deleting it deletes the app's data on that phone, so the sync dot must be green first.

## The App Icon Count

For the web page, added to a Home Screen. The teachers' iPhone app has rules of its own (Notifications, the Count and Widgets, below).

1. The teacher's number is To Grade. It changes while the app is closed, by push. **Since December 29 2026 it can't:** the server still counts the old tables, which get nothing new (`docs/ARCHITECTURE.md`, `data-api/iconCount.ts`). The icon is right only while the app is open and as it was when last closed.
2. A notification says only a number ("4 to grade" in the ruling; "4 To Grade" in the new app), titled "FullVision". No names, no class, no title of any work.
3. One notification at a time, at most one push to a phone every 15 minutes, and only when the count went up.
4. Only the App Icon Count switch, in the installed app, asks for permission. Nothing asks on its own.
5. Push is for teachers only. A student's number is set when they open their page.

## The Computer App on an iPad

1. An iPad gets the computer app, not the phone page. Colin: "i don't want the desktop app changed. it's perfect." So a change made for an iPad must not change what a computer shows.
2. Held upright, nothing is off the side, cut off or overlapping. The Grader fills the screen, Help slides over, and toolbars wrap.
3. Work made only for iPad, phone or touch stays unbuilt in the rebuilt app (Colin's rule).
4. No frosting at the top. A fixed strip in the top bar's colour is across the top from the first frame, any way up.
5. The page's background colour is white on an iPad, with the grey drawn over it, so iOS paints the edges white.
6. The tabs sit in the middle of the bar on an iPad held upright. The two ends share the spare room equally, and an end pushes the tabs off centre only when its own buttons need it.

The old app kept these in a layer only an iPad got, with a test at upright iPad widths. Both went with it. The React app uses rules for narrow windows and for touch, which a computer can meet too, and no test holds point 2. Its top bar is fixed and solid, but its page background is grey (`app/base.css`), not white as point 5 says. At 880 px wide or less, which is most iPads held upright, its tabs sit in the space left between the two ends, not in the middle of the bar as point 6 says (`app/TopBar.module.css`).

## The Students' iPhone App

### What It Is

1. A native SwiftUI app for iPhone and iPad, iOS 26 and later, in `ios/` in this repository. The web student page stays for every other device.
2. It is an app of its own, with its own App Store listing, apart from the teachers'.
3. The contract, Demo Mode's class and the app change in one pull request, so they can't drift apart. The app's types are made from `docs/api/student-app.json` at each build, never written by hand.
4. **The server works out every result.** The app draws the words it is sent and works out no grade.
5. Demo Mode's class is the web page's, made by a test and held to it. The app has no sample of its own.
6. It looks like the student page: always light, the same colours and bands, highest level first.
7. It looks and feels like any other modern iOS app, "down to every detail". Apple's typeface (so it follows the phone's text size), navigation, tabs, sheets, controls, motion and icon style come first. The exception, which Colin asked for, is the corners: buttons and switches have the student page's (12 and 10), never Apple's full pills.
8. The tabs keep the student page's four pictures, drawn solid: black, and blue on the open tab.
9. The Bulletins tab is always there, where the web page can show none. A list that did not load says so and offers Try Again.

### Signing In

1. A student signs in with the printed card, by the web page's rules (`docs/decisions/topics/student-page.md`).
2. The birthday wheel must be moved before it counts, so a quick Yes never uses up one of a card's five tries.
3. Deleting the app signs the student out of it.

### What Stays on the Device

Unless a point says otherwise, everything here is locked while the device is locked, is in no backup, and goes at Sign Out. Sign Out says so first when work, answers or a reflection would be lost.

1. **The sign-in:** the session's token and which class is open, in the Keychain.
2. **Work being handed in:** from Hand It In until the server has every page, the app keeps the pages and the note, so a lost connection or a closed app still finishes. They go once the work is in. The ruling also let them go after a day. Since December 28 2026 the app keeps them for as long as they wait, because it was dropping work the screen said would go in (the build's change, `ios/StudentApp/Server/Outbox.swift`).
3. **Reflect answers not yet sent,** kept as the student types. They go once sent, or when the reflection is no longer open.
4. **Quiz answers that have not landed.** Each answer is saved to the server as the student goes, so any phone signed in with their card has it. One that has not landed is sent when the quiz opens again or the connection is back, and goes once saved.
5. **A pinned reminder ticked away** is hidden on that device until Sign Out, kept as the bulletin's id alone. The id is in the app's ordinary settings, so it is not locked and can be in a backup.
6. **Each class's page as last read,** so the app opens with no connection (Colin, December 19).
7. **A recording's pieces,** until its take ends. They stay through a Sign Out, and only the student who recorded them sees or sends them. They can be read and written while the phone is locked, once it has been unlocked after a restart, because recording carries on behind the lock. **The app keeps more than the ruling allows.** Colin's rule (`docs/decisions/topics/student-page.md`, "How Long Work Is Kept") is that a piece leaves the device once the server has it, and that another student signing in wipes the rest at once. The app keeps every piece until the take ends, wipes nothing when another student signs in, and clears a take untouched for a day only the next time a student is signed in (`ios/StudentApp/Recording/KeptTakes.swift`).
8. **The answer key never reaches the device.**
9. Demo Mode keeps reflection answers only while the app is open, and nothing of a quiz.

The first ruling said nothing beyond points 1 to 5 is kept. Later features added points 6 and 7, and three more. Widgets keep titles and due dates, the teacher's words on a revision, the student's plan, and the newest bulletin with its photo. The share sheet keeps the open pieces and any files shared but not yet picked up. The iPhone's own search holds the titles and due dates of work still to hand in. All of it goes at Sign Out. The widgets' and share sheet's lists can be read once the phone has been unlocked after a restart, and nothing keeps them out of a backup. Anything new that is kept needs the same three answers: is it locked, is it in a backup, and when does it go.

### Work, Bulletins, Reflect and Quizzes

1. Each follows the web page's rules. A rule changed on one is changed on the other.
2. The app never rewrites a draft in a way that loses formatting made on the web page.

## The Teachers' iPhone App

A Swift app beside the phone page, not in place of it.

### The Students Tab

1. **The students are a deck of cards, as on the phone page** (Colin, Dec 31 2026: "it was more satisfying to navigate"). One tall card a student: the name row, the level with its four stepped bars, + Observe, Profile, To Grade, To Return and the newest work. The front card goes with the finger and tilts, the next rises under it, and a flick sends it off, left for the next student and right for the one before.
2. A swipe never waits for the card before it to land.
3. With Reduce Motion a card slides with the finger without tilting, then fades.

### Grade Math and Saving

1. **Every grade is worked out by the web's own code,** run on the phone in Apple's JavaScript engine. Grade math is never written in Swift, and the server is not asked for grades. A teacher grades with no connection and expects the summary to change at once. A second copy of the math would drift, "and a drifted grade is the worst bug FullVision can have".
2. **The web's whole data layer runs on the phone too:** the reads, the saves, the queue of unsent changes and Demo Mode. None of it is written again in Swift. Colin chose this over a queue written in Swift.
3. Swift draws the screens and gives the data layer what a browser would: storage, the network with the teacher's token, sign-in, timers and the connection. A screen reads and saves only through the data layer.
4. **The app carries the copy it was built with, and downloads no other** (Colin, Jan 1 2027). A change to grade math goes out as an app update. Once Apple has approved it, the lowest version that works is raised ("An App Too Old to Work"), so every phone takes it. Until then a phone can show a different grade from the website. It replaces the decision of December 19 that the app fetches new math by itself: that is far more to build, and Apple limits apps that download code.
5. The rest of the data layer changes the same way.

### An App Too Old to Work

Both apps have this (Colin, Jan 1 2027).

1. `app-versions.json` on fullvision.ca holds the lowest version of each app that still works, and its page in the App Store. Only Colin's word raises one.
2. Below it, the app shows Update FullVision and nothing else. What is typed is saved first, and work not yet sent stays on the phone. It goes once the app is updated.
3. In the students' app, photos not yet handed in, a reflection typed and a recording under way live only in the open app. While there are any, the screen waits for the next time the app is opened or looked at.
4. The app asks each time it comes on screen and never waits for the answer. With no connection, or an answer it can't read, it opens as usual.

### What Is Kept on the Phone

1. The classes and unsent changes are in one file that iOS never empties. It can't be opened while the phone is locked.
2. **There is never a second store.** Nothing is written anywhere while the file can't be opened, and the app never runs on a temporary one. Work saved in any other place would not be found again.
3. When the file won't open, one screen says "FullVision couldn't open its saved work on this iPhone. Free up some storage, then try again.", with one button, Try Again. There is no Quit.
4. A phone that is only locked shows no such screen. The app waits, and opens once the phone is unlocked.
5. When the sign-in kept on the phone can't be read, it says "FullVision couldn't open. Close the app and open it again.", with Try Again and Sign Out. That Sign Out opens Sign In and deletes no work: what is unsent waits for that teacher. Colin was shown this Sign Out button on December 29 and had not objected when it was written down.

### Beyond the Phone Page

Colin: "incorporate all 14 of them", less the two dropped since (points 13 and 14).

1. Speak an observation, written out on the phone. Nothing is sent to Apple.
2. New Observation from Control Center, the Lock Screen, the Action Button and Siri, and a widget of who hasn't been observed this week.
3. Quick Look for every file a student handed in as it is.
4. Mark Up with Apple's drawing tools (PencilKit).
5. The name on each scanned page, and the computer's sticker codes, read on the phone.
6. Live Activities for a class's uploads and for Return N.
7. Handoff to the Mac, in place of Switch to Desktop. The Mac opens fullvision.ca at the same place.
8. Shake to Undo the last marking. A mark put back changes a grade, so a change to this waits for Colin's review.
9. A small line graph of each competency's change on the Profile.
10. Share into FullVision from any app.
11. Face ID to open the app, off until the teacher turns it on.
12. A handful of help tips, each shown once.
13. **No student names in the iPhone's search.** No name is written to the phone's search index (Spotlight).
14. **No Teaching Focus filter.** A Focus does not open the app on the class being taught.
15. Sign in with Apple beside Continue with Google, in the app and on the web's sign-in pages, so an account made either way opens on both. It comes before the app is sent for App Review (guideline 4.8), not sooner.
16. Apple Intelligence, iCloud and dark mode stay out.

### Notifications, the Count and Widgets

1. **A push carries only an id and a kind.** The phone asks the server in Canada for the words, so no student's name or work passes through Apple's servers.
2. The notices are Work Handed In, Revision Sent, Short Answers to Assess, Groups Asking and A Question on Feedback. Each has its own switch.
3. A notice is sent when its event happens. The app keeps no hours of its own: the iPhone's Focus and Scheduled Summary decide when it shows. Colin: "there shouldn't be 'hours' on the app".
4. The App Icon Count is To Grade, set on the phone and, with the app closed, through Apple's push service.
5. Widgets: To Grade (Home and Lock Screen), Not Observed This Week, and Groups Asking.
6. The web page keeps the count alone. It gets none of these notices.

### New Assessment

1. The iPhone app makes assessments. New Assessment is the round + by the tabs on Grade, and the button on an empty list. After one is made, the list shows All, where the new one is.
2. It is the web's own form, not a second one: the same rules, words, checks and questions before a save, drawn as Apple's forms look. A category is needed here too.
3. Drafts are first on All, under a heading of their own, and open in the form to finish and assign. Nothing counts them there. Other work opens to be graded, and is edited on a computer.
4. A rubric can be written on the phone in Standard or Single-Point: its name, criteria, competencies and level words. An Advanced rubric's checkboxes and comments, weights and points, and a class's saved rubric are changed on a computer.
5. Quizzes are made on a computer.

### Before Other Teachers Get It

1. Colin's own iPhone gets builds as they are made, signed with his free Apple account. Other teachers wait for the release stage. No TestFlight build is made before then.
2. Its crash reports go to a Sentry project of its own, made at release in the same account. Until then they go to the web's project, marked `teacher-iphone`.

## One Teacher App for iPhone, iPad and Mac

The iPad and Mac apps are set aside, with no date. This is what holds if they are taken up again.

1. One listing in the App Store for all three, under `ca.fullvision.teacher` (Apple's Universal Purchase). A teacher gets it once, and their account is the same on each. The website stays for teachers on every other device.
2. The iPad app is "basically … a touch-version of the macOS app". Both show one set of large screens, designed from the computer app and never stretched from the phone's.
3. The iPhone keeps its own screens. iPhone and iPad are one app to Apple, so it shows the phone's screens on an iPhone and the large ones on an iPad. Today it is iPhone only.
4. All three run the same data layer and grade math.

## The Mac App

1. **Its code left the repository on December 31 2026,** on Colin's order. A whole copy is in `~/FullVision-Mac-App` on his Mac and under the tag `mac-app-last`. `ios/TeacherKit/` stays, as the teachers' iPhone app's engine; `bash ios/test-kit.sh` tests it.
2. **A Mac app already built must stay closed.** It saves to the old tables (`docs/ARCHITECTURE.md`).

What was ruled for it, for the day it comes back:

3. The React app is the pattern. Its buttons, sliders, text boxes, menus inside pages, cards and switches look, measure and move as the React app's do, from the same `shared/tokens.css`. The menu bar, right-click menus, the window's frame, the Open, Save and Print boxes, and Settings as its own window stay macOS's.
4. Colin's December 23 answers on how the rebuilt pages work hold in the Mac app as on the web. They are on each page's own topic page.
5. The file that holds the teacher's classes and unsent changes can be opened once they have logged in after a restart, even while the screen is locked. Colin: "Yes, Mac only." On iPhone and iPad it can't be opened while the device is locked.

Points 9 to 14 were the lead's calls for Colin on December 24, and he can reverse any.

6. A save that fails before it is queued shows as a problem on the sync dot. What was typed stays in its box where the page can keep it. There is no line at the foot of the window.
7. The app never runs on a temporary store. When its store won't open, one screen says "FullVision couldn't open its saved work on this Mac. Free up some disk space, then try again.", with Try Again and Quit. Nothing is written anywhere while it is up.
8. Changing class keeps the old class on screen until the next one is ready.
9. Opening Demo Mode's address while saves are waiting asks first, with the app's own leaving question. This holds for the web app too.
10. Quitting with Reporting Terms dates typed but not saved asks first, with the question the app already uses for unsaved changes.
11. The small Developing grade on the name card is darkened, same hue, until its words pass 4.5:1. Its background does not change.
