# The Account and the Whole App, Everything It Does

What a teacher can reach today that is about their account or all of FullVision, not one class. The rebuilt frame is held to it, as `gradebook-parity.md` is for the Gradebook (`docs/decisions/topics/how-we-build.md`, "Moving and Removing Old Code"). Read from the code and tests on 2026-12-22. Nothing is built from it until Colin has marked it.

**A change to any of this in today's app adds or edits its line here in the same pull request.**

**Its tests:** `e2e/new-{sign-in,expired-sign-in,settings,help,report,icon-count,download-all-my-data,leaving,whole-app}.spec.js`, `features/{settings,help,report}/tests/*.ts`, `tests/sign-out-takes-back.test.js`, `ios/TeacherDesk/Tests/TeacherDeskTests/{SignIn,Settings,WholeApp,Report,IconCount,AllMyData,Leaving,Desk}*.swift`.

**Web** and **Mac** take a ✓ when the line works there and a test proves it. n/a: the Mac app has no such thing. Its menus are macOS's own (A4), one copy runs at a time (B6), an email's link opens in the browser (C10, C11, C14, D6), and Demo Mode has a store of its own, so opening it erases nothing (H2). Its Help is the help site, by Colin's answer 5 (G1 to G10), and it is no phone (J3). **Today's proof** is the test that holds the line now: `e/` is `e2e/` and `u/` is `tests/`. "None found" means a search found no test that holds it. **Where** is today's code: `ui` is `teacher/ui.ts`, `login` is `shared/login-auth.ts` with `login.html`, `sign-in` is `shared/sign-in.ts`, `supabase` is `shared/supabase.ts`, `export` is `teacher/export-all.ts`, `badge` is `shared/app-badge-teacher.ts`.

**Today's desktop app has no Settings page.** It has an account menu, a Help panel and the sign-in page. The page tabs, the student list and the sync dot are the frame's own and are not listed. Archiving, deleting, backing up and restoring a class belong to Class Settings.

## The Account Menu

| #   | What it does                                                                                                                                                                | Today's proof                                | Web | Mac | Where                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | --- | --- | -------------------------------- |
| A1  | The button at the right of the top bar shows the teacher's display name                                                                                                     | None found                                   | ✓   | ✓   | `ui` `_populateDockUser`         |
| A2  | With no display name, it shows the part of the email before the @. On a Mac it is built and has no test                                                                     | None found                                   | ✓   |     | `ui` `_populateDockUser`         |
| A3  | It holds Report a Problem, Download All My Data and Sign Out; App Icon Count, Reset Demo Data and Help only where their own lines say. On a Mac it is built and has no test | `u/ui`, `u/report`, `e/download-all-my-data` | ✓   |     | `ui` `renderDock`                |
| A4  | Escape closes it and returns to its button; a click elsewhere closes it                                                                                                     | None found                                   | ✓   | n/a | `ui` (after `_populateDockUser`) |
| A5  | In a very narrow window Help moves into it                                                                                                                                  | `e/help-panel`                               | ✓   |     | `ui` `openHelpFromMenu`          |

## Sign Out

| #   | What it does                                                                                  | Today's proof             | Web | Mac | Where                              |
| --- | --------------------------------------------------------------------------------------------- | ------------------------- | --- | --- | ---------------------------------- |
| B1  | Sign Out goes to the sign-in page                                                             | `e/regression-smoke`      | ✓   | ✓   | `supabase` `signOut`               |
| B2  | The classes kept on this device, and the sign-in, are removed                                 | `u/signout-offline-queue` | ✓   | ✓   | `supabase` `_clearDeviceData`      |
| B3  | So are printed report copies and photos of student work still waiting                         | `u/signout-offline-queue` | ✓   | ✓   | `supabase` `signOut`               |
| B4  | Changes not yet saved stop it: it says how many would be lost, with Sign Out Anyway or Cancel | `u/signout-offline-queue` | ✓   | ✓   | `ui` `signOut`                     |
| B5  | Only this device is signed out; the phone and other computers stay signed in                  | `u/signout-offline-queue` | ✓   | ✓   | `supabase` `signOut`               |
| B6  | Other FullVision tabs in the same browser sign out too                                        | `u/signout-offline-queue` | ✓   | n/a | `supabase` `_onSignedOutElsewhere` |
| B7  | A delete that could still be undone is sent first                                             | `u/signout-offline-queue` | ✓   | ✓   | `supabase` `signOut`               |
| B8  | A teacher is never signed out for being idle                                                  | `u/signout-offline-queue` | ✓   | ✓   | `supabase`                         |

## Signing In and Making an Account

| #   | What it does                                                                                           | Today's proof                           | Web | Mac | Where                            |
| --- | ------------------------------------------------------------------------------------------------------ | --------------------------------------- | --- | --- | -------------------------------- |
| C1  | Sign In with an email and a password; a wrong one says so                                              | `e/regression-smoke` (the sign-in only) | ✓   | ✓   | `login` `handleSignIn`           |
| C2  | Someone already signed in goes straight to their classes                                               | None found                              | ✓   | ✓   | `login` (on opening)             |
| C3  | Continue with Google signs in, or makes an account the first time                                      | `e/google-sign-in`                      | ✓   | ✓   | `login` `handleGoogle`           |
| C4  | A new Google teacher's display name is their Google name                                               | `e/google-sign-in`, `u/google-sign-in`  | ✓   | ✓   | `sign-in` `ensureDisplayName`    |
| C5  | A cancelled Google sign-in says it didn't finish. On a Mac it is built and has no test                 | `e/google-sign-in`                      | ✓   |     | `login` `confirmLinkFailed`      |
| C6  | Sign Up asks for Display Name, Email, and a password of at least 6 characters, twice                   | `e/signup-confirmation`                 | ✓   | ✓   | `login` `handleSignUp`           |
| C7  | Two passwords that differ are refused                                                                  | None found                              | ✓   | ✓   | `login` `handleSignUp`           |
| C8  | An email that already has an account goes to Sign In and says so                                       | `e/signup-confirmation`                 | ✓   | ✓   | `login` `handleSignUp`           |
| C9  | Check Your Inbox follows, with Resend Email (once a minute), Use a Different Email and Back to Sign In | `e/signup-confirmation`                 | ✓   | ✓   | `sign-in` `startCheckInbox`      |
| C10 | The link in the email opens FullVision signed in                                                       | `e/signup-confirmation`                 | ✓   | n/a | `login` `isConfirmLink`          |
| C11 | A used or expired link says so                                                                         | `e/signup-confirmation`                 | ✓   | n/a | `login` `confirmLinkFailed`      |
| C12 | Signing in before confirming the email goes to Check Your Inbox                                        | None found                              | ✓   | ✓   | `login` `handleSignIn`           |
| C13 | Forgot password? emails a link, and asks for the email first if it is blank                            | `u/password-reset` (the link only)      | ✓   | ✓   | `login` `handleForgot`           |
| C14 | That link opens Choose a New Password, then FullVision; a used link says so                            | `u/password-reset`                      | ✓   | n/a | `login` `startPasswordReset`     |
| C15 | An account that won't open says so, and gives Colin's email                                            | `e/account-open-failed`                 | ✓   | ✓   | `sign-in` `promptRestoreAccount` |
| C16 | The sign-in page links to the Privacy Policy. On a Mac it is built and has no test                     | None found                              | ✓   |     | `login.html`                     |

## The Account Itself

| #   | What it does                                                                                                                                                            | Today's proof          | Web | Mac | Where                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --- | --- | ------------------------------------ |
| D1  | There is no Delete Account. The Privacy Policy says to write to Colin, and that everything is then deleted for good after 30 days. On a Mac it is built and has no test | `u/ui` (no button)     | ✓   |     | `ui` `renderDock`, `privacy.html`    |
| D2  | Signing in to an account set to be deleted gives the date and asks: Restore, or Continue deletion, which signs out                                                      | `u/login-auth-restore` | ✓   | ✓   | `sign-in` `showRestoreAccountPrompt` |

Today's app can't change a name, an email or a password for someone who is signed in. The rebuilt app's Settings page does (`docs/decisions/topics/classes-gradebook-and-settings.md`), and is held to these:

| #   | What it does                                                                                                                                                                            | Today's proof | Web | Mac | Where               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | --- | --- | ------------------- |
| D3  | Settings, in the account menu, opens a page to change the name, the email and the password; Demo Mode has none to change. On a Mac it is built and only part of it has a test           | New           | ✓   |     | `features/settings` |
| D4  | A changed name shows in the account menu at once, and after a reload                                                                                                                    | New           | ✓   | ✓   | `features/settings` |
| D5  | A changed email needs the current password, and waits for the link sent to the new address                                                                                              | New           | ✓   | ✓   | `features/settings` |
| D6  | When the server asks both addresses, the first link opened says to open the other                                                                                                       | New           | ✓   | n/a | `app/sign-in`       |
| D7  | A changed password needs the current one; a teacher with no password is emailed a link to choose one. On a Mac it is built and only part of it has a test                               | New           | ✓   |     | `features/settings` |
| D8  | What was wrong is said at its own field, which takes the cursor. On a Mac it is built and has no test                                                                                   | New           | ✓   |     | `ui/Field`          |
| D9  | **Before the new app opens to teachers:** a changed name reaches the student page, and the old email is free for another account. `bootstrap_teacher` keeps the first ones it was given | New           |     |     | the database        |

## Download All My Data

| #   | What it does                                                                                                                                                                      | Today's proof                                | Web | Mac | Where                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | --- | --- | ---------------------- |
| E1  | Saves one Excel file, named FullVision, the teacher's name and the date. On a Mac it is built and has no test                                                                     | `e/download-all-my-data`                     | ✓   |     | `export` `run`         |
| E2  | Contents says what each sheet holds; Summary has every student's course grade, Missing and Late counts, and who is withdrawn. On a Mac it is built and only part of it has a test | `e/download-all-my-data`, `u/export-all`     | ✓   |     | `export` `rows`        |
| E3  | A gradebook sheet for each class, with dates, categories, level colours and Class Average. On a Mac it is built and only part of it has a test                                    | `e/download-all-my-data`, `u/export-all`     | ✓   |     | `export` `gridSheet`   |
| E4  | Sheets for Rubric Levels, Feedback, Observations, Reports, Reflections, Goals & Reflections and Grade Overrides                                                                   | `u/export-all`                               | ✓   | ✓   | `export` `rows`        |
| E5  | Sheets for Handouts and Links, Bulletins, Bulletins Seen, Quizzes (right answers included) and Quiz Answers                                                                       | `u/export-all`                               | ✓   | ✓   | `export` `rows`        |
| E6  | A sheet with nothing in it is left out. On a Mac it is built and has no test                                                                                                      | `u/export-all`                               | ✓   |     | `export` `rows`        |
| E7  | Grades read as the class shows them: levels, percents or both. Drafts are included                                                                                                | `u/export-all`, `u/report-score-seam`        | ✓   | ✓   | `export` `rows`        |
| E8  | Photos of student work are left out, and Contents says so where a class takes work. On a Mac it is built and has no test                                                          | `u/export-all`                               | ✓   |     | `export` `PHOTOS_NOTE` |
| E9  | Archived classes come after the others, marked Archived beside their name and at the top of their own gradebook sheet                                                             | `u/export-all`                               | ✓   | ✓   | `export` `classIds`    |
| E10 | A line on screen says which class is loading, and says to try again if the file could not be made. On a Mac it is built and has no test                                           | `e/download-all-my-data` (that it goes away) | ✓   |     | `export` `status`      |

## Report a Problem

| #   | What it does                                                                                                             | Today's proof                  | Web | Mac | Where                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | --- | --- | ------------------------------------------ |
| F1  | Opens from the account menu, the Help panel and the help site                                                            | `e/report-problem`             | ✓   | ✓   | `ui` `openReportProblem`, `_reportFromUrl` |
| F2  | One box, Describe the Problem, with "Do not include student names.". On a Mac it is built and only part of it has a test | `e/report-problem`             | ✓   |     | `ui` `openReportProblem`                   |
| F3  | Shows what goes with it: the page, the FullVision version and the browser, never student data                            | `e/report-problem`, `u/report` | ✓   | ✓   | `ui` `_reportAttachedText`                 |
| F4  | Send waits for some words, then says the report has been sent. On a Mac it is built and only part of it has a test       | `e/report-problem`             | ✓   |     | `ui` `openReportProblem`                   |
| F5  | With no internet it says the report is kept on this device, and sends it later                                           | None found                     | ✓   | ✓   | `ui`, `shared/data-server-calls.ts`        |
| F6  | In Demo Mode, Copy Text takes the place of Send                                                                          | `e/report-problem`             | ✓   | ✓   | `ui` `openReportProblem`                   |
| F7  | A click beside it keeps what was typed; Escape closes it; Tab stays inside; focus returns to the account button          | `e/report-problem`             | ✓   | ✓   | `ui` `openReportProblem`                   |

## Help

| #   | What it does                                                                                           | Today's proof                          | Web | Mac | Where                                    |
| --- | ------------------------------------------------------------------------------------------------------ | -------------------------------------- | --- | --- | ---------------------------------------- |
| G1  | Help opens a panel beside the page, which narrows; in a small window it opens over the page            | `e/help-panel`                         | ✓   | n/a | `ui` `_helpSync`                         |
| G2  | It lists the articles for the page the teacher is on, then Getting Started                             | `e/help-panel`                         | ✓   | n/a | `ui` `_helpHomeHTML`                     |
| G3  | Search Help looks in titles and summaries, and says when nothing matches                               | `e/help-panel`                         | ✓   | n/a | `ui` `_helpHomeHTML`                     |
| G4  | An article opens in the panel, with Back and Open in Help Site, and stays open from page to page       | `e/help-panel`                         | ✓   | n/a | `ui` `_helpRenderArticle`                |
| G5  | A video opens large over the page                                                                      | `e/help-panel`                         | ✓   | n/a | `teacher/help-video.ts`                  |
| G6  | Glossary, Keyboard Shortcuts, What's New, Report a Problem and All Help Articles are at the foot       | `e/help-panel`                         | ✓   | n/a | `ui` `_helpBoxHTML`                      |
| G7  | Keyboard Shortcuts lists every shortcut, with ⌘ or Ctrl to suit the computer; ? opens it from any page | `e/help-panel`, `u/keyboard-shortcuts` | ✓   | n/a | `ui` `openKeyboardShortcuts`             |
| G8  | The panel is still open after a reload; × and Escape close it                                          | `e/help-panel`                         | ✓   | n/a | `ui` `setHelpOpen`                       |
| G9  | When the articles can't be loaded, it says so                                                          | `e/help-panel`                         | ✓   | n/a | `ui` `_helpRenderBody`                   |
| G10 | One article, Where Your Data Lives, says where data is kept and links to the Privacy Policy            | `u/help-labels` (its button names)     | ✓   | n/a | `help/articles/where-your-data-lives.md` |

## Demo Mode

| #   | What it does                                                                                                                                                       | Today's proof                          | Web | Mac | Where                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | --- | --- | --------------------------------------------- |
| H1  | Try Demo Mode on the sign-in page opens the sample Science 8 class                                                                                                 | `e/pin-gradebook-sort-filter`          | ✓   | ✓   | `login` `enterDemoMode`                       |
| H2  | If that would erase classes on this device, it asks first                                                                                                          | None found                             | ✓   | n/a | `sign-in` `startDemoMode`                     |
| H3  | A signed-in teacher with no classes is offered Open Demo Mode, which says what it clears and how to come back. On a Mac it is built and only part of it has a test | `e/cm-first-run`, `u/cm`               | ✓   |     | `teacher/cm-block-picker.ts` `cmOpenDemoMode` |
| H4  | A Demo Mode button in the top bar says nothing is saved to an account; only Demo Mode has it. On a Mac it is built and has no test                                 | `e/demo-mode-pill`                     | ✓   |     | `ui` `demoPillHTML`                           |
| H5  | It offers Create an Account and Sign In, which leave Demo Mode and remove its data                                                                                 | `e/demo-mode-pill`                     | ✓   | ✓   | `shared/data-demo.ts` `leaveDemoMode`         |
| H6  | Leaving with changes not yet saved asks first                                                                                                                      | `e/demo-mode-pill`                     | ✓   | ✓   | `ui` `leaveDemoMode`                          |
| H7  | Reset Demo Data, there and in the account menu, asks first                                                                                                         | `e/demo-mode-pill`, `u/demo-mode-pill` | ✓   | ✓   | `ui` `resetDemoData`                          |
| H8  | Reset removes every class and brings the sample class back                                                                                                         | `e/demo-mode-pill` (phone)             | ✓   | ✓   | `shared/data-demo.ts` `resetDemoData`         |
| H9  | Demo Mode sends nothing to an account                                                                                                                              | `u/demo-mode-no-server-calls`          | ✓   | ✓   | `supabase` `isDemoMode`                       |

## App Icon Count

| #   | What it does                                                                                                                                   | Today's proof                       | Web | Mac | Where                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | --- | --- | -------------------- |
| I1  | A switch in the account menu, only when FullVision is installed as an app; a browser tab doesn't have it. On a Mac it is built and has no test | `e/app-icon-count`, `u/app-badge`   | ✓   |     | `badge` `row`        |
| I2  | On, the app's icon shows how much is waiting To Grade, over every class that isn't archived. On a Mac it is built and has no test              | `e/app-icon-count`, `u/app-badge`   | ✓   |     | `badge` `toGrade`    |
| I3  | Turning it on asks to allow notifications; refused, it goes back off and says where to allow them. On a Mac it is built and has no test        | `e/app-icon-count`, `u/app-badge`   | ✓   |     | `badge` `flipped`    |
| I4  | It is kept on this device, and the number can change while FullVision is closed                                                                | `e/app-icon-count` (the signing up) | ✓   |     | `badge` `connect`    |
| I5  | Turning it off, or signing out, clears the number and stops it                                                                                 | `e/app-icon-count`, `u/app-badge`   | ✓   | ✓   | `badge` `signingOut` |

## The Whole App

| #   | What it does                                                                                                                                                                | Today's proof                 | Web | Mac | Where                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --- | --- | -------------------------------- |
| J1  | Light or dark follows the computer. There is no switch. On a Mac it is built and has no test                                                                                | `e/contrast`                  | ✓   |     | `shared/tokens.css`              |
| J2  | View choices, such as a sort or what shows beside names, follow the teacher to other computers and come back after signing out                                              | `u/view-prefs-follow-teacher` | ✓   | ✓   | `shared/data-config-settings.ts` |
| J3  | A phone opens the phone app; an iPad or a computer opens the desktop app                                                                                                    | `u/device-routing`            |     | n/a | `shared/device.js`               |
| J4  | With no internet, a line across the top says changes will be saved when the connection returns. On a Mac it is built and has no test                                        | `u/ui`                        | ✓   |     | `ui` `refreshSyncStatusUI`       |
| J5  | When a copy of the app is too old to save, a card says FullVision Was Updated, with Reload and Later; changes are kept. On a Mac it is built and only part of it has a test | `e/app-old`, `u/app-level`    | ✓   |     | `shared/app-old.ts`              |
| J6  | If the sign-in runs out during long writing, a box asks for the password so the draft isn't lost; Not now offers Copy Draft                                                 | `u/data` (that it opens)      | ✓   | ✓   | `ui` `queueSessionExpiredRetry`  |

## The Phone, Where It Differs

These are today's phone page's differences. They need no Web or Mac tick.

| #   | What it does                                                                                           | Today's proof                                              | Where                              |
| --- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ---------------------------------- |
| K1  | It has a sheet called Settings, from ⋯, in place of the account menu. It shows the name and the email  | None found (that it opens: `e/mobile-settings-after-sync`) | `teacher-mobile/settings-sheet.ts` |
| K2  | It says when it was Last Synced                                                                        | `e/mobile-settings-after-sync`                             | `teacher-mobile/settings-sheet.ts` |
| K3  | Help opens the help site in a new tab; there is no panel                                               | `e/help-panel`                                             | `teacher-mobile/settings-sheet.ts` |
| K4  | Switch to Desktop opens the desktop app and is remembered. No button leads back; signing out clears it | `u/device-routing` (that it is remembered)                 | `teacher-mobile/shell.ts`          |
| K5  | There is no Report a Problem and no Download All My Data                                               | None found                                                 | `teacher-mobile/settings-sheet.ts` |
| K6  | Reset Demo Data is only behind the Demo button, and asks inside its sheet                              | `e/demo-mode-pill`                                         | `teacher-mobile/shell.ts`          |

## Not Carried Over

- **Saying a sent report came from the "Help site".** The rebuilt apps' own form names the page it was opened on; the help site's link still opens today's.
- **The code that asks the server to delete an account** (`softDeleteTeacher`). No button has used it since Delete Account was removed in October.
- **The owner's page, `/health`.** It is Colin's own, and no menu leads to it.

## Already in the Rebuilt App

The first lines ticked, and the test that holds each. Later tests name their line themselves. `w/` is the web's `e2e/new-sign-in.spec.js`, and `m/` is the Mac's `SignInTests.swift`.

| Lines    | Web                                                                           | Mac                                                                |
| -------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| A1       | `w/` opens a signed-in teacher's own class, with their name                   |                                                                    |
| B1, B2   | `w/` makes an account, signs in, and signs out of everything                  | `m/signingOutLeavesNothingOnTheMac`                                |
| B4       | `w/` opens a signed-in teacher's own class … and asks before losing a save    | `m/signingOutWithAMarkNotSentAsksFirst`                            |
| B5       |                                                                               | `m/signingOutLeavesNothingOnTheMac`                                |
| C1       | `w/` makes an account …; `w/` says what is wrong                              | `m/aWrongPasswordSaysSoAndSignsNobodyIn`, and the test for C2      |
| C2       | `w/` makes an account …                                                       | `m/opensTheTeachersOwnClassesAndAgainWithNoInternet`               |
| C3, C5   | `w/` Continue with Google comes back signed in, or says it did not finish     |                                                                    |
| C6       |                                                                               | `m/creatingAnAccountChecksThePasswordAndEndsThreeWays`             |
| C7, C8   | `w/` says what is wrong                                                       | the same test                                                      |
| C9       | `w/` says what is wrong; `w/` sends the confirmation email again              |                                                                    |
| C11, C14 | `w/` a used link says so, and a good reset link sets a new password           |                                                                    |
| C12      |                                                                               | `m/anAddressNotConfirmedGoesToCheckYourInbox`                      |
| C13      |                                                                               | `m/forgotPasswordNeedsTheAddressFirst`                             |
| C15, D2  | `w/` asks about an account set to be deleted, and says when one will not open | `m/anAccountThatCannotBeOpened…`, `m/anAccountSetToBeDeletedAsks…` |
| D3 to D8 | `e2e/new-settings.spec.js`                                                    |                                                                    |
| H1       | `w/` Demo Mode from the sign-in page, and out of it to make an account        | `m/demoModeIsKeptApartAndGoesWhenLeft`                             |
| H5       |                                                                               | the same test                                                      |
| H7       | `e/frame` moves between pages, and Reset Demo Data puts the class back        |                                                                    |
| H8       |                                                                               | `DeskTests.swift`, `resettingDemoModeBringsTheClassBack`           |

## Download All My Data: Does Today's App Have It?

**Yes.** It is in the desktop account menu, in Demo Mode too (`teacher/export-all.ts`). It saves one Excel file with up to 14 kinds of sheet, plus one gradebook sheet for each class: lines E1 to E10. `e2e/download-all-my-data.spec.js` downloads the file and reads it back, and `tests/export-all.test.js` checks the sheets. It is for reading and keeping; it can't be loaded back in. The rebuilt web and Mac apps don't have it.

**Archived classes** were left out until 2026-12-22; they are in now, marked Archived (line E9), and the rebuilt web app has the same download in its account menu (`e2e/new-download-all-my-data.spec.js`).

## Decided

Colin answered the five questions on 2026-12-22 (`docs/decisions/topics/classes-gradebook-and-settings.md`):

1. **Archived classes go in Download All My Data, marked Archived.** Line E9 changes with it.
2. **The rebuilt app gets a Settings page.**
3. **A signed-in teacher can change their name, email and password** there.
4. **Deleting an account stays by email to Colin.**
5. **Help is the panel on the web and the help site on the Mac.**

## The Size of It

- **Lines in the list:** 91, of which 6 are the phone's and need no tick. The web is to have the other 85, and 82 are ticked. 18 of those don't apply to the Mac, which is to have 67; 64 are ticked.
- **Today's code:** roughly 5,400 lines. Thirteen files that do only this hold 3,953 (Download All My Data is 1,308 of them); the rest, about 1,450, is parts of `teacher/ui.ts` and `shared/supabase.ts`. The styles in `teacher/styles.css` and the help articles are not counted.
