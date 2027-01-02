# The Teachers' iPhone App

A Swift app beside the phone page (`teacher-mobile/`), not in place of it. Stages 1 to 6 are built (`ios/TeacherApp`): the frame, Grade, Students, Observe, Bulletins and Add Work. Stages 7 (outside the app), 8 (notifications) and 9 (release) are not. First what holds for all of it and what those stages need, then the checklist it must match. How a screen is built: `ios/README.md`.

## What Holds

1. **Grade math is the web's own,** run on the phone in Apple's JavaScript engine. It is never written again in Swift (`docs/decisions/topics/phone-and-iphone-apps.md`).
2. **The web's whole data layer runs on the phone** (`docs/decisions/topics/phone-and-iphone-apps.md`). Swift draws the screens and supplies storage, the network and sign-in. A screen reads and saves only through it.
3. **An installed app keeps working when the server changes.** A teacher's iPhone keeps the app it has until they update. So a call the app uses only gains optional arguments with defaults, and its answer only new fields. Anything else is a new call beside the old one, which stays until no app in use calls it. `tests/teacher-app-contract.test.js` holds only the old tables' calls to this. **Not built:** the same check for `exchange` and `my_classes`, which the app now uses.
4. **Scope:** the phone page's features first. A desktop feature comes later, one at a time, when Colin asks.
5. **iOS 26 and later.** Apple only: Android teachers use the phone page.
6. **Two apps, one set of shared parts** in `ios/FullVisionKit`. The students' app's tests must still pass after a change there.
7. **The look:** light only, in the web page's colours, with buttons squared to 12-point corners. San Francisco, not Inter. An icon beside every button and menu item. Apple's own transitions, custom ones 150 to 250 ms with no bounce. Extending first in every list of levels. Accessible from the first: VoiceOver labels, the largest text sizes, Reduce Motion, 44-point targets.
8. **No names or grades are hidden or blurred,** the app switcher included.
9. **Not an AI app:** Apple's Writing Tools stay off wherever a teacher writes feedback. No iCloud or CloudKit: student data stays in Canada.

## Stage 7: Outside the App

Face ID to open the app, off until turned on. Handoff: each screen says where it is, so the Mac offers fullvision.ca at the same place. New Observation from Control Center, the Lock Screen, the Action Button and Siri ("Observe Cece in FullVision"). A class's pages going up, and Return N, as Live Activities. Uploads that carry on with the app closed. A handful of help tips, each shown once: they run against "no grey helper text", so no more than that.

**Widgets,** drawn from what the app last read and kept in its App Group: To Grade (the count, or the three assessments with the most waiting), Not Observed This Week (a tap opens Sweep on them) and Groups Asking.

**Done when** a teacher observes without opening the app, and each piece works in Demo Mode.

## Stage 8: Notifications

What the web has: `badge-push` works out each teacher's To Grade every 2 minutes and sends a count and nothing else. The app keeps that rule. A push carries only an id and a kind. The phone then asks the server for the words with the teacher's own session, so no name passes through Apple. One it can't read shows "New work in FullVision".

Each notice has its own switch, all on: Work Handed In (one an assessment, gathered over 10 minutes), Revision Sent, Short Answers to Assess, Groups Asking, A Question on Feedback. A tap opens the screen it is about. The app has no hours of its own: the iPhone's Focus and Do Not Disturb decide. The web page gets the count alone.

**Done when** a student hands in on the web and the locked phone shows it.

## Stage 9: Release

To the App Store only on Colin's word.

- **A real iPhone:** on TestFlight for Colin's own phone since Jan 1 2027 (`ios/send.sh`). Version 1.0, the one meant for the App Store, went there on Jan 2 2027. For other teachers when he says.
- **The version check** is built (`AppVersion` in `FullVisionKit`, `docs/decisions/topics/phone-and-iphone-apps.md`). `app-versions.json` has the app's App Store page.
- **Sign in with Apple** is built on the website and in the app (`docs/decisions/topics/classes-gradebook-and-settings.md`, The Account). In the app, a real Apple account opened the FullVision account with the same email, which was the live checks' test account (Jan 2 2027, TestFlight). Still to try: a hidden email with no account, and the website once it is released. The website's secret ends June 30 2027: `scripts/apple-secret.mjs` makes the next.
- **For Apple:** privacy details written from the contract, not from memory; Demo Mode named as App Review's way in; standard encryption only.

## Server Changes Still Needed

| Stage | Change                                                                                      | Kind                                 |
| ----- | ------------------------------------------------------------------------------------------- | ------------------------------------ |
| 8     | `push_subscription` and `save_push_subscription` take an APNs device token                  | A migration                          |
| 8     | What happened, kept for notices, each with its teacher and time                             | A migration                          |
| 8     | A notice's words, read with the teacher's own session                                       | A migration (a new RPC)              |
| 8     | `badge-push` sends through APNs, with a key from Colin's developer account                  | An edge function deploy and a secret |
| 9     | Apple turned on in Supabase Auth, with a Services ID and key from Colin's developer account | Supabase settings                    |
| 9     | Continue with Apple on `login.html` and `teacher-mobile/index.html`                         | A web pull request; a release        |
| 9     | FullVision's sending address registered with Apple's email relay                            | Apple developer settings             |
| 9     | `app-versions.json`, served on fullvision.ca                                                | Web files; a release                 |

**For Colin when it comes up:** Remind These 8 needs a server change, and the students' app's notifications too.

**Traps:** the simulator has no speech model and no camera. App Groups need Colin's developer account on a device. The simulator's Files picker reads one of several `File Provider Storage` folders: the one already holding a file.

## What It Must Match

The checklist against the phone page. Each line is one thing the phone page (`teacher-mobile/`) does, with its web file, the server calls it makes, and the students' app part (`ios/StudentApp/`) to start from, or "new". Tick a line when the Swift app does it in Demo Mode and signed in.

Made on Dec 19 2026 by `scripts/feature-inventory.mjs --teacher`, run twice: once, then checked by hand against `teacher-mobile/` and a walk of the phone page in Demo Mode at iPhone size, then again with the script fixed for what the walk found (labels in `aria-label` and `title`, labels ending in "…", text after an icon, and the student page's bulletin files the phone draws with). Run it again to see what is left:

```bash
node scripts/feature-inventory.mjs --teacher --swift ios/TeacherApp
```

It prints every server call the phone reaches and every label and sentence each screen shows, marking what the Swift app at `--swift` already names. Until that folder exists, every line is still to do.

This list is the iPhone's screens, and the iPad and Mac get their own (`docs/decisions/topics/phone-and-iphone-apps.md`); no hiding or blurring names or grades anywhere; grade math is the web's own (`layer/grades/`), run on the phone (Colin, Dec 19). A `teacher/` file named below is in git history.

**Since December 29 2026** the live site runs on a new data layer and new tables. The app does too, with nothing to set (`scripts/build-teacher-pack.mjs`; `tests/phone-new-layer.test.js`). What an app from before then had yet to send goes to the old tables (`tests/phone-update.test.js`), is counted there, and is entered again by hand (`ios/README.md`, On a Real iPhone). The sync dot can stay red until Sign Out though nothing is lost: when a student flag or an assessment edit was refused and then saved again, and when a mark was sent while the phone was full. The server calls and `shared/` files named below are the old layer's.

## What the List Found

- **The tabs are Students, Observe, Grade and Bulletins.** `tab-room.ts` only measures how much the tab bar covers and `tab-slide.ts` only slides one tab's page into the next. Neither is a screen; SwiftUI's own tab view does both. The other screens are Sign In, Add Work and Settings.
- **The phone does not grade quizzes.** A quiz counts in To Grade, and its sheet says it is graded in its card on a computer, with Grade Everyone (levels by hand) the only way in. The phone loads `teacher/quiz-results.ts` for its model only, so the desktop's quiz calls in that file (`confirm_quiz`, `mark_quiz_answer`, `level_quiz_answer`, `reopen_quiz`, `save_quiz`) are not phone features.
- **The phone's Bulletins already use the students' bulletin view** (`s/bulletins-view.ts`). The students' Swift `BulletinsView` is the natural start.
- **About 30 write calls are reached only by loading, by Demo Mode's seeding, or by sending what another screen of the same browser left unsent**, never by a phone screen: the roster (`create_student_and_enroll`, `update_student`, `withdraw_student`, `reenrol_student`), the learning map (`upsert_`/`delete_` `subject`, `section`, `tag`, `competency_group`, `remove_section`), rubrics and categories (`upsert_rubric`, `delete_rubric`, `save_categories`, `upsert_module`), records (`set_student_note`, `save_term_attendance`, `save_term_rating`, `save_report_config`, `upsert_goal`, `upsert_reflection`, `upsert_core_self_assessment`, `upsert_section_override`), `delete_course`, `set_course_feedback_options`, `patch_teacher_preferences`. A Swift app sends only its own changes, so it needs none of them.
- **Demo Mode does not show** sign-in, Create Account and Google, Restore Account, the sync dot's failures, uploads, App Icon Count, photo expiry or groups asking live. Their lines say "live only"; check them against a real account.

## What Every Screen Stands On (Stage 1)

- [x] **The server calls written down.** The 106 RPCs and 5 storage calls the phone reaches, in `docs/api/teacher-app.json`. The app makes them through the web's data layer (`docs/decisions/topics/phone-and-iphone-apps.md`), so no Swift types are generated.
- [x] **Sign-in kept in the Keychain.** Supabase Auth's session, not a card. Reuse: `StudentApp/Server/SessionStore.swift`. The app opens only once the sign-in and the store can both be read (`TeacherApp/Frame/AppStart.swift`): behind the lock it waits, and a store that won't open shows one screen with Try Again and writes nothing (`docs/decisions/topics/phone-and-iphone-apps.md`). To check on a real iPhone, which alone can lock: with App Icon Count on, leave it locked for some hours with a change waiting, then open it.
- [x] **The offline queue.** Every save kept until the server has it, one `p_idempotency_key` on every try, the time of each change, local ids re-keyed (CLAUDE.md rules 5–7). Web: `shared/offline-queue.ts`, `shared/outbox-*.ts`, `shared/photo-queue.ts`. Reuse: `StudentApp/Server/Outbox.swift`. The web's own, in the engine. Photos and files wait in the app's own store (`ios/TeacherKit/Sources/TeacherKit/Engine/Store+Files.swift`), which it gives `shared/photo-queue.ts` in place of IndexedDB. A screen hands the data layer a picture with `Engine.file` and shows one with `Engine.picture`.
- [x] **The class copy, opened offline.** Web: `shared/data.ts`, `shared/class-copies*.ts`. RPCs: `get_class_bundle`, `get_gradebook`, `get_observations`, `list_course_student_profiles`, `list_course_grade_returns`, `list_course_submissions_since`, `list_course_feedback`, `list_course_recordings`, `list_assessment_markup`, `list_course_core_self_assessments`, `list_course_goal_dates`. Reuse: `StudentApp/Model/LastPages.swift`, `StudentApp/Model/Session+Background.swift`. The web's own, in the engine.
- [x] **Grade math.** Every level, average and summary from `layer/grades/`. In JavaScriptCore on the phone (Colin, Dec 19), the copy built with the app. Reuse: new.
- [x] **Demo Mode.** Made from `data-api/sampleClass.json`. Reuse: `StudentApp/Server/DemoServer.swift` (the pattern). The web's own, in the engine.
- [x] **The contract's test on the web.** `tests/teacher-app-contract.test.js` fails a web pull request that breaks a call the app uses (What Holds, 3). Reuse: new.
- [x] **The version check** (Stage 9). `fullvision.ca/app-versions.json`; below its lowest, Update FullVision and nothing else, unsent saves kept. Reuse: new.
- [x] **Crash reports,** scrubbed as the web's (`shared/sentry-init.js`, `tests/sentry-scrub.test.js`). Reuse: new.
- [x] **Accessibility.** VoiceOver labels, the largest text sizes, Reduce Motion, 44-point targets. The UI tests don't run Apple's accessibility audit (Colin, Dec 19: it failed on GitHub's machines and not on ours). Reuse: the students' app's labels (the pattern).
- [x] **Shared parts in `ios/FullVisionKit`,** moved from the students' app in one go in Stage 1, the students' tests still passing, so Stages 2 to 6 can be built side by side. Reuse: what each line below names. Moved: the look, cards, buttons, the Keychain, the document camera; marks and the marked page, photos made ready to send, the readers of handouts and PDFs, the word processor, the kinds of kept file, playing a recording and writing out its words, the rubric cards, the bulletin's bubble. A line below that still names a `StudentApp/` file names a pattern to read, not code to share: quizzes, groups, answers, the queue and Demo Mode there are built on the students' own server calls, and the teacher's come from the web's data layer.
- [x] **The look.** Colours, cards, buttons. Reuse: `FullVisionKit/Design/Look.swift`, `Parts.swift`, `Controls.swift`.

## Sign In

- [ ] **Sign In** with email and password, Forgot Password?. `teacher-mobile/index.html`. RPCs: `bootstrap_teacher` after Supabase Auth. Reuse: `StudentApp/Server/SessionStore.swift`. Live only. Built; not yet tried signed in.
- [ ] **Create Account**: Display Name, Email, Password, Confirm Password; Check Your Inbox, Resend Email, Use a Different Email, Back to Sign In. `teacher-mobile/index.html`. RPCs: Supabase Auth, then `bootstrap_teacher`. Reuse: new. Live only. Built; not yet tried signed in.
- [ ] **Continue with Google** (Opening Google…). `teacher-mobile/index.html`, `teacher-mobile/shell.ts`. RPCs: Supabase Auth. Reuse: new (Apple's web sign-in sheet). Live only. Built; not yet tried signed in. Its return address, `ca.fullvision.teacher://sign-in`, is in Supabase Auth's redirect URLs (Dec 19).
- [ ] **Sign in with Apple**, under Continue with Google (guideline 4.8). `SignInWithAppleButton`, `Auth+Apple.swift`. With no account it asks before one is made. RPCs: Supabase Auth, `exchange`, then `bootstrap_teacher`. Live only. Built; signed in on Colin's iPhone Jan 2 2027. It hands Apple's code to `apple-sign-in`, live since Jan 2 2027: Apple took our key and the code was traded. Apple being told at the end is still to be seen.
- [ ] **Restore Account** for an account deleted within its window. `shared/sign-in.ts`. RPCs: `restore_teacher`. Reuse: new. Live only. Built; not yet tried signed in.
- [ ] **Delete Account**, last in Settings. `data-api/account.ts`. RPCs: `soft_delete_teacher`. Live only. Built; closed the live checks' test account on Colin's iPhone Jan 2 2027.
- [x] **Try Demo Mode**; in it, Leave Demo Mode (Unsent Changes) and Reset Demo Data. `teacher-mobile/index.html`, `teacher-mobile/shell.ts`. RPCs: none. Reuse: `StudentApp/Server/DemoServer.swift`.
- [x] **Choose a Class**, and the class opened. `teacher-mobile/shell.ts`. RPCs: `list_teacher_courses`, `note_course_opened`, then the class copy's reads. Reuse: `StudentApp/Screens/SettingsView.swift` (Switch Class).

## The Frame

- [x] **The tab bar**: Students, Observe, Grade with To Grade's count, Bulletins. `teacher-mobile/tab-bar.ts`. RPCs: none. Reuse: `StudentApp/StudentApp.swift` (its tab view), the tab icons in `StudentApp/Assets.xcassets`.
- [x] **The top bar**: the class, the Demo badge, Sort on Students, ⋯ for Settings. `teacher-mobile/components.ts`. RPCs: none. Reuse: `StudentApp/Screens/ClassHeader.swift`. Sort is on the Students screen's own bar (Stage 3).
- [x] **The sync dot** (Sync Status, All Changes Saved), the only place a failure shows (rule 5); a tap tries again. `teacher-mobile/components.ts`. RPCs: the queue's own. Reuse: new.
- [ ] **Undo** on a change's toast (Back to Group Grade). `teacher-mobile/components.ts`, `teacher-mobile/grade-group-moves.ts`. RPCs: the change's own. Reuse: new.
- [x] Pull to refresh, the page kept when drawn again, one tab sliding to the next: done by SwiftUI. `teacher-mobile/pull-refresh.ts`, `screen-keep.ts`, `pin-page.ts`, `tab-slide.ts`, `tab-room.ts`. Reuse: `FullVisionKit/Design/Parts.swift`.

## Students

- [x] **The student card stack**, swiped: the level and its bars, + Observe, Profile, To Grade with Add Work on each piece, every piece with its result, All N Pieces. `teacher-mobile/card-stack.ts`, `teacher-mobile/student-card.ts`. RPCs: none (the class copy; results from `layer/grades/`). Reuse: `StudentApp/Screens/LearningView.swift`. Built; the Grade and Add Work buttons open the other stages' screens, which are placeholders until they land.
- [x] **To Return on a student's card**: Draft, Return. `teacher-mobile/student-card.ts`. RPCs: `return_grades`. Reuse: new.
- [x] **All Students** (the name at the top), No Students, and how long photos are kept (Photos In…, Open Class). `teacher-mobile/students-list.ts`, `shared/photo-expiry.ts`. RPCs: `list_course_photo_expiry`. Reuse: new. Photo expiry live only. Photo expiry tried in Demo Mode only (no lines show there). No letter index down the side: the list follows the chosen sort, as the web's does.
- [x] **Sort Students**: Name, Proficiency, Missing Work, Last Observed. `teacher-mobile/tab-students.ts`. RPCs: none. Reuse: new.
- [x] **Profile, the top**: how to say the name, pronouns, languages, Learns Best With…, + Observe. `teacher-mobile/student-detail.ts`. RPCs: `list_course_student_profiles`. Reuse: `StudentApp/Screens/LearningView.swift`. + Observe only switches to the Observe tab until Stage 4's sheet is in.
- [x] **A Private Note From** the student. `teacher-mobile/student-detail.ts`. RPCs: `list_course_responses`. Reuse: new.
- [x] **The student's goal**, its check-ins (Working On It) and Core Competency. `teacher-mobile/student-detail.ts`. RPCs: `list_course_goal_dates`, `list_course_responses`. Reuse: `StudentApp/Screens/QuestionSection.swift` (answers shown, not asked).
- [x] **About Me**: Good At, Hard Right Now, Outside School. `teacher-mobile/student-detail.ts`. RPCs: `list_course_questionnaires`, `list_questionnaire_templates`, `list_course_responses`. Reuse: `StudentApp/Screens/QuestionSection.swift`.
- [x] **What You've Noticed**: the student's observations, Open Concerns, Flagged, All N Observations. `teacher-mobile/student-detail.ts`, `shared/obs-card.ts`. RPCs: `get_observations`, `delete_observation`. Reuse: new.
- [x] **Follow Up** on an observation: + Follow Up, Edit Follow-Up, Delete Follow-Up, Resolved. `shared/obs-follow-ups.ts`, `teacher-mobile/student-detail.ts`. RPCs: `create_observation_follow_up`, `update_observation_follow_up` (found by hand), `delete_observation`. Reuse: new.
- [x] **Reflections**: the student's answers to each reflection. `teacher-mobile/student-detail.ts`. RPCs: `list_course_responses`. Reuse: `StudentApp/Screens/QuestionSection.swift`, `QuestionSection+Scales.swift`.
- [x] **All Work**, each piece opening the grader. `teacher-mobile/student-detail.ts`. RPCs: none. Reuse: `StudentApp/Screens/LearningView.swift`.
- [x] **Competencies**: each one's levels over time, Improving From, Dropped From, Consistently Across N Assessments. `teacher-mobile/student-detail.ts`. RPCs: none (grade math). Reuse: `FullVisionKit/Rubric/RubricCards.swift`. Each opens to its Now and Next Step wording.

## Observe

- [x] **The feed** by day, the student strip, All, Strength, Growth, Concern and Note, Show More, Quoted in Report on a card. `teacher-mobile/tab-observe.ts`, `shared/obs-card.ts`. RPCs: `get_observations`. Reuse: new. In `ios/TeacherApp/Observe`; Demo Mode only, not tried signed in. Press and hold a card for one student's. Follow-ups on a card are the Follow Up line's (Students).
- [x] **New Observation**, in a composer at the foot of Observe (`Observe/ObsComposer.swift`, `docs/decisions/topics/observations-and-bulletins.md`), opened from a box by the tabs (`docs/decisions/topics/observations-and-bulletins.md`): the kind, Student, What Did You Notice?, Context, Tags with + Add Tag, Also Save as Starter, Assessment, Competency, Add. `teacher-mobile/tab-observe.ts`, `shared/obs-capture.ts`. RPCs: `create_observation`, `upsert_observation_template`. Reuse: `FullVisionKit/Design/Controls.swift`. In `ios/TeacherApp/Observe`; Demo Mode only, not tried signed in.
- [x] **Starters**: Most Used, Suggestions, Save Starter, Edit My Starters…. `shared/obs-capture.ts`, `teacher-mobile/tab-observe.ts`. RPCs: `upsert_observation_template`, `delete_observation_template`. Reuse: new. In `ios/TeacherApp/Observe`; Demo Mode only, not tried signed in.
- [x] **Edit and Delete Observation**. `teacher-mobile/tab-observe.ts`. RPCs: `update_observation`, `delete_observation`. Reuse: new. In `ios/TeacherApp/Observe`; Demo Mode only, not tried signed in.
- [x] **Flag a student** (Concern Added). `teacher-mobile/tab-observe.ts`. RPCs: `update_enrollment`. Reuse: new. In `ios/TeacherApp/Observe`; Demo Mode only, not tried signed in.
- [x] **Sweep**: N of 27 Observed Today, Roster Order or Longest Since Observed, each student's kind and starters, Write Instead…, Save and Next, Skip. `teacher-mobile/sweep.ts`. RPCs: `create_observation`. Reuse: new. In `ios/TeacherApp/Observe`; Demo Mode only, not tried signed in.

## Grade

- [x] **The assessment list**: To Grade, To Return and All (Recent, See All Assessments), N to Grade and N Not In on each, All Caught Up, No Assessments. `teacher-mobile/tab-grade.ts`. RPCs: none. Reuse: `StudentApp/Model/AssignmentGroups.swift` (the pattern). Built: `ios/TeacherApp/Grade/GradeView.swift`, `List/`. Under date headings, each piece says what the Mac's Assignments card says (Colin, Dec 25): its category in the website's colours, its rubric or scoring, Pair or Group, Recordings, its due date, and To Grade, To Return, Missing and Not In as coloured words. The words come from the card's own rules (`features/assignments/model/card.ts`). To Grade and To Return leave the slider when they are empty. The filter is in the top bar beside the sync dot, only on All and Recent.
- [x] **Filter**: Status (Needs Grading, All Graded), Date (This Week, Last 30 Days, each term), Category, Module, Clear All. `teacher-mobile/tab-grade.ts`. RPCs: none (kept per class on the device). Reuse: new. Built: `List/FilterSheet.swift`.
- [x] **New Assessment** (`docs/decisions/topics/phone-and-iphone-apps.md`): + on Grade opens the web's form: title, description, category, type, module, dates, students, pairs and groups, scoring, rubric (choose, copy or write one), competencies, student work, handouts and links, other classes, Save as Draft, Create and Add Another. Drafts are first on All, and open in it again. RPCs: `create_assessment`, `update_assessment`, `upsert_rubric`, `start_handout_upload`, `finish_handout_upload`, `set_assessment_student_work`. Built: `ios/TeacherApp/NewAssessment/`, on the web's rules in the engine (`scripts/teacher-pack/new-assessment.mjs`). Demo Mode only, not tried signed in.
- [x] **An assessment's actions** (the web's ⋯; here a swipe, or press and hold): Grade the N Waiting, Add Work for the N Not In, Split a Scan, Work Wall, Grade Everyone. `teacher-mobile/tab-grade.ts`. RPCs: none. Reuse: new. Built: `List/PieceRow.swift`; Add Work and Split a Scan open Stage 6's `AddWorkView`.
- [x] **The grader's frame**: who is on screen and the switcher, the progress bar, Next Student, Return and Next, Return and Finish, All Caught Up. `teacher-mobile/tab-grade.ts`, `teacher-mobile/grade-look.ts`. RPCs: `return_work`, `return_grades`. Reuse: new. Built: `Grader/`. Return waits 7 seconds for Undo, and is sent at the next Return, on leaving the grader, or when the app goes to the background.
- [x] **Levels**: each criterion or competency's EMG, DEV, PRF, EXT, with + and −; Grade by Rubric or Grade by Competencies; No Level Suggested Yet; points typed; a rubric's checks. `teacher-mobile/tab-grade.ts`, `shared/rubric-checks.ts`, `shared/rubric-scale.ts`, `shared/points-typed.ts`. RPCs: `upsert_score`, `upsert_tag_score`, `upsert_rubric_score`, `set_rubric_check`. Reuse: `FullVisionKit/Rubric/RubricCards.swift`. Grade math: Colin's call. Built: `Grader/LevelRow.swift`, `Grader/PointsView.swift`. Levels, + and −, checks and points are saved by the web's own functions (`features/assignments/model/phoneActs.ts`); nothing is worked out in Swift.
- [x] **Press and hold a level** for its sheet. `teacher-mobile/level-sheet.ts`. RPCs: the level's own. Reuse: `FullVisionKit/Rubric/RubricCards.swift`. Built: `Grader/LevelSheet.swift`, on a competency's level as on the web page; a criterion's levels open under its name.
- [x] **Comments**: Comment on a criterion, Comment for the student (Comment for Both on a pair), From the Bank. `teacher-mobile/tab-grade.ts`, `shared/rubric-comments.ts`. RPCs: `save_score_comment`, `add_rubric_overall_comment`. Reuse: new. Built: `Grader/Comments.swift`. Saved a moment after the last key and before leaving the card.
- [x] **Late, Missing, Excused**, Day Late, Unsubmit, Take Off. `teacher-mobile/grade-look.ts`. RPCs: `set_score_status`. Reuse: new. Missing and Excused change grades. Built: `Grader/GraderBar.swift` (⋯), the chips on the card, and the not-in card; Undo on each.
- [x] **The student's work on the card**: the pages, Full Screen, Nothing Handed In, Sent By, Grade From Paper, Keep It. `teacher-mobile/grade-photos.ts`, `teacher-mobile/grade-reader.ts`, `teacher-mobile/grade-reader-bar.ts`, `shared/work-thumbs.ts`. RPCs: `list_course_submissions_since`, `mark_handed_in_paper`, `set_assessment_student_work`, `delete_submission`. Reuse: `FullVisionKit/Pages/MarkedPage.swift`, `FullVisionKit/Files/PagesReader.swift`. Built: `Work/WorkOnCard.swift`, `Work/ReaderView.swift` (Full Screen scores one row at a time and goes on to the next row with no level).
- [x] **Mark Up** a page: lines, highlights, Colour, Add Note and Save Note, Undo, Redo, each Page. `teacher-mobile/markup.ts`, `shared/markup-draw.ts`, `shared/markup-paint.ts`. RPCs: `list_assessment_markup`, `save_markup`. Reuse: `FullVisionKit/Pages/MarkedPage.swift` and `FullVisionKit/Pages/Marking.swift` show the marks; drawing is new (PencilKit). Built: `Work/MarkUp.swift`, `MarkUpView.swift`, `PageCanvas.swift`, `PageDrawing.swift`. Not built: the web's snapping of a highlight to a line of text (`shared/markup-snap.ts`).
- [x] **A student's writing** with the teacher's pinned comments, From the Bank, Delete Comment. `teacher-mobile/grade-writing.ts`, `teacher-mobile/grade-writing-comments.ts`, `teacher/writing-comments.ts`, `shared/writing-marks.ts`, `shared/writing-work.ts`. RPCs: `get_submission_writing`, `save_writing_comments`. Reuse: `FullVisionKit/Writing/RichEditor.swift` (read only), `FullVisionKit/Writing/RichText.swift`, `StudentApp/Model/Writing.swift`. Built: `Work/WritingView.swift`, `WritingMap.swift`. Select words, then Comment in the menu; the web's tap on a sentence is not built.
- [x] **A file kept as it is**: Word, Pages, PowerPoint, Excel, Keynote or Numbers, with Download the … File. `teacher-mobile/grade-kept.ts`, `shared/kept-file.ts`. RPCs: the work's own link. Reuse: `FullVisionKit/Files/FileKind.swift`, `StudentApp/HandIn/WordFile.swift`. Built: `Work/KeptFileView.swift`. It opens in Quick Look (Open the File), which can share it on to its app. Not tried with a signed-in teacher's file.
- [x] **A recording**: its parts played, the wave, Comment at a moment (Hear, Again, Delete Comment). `teacher-mobile/grade-audio.ts`, `grade-audio-player.ts`, `grade-audio-wave.ts`, `grade-audio-moments.ts`, `grade-audio-comment.ts`, `grade-audio-model.ts`. RPCs: `list_course_recordings`, storage `student-audio` (signed link), `save_recording_comments`. Reuse: `FullVisionKit/Recording/WholePlayer.swift`, `PartPlayer.swift`; `StudentApp/Recording/ListenView.swift` (the pattern). Built: `Work/RecordingView.swift`, `MomentSheet.swift`, with 1×, 1.5× and 2×. An older WebM recording says it can't play on an iPhone. Heard in the simulator only.
- [x] **Pair and group work**: one grade for the group, Grade Separately, Back to Group Grade, Line for One Student, Only On. `teacher-mobile/grade-group-rows.ts`, `grade-group-moves.ts`, `teacher-mobile/crit-own.ts`. RPCs: `create_assessment`, `update_assessment`, `delete_assessment`, `upsert_score`, `upsert_rubric_score`, `upsert_tag_score`, `set_rubric_check`, `save_score_comment`. Reuse: `FullVisionKit/Rubric/Whose.swift`. Grade math: Colin's call. Built: `Grader/` (⋯ on the card and on a row, Line for One Student).
- [x] **Groups Asking**: N Groups Asking, OK or Say No, Change Group (Who Moves?, New Group, Not in a Group). `teacher-mobile/team-phone.ts`, `teacher-mobile/team-phone-change.ts`, `teacher/team-teacher-model.ts`. RPCs: `list_team_requests`, `answer_team_request`, `change_groups`. Reuse: `StudentApp/HandIn/TeamView.swift`, `StudentApp/Model/TeamWork.swift`. Live only. Built: `List/GroupsAskingView.swift`. Seen with Demo Mode's sample requests, not live.
- [x] **Drafts and To Return** in a class that holds grades: the Draft mark, Saved. Not Returned Yet., Return N, Nothing to Return, Returned. `teacher-mobile/tab-grade.ts`. RPCs: `return_grades`, `list_course_grade_returns`. Reuse: new. Built: To Return on the list, Return N, and the Return bar's words.
- [x] **Return for Revision**: What to Fix (The Whole Assignment or its rows), Revise By, and taking it back. `teacher-mobile/revision-sheet.ts`, `teacher-mobile/tab-grade.ts`. RPCs: `return_for_revision`, `set_revision_request`, `cancel_revision`. Reuse: `StudentApp/Screens/BeforeAfterView.swift` for the revision when it comes back. Built: `Grader/ReturnBar.swift`.
- [x] **Take Back** a returned grade (Taking Back…). `teacher-mobile/grade-take-back.ts`. RPCs: `take_back_return`, `list_course_grade_returns`. Reuse: new. Built: `Grader/ReturnBar.swift`, held 6 seconds with Undo.
- [x] **Work Wall**: everyone's work side by side, Sort (Newest First, Oldest First, To Grade First), Flip Through Work, Grade in This Order. `shared/work-wall.ts`. RPCs: none. Reuse: `FullVisionKit/Files/PagesReader.swift` (pages side by side). Built: `Work/WorkWallView.swift`, with the Work Wall's own sorts (Name, To Grade First, Level), its filters and Grade in This Order. Newest First, Oldest First and Flip Through Work are the student Work tab's, not the Work Wall's, and are not here.
- [x] **A quiz** in To Grade: its count, the sheet saying it is graded on a computer, Grade Everyone. `teacher-mobile/grade-quiz.ts`, `teacher/quiz-results.ts` (model only), `shared/grader-quiz.ts`. RPCs: `list_quiz`, `list_quiz_tries`, `list_quiz_written`. Reuse: `StudentApp/Model/Quizzes.swift`, `StudentApp/Model/QuizRules.swift`. Built: `List/PieceRow.swift`.

## Bulletins

- [x] **The feed** as bubbles by day: the pinned reminder (Until, Hide This Reminder), links, photos and PDFs paged, N Not Seen or All Seen, Nothing Posted Yet. `teacher-mobile/bulletins-bubbles.ts`, `bulletins-model.ts`, `bulletins-pin-done.ts`, `s/bulletins-view.ts`. RPCs: `list_bulletins`, storage `bulletin-files` (signed links). Reuse: `FullVisionKit/Bulletins/BulletinBubble.swift`, `StudentApp/Model/Bulletins.swift`.
- [x] **Write a Bulletin**, in a composer at the foot of the feed (`Bulletins/BulletinComposer.swift`, `docs/decisions/topics/observations-and-bulletins.md`): Announcement or Reminder, Words, Add a Link (Link Name), Add a File, Linked To, Stays Pinned Until, Let Students React, Post. `teacher-mobile/bulletins-write.ts`, `teacher-mobile/tab-bulletins.ts`. RPCs: `post_bulletin`, `add_bulletin_file`, `finish_bulletin_file`, storage `bulletin-files` upload. Reuse: `FullVisionKit/Design/Controls.swift`. Done in Demo Mode: Add a Photo and Add a File (a PDF or picture) are two buttons, not one menu.
- [x] **Post a Photo** of the board, now Take a Photo in the composer. `teacher-mobile/tab-bulletins.ts`. RPCs: storage `bulletin-files` upload, `post_bulletin`. Reuse: `FullVisionKit/Camera/PageCamera.swift` (Apple's document camera squares the board). Done with Apple's document camera on a phone; the simulator has no camera, so it offers Choose a Photo there. The camera itself is not tried.
- [x] **A post not sent yet**: Not Sent Yet, Take It Back, Put It Back in the Box, Keep What I Have. `teacher-mobile/tab-bulletins.ts`, `bulletins-bubbles.ts`. RPCs: the queue's. Reuse: `StudentApp/Server/Outbox.swift`. Proved by a Swift test (`BulletinTests`): written with no connection, it survives closing the app and posts once, photo included, when the connection returns.
- [x] **Edit or Delete This Bulletin**, pin and unpin, Copied. `teacher-mobile/bulletins-edit.ts`. RPCs: `edit_bulletin`, `delete_bulletin`, `remove_bulletin_file`. Reuse: new. Share on a reminder opens Apple's share sheet, which has its own Copy, so there is no separate Copied message.
- [ ] **Show Who Has Seen It**: Not Seen Yet, No Card Yet, Page Paused, Show It Again To, Record an Observation For. `teacher-mobile/bulletins-seen.ts`. RPCs: `list_bulletin_seen`, `show_bulletin_again`, `create_observation`. Reuse: new. (The script also links `set_student_page_options` here, through Demo Mode's reader; the phone never changes the student page's options.) Not done: Record an Observation For, which waits on the Observe stage's new-observation screen. Everything else on the line is built.

## Add Work

- [x] **Add Work for one student**: pages from the camera or a file, Save and Grade. `teacher-mobile/add-work.ts`. RPCs: `start_work_upload`, storage `student-photos` upload, `finish_work_upload`, `set_assessment_student_work`, `mark_handed_in_paper`. Reuse: `FullVisionKit/Camera/PageCamera.swift`, `FullVisionKit/Pages/WorkPage.swift`, `StudentApp/Server/Outbox.swift`. Uploads live only. Built in `ios/TeacherApp/AddWork/` on the Mac's rules in the engine (`features/add-work/mac/phone.ts`, `phoneOne.ts`); pages wait in the app's store until sent, and Replace Them asks first. Uploads go while the app is open; not in the background yet (Stage 7).
- [x] **Add Work for the Class**: files to each student, Already In, Replace Them or Add as More Pages, On Paper, Move To…, Leave Not In, Grade in Scan Order. `teacher/add-work-class.ts`, `shared/add-work-stage.ts`. RPCs: as above, and `list_course_submissions_since`. Reuse: `FullVisionKit/Camera/PageCamera.swift`. Grade in Scan Order opens only the first student until Grade (Stage 2) can take a list. Two Classes and the Upside Down? sticker hint are desktop only.
- [x] **Split a Scan**: one PDF of everyone's pages, Pages per Student, One Page More or Fewer, Leave Out Blank Pages, Match the Named Pieces, Class List Order, Check the N Pieces. `teacher-mobile/split-scan.ts`, `split-scan-model.ts`, `teacher/add-work-split.ts`, `shared/add-work-split-model.ts`. RPCs: as above. Reuse: `FullVisionKit/Files/PagesReader.swift` (PDF pages); the splitting is the web's own, in the engine.

## Settings

- [ ] **Settings**: who is signed in, Last Synced, Help, Sign Out. `teacher-mobile/settings-sheet.ts`. RPCs: none. Reuse: `StudentApp/Screens/SettingsView.swift`.
- [x] **App Icon Count**: To Grade on the app's icon, set by the app whenever the count changes and at Background Refresh. Stage 2. `shared/app-badge-teacher.ts`. RPCs: none on the phone (`save_push_subscription`, `delete_push_subscription` come with Stage 8). Apple: `setBadgeCount`. Reuse: `StudentApp/Model/Outside.swift`. Built: `Grade/GradeSettings.swift`, with Background Refresh (`Info.plist`, `TeacherApp.swift`). Not seen on a real iPhone.
- [ ] Switch to Desktop: web only; the app may link to fullvision.ca instead.

## Beyond the Web Page

Not on the phone page; in the app on Colin's word (`docs/decisions/topics/phone-and-iphone-apps.md`).

- [ ] **Face ID** to open the app, off until turned on. Stage 7. Apple: `LocalAuthentication`. Reuse: new.
- [ ] **Handoff** to the Mac at the same place, in place of Switch to Desktop. Stage 7. Apple: `NSUserActivity`. Reuse: new.
- [x] **Mark Up with PencilKit.** Stage 2. Apple: `PKCanvasView`, `PKToolPicker`. Reuse: `FullVisionKit/Pages/MarkedPage.swift`, `FullVisionKit/Pages/Marking.swift`. Built with `PKCanvasView` and the app's own tool row: Apple's tool picker offers any colour, and a mark keeps only red, green or blue.
- [x] **Quick Look** for Word, Pages, PowerPoint, Excel, Keynote and Numbers files. Stage 2. Apple: `QLPreviewController`. Reuse: `FullVisionKit/Files/FileKind.swift`. Built: `Work/KeptFileView.swift`.
- [x] **Shake to Undo** the last marking; Colin reviews its pull request. Stage 2. Apple: `UndoManager`. Reuse: new. Built: a level, + or −, points or completion mark, put back newest first by the web's own `Grader.undo`, which leaves a cell changed since alone. Only real changes are kept, and the list is cleared when the grader closes or the class changes. Ticks, comments and statuses keep their own Undo. A shake has not been tried: the simulator's tools can't shake it, so only the undo itself is tested.
- [x] **A sparkline** for each competency's change on the Profile. Stage 3. Apple: Swift Charts. Reuse: new.
- [ ] **Spotlight** finds a student by name. Stage 3. Apple: `CoreSpotlight`. Reuse: `StudentApp/Model/Spotlight.swift`. Not built: Colin, Dec 19, no student names in the iPhone's search.
- [ ] **Speak an observation**, written out on the phone. Stage 4. Apple: `SpeechAnalyzer`. Reuse: `FullVisionKit/Recording/SpeechToText.swift`. Built (`ios/TeacherApp/Observe/SpeakButton.swift`); not tried: the simulator has no speech model, so it needs a real iPhone.
- [x] **Names and sticker codes read** from scanned pages. Stage 6. Apple: Vision text and barcode reading. Reuse: new. A name read is only offered; the teacher taps it on. A sticker names its piece By Sticker, checked in Check the N Pieces.
- [x] **Share into FullVision** from any app, to Add Work or Split a Scan. Stage 6. Apple: a share extension and App Group. Reuse: `ios/FullVisionShare/`, `ios/Shared/Shelf.swift`. In `ios/TeacherShare/`, App Group `group.ca.fullvision.teacher`. Tested by a shared scan placed on the shelf; not yet tried from Photos or Files on a real iPhone.
- [ ] **Uploads as a Live Activity.** Stage 7. Apple: ActivityKit. Reuse: `ios/Live/`, `StudentApp/Model/Live.swift`.
- [ ] **New Observation from outside the app:** Control Center, the Lock Screen, the Action Button, Siri, and the Not Observed widget. Stage 7. Apple: App Intents, WidgetKit controls and widgets. Reuse: `StudentApp/Model/Asking.swift`, `ios/FullVisionWidgets/`.
- [ ] **Return N as a Live Activity.** Stage 7. Apple: ActivityKit. Reuse: `ios/Live/`.
- [ ] **A Teaching Focus filter** opening the class being taught. Not built: Colin, Dec 19, dropped (`docs/decisions/topics/phone-and-iphone-apps.md`).
- [ ] **Help tips**, a handful, each shown once. Stage 7. Apple: TipKit. Reuse: new.

## Notifications, the App Icon Count and Widgets

On Colin's word (`docs/decisions/topics/phone-and-iphone-apps.md`). How each works: Stages 7 and 8, above.

- [ ] **To Grade widget**, small and medium, and on the Lock Screen. Stage 7. Apple: WidgetKit. Reuse: `ios/FullVisionWidgets/`, `ios/Shared/Glance.swift`.
- [ ] **Not Observed This Week widget**; a tap opens Sweep on them. Stage 7. Apple: WidgetKit. Reuse: `ios/FullVisionWidgets/`.
- [ ] **Groups Asking widget**, when any are. Stage 7. Apple: WidgetKit. Reuse: `ios/FullVisionWidgets/`.
- [ ] **Server: APNs device tokens** in `push_subscription` and `save_push_subscription`. Stage 8, before its screen. A migration.
- [ ] **Server: `badge-push` sends through APNs**: the count with the app closed, and each notice as its id and kind. Stage 8. An edge function deploy, with an APNs key from Colin's developer account.
- [ ] **Server: a notice's words**, read by the phone with the teacher's own session. Stage 8. A new RPC.
- [ ] **The Notification Service Extension** that fetches a notice's words on the phone. Stage 8. Apple: `UNNotificationServiceExtension`. Reuse: new.
- [ ] **Work Handed In**, one notice per assessment. Stage 8. Reuse: new.
- [ ] **Revision Sent.** Stage 8. Reuse: new.
- [ ] **Short Answers to Assess.** Stage 8. Reuse: new.
- [ ] **Groups Asking.** Stage 8. Reuse: new.
- [ ] **A Question on Feedback.** Stage 8. Reuse: new.
- [ ] **Each notice's switch** in Settings; no hours of the app's own. Stage 8. Apple: `UNUserNotificationCenter`. Reuse: `StudentApp/Screens/ReminderOffer.swift` (asking once, from the teacher's tap).

## What the Script Cannot See

It follows calls by function name, so a call made from a click handler wired by data attribute, through a stored callback, or by a name used everywhere (`answer`, `load`) is missed; the second run's list of "loaded, reached from no phone file" holds 98 such calls, nearly all the desktop's. The ones the phone makes were added above by hand: `save_push_subscription`, `delete_push_subscription`, `update_observation_follow_up`. A label built from pieces shows only its fixed part ("Comment for", "Grade the"). Run it again after each stage, and walk the phone page in Demo Mode for the rest.
