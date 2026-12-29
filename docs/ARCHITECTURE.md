# FullVision Architecture

A map of how FullVision is built now. Why it is built this way is in [`DECISIONS.md`](DECISIONS.md) and [`decisions/`](decisions/); open work is in [`ROADMAP.md`](ROADMAP.md) and [`STATUS.md`](STATUS.md).

## The pages

- Desktop app: `teacher/app.html`, entry `teacher/entry.js`. Teachers on a computer or iPad.
- Phone app (PWA): `teacher-mobile/index.html`, entry `teacher-mobile/entry.js`.
- Students' iPhone app (SwiftUI): `ios/`, built by Xcode and not by Vite or Netlify (`ios/README.md`).
- Student page: `s/index.html`, entry `s/entry.js`. Students, with a printed card.
- Sign-in: `login.html`, entry `shared/login-entry.ts`. Sign-in, sign-up, password reset, Demo Mode.
- Owner's health page: `health.html`, entry `shared/health-entry.ts`.

`launch.html` and `shared/device.js` send a teacher to the right app. Teachers are the only accounts; students have no logins and there is no parent portal.

The code is strict TypeScript in `.ts` files. A few files stay `.js`: the classic scripts a page runs before its entry (`shared/sentry-init.js`, `shared/motion-safety.js`, `shared/device.js`, `shared/entry-guard.js`, `shared/scan-label-look.js`, `shared/link-nav.js`), the workers (`shared/audio-squeeze-worker.js`, `shared/scan-label-worker.js`, `shared/transcribe-worker.js`) and the audio code they share, the entry lists (`entry.js`, `entry-early.js`), the data banks (`shared/bank-*.js`, `shared/comment-bank.js`, `curriculum_data.js`) and the sample class (`shared/seed-data.js`).

### How a page boots

Each page runs, in order:

1. Classic scripts that run as the page is read: `shared/sentry-init.js` and `shared/motion-safety.js` (the desktop adds `shared/device.js`). The student page loads only `shared/motion-safety.js`, and no Sentry.
2. The loading screen's first frame, drawn by the HTML itself, and an inline script that sets `window.__ENV` (and on the phone `window.__MOBILE`).
3. `vendor/supabase.min.js` (not on the student page). The desktop also runs `shared/scan-label-look.js` as a `defer` script; the student page runs `shared/audio-squeeze-pcm.js` and `shared/audio-squeeze-stream.js` the same way.
4. `shared/entry-guard.js`. If a file fails to download, throws, or nothing arrives for 45 seconds, it shows Could Not Open with Try Again and reports to Sentry. On the desktop and phone its tag names an early list (`teacher/entry-early.js`, `teacher-mobile/entry-early.js`): the entry's first files, through `shared/supabase.ts`, started at once so the loading line, the outbox's IndexedDB and the session restore begin early.
5. One module tag, the page's `entry.js` (`data-fv-entry`), which imports every file the page runs in the order they run. `scripts/modules/entry.mjs` wrote these lists; a new file is a new import line. The unit tests load the same lists (`tests/helpers/entry-files.js`). The build turns each list into one file and a few chunks, and adds the `modulepreload` links. `scripts/modules/entry-checks.mjs` checks the early and `defer` files share no names with the modules.
6. An inline script that registers `sw.js` (desktop and phone only).

`login.html` and `health.html` boot the same way without a loading screen or early list.

## Desktop app

`teacher/router.ts` routes real paths: `/dashboard`, `/assignments`, `/gradebook`, `/observations`, `/observations/starters`, `/reports`, `/bulletins` and `/student?id=…`. Netlify serves `teacher/app.html` at each; the router draws the page with `history.pushState` and rewrites old `/teacher/app.html#/…` links. The route list is repeated in `netlify.toml`, `sw.js`, `scripts/dev-local.mjs` and `scripts/e2e-server.mjs`; `tests/app-routes.test.js` keeps them in step.

`teacher/ui.ts` is the shared shell (dock, sidebar, page toolbar, main area). Pages draw into its mount points.

### Desktop boot

`Router.boot()` in `teacher/router.ts`:

1. Asks `requireAuth()` without waiting for it.
2. `initAllCourses({ signInCheck })`: with the class list saved on the device it returns at once and the server's list answers beside the sign-in check; otherwise it waits for the check.
3. `initData(activeCourseId)`, then `loadSeedIfNeeded()` and `migrateAllStudents()`.
4. Draws the first route.

Until the sign-in check passes the page is locked, nothing is sent and no server answer is shown.

### Page modules

- **Dashboard**, `page-dashboard.ts`: `dash-*.ts` draw the middle row (`dash-overview.ts`, sized by `dash-row-fit.ts` and `dash-row-size.ts`), the Inbox (`dash-inbox*.ts`), Recent Assessments, Coming Up, Competencies. Class Settings is `dash-class-manager.ts` with the `cm-*.ts` files (roster import, terms, grading, the Points and Proficiency ruler in `cm-pts-*.ts`, Student Page in `cm-student-page.ts`). `calc-scale.ts` works grades out under a draft scale.
- **Assignments**, `page-assignments.ts`: `assign-*.ts`. Its toolbar is `assign-toolbar.ts`; the three views (Assess, Calendar, Bulk Edit) are switched in `assign-views.ts`. Calendar is `assign-calendar*.ts`, Bulk Edit is `assign-list*.ts`, the assessment form is `assign-form*.ts`, the grader is `assign-grader-*.ts` and `grader-*.ts` (recordings in `grader-audio-*.ts`, transcripts in `grader-transcript-*.ts`, split group rows in `grader-group-rows-*.ts`). Recordings on the page are `assign-audio*.ts`.
- **Student**, `page-student.ts`: `student-*.ts` (Overview, competencies, Group By, Edit Student). The Work tab and Work Wall use `shared/work-wall.ts`, `shared/work-viewer.ts`, `shared/work-thumbs.ts` and `shared/work-kept.ts`.
- **Gradebook**, `page-gradebook.ts`: `gradebook-*.ts` (toolbar, CSV export, grid chrome, name column width).
- **Bulletins**, `page-bulletins.ts`: `bulletins-format.ts`, `bulletin-*.ts`; data in `shared/data-bulletins.ts`.
- **Observations**, `page-observations.ts`: `obs-*.ts`.
- **Observations › Starters**, `page-starters.ts`.
- **Reporting**, `page-reports.ts`: two tabs. The Term Questionnaire is `report-questionnaire.ts` and `report-qn-*.ts`, with Write Comments in `report-wc*.ts`. Print Reports is One Report (`report-one*.ts`), placed by `report-sheets.ts` and drawn by `report-blocks.ts`, `report-response.ts`, `report-legend.ts`, `report-student-page.ts` and `grade-report.ts`; those the new apps use too are in `shared/` ("Other shared modules"). The Comment Bank is data in `data/comment-bank/`, built into `shared/comment-bank.js` by `scripts/build-comment-bank.mjs`, and an engine in `shared/comment-bank-engine.ts`; no model writes text.

Report files compute no grade. Every report surface reads scores through `shared/report-scores.ts` (`ReportScores`); `tests/report-score-seam.test.js` holds that.

Quizzes on the desktop: the Quiz Creator is `teacher/quiz-creator*.ts` (with `teacher/quiz-builder.ts` and `teacher/question-cards.ts`), results are `teacher/quiz-results.ts`, and grading on the card is `teacher/quiz-card-*.ts`. Work Together groups are `teacher/team-*.ts`. Preview as Student is `shared/preview-student.ts` and `teacher/view-as-student.ts`; its Hand In My Work (`shared/preview-send.ts`) runs the student page's own Send screens in memory and sends nothing.

### Files loaded on demand

The Reports page's files, and the rubric library for Assignments, are not in the entry. `teacher/router.ts` loads them the first time the route opens (`_onDemand`), each module by its own `import()` written in `teacher/router-imports.ts`, one after another. Each keeps its own `import()`: WebKit never retries an entry whose import failed, so Try Again would fail. Files one button needs (Print Grades, Copy Grading Setup, `vendor/qrcode.js` for card sheets) load through `Router.withScripts`; a fetch that fails asks Try Again. The service worker saves every one so Reports opens offline; `tests/reports-on-demand.test.js` and `tests/vite-build.test.js` check that.

The curriculum banks, the sentence bank, the sample class, the Word converter and Word equations are each fetched by an `import()` with a literal path where they are needed. Vendor libraries (`vendor/qrcode.js`, mammoth, fflate, jsQR, ExcelJS, Sentry's SDK) load by script tag; pdf.js (`vendor/pdfjs/`) by `import()` when a PDF is first opened.

## Phone app

`teacher-mobile/shell.ts` opens the classes through `data-api/open.ts` and draws the tabs. `sign-in.ts` is its sign-in screen. Every phone file reads and saves through `data-api/`: `redraw.ts` says how, and `tests/phone-crossed-files.test.js` holds them to it. The Observe tab and Sweep read observations through `observe-notes.ts`, and `observe-follow-ups.ts` draws the follow-ups under one. It loads `shared/styles.css` for tokens and reuses the shared data, outbox and grade code.

- Shell: `tab-bar.ts` (the bar and the tab last used), `tab-slide.ts`, `pull-refresh.ts`, `screen-keep.ts` (what a redraw keeps), `tab-room.ts`, `pin-page.ts`, `not-open.ts` (when the classes can't be reached and none are kept), `settings-sheet.ts`, with `tabs.css` and `styles.css`.
- Shared pieces: `components.ts` (`MC`, and `MC.tabBar`, every tab's top bar), `card-stack.ts`, `level-sheet.ts`.
- Students: `tab-students.ts`, `students-list.ts`, `student-detail.ts`, `student-card.ts`, `students.css`.
- Observe: `tab-observe.ts`, `sweep.ts`, `observe.css`.
- Bulletins: `tab-bulletins.ts`, `bulletins-model.ts`, `bulletins-bubbles.ts` (drawn by `s/bulletins-view.ts`), `bulletins-seen.ts`, `bulletins-edit.ts`, `bulletins-write.ts`, `bulletins-pin-done.ts`, `bulletins-bubbles.css`. A post with a photo waits in `shared/data-bulletins-queue.ts`.
- Grade: `tab-grade.ts` (puts `MGrade` together), `grade-shared.ts`, the list (`grade-list.ts`, `grade-list-filters.ts`, `grade-list-rows.ts`, `grade-list-menu.ts`, `grade-list-sheet.ts`, `grade-list-return.ts`), the grading screen and card (`grade-screen.ts`, `grade-swiper.ts`, `grade-units.ts`, `grade-rubric.ts`, `grade-card.ts`, `grade-card-criteria.ts`, `grade-card-rows.ts`, `grade-card-paint.ts`, `grade-card-typed.ts`, `grade-card-writes.ts`, `grade-card-reader.ts`, `grade-paper.ts`, `grade-return-bar.ts`, `grade-revision-bar.ts`, `grade-revision.ts`, `grade-move.ts`), one student's work (`grade-work.ts`, `grade-work-tabs.ts`), the Work Wall (`work-wall.ts`, drawn by `work-wall-view.ts`, its rules `features/work-wall/model/wall.ts`), `grade-look.ts`, `grade-photos.ts` (what is in, `grade-work-in.ts`, and how it is drawn, `grade-work-card.ts`), `grade-quiz.ts`, `grade-writing.ts`, `grade-writing-comments.ts`, `grade-kept.ts`, `grade-reader.ts`, `grade-reader-bar.ts`, `grade-take-back.ts`, `revision-sheet.ts`, `crit-own.ts`, `grade.css`, `grade-writing.css`.
- Recordings on the card: `grade-audio.ts`, `grade-audio-data.ts`, `grade-audio-model.ts`, `grade-audio-player.ts`, `grade-audio-wave.ts`, `grade-audio-moments.ts`, `grade-audio-comment.ts`, `grade-audio.css`.
- Group work: `grade-group-rows.ts`, `grade-group-moves.ts`, `group-rows.css`, and Groups Asking in `team-phone.ts`, `team-phone-change.ts`, `team.css`.
- Adding work: `add-work.ts` (photographing paper) and `add-work-view.ts`, `split-scan.ts` with its parts (`split-scan-model.ts`, `split-scan-names.ts`, `split-scan-check.ts`, `split-scan-pictures.ts`, `split-scan-view.ts`) and `split-scan.css`, `markup.ts` (Mark Up) with its parts (`markup-state.ts`, `markup-view.ts`, `markup-marks.ts`, `markup-fingers.ts`, `markup-icons.ts`).

The phone also loads the writing files from `shared/`, and `shared/grader-quiz.ts` with `shared/quiz-model.ts` for quizzes.

## Student page

A student opens `s/index.html` with the code on a printed card. Every request goes through the `student-submit` edge function. Demo Mode (`/s/#demo-card`, with variants such as `#demo-card-send`) answers the same routes on the device and sends nothing. The page registers no service worker.

- Shell: `s/student.ts`. A card's page is `s/app.ts` (sign-in, Is This You?, the frame and its tabs) and `s/assignments.ts`.
- One drawing of a class's page: `shared/student-view.ts` builds it and `s/page-view.ts` draws it. Preview as Student uses both, so the teacher sees what the student sees.
- Tabs and screens: `s/page-reflections.ts` and `s/questionnaire.ts` (Reflections), `s/page-work.ts` and `s/feedback.ts` (See Your Work, Show Marks), `s/writing-returned.ts`, `s/row-owner.ts` (You or Your Group on a group's row), `s/handouts.ts`, `s/reflect.ts`, `s/home-screen-card.ts`.
- Sending work: `s/send.ts` (Check and Send), `s/send-ways.ts`, `s/send-word*.ts` (a Word file becomes writing, through `shared/word-writing.ts` and mammoth), `s/send-kept.ts`, and the editor in `s/writing*.ts`.
- Recordings: `s/rec*.ts`. `s/rec.ts` is the entry and `s/rec-data.ts` the data (`s/rec-data-live.ts` for a real card). A take is saved as it records by `s/take-sync*.ts`. Audio is squeezed to Opus by `shared/audio-squeeze.ts` and its worker.
- Quizzes: `s/quiz-model.ts`, `s/quiz-view.ts`, `s/quiz.ts`, one file per question kind (`s/quiz-blanks.ts`, `s/quiz-match.ts`, `s/quiz-order.ts`, `s/quiz-number.ts`, `s/quiz-picture.ts`, `s/quiz-passage.ts`, `s/quiz-level.ts`), `s/quiz-changed.ts`, `s/quiz-fix.ts` and `s/quiz-later.ts`. The answer key is never on the device.
- Work Together: `s/team*.ts`.
- `s/student-data.ts` turns the page's reply into the shape `shared/calc.ts` reads, so a student's result comes from the same code as the teacher's gradebook. `calc.ts` and `constants.ts` load only when a list that needs them opens.

Send Work, feedback and the rest sit behind the per-class switch `course.student_page_enabled`. With it off, a class's page draws as before.

## Shared code

### Shared runtime modules

Shared runtime modules load before the page modules, in this order on the desktop: the classic tags in `teacher/app.html`, then the imports of `teacher/entry.js` (`tests/docs-sync.test.js` checks it).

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
- `shared/supabase.ts`: auth, session, sign-out wipe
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
- `shared/offline-queue.ts`: the outbox, `window.v2Queue`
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

The phone loads the same list with these differences: it leaves out `shared/link-nav.js` and `shared/reporting-term-presets.ts`; it adds `shared/sign-in.ts` right after `shared/supabase.ts`; and it loads `shared/rubric-draft.ts` later, between `shared/student-voice.ts` and `shared/competency-wording.ts`.

### Other shared modules

Loaded after that list, or only by the page that needs them. Nothing live outside `teacher/` loads a file from it (`tests/nothing-borrows-from-teacher.test.js`). Before that folder is deleted, the names its files put on `window` (`UI`, `Router`, `ReportFeedback` and more), which some of `shared/` and `types/` still ask for, have to be cleared:

- Recordings: `shared/recording-model.ts`, `shared/data-recordings.ts` with its signed-in half `shared/data-recordings-live.ts`, `shared/recording-over.ts`, and the audio engine `shared/audio-*.ts`.
- Quizzes: `shared/data-quizzes.ts` and `shared/data-quiz-*.ts` (questions, passages, pictures, tries, overrides, corrections, Writes Later). The question kinds both sides read are `shared/quiz-blanks.ts`, `shared/quiz-match.ts`, `shared/quiz-order.ts` and `shared/quiz-number.ts`; marking is in `shared/calc.ts`.
- Work Together: `shared/team-groups.ts`, `shared/data-teams.ts`, `shared/data-teams-demo.ts`, `shared/data-teams-live.ts`.
- Photos: `shared/photo-shrink.ts` (shrinks, strips GPS), `shared/photo-readers.ts` (pdf.js), `shared/photo-queue.ts` (IndexedDB until the server has them). Mark Up: `shared/markup-draw.ts`, `shared/markup-paint.ts`, `shared/markup-snap.ts` (a highlight settles onto its line of writing).
- Handouts: `shared/handout-files.ts`, `shared/handout-viewer.ts` and the sealed frame `shared/handout-frame.html`. `shared/website-ask.ts` asks before a link leaves FullVision.
- Writing: `shared/writing-*.ts`, `shared/word-writing.ts`, `shared/word-equations.ts`, `shared/kept-file.ts`.
- Print Reports, for today's app and the new ones: `shared/report-one.ts`, `shared/report-sheets.ts`, `shared/report-blocks.ts`, `shared/report-response.ts`, `shared/report-legend.ts`, `shared/report-student-page.ts`, `shared/grade-report.ts`, `shared/reports.css`, and the copies kept of what was printed (`shared/report-issues.ts`, `shared/report-issue-pages.ts`).
- The comment engine: `shared/comment-bank-engine.ts`, `shared/comment-realiser.ts`, `shared/comment-lint.ts`, `shared/comment-bank-habits.ts`, `shared/comment-bank-families.ts`, `shared/comment-today.ts`, `shared/report-qn-browse-cases.ts` and My Bank (`shared/comment-personal.ts`).
- Preview as Student: `shared/preview-student.ts` (and its `.css`), `shared/preview-send.ts`, `shared/preview-today.ts`, `shared/preview-quiz-turn.ts`.
- Adding work, for the phone and today's app: `shared/add-work-stage.ts`, `shared/add-work-split-model.ts`.
- Styles more than one page links: `shared/styles.css` (every page but the student's), `shared/obs-capture.css`, `shared/work-wall.css`, `shared/writing-work.css`, `shared/team.css`.
- App icon number: `shared/app-badge.ts`, `shared/app-badge-teacher.ts`.
- Other: `shared/sign-in.ts` (what both sign-in screens share), `shared/core-self.ts`, `shared/questionnaire-templates.ts` (generated by `scripts/questionnaire_templates.py`), `shared/transcribe.ts`, `shared/bank-*.js` (curriculum bank slices; do not edit).

### Static data

`curriculum_data.js` and `curriculum_by_course.json` are the BC curriculum index, built from `data/bc-curriculum-*.json` by `scripts/build-curriculum-bank.mjs`. Regenerate them; never edit by hand. `shared/seed-data.js` builds Demo Mode's Science 8 class, the only sample data. Signed-in teachers start with no classes.

## The data layer

The UI reads and writes the device first; the server is the source of truth.

- `_cache` in memory, read synchronously.
- Each class's saved copy (`gb-<field>-<cid>`), read and written only through `shared/class-copies.ts` (`ClassCopies`). Every localStorage key is listed in `shared/storage-kinds.ts`; `tests/storage-kinds.test.js` fails on one that is not.
- Supabase RPCs for the server, through the outbox.

### Reads

`initAllCourses()` and `initData()` load the boot state:

- `bootstrap_teacher` makes sure the teacher's row exists.
- `list_teacher_courses` gives the class list.
- `get_class_bundle(courseId)` fills the class's cache in one call (gradebook, learning map, rubrics, observations, term ratings, report setup). It answers "not modified" when the version matches. `get_gradebook` is the fallback.
- `get_student_profile(enrollmentId)` reads a student's detail.

### Writes

Every write takes the same path:

1. **The device first.** A save changes the cache and the saved copy, so the screen never waits.
2. **Only what changed.** A whole-list save (`saveScores`, `saveAssessments`, …) compares with the server-state baseline (`_SERVER_STATE_FIELDS`) and sends one call per changed record. Before the class has loaded there is no baseline, and it compares with the tab's own copy (`_keptText`) or the saved copy. A one-cell writer sends its cell and advances that cell's baseline (`_rememberScoreCell`).
3. **Through the outbox.** Every write RPC goes through `_writeRpc` into `window.v2Queue`. Nothing writes to Supabase another way. Demo Mode sends nothing.
4. **Safe to send twice.** An RPC that takes `p_idempotency_key` (`FV_IDEMPOTENT_RPCS`) gets the outbox entry's id. The old one-cell score writes take no key (CLAUDE.md rule 7).
5. **Local ids become server ids.** A create returns a local id at once. A write naming a record whose create is queued waits behind it (`blocked_on`). When the create lands, `_onCreateLanded` re-keys the cache, the saved copy, the baseline and the queue, and tells other tabs.
6. **A write that does not get through.** A full outbox refuses it (`_onWriteRefused`); a server rejection sends it to the failed list. Either way its baseline row goes back, so the next save sends it again, and the sync dot turns red.
7. **The data-loss guard.** `saveScores` refuses a save that would drop over half a class's students or over 70% of its scores compared with the saved copy.
8. **Undo sends twice, on purpose** (`Grader.undoCell`, `restoreScoreCells`; DECISIONS, "Undo keeps its second send").

Grades are written through `Grader` (`shared/grader.ts`) and computed only in `shared/calc.ts`.

### Class settings

DECISIONS, "Class settings on two computers", sets the rules; `shared/data-config-settings.ts` and `shared/data-categories.ts` carry them out.

- `saveCourseConfig` and `updateCourse` send `update_course` with only the settings that changed from the copy the page started with. A save that changes nothing sends nothing. Two devices changing one setting: the later save stays.
- A class load replaces the device's settings from the course row (`_applyBundleCourseConfig`, `_applyBundleCourseRow`), with this device's queued changes laid back over it.
- A queued patch from an older build that carries whole settings is checked against the server (`_oldSettingsWrite`) and dropped or discarded. A discarded write (`_discardWrite`) reports its kind to Sentry, has the class read again, and stays on the failed list until then, so the sync dot is red.
- Categories go up as one list (`save_categories`, through the outbox) with the class's `categories_version`. The server refuses a list that changed on another device since; this device then takes the server's list and keeps what was typed. A list with no version is checked against the server first (`_guardCategorySave`). Unsaved category edits and the version are kept in `gb-category-draft-<cid>`, apart from the saved copy.

### The outbox

`shared/offline-queue.ts` (`window.v2Queue`); its header holds the full rules.

- **Kept until the server accepts it.** Entries live in IndexedDB (`fv-outbox`, through `shared/outbox-store.ts`), or in localStorage (`fv-sync-queue-v1`) with the `outboxIdb` switch off or no IndexedDB. The data layer waits for `v2Queue.ready()`. Network and server errors retry with backoff (1 s, 5 s, 30 s, then every 60 s). Over 500 entries a new write is refused.
- **Order.** Writes to one record go in order; different records go in parallel, up to six. A write to a whole column waits for that column's earlier writes. A newer write to an unsent cell replaces the older one.
- **One tab sends.** The tab holding the Web Lock `fv-outbox-v2` sends; the others queue and ask it over a BroadcastChannel.
- **Rejected writes** go to the failed list (`fv-sync-dead-letter-v1`), are sent once more on the next page load, then dropped and reported to Sentry.
- **Waiting.** An expired session pauses the outbox until the teacher signs in. Writes also wait while sync is degraded and during the start-up sign-in check. An entry made by another user is discarded.
- **What the teacher sees:** only the sync dot (`getSyncDotState`): green saved, yellow syncing, red a problem, with the reason in its tooltip (CLAUDE.md rule 5). The phone also shows an offline banner that says nothing about saving.
- **Counters for Sentry only:** `shared/overwrite-count.ts` (an older score landing over a newer one; the last write wins) and `shared/device-only-count.ts` (teacher data only on this device).

### Draft and Returned

Behind `course.student_page_enabled` (off until a teacher turns it on in Class Settings › Student Page). With it off, none of this runs.

- `student_page_enabled` and `return_grades` are columns on `course`, sent only by the actions that change them (`saveReturnSettings`), never by `saveCourseConfig`. The switch counts only once the server says it is on.
- One row per student per assessment (`grade_return`) is kept by database triggers. The client reads them with `list_course_grade_returns`. Between a save and that read, `shared/grade-state.ts` works the row out by the same rule, held to the triggers by `tests/fixtures/grade-state-cases.json`.
- Return (`Grader.returnGrades`) sends `return_grades` per student through the outbox under the cell's key, so it follows that cell's score writes. A refused Return has the class read again.
- Student cards (`teacher/student-cards.ts`): `issue_student_cards` and `list_student_cards` are asked online; codes are held in memory only. Cards print through `teacher/qr-slips.ts`.

### Other tabs and other devices

- **Another device.** The open class subscribes to its `course_sync_cursor` row (Supabase Realtime). When the version moves and it is not this page's own change (`_isOwnChangeEcho`), the class is read again. A refresh waits until the outbox is empty and the class has been quiet for two seconds (`_REFRESH_QUIET_MS`), and never runs offline.
- **Another tab.** Tabs share the saved copy and the outbox. A save posts on the BroadcastChannel `td-data-sync`, and so do re-keys. Each tab keeps its own text of the marks (`_keptText`), so a save in one tab does not clear marks made in another.
- **The open gap.** A tab that is behind still saves other whole lists from its old copy over the saved copy ([`plans/two-tabs-design.md`](plans/two-tabs-design.md)).

### Grading model

A class's `grading_system` is `proficiency`, `letter` or `both`. Categories drive letter and percentage; proficiency comes from sections, tags and score evidence. Every grade is shown and computed through `shared/calc.ts` (`formatLevel`, `studentGradeSummary`).

## The database

Supabase project `gradebook-prod` in `ca-central-1`. Student data stays in Canada.

- **Schemas.** `public` holds the app's tables and RPCs. `student_submit` holds what the student page's edge function calls; it is not exposed through the API. `fv_private` holds internal functions, such as the badge-push queries.
- **Shape.** [`schema.generated.sql`](schema.generated.sql) is the exact live shape, generated by `scripts/schema-snapshot.mjs`; CI fails when it drifts. [`../schema.sql`](../schema.sql) is a hand-written reading guide.
- **Access.** Every write goes through a `public` RPC. RLS is on every table, through `fv_owns_course`, `fv_owns_enrollment`, `fv_owns_assessment`, `fv_owns_term_rating` and the score-cell checks (`fv_owns_score_cell` and friends). The anon role can run no function (`migrations/20261013_revoke_anon_function_execute.sql`).
- **Writes.** Every write RPC is idempotent through `p_idempotency_key` (`fv_idem_check`), except the old one-cell score writes.
- **Storage buckets.** `student-photos`, `student-audio`, `student-takes`, `work-originals`, `handout-files`, `bulletin-files`, `quiz-pictures`.
- **Timers (pg_cron).** Badge push, photo lifecycle and removal, the daily grade-return repair, and idempotency cleanup.
- **Changes.** One SQL file per change in `migrations/`, never tested against `gradebook-prod`. How to write and apply one: [`migrations.md`](migrations.md).

## Edge functions

All run in `ca-central-1` (called with `?forceFunctionRegion=ca-central-1`) and refuse to run anywhere else. Each reaches the database over its own login that can run only the functions it needs. Shared code is in `supabase/functions/_shared/`. They deploy separately from Netlify.

- **`student-submit`** (`supabase/functions/student-submit/`): every request from the student page. Deployed with `verify_jwt` off; the card's code is the credential, turned into a tag with `STUDENT_CARD_KEY` so the database never sees a code. Database login `fv_student_submit`. Routes are one file per area (`card-routes.ts`, `send-routes.ts`, `feedback-routes.ts`, `quiz-routes.ts`, `recording-routes.ts`, `take-routes.ts`, `team-routes.ts` and others). Asked with `shape: 2`, `page` and `feedback` also send the student's results, worked out here by `results.ts` with the app's own grade math, packed by `scripts/build-student-math.mjs`; `docs/api/student-app.json` describes the calls an app makes. It reaches the storage buckets through the Storage API.
- **`teacher-cards`** (`supabase/functions/teacher-cards/`): a signed-in teacher's browser has card codes drawn here. Deployed with `verify_jwt` on, and the handler checks the token with Supabase Auth itself. It hands the database each code's tag and returns the code once; it keeps nothing. Database login `fv_teacher_cards`.
- **`badge-push`** (`supabase/functions/badge-push/`): sends a teacher's phone its To Grade number by Web Push. Called only by the database's timer, with `BADGE_PUSH_SECRET`. A push carries `{count, kind: 'teacher'}` and nothing else, encrypted to the phone. Database login `fv_badge_push`. DECISIONS, "The App Icon Count".

Errors from `student-submit` and `teacher-cards` go to Sentry ([`decisions/2026-12-10-edge-errors-to-sentry.md`](decisions/2026-12-10-edge-errors-to-sentry.md)).

## Build and deploy

- **Build.** `scripts/build.sh` runs the Vite build (`scripts/build-vite.sh`, `vite.config.mjs`) into `dist/`. Each of the five pages loads its code as a few hashed files in `bundle/`, cached for a year, with source maps. Files a page loads by address (the help site, the curriculum bank, `vendor/`, the classic scripts, `sw.js`) are copied as written ([`decisions/2026-12-11-vite.md`](decisions/2026-12-11-vite.md)).
- **Deploy.** Netlify publishes `dist/` from the `production` branch. A release is one pull request from `main` into `production`; merging to `main` deploys nothing.
- **Netlify edge functions.** `netlify/edge-functions/inject-env.js` puts `SUPABASE_URL` and `SUPABASE_KEY` into each HTML page and sets a per-request CSP nonce (and its own policy for the handout frame). `netlify/edge-functions/bundle-not-found.js` stops a missing `bundle/` file's 404 from being cached for a year.
- **Local.** `npm run dev` serves the source through Vite's dev server (`scripts/dev-local.mjs`) with no keys; `npm run dev:local` injects Supabase settings and a CSP the way Netlify does.

### Service worker

`sw.js` is registered by the desktop and the phone. Each release gives it a new cache name and a SHA-256 for every precached file (`scripts/sw-fingerprints.mjs`); install copies a file from the old cache only when its hash matches, and downloads the rest. A saved file is answered without the network only for a page that names the worker's release in `<meta name="fv-release">` (written by `scripts/sw-release-pages.mjs`). HTML always goes to the network first. `sw.js` also takes the teacher's push messages and sets the icon number. The student page has no worker.

## Other docs

- [`../README.md`](../README.md): getting started.
- [`../CLAUDE.md`](../CLAUDE.md): the working rules.
- [`testing.md`](testing.md): what to run before a pull request.
- [`design.md`](design.md) and [`screens.md`](screens.md): how screens look and how their code is shaped.
- [`migrations.md`](migrations.md): writing and applying a migration.
