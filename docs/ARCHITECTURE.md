# FullVision Architecture

A map of how FullVision is built now. Why it is built this way is in [`DECISIONS.md`](DECISIONS.md) and [`decisions/`](decisions/); open work is in [`ROADMAP.md`](ROADMAP.md) and [`STATUS.md`](STATUS.md).

On December 29 2026 fullvision.ca moved to a new computer app, a new data layer and new tables. The computer app from before is out of use ("The old computer app", at the end).

## The pages

| Who opens it                    | What                                                      | Starts at                               | Data                                         |
| ------------------------------- | --------------------------------------------------------- | --------------------------------------- | -------------------------------------------- |
| Teachers, on a computer or iPad | The computer app: React, in `app/`, `features/` and `ui/` | `app/index.html`, `app/main.tsx`        | The new tables, through `door/` and `layer/` |
| Teachers, on a phone            | The phone page: TypeScript, in `teacher-mobile/`          | `teacher-mobile/index.html`             | The same door and layer                      |
| Teachers, on an iPhone          | The teacher's iPhone app: SwiftUI, in `ios/TeacherApp/`   | `ios/TeacherApp.xcodeproj`              | The same door and layer, packed into the app |
| Students, with a printed card   | The student page: TypeScript, in `s/`                     | `s/index.html`                          | The new tables, through `student-submit`     |
| Students, on an iPhone or iPad  | The students' iPhone app: SwiftUI, in `ios/StudentApp/`   | `ios/StudentApp.xcodeproj`              | The same `student-submit`                    |
| The owner                       | The health page                                           | `health.html`, `shared/health-entry.ts` | A function only the owner may run            |

Teachers are the only accounts; students have no logins and there is no parent portal. `launch.html` and `shared/device.js` send a Home Screen copy to the right app, and `data-api/phoneApp.ts` sends a phone from the computer app to the phone page: a phone is a screen under 600 points on its short side, not set to Switch to Desktop. Help (`help/`), `privacy.html` and the front page (`index.html`) have no data.

app.fullvision.ca, where the new app was tried, only sends people to the same page on fullvision.ca (`app/netlify.toml`).

The Mac app (`ios/TeacherMac/`, with its screens in `ios/TeacherDesk/`) and the iPad app are set aside, with no date. **The Mac app stays closed:** it is built on the old data layer and saves to the old tables.

## From a press to the database

```
app/ and features/ (React)   teacher-mobile/   ios/TeacherApp/
                 \                |               /
                  door/   the typed reads and saves a screen may ask for
                    |
                  layer/   the device's copy, the waiting changes, the grades
                    |
                  public.exchange   one call for a class: changes in, news out
                    |
                  fv   the tables

s/ and ios/StudentApp/   ->   student-submit   ->   student_new   ->   fv
```

## The computer app

`app/` is the frame, `features/<page>/` one folder a page, `ui/` the shared parts. What may import what, and the rules a check holds, are in [`new-code.md`](new-code.md).

- **Start.** `app/main.tsx` sends a phone to the phone page, opens Demo Mode for `/login.html?demo=1`, or opens the teacher's classes and draws. The classes saved on the device show at once, and nothing is sent until the sign-in is checked.
- **Addresses.** `app/pages.ts` names every page and `app/routes.tsx` routes them (TanStack Router): `/dashboard`, `/assignments`, `/bulletins`, `/observations`, `/gradebook`, `/reports`, `/student`, `/settings`, `/class-settings`, `/assignments/new`, `/quizzes`, `/add-work`, `/observations/starters` and `/login.html`. A new one also goes in `APP_PAGES` in `scripts/new-app-site.mjs`, or the site doesn't serve it. Old links, such as `/dashboard?manage=…`, still open the right page.
- **Pages.** `features/<page>/model/` holds what a page shows and what a press does, with no screen code. `web/` holds its React screens, and `mac/` lists what the Mac and iPhone apps ask for by name. `app/<Page>Page.tsx` puts a page in the frame.
- **Reports and comments.** Print Reports is `features/print-reports/`, and the Term Questionnaire and Write Comments are `features/reporting/`. The Comment Bank is data in `data/comment-bank/`, built into `shared/comment-bank.js` by `scripts/build-comment-bank.mjs`. No model writes text.
- **Not rebuilt yet.** Some of what the app runs is still older TypeScript that the door calls: drawing a printed report, the comment engine, Preview as Student, the readers of photos, PDFs and recordings. It is in `shared/`; nothing live outside `teacher/` loads a file from there (`tests/nothing-borrows-from-teacher.test.js`).

## The door

A screen reads and saves only through the door ([`data-api.md`](data-api.md)).

`door/` is the live one. `data-api/` is the older one, over the old data layer. Screens import from `data-api/`, and a build made with `FV_LAYER=new` puts the file of the same name in `door/` in its place (`scripts/new-door.mjs`, which lists the few `data-api/` files that serve both). Netlify's build sets it, because `netlify.toml` has `FV_SITE = "new"`. **A build or a dev server without `FV_LAYER=new` runs on the old data layer.**

## The data layer

`layer/`; each file is described in [`../layer/README.md`](../layer/README.md). The device is asked first, and the server is the source of truth.

- **A change** is one press, however many marks and settings it touches (`layer/change.ts`). It shows at once, is written to the device a moment later, and is sent in the order made. It comes off the list only when the server has answered for it (`layer/changes.ts`).
- **On the device** (`layer/browser-store.ts`): one IndexedDB database an account, named `fullvision <teacher id>`, with the classes, marks, waiting changes, refused changes and files on their way up. Every tab uses the same one and tells the others; a Web Lock lets one tab send at a time. `layer/at-once.ts` notes a change in localStorage for the few milliseconds IndexedDB takes. The iPhone app keeps the same in its own store (`layer/app/`).
- **Sending** (`door/sending.ts`): a moment after a change; again after 1 second, then twice as long each time up to 30, while there is no answer; when the internet or the page comes back; and every minute, for what was done on another device.
- **A class that gets no answer** is tried again at its own times, 1 second later up to 30, whatever goes well elsewhere (`layer/late.ts`). Each class is one request, and the next is chosen when it ends: what has something to send, then what is only asked for, then what failed. No answer for two running ends the round, as there is no internet, and all of them are then tried together. A request is given up on after 30 seconds in which nothing of it came (`shared/in-time.ts`), and a large one is first given the time to go up at 8 kB a second; sent again, it counts once. Files go up beside the marks, never in turn with them, and have no limit: one that hangs holds the files after it, and Sign Out.
- **One the server can't take** stays in its place, tried again, and all that was done after it in that class waits behind it: order carries meaning, as when a Return follows a mark. Other classes go on. The sync dot says so at once, or after half a minute when the trouble is passing or nothing answers (`door/sending.ts`), and Sign Out counts what waits in every class. A sign-in the server calls expired is renewed once, then the dot says Signed out.
- **As the web app opens** (`door/open.ts`) the class saved on the device shows at once, locked, while the server checks the sign-in. Nothing is written, sent or asked for until the check ends. It ends by itself after about 12 seconds with no answer, so a teacher with no internet can work. A check that fails takes the classes off the device and goes to Sign In; what waited to be sent from before stays. The phone page doesn't ask the server, and the Mac and iPhone apps answer the check themselves.
- **One call:** `public.exchange` takes a class's waiting changes and the number this device holds the class at, and answers what became of each change and everything newer. `public.my_classes` lists the classes. A few things that aren't changes have calls of their own (`door/session.ts`).
- **Sent twice counts once.** A change has an id made on the device, and the server answers the second time with the outcome of the first.
- **The newer edit stands,** by the time it was made: the server's clock less the change's age. Each mark part and each field is settled by itself, so two devices that change different things both keep them.
- **Ids are made on the device** and are the ones the server keeps. There is no temporary id and nothing is re-keyed. A thing there is only one of, such as a student's goal on a competency, has an id worked out from what it is about (`layer/slot.ts`).
- **Files** (`layer/files.ts`) are kept on the device, then named by a change, then sent. The device's copy goes only when the server says it has the file whole.
- **What the teacher sees:** only the sync dot (`door/saving.ts`; CLAUDE.md rule 5).
- **Signing out** deletes the account's database from the browser, after saying what would be lost.
- **Demo Mode** is a server in the page (`layer/demo/`) with the database's own rules, holding `door/sampleClass.json`. The database's tests run on it too (`npm run test:demo-server`).

What a device still held from before December 29 is sent by the old data layer, which loads beside the new one (`data-api/layer.ts`). It goes to the old tables, and nothing brings it over from there (below).

## Grades

- `layer/grades/` works out every grade a teacher sees, on the computer, the phone page and the iPhone app. `layer/grades/for-class.ts` is where a screen starts.
- `shared/calc.ts` works out what a student sees, on the student page and in `student-submit`. The old data layer, and so the Mac app, uses it too, and the live teacher screens take some of its wording, formatting and checking of quiz answers.
- The rules are the same, so a change to one is made in both. `tests/new-grades-same-as-today.test.js` and `tests/new-quiz-scores-same-as-today.test.js` fail when they differ.
- A class's grading style is Proficiency, Letter or Both. Categories drive letter and percentage; proficiency comes from the competencies.

## The database

Supabase project `gradebook-prod` in `ca-central-1`. Student data stays in Canada.

| Schema           | What it holds                                                                                                                                        | Its source                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `fv`             | The new tables, and the functions that keep their rules                                                                                              | `database/tables`, `functions`      |
| `public`         | The functions the apps call, the new ones among them; and the old tables                                                                             | `database/functions`, `migrations/` |
| `student_new`    | What `student-submit` and `teacher-cards` call. The files in `database/` say `student_submit`; `scripts/beside-today.mjs` gives it this name on live | `database/functions/student-*.sql`  |
| `fv_move`        | What moved each class, and keeps the old and new tables alike                                                                                        | `database/move/`                    |
| `student_submit` | What the two edge functions called before the move                                                                                                   | `migrations/`                       |
| `fv_private`     | Internal functions, such as the badge-push queries                                                                                                   | `migrations/`                       |

- **Access.** Nobody signed in has any right on `fv`. The apps call functions in `public` that ask first who is calling and what their place in the class allows (`fv.may`). A visitor can run none of them. `database/tests/access.test.mjs` and `work-access.test.mjs` hold this.
- **Rules of the new tables:** [`../database/README.md`](../database/README.md).
- **Stored files.** The bucket `work` holds a class's files as `<class>/<file>`, and `student-takes` the pieces of a recording being made. The old buckets stay beside them: `student-photos`, `student-audio`, `work-originals`, `handout-files`, `bulletin-files`, `quiz-pictures`.
- **Deleting for good.** `fv-clear-out` runs `fv.clear_out()` each night on the privacy page's schedule, and `fv-removal` takes the files that leaves behind out of storage every ten minutes. A class's files from students go once it is a year unopened; `photos_going` tells its owner for the last 30 days, and it and `door/oldPhotos.ts` both hold the hour `fv-clear-out` runs, to name the day. These jobs, and the one below, are rows in the live database (`cron.job`), not files in the repo.
- **The old tables.** `fv-move-keep`, the job that kept the two sides the same, is off since December 29 2026. What a device or an older app still saves to the old tables stays there: it is counted, reading only, and entered again by hand (Colin: "Yes, just check"). The old tables are not locked. They are kept until after July 2027 and deleted only on Colin's word.
- **The old tables' shape.** [`schema.generated.sql`](schema.generated.sql) is the exact live shape of `public` and `student_submit`; CI fails when it drifts. Every table there has RLS, through the `fv_owns_*` functions, and is written only through `public` RPCs. The file leaves out the new database's own functions. [`../schema.sql`](../schema.sql) is a hand-written reading guide to the old tables.
- **Still in the old tables:** a teacher's account row, which Delete My Account and Restore Account change, and the app icon count sent to a phone while FullVision is closed (`badge-push`).
- **Changes:** [`migrations.md`](migrations.md). Nothing is tested against `gradebook-prod`.

## The phone page

`teacher-mobile/shell.ts` opens the classes through `data-api/open.ts` and draws the tabs. `sign-in.ts` is its sign-in screen. Every phone file reads and saves through the door: `redraw.ts` says how, and `tests/phone-crossed-files.test.js` holds them to it. The Observe tab and Sweep read observations through `observe-notes.ts`, and `observe-follow-ups.ts` draws the follow-ups under one.

- Shell: `tab-bar.ts` (the bar and the tab last used), `tab-slide.ts`, `pull-refresh.ts`, `screen-keep.ts` (what a redraw keeps), `tab-room.ts`, `pin-page.ts`, `not-open.ts` (when the classes can't be reached and none are kept), `settings-sheet.ts`, with `tabs.css` and `styles.css`.
- Shared pieces: `components.ts` (`MC`, and `MC.tabBar`, every tab's top bar), `card-stack.ts`, `level-sheet.ts`.
- Students: `tab-students.ts`, `students-list.ts`, `student-detail.ts`, `student-card.ts`, `students.css`.
- Observe: `tab-observe.ts`, `sweep.ts`, `observe.css`.
- Bulletins: `tab-bulletins.ts`, `bulletins-model.ts`, `bulletins-bubbles.ts` (drawn by `s/bulletins-view.ts`), `bulletins-seen.ts`, `bulletins-edit.ts`, `bulletins-write.ts`, `bulletins-pin-done.ts`, `bulletins-bubbles.css`. A post with a photo waits as every file does (`layer/files.ts`).
- Grade: `tab-grade.ts` (puts `MGrade` together), `grade-shared.ts`, the list (`grade-list.ts`, `grade-list-filters.ts`, `grade-list-rows.ts`, `grade-list-menu.ts`, `grade-list-sheet.ts`, `grade-list-return.ts`), the grading screen and card (`grade-screen.ts`, `grade-swiper.ts`, `grade-units.ts`, `grade-rubric.ts`, `grade-card.ts`, `grade-card-criteria.ts`, `grade-card-rows.ts`, `grade-card-paint.ts`, `grade-card-typed.ts`, `grade-card-writes.ts`, `grade-card-reader.ts`, `grade-paper.ts`, `grade-return-bar.ts`, `grade-revision-bar.ts`, `grade-revision.ts`, `grade-move.ts`), one student's work (`grade-work.ts`, `grade-work-tabs.ts`), the Work Wall (`work-wall.ts`, drawn by `work-wall-view.ts`, its rules `features/work-wall/model/wall.ts`), `grade-look.ts`, `grade-photos.ts` (what is in, `grade-work-in.ts`, and how it is drawn, `grade-work-card.ts`), `grade-quiz.ts`, `grade-writing.ts`, `grade-writing-comments.ts`, `grade-kept.ts`, `grade-reader.ts`, `grade-reader-bar.ts`, `grade-take-back.ts`, `revision-sheet.ts`, `crit-own.ts`, `grade.css`, `grade-writing.css`.
- Recordings on the card: `grade-audio.ts`, `grade-audio-data.ts`, `grade-audio-model.ts`, `grade-audio-player.ts`, `grade-audio-wave.ts`, `grade-audio-moments.ts`, `grade-audio-comment.ts`, `grade-audio.css`.
- Group work: `grade-group-rows.ts`, `grade-group-moves.ts`, `group-rows.css`, and Groups Asking in `team-phone.ts`, `team-phone-change.ts`, `team.css`.
- Adding work: `add-work.ts` (photographing paper), `add-work-view.ts` and `add-work-kept.ts` (photos the server turned down, given back), `split-scan.ts` with its parts (`split-scan-model.ts`, `split-scan-names.ts`, `split-scan-check.ts`, `split-scan-pictures.ts`, `split-scan-view.ts`) and `split-scan.css`, `markup.ts` (Mark Up) with its parts (`markup-state.ts`, `markup-view.ts`, `markup-marks.ts`, `markup-fingers.ts`, `markup-icons.ts`).

It also loads the writing files from `shared/`, and `shared/grader-quiz.ts` with `shared/quiz-model.ts` for quizzes.

## The student page

A student opens `s/index.html` with the code on a printed card. Every request goes through the `student-submit` edge function. Demo Mode (`/s/#demo-card`, with variants such as `#demo-card-send`) answers the same routes on the device and sends nothing. The page registers no service worker.

- Shell: `s/student.ts`. A card's page is `s/app.ts` (sign-in, Is This You?, the frame and its tabs) and `s/assignments.ts`.
- One drawing of a class's page: `shared/student-view.ts` builds it and `s/page-view.ts` draws it. Preview as Student uses both, so the teacher sees what the student sees.
- Tabs and screens: `s/page-reflections.ts` and `s/questionnaire.ts` (Reflections), `s/page-work.ts` and `s/feedback.ts` (See Your Work, Show Marks), `s/writing-returned.ts`, `s/row-owner.ts` (You or Your Group on a group's row), `s/handouts.ts`, `s/reflect.ts`, `s/home-screen-card.ts`.
- Sending work: `s/send.ts` (Check and Send), `s/send-ways.ts`, `s/send-word*.ts` (a Word file becomes writing, through `shared/word-writing.ts` and mammoth), `s/send-kept.ts`, and the editor in `s/writing*.ts`.
- Recordings: `s/rec*.ts`. `s/rec.ts` is the entry and `s/rec-data.ts` the data (`s/rec-data-live.ts` for a real card). A take is saved as it records by `s/take-sync*.ts`. Audio is squeezed to Opus by `shared/audio-squeeze.ts` and its worker.
- Quizzes: `s/quiz-model.ts`, `s/quiz-view.ts`, `s/quiz.ts`, one file per question kind (`s/quiz-blanks.ts`, `s/quiz-match.ts`, `s/quiz-order.ts`, `s/quiz-number.ts`, `s/quiz-picture.ts`, `s/quiz-passage.ts`, `s/quiz-level.ts`), `s/quiz-changed.ts`, `s/quiz-fix.ts` and `s/quiz-later.ts`. The answer key is never on the device.
- Work Together: `s/team*.ts`.
- `s/student-data.ts` turns the page's reply into the shape `shared/calc.ts` reads, so a student's result is worked out by the gradebook's rules ("Grades"). `calc.ts` and `constants.ts` load only when a list that needs them opens.

Send Work, feedback and the rest sit behind the per-class switch in Class Settings › Student Page (`student_page` on `fv.class`).

## The iPhone apps

[`../ios/README.md`](../ios/README.md) is their guide.

- **The teacher's** (`ios/TeacherApp/`) runs the door, the layer and the page rules in Apple's JavaScript engine and draws in SwiftUI. `scripts/build-teacher-pack.mjs` packs them when Xcode builds. The pack is on the new data layer, with nothing to set (`tests/phone-new-layer.test.js`). A copy installed before December 29 is on the old tables until it is replaced.
- **The students'** (`ios/StudentApp/`) asks `student-submit`, whose calls are in [`api/student-app.json`](api/student-app.json), so it moved with the server and needed no new build.

## Edge functions

All run in `ca-central-1` (called with `?forceFunctionRegion=ca-central-1`) and refuse to run anywhere else. Each reaches the database over its own login that can run only the functions it needs. For `student-submit` and `teacher-cards` the secret `FV_DATA` says which database: `new` is the new one, and it is set (`supabase/functions/_shared/which-data.ts`). Shared code is in `supabase/functions/_shared/`. They deploy separately from Netlify.

- **`student-submit`** (`supabase/functions/student-submit/`): every request from the student page. Deployed with `verify_jwt` off; the card's code is the credential, turned into a tag with `STUDENT_CARD_KEY` so the database never sees a code. Database login `fv_student_submit`. Routes are one file per area (`card-routes.ts`, `send-routes.ts`, `feedback-routes.ts`, `quiz-routes.ts`, `recording-routes.ts`, `take-routes.ts`, `team-routes.ts` and others). Asked with `shape: 2`, `page` and `feedback` also send the student's results, worked out here by `results.ts` with `shared/calc.ts`, packed by `scripts/build-student-math.mjs`; `docs/api/student-app.json` describes the calls an app makes. It reaches the storage buckets through the Storage API.
- **`teacher-cards`** (`supabase/functions/teacher-cards/`): a signed-in teacher's browser has card codes drawn here. Deployed with `verify_jwt` on, and the handler checks the token with Supabase Auth itself. It hands the database each code's tag and returns the code once; it keeps nothing. Database login `fv_teacher_cards`.
- **`badge-push`** (`supabase/functions/badge-push/`): sends a teacher's phone its To Grade number by Web Push. Called only by the database's timer, with `BADGE_PUSH_SECRET`. A push carries `{count, kind: 'teacher'}` and nothing else, encrypted to the phone. Database login `fv_badge_push`. DECISIONS, "The App Icon Count".

Errors from `student-submit` and `teacher-cards` go to Sentry ([`decisions/2026-12-10-edge-errors-to-sentry.md`](decisions/2026-12-10-edge-errors-to-sentry.md)).

## Build and deploy

- **Build.** `scripts/build.sh` makes `dist/`. `scripts/build-vite.sh` (`vite.config.mjs`) builds the phone page, the student page, the health page, Help and what is copied as written. Then `scripts/build-new-site.sh` (`vite.app.config.mjs`) builds the computer app and lays it over that, taking the old computer app's page, sign-in page and service worker away. `FV_SITE = "new"` in `netlify.toml` turns the second half on; a local build without it is the site from before December 29.
- **Files.** A built file is named after its contents, in `bundle/`, and cached for a year, with source maps. Files a page loads by address (Help, the curriculum bank, `vendor/`, the classic scripts, `sw.js`) keep their names ([`decisions/2026-12-11-vite.md`](decisions/2026-12-11-vite.md)).
- **Deploy.** Netlify publishes `dist/` from the `production` branch. A release is one pull request from `main` into `production`; merging to `main` deploys nothing. `live-site.yml` then checks the live site, and does so every night.
- **Settings.** The computer app reads the Supabase address and public key from `env.js`, written as it is built (`scripts/new-app-site.mjs`). `netlify/edge-functions/inject-env.js` puts them into the other pages, and gives every page its content policy with a fresh nonce (and the handout frame a policy of its own). `netlify/edge-functions/bundle-not-found.js` stops a missing `bundle/` file's 404 from being cached for a year.
- **Local.** `FV_LAYER=new npx vite --config vite.app.config.mjs` serves the computer app at `http://localhost:8350`. `FV_LAYER=new npm run dev` serves the phone page and the student page at `http://localhost:8347`. Neither needs keys: `/login.html?demo=1` opens Demo Mode. `npm run dev:local` adds the Supabase settings in `.env`.

### Service worker

`app/worker.ts` (Workbox, built into `sw.js` by `scripts/new-app-worker.mjs`) keeps the computer app and the phone page on the device, so both open with no internet. A page comes from the server whenever that answers within three seconds, so a new release shows on the first visit, and a page left open moves to it when nothing would be lost (`shared/auto-update.ts`). It answers only for those two apps' addresses, and takes the push messages that set the icon number (`app/pushed.ts`). The student page has no worker.

## Shared code

`shared/` holds what more than one page uses. The code is strict TypeScript. A few files stay `.js`: the classic scripts a page runs before its entry (`shared/sentry-init.js`, `shared/motion-safety.js`, `shared/device.js`, `shared/entry-guard.js`, `shared/scan-label-look.js`, `shared/link-nav.js`), the workers (`shared/audio-squeeze-worker.js`, `shared/scan-label-worker.js`, `shared/transcribe-worker.js`) and the audio code they share, the entry lists (`entry.js`, `entry-early.js`), the data banks (`shared/bank-*.js`, `shared/comment-bank.js`, `curriculum_data.js`) and the sample class (`shared/seed-data.js`).

### How the phone and student pages boot

1. Classic scripts that run as the page is read: `shared/sentry-init.js` and `shared/motion-safety.js`. The student page loads only `shared/motion-safety.js`, and no Sentry.
2. The loading screen's first frame, drawn by the HTML itself, and an inline script that sets `window.__ENV` (and on the phone `window.__MOBILE`).
3. `vendor/supabase.min.js` (not on the student page). The student page runs `shared/audio-squeeze-pcm.js` and `shared/audio-squeeze-stream.js` as `defer` scripts.
4. `shared/entry-guard.js`. If a file fails to download, throws, or nothing arrives for 45 seconds, it shows Could Not Open with Try Again and reports to Sentry.
5. One module tag, the page's `entry.js` (`data-fv-entry`), which imports every file the page runs in the order they run. A new file is a new import line. The unit tests load the same lists (`tests/helpers/entry-files.js`).

### Other shared modules

Those named `data-*` belong to the old data layer, below.

- Recordings: `shared/recording-model.ts`, `shared/data-recordings.ts` with its signed-in half `shared/data-recordings-live.ts`, `shared/recording-over.ts`, and the audio engine `shared/audio-*.ts`.
- Quizzes: `shared/data-quizzes.ts` and `shared/data-quiz-*.ts` (questions, passages, pictures, tries, overrides, corrections, Writes Later). The question kinds both sides read are `shared/quiz-blanks.ts`, `shared/quiz-match.ts`, `shared/quiz-order.ts` and `shared/quiz-number.ts`; marking is in `shared/calc.ts`.
- Work Together: `shared/team-groups.ts`, `shared/data-teams.ts`, `shared/data-teams-demo.ts`, `shared/data-teams-live.ts`.
- Photos: `shared/photo-shrink.ts` (shrinks, strips GPS), `shared/photo-readers.ts` (pdf.js), `shared/photo-queue.ts` (IndexedDB until the server has them). Mark Up: `shared/markup-draw.ts`, `shared/markup-paint.ts`, `shared/markup-snap.ts` (a highlight settles onto its line of writing).
- Handouts: `shared/handout-files.ts`, `shared/handout-viewer.ts` and the sealed frame `shared/handout-frame.html`. `shared/website-ask.ts` asks before a link leaves FullVision.
- Writing: `shared/writing-*.ts`, `shared/word-writing.ts`, `shared/word-equations.ts`, `shared/kept-file.ts`.
- App icon number: `shared/app-badge.ts`, `shared/app-badge-teacher.ts`.
- Other: `shared/sign-in.ts` (what both sign-in screens share), `shared/core-self.ts`, `shared/questionnaire-templates.ts` (generated by `scripts/questionnaire_templates.py`), `shared/transcribe.ts`, `shared/bank-*.js` (curriculum bank slices; do not edit).
- Print Reports: `shared/report-one.ts`, `shared/report-sheets.ts`, `shared/report-blocks.ts`, `shared/report-response.ts`, `shared/report-legend.ts`, `shared/report-student-page.ts`, `shared/grade-report.ts`, `shared/reports.css`, and the copies kept of what was printed (`shared/report-issues.ts`, `shared/report-issue-pages.ts`).
- The comment engine: `shared/comment-bank-engine.ts`, `shared/comment-realiser.ts`, `shared/comment-lint.ts`, `shared/comment-bank-habits.ts`, `shared/comment-bank-families.ts`, `shared/comment-today.ts`, `shared/report-qn-browse-cases.ts` and My Bank (`shared/comment-personal.ts`).
- Preview as Student: `shared/preview-student.ts` (and its `.css`), `shared/preview-send.ts`, `shared/preview-today.ts`, `shared/preview-quiz-turn.ts`.
- Adding work on the phone: `shared/add-work-stage.ts`, `shared/add-work-split-model.ts`.
- Styles more than one page links: `shared/styles.css` (every page but the student's), `shared/obs-capture.css`, `shared/work-wall.css`, `shared/writing-work.css`, `shared/team.css`.

### Static data

`curriculum_data.js` and `curriculum_by_course.json` are the BC curriculum index, built from `data/bc-curriculum-*.json` by `scripts/build-curriculum-bank.mjs`. Regenerate them; never edit by hand. Demo Mode's Science 8 class is `door/sampleClass.json`, and `shared/seed-data.js` for whatever runs on the old data layer. It is the only sample data: signed-in teachers start with no classes.

## The old computer app

`teacher/` is the computer app from before December 29 2026 (`teacher/app.html`, `teacher/entry.js`, `teacher/router.ts`). It is out of use and not on the live site; its address opens the Dashboard. It is to be deleted. Its pages are `page-dashboard.ts`, `page-assignments.ts`, `page-student.ts`, `page-gradebook.ts`, `page-bulletins.ts`, `page-observations.ts`, `page-starters.ts` and `page-reports.ts`. Before changing or deleting a file there, check that no live app imports it. `sw.js` and `login.html` at the top of the repo are its worker and sign-in page; `scripts/new-app-worker.mjs` still reads from `sw.js` which files the phone page needs offline.

## The old data layer

The `shared/data*.ts` files, `shared/offline-queue.ts` and `shared/grader.ts`, over the old tables. No screen on the live site reads or saves a class through it. It is kept for the Mac app, for sending what a device held from before the move, for sign-in and Demo Mode's switches, and for some rules the door still calls. Each file's first comment says what it holds.

### Reads

`initAllCourses()` and `initData()` load a teacher and a class: `bootstrap_teacher`, `list_teacher_courses`, then `get_class_bundle(courseId)`, which fills `_cache` in one call (`get_gradebook` is the fallback). Each class's saved copy (`gb-<field>-<cid>`) is read and written only through `shared/class-copies.ts`, and every localStorage key is listed in `shared/storage-kinds.ts`.

### Writes

A save changes the cache and the saved copy, then sends only what differs from what the server last sent, through `_writeRpc` into the outbox (`shared/offline-queue.ts`, `window.v2Queue`; its header has the rules). Every write RPC takes `p_idempotency_key`, except the old one-cell score writes (`upsert_score`, `upsert_tag_score`, `upsert_rubric_score`, `save_score_comment`, `set_score_status`, `clear_score`, `set_rubric_check`), which overwrite by student and assessment. A create returns a local id, and `_onCreateLanded` re-keys it when the server's arrives.

### Other tabs and other devices

The open class subscribes to its `course_sync_cursor` row and is read again when another device moves it. Tabs share the saved copy and the outbox, and tell each other on the BroadcastChannel `td-data-sync`.

### Shared runtime modules

Shared runtime modules load before the page modules, in this order in the old computer app: the classic tags in `teacher/app.html`, then the imports of `teacher/entry.js` (`tests/docs-sync.test.js` checks it).

- `shared/sentry-init.js`: error reports
- `shared/motion-safety.js`: finishes an animation the clock left stuck
- `shared/device.js`: phone or desktop; sets `html.fv-tablet` on an iPad
- `vendor/supabase.min.js`
- `shared/entry-guard.js`: Could Not Open
- `shared/scan-label-look.js`: the sticker reader's looking half
- `shared/html.ts`: `esc`, the one escape helper, and `` html`…` ``, `raw`, `setHtml`
- `shared/seg-glide.ts`: a slider's lit pill glides
- `shared/open-glide.ts`: a dialog grows from what opened it
- `shared/build-flags.ts`: `BuildFlags.on`, unfinished work behind a flag
- `shared/outbox-store.ts`: where the outbox keeps entries (IndexedDB `fv-outbox`, or localStorage)
- `shared/link-nav.js`
- `shared/loading-screen.ts`: the loading screen's logo and line
- `shared/app-level.ts`: this copy's version, sent with every call
- `shared/supabase.ts`: auth, session, sign-out wipe. It imports `shared/unfinished.ts`: the keys that hold something begun and not finished, which outlast a sign-in that ends by itself (`door/setAside.ts` puts them by when someone else signs in; `door/keptTooLong.ts` deletes what is kept for a teacher not signed in here for 30 days). It also imports `shared/auth-check.ts`: how long to wait for the sign-in's server, what its error says, and a new token. `shared/session-ended.ts` says whether a call's error means the sign-in has ended; the save queue asks it too, so a save waits whenever a call says so
- `shared/constants.ts`: scales, labels, BC designations
- `shared/points-typed.ts`: says why a typed number was not saved as a score
- `shared/line-icons-more.ts`
- `shared/reporting-term-presets.ts`
- `shared/data-utilities.ts`: names, dates, colours, ids
- `shared/data-report-notes.ts`: notes on a score
- `shared/data-scoring.ts`: points mode, statuses, group grading
- `shared/score-own-total.ts`: a score out of a student's own total
- `shared/data-shape-upgrades.ts`: old shapes upgraded; `getScores`, `saveScores`
- `shared/data-draft-returned.ts`: Draft and Returned rows
- `shared/data-server-rows.ts`: returned grades from the server
- `shared/data-quiz-copy.ts`: a quiz in a grade's copy
- `shared/data-resources.ts`: handouts and links on an assignment
- `shared/data-map-helpers.ts`: learning-map ids and helpers
- `shared/data-list-saves.ts`: list saves (units, categories, rubrics, map)
- `shared/rubric-rows-as-sent.ts`: which server row each new rubric row became
- `shared/data-dibels.ts`: DIBELS scores
- `shared/data-write-scores.ts`: one score cell's save
- `shared/data-landing.ts`: the first class-list load, `initAllCourses`
- `shared/data-class-bundle.ts`: loading a class, saved copies, page locks
- `shared/saved-copy-cleanup.ts`: removes old saved copies when storage is full
- `shared/data-state.ts`: the data layer's shared state: the cache, the flags and the small tables every other part reads
- `shared/data-server-baseline.ts`: what the server last sent for each field, so a save sends only what changed
- `shared/data-lookups.ts`: finding an assessment, its rubric and a criterion by id, and what a score's key means
- `shared/data-resources-state.ts`: handouts and Links: its limits and what it remembers between reads
- `shared/data-local-copies.ts`: reading and writing the copies kept on the device
- `shared/data-course-list.ts`: the class list's reading and saving, the teacher's settings, the class that is open, and whether it is archived
- `shared/data-from-server.ts`: the server's roster, assessment and score rows turned into the app's shapes
- `shared/data-gradebook-from-server.ts`: a class's gradebook from the server, put into the cache
- `shared/data-returned-read.ts`: draft and Returned: what students have been shown, and Preview as Student's today
- `shared/data-sync-status.ts`: saves under way, the sync dot's state, the save problem, and the sign-in kept while a long form is open
- `shared/data-server-changes.ts`: changes arriving from the server: the subscription, waiting for a quiet moment, the reload, telling its own echo apart, coming back to the tab
- `shared/data-other-tabs.ts`: telling the teacher's other tabs about a change or a new id, and hearing them
- `shared/data-local-to-server.ts`: moving a class made on this device to the server
- `shared/data-id-kinds.ts`: which parameter of which server call holds which kind of id
- `shared/data-pending-ids.ts`: ids made on the device that wait for their server id: the id map, the creates still waiting, which ids may be sent
- `shared/data-rekey-rows.ts`: rewriting one id in each kind of saved copy
- `shared/data-rekey.ts`: _rekey: one id changed everywhere at once
- `shared/data-refused-writes.ts`: a save the server refused: the field goes back to what the server has
- `shared/data-created.ts`: what happens when a create lands, or is given up; the save queue's events
- `shared/data-server-errors.ts`: what a failed call means: a function the server does not have, a sign-in that has run out
- `shared/data-server-calls.ts`: calling the server: the sign-in guard, the Demo Mode check, the save queue's door (_writeRpc, _rpcOrNoop), window.v2, Report a Problem
- `shared/data-term-rating-save.ts`: v2.saveTermRating, the term rating's save
- `shared/data-class-loading.ts`: opening a class: loadClass, initData, loading the other classes ahead of time, a load that fails and its retries
- `shared/data.ts`: the cache, `window.v2`, the write path, `initData`
- `shared/data-rpc-wrappers.ts`: one wrapper per RPC
- `shared/data-learning-map.ts`
- `shared/data-categories.ts`
- `shared/data-rubrics.ts`
- `shared/data-assessments.ts`
- `shared/data-recently-deleted-snap.ts`
- `shared/data-recently-deleted.ts`: Recently Deleted
- `shared/data-group-rows.ts`: group work graded two ways
- `shared/data-group-rows-set.ts`
- `shared/data-config-settings.ts`: class settings
- `shared/data-observations.ts`
- `shared/data-term-ratings.ts`: the Term Questionnaire and report setup
- `shared/data-student-records.ts`: flags, goals, reflections, notes
- `shared/student-records-sync.ts`
- `shared/data-student-cards.ts`
- `shared/data-work-until.ts`: when a piece stops taking late work
- `shared/data-work-kinds.ts`: the five kinds of work a piece takes
- `shared/data-student-work.ts`: what students sent
- `shared/data-assessment-dates.ts`
- `shared/late-work.ts`
- `shared/data-teacher-writing.ts`
- `shared/data-handout-files.ts`
- `shared/data-feedback-live.ts`: Mark Up and Reflect for a signed-in teacher
- `shared/data-markup.ts`
- `shared/data-markup-student.ts`
- `shared/take-back-match.ts`
- `shared/data-take-back.ts`: Take Back a returned grade
- `shared/data-writing-comments.ts`
- `shared/data-reflect.ts`
- `shared/bulletin-reactions.ts`
- `shared/data-bulletins.ts`
- `shared/bulletins-refusals.ts`
- `shared/data-bulletins-demo.ts`
- `shared/data-bulletin-files.ts`
- `shared/data-revisions.ts`
- `shared/data-roster.ts`: students and enrolment
- `shared/data-withdrawn.ts`
- `shared/withdrawn-never-sent.ts`
- `shared/data-overrides.ts`: hand-set levels
- `shared/data-profile-summaries.ts`
- `shared/data-courses-terms.ts`: classes and reporting terms
- `shared/photo-expiry.ts`
- `shared/data-demo.ts`: Demo Mode's switches and reset
- `shared/data-curriculum-index.ts`
- `shared/outbox-mirror.ts`: the tab's copy of the outbox
- `shared/change-age.ts`: how old a change is, so the newer wins
- `shared/offline-queue.ts`: the outbox, `window.v2Queue`. It imports `shared/outbox-aside.ts`: whose the outbox's saves are, and where one teacher's wait while another is signed in
- `shared/overwrite-count.ts`: counts older scores landing over newer ones
- `shared/auto-update.ts`: reloads a long-open tab after a deploy
- `shared/app-old.ts`: a copy too old for the server
- `shared/stale-release.ts`: reloads a tab whose release is gone
- `shared/quiz-try-rules.ts`: the server's quiz rules, for the device
- `shared/calc.ts`: all grade math
- `shared/grade-state.ts`: the Draft and Returned rule
- `shared/grader.ts`: `Grader`, the one way a screen writes a grade
- `shared/grader-quiz.ts`
- `shared/quiz-piece.ts`
- `shared/rubric-draft.ts`
- `shared/rubric-checks.ts`
- `shared/rubric-comments.ts`

The phone loads the same list with these differences: it leaves out `shared/device.js`, `shared/scan-label-look.js`, `shared/open-glide.ts`, `shared/link-nav.js`, `shared/line-icons-more.ts`, `shared/reporting-term-presets.ts`, `shared/data-assessment-dates.ts`, `shared/late-work.ts` and `shared/data-teacher-writing.ts`; it adds `shared/sign-in.ts` right after `shared/supabase.ts`; its recordings, photo and quiz files come among these; and `shared/rubric-draft.ts` loads later, between `shared/student-voice.ts` and `shared/competency-wording.ts`.

## Other docs

- [`../README.md`](../README.md): getting started.
- [`../CLAUDE.md`](../CLAUDE.md): the working rules.
- [`new-code.md`](new-code.md): the rules for `app/`, `features/`, `ui/`, `data-api/`, `door/` and `layer/`.
- [`data-api.md`](data-api.md), [`../layer/README.md`](../layer/README.md) and [`../database/README.md`](../database/README.md): the door, the data layer and the new tables.
- [`testing.md`](testing.md): what to run before a pull request.
- [`design.md`](design.md) and [`screens.md`](screens.md): how screens look, and how the phone and student pages' code is shaped.
- [`migrations.md`](migrations.md): writing and applying a change to the live database.
