# FullVision Architecture

This document describes the current application architecture at a stable, high level. It is intentionally not the place for task tracking, migration history, or temporary production issues.

Use this file for system shape and runtime boundaries.
Use the backend-design docs for implementation detail and the live handoff/backlog docs for current work.

## System overview

FullVision is a teacher-facing web application with three shipped runtime surfaces:

- Desktop SPA at `teacher/app.html`
- Mobile PWA at `teacher-mobile/index.html`
- The student page at `s/index.html`, which students open with a printed card (students have no logins; see Runtime surfaces)

The two teacher surfaces share the same core client runtime:

- authentication in `shared/supabase.ts`
- local cache and data orchestration in `shared/data.ts`
- offline retry infrastructure in `shared/offline-queue.ts`
- grading and reporting calculations in `shared/calc.ts`

The student page loads its own smaller set (see Student page): it has no sign-in, no data layer and no cache, and it reads `shared/calc.ts` and `shared/constants.ts` only through `s/student-data.ts`.

The app persists teacher data through Supabase Auth plus a public RPC surface. It is deployed as a static site on Netlify, with environment values injected into HTML at request time by an edge function.

## Runtime surfaces

### Login and account entry

- `login.html` and `shared/login-auth.ts` handle sign-in, sign-up, password reset, and Demo Mode entry.
- Authenticated users are routed into the teacher experience.
- Teachers are the only accounts. Students have no logins: they open the student page (`s/index.html`) with a code from a printed student card, through the `student-submit` Supabase edge function. See Student page below. There is no parent portal.

### Desktop SPA

- Entry point: `teacher/app.html`. How it boots, in order:
  - in `<head>`, `shared/sentry-init.js`, `shared/motion-safety.js` and `shared/device.js`, classic scripts that run while the page is read;
  - in `<body>`, the loading screen's first frame (`#app-loading`, drawn by the page itself), then an inline script that sends a narrow window to the phone app and sets `window.__ENV`, then `vendor/supabase.min.js`;
  - `shared/scan-label-look.js`, a classic `defer` script that runs before the entry. It sets `ScanLabelLook`, which `shared/scan-label-read.ts` reads as it loads (`MAX_LOOKS`, line 260); that is safe because the browser runs a page's `defer` scripts in page order before any deferred module, and its tag is above the entry's, so `ScanLabelLook` is set before the entry's files run, as it was before the entry. It reads nothing a module sets, and no early file reads or sets a name it shares (`scripts/modules/entry-checks.mjs` and `entry-early.mjs` check both);
  - `shared/entry-guard.js`, a classic script: if a file does not download, or throws as it runs, or nothing has arrived for 45 s while the page is on screen, it turns the hopping logo into FullVision Could Not Open with Try Again (a reload); after a throw it draws its own screen over everything instead, since the files before the one that threw may still be at work (the router fades `#app-loading` out once it has drawn). The page behind it goes `inert` and hears no key. A failed download or a hang is reported once to Sentry, and a throw is left to `sentry-init.js`, which has reported it. Its tag also names the desktop's early list, `teacher/entry-early.js` (`data-fv-early`), which it starts with `import()` the moment it runs: the entry's first eight files, through `shared/supabase.ts`, so the loading line, the outbox's IndexedDB and the session's restore start as those files arrive (docs/plans/es-modules-plan.md, "Early files");
  - one module tag, `teacher/entry.js` (marked `data-fv-entry`), which imports every file the page runs, in the order they run (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"), and ends with `teacher/router.ts`, whose last line is `Router.boot()`. `scripts/modules/entry.mjs` wrote it from the page's old tags; a new file is a new import line there, and `tests/setup.js` loads the same list (less the files named in `tests/helpers/entry-files.js` `DESKTOP_LEFT_OUT`, then the on-demand files in `DESKTOP_LATER`). The build gives the page a `modulepreload` link for the early list, the entry and every file they reach, the early files first (`scripts/modulepreload.mjs`). The files `teacher/router.ts` loads on demand (`teacher/router-imports.ts`, `Router.withScripts`) are not in the entry;
  - an inline script that registers `sw.js` once the page has loaded.
- `login.html` and `health.html` boot the same way: their classic tags, `shared/entry-guard.js`, then one module tag, `shared/login-entry.ts` (`html.js`, `link-nav.js`, `class-copies.js`, `app-level.js`, `supabase.js`, `sign-in.js`, `login-auth.js`) and `shared/health-entry.ts` (`app-level.js`, `supabase.js`, `health.js`). Neither page has a loading screen, so the guard draws its own Could Not Open screen there, and each links `shared/loading-screen.css` in its head for it (`data-fv-guard-styles`, written by `scripts/modules/entry.mjs`), so the screen is styled even when the connection drops after the page arrives. Neither has an early list: they load seven files and three, and draw nothing until the last.
- Router: `teacher/router.ts`
- Main page modules:
  - `page-dashboard.js`;
    its Class Settings screen is `dash-class-manager.js`, which reads a roster file a teacher imports (CSV or tab text, column matching) through `cm-roster-file.js` and its dates through `cm-roster-dates.js`, with pronouns a Gender column suggests and what a row changes on a student already there in `cm-import-pronouns.js`, and draws the block picker and the first screen for a teacher with no classes through `cm-block-picker.js`, and draws its Where These Appear help panel through `cm-std-help.js`, and its Reporting Terms section through `cm-terms.js` (where a class's terms start, the generic layouts and the New Class wizard's draft, in `cm-terms-start.js`), and the Grading tab's preset sentences and draggable Course Percentage bar through `cm-grading-bars.js`, and its Points and Proficiency ruler, locked until Edit, through `cm-pts-model.js` (the numbers and rules), `cm-pts-ruler.js` (drawn), `cm-pts-edit.js` (the draft and its buttons), `cm-pts-save.js` (Save, its question and Check With a Student's notes) and `cm-pts-pointer.js` (drag, the pull on a locked marker, previewing a preset);
    `calc-scale.js` works grades out under a draft scale for one call (`withGradingScale`).
    Its middle row is `rowHtml` in `dash-overview.js`, fitted to the screen by `dash-row-fit.js` (the sizing rules, pure) and `dash-row-size.js` (reads the page and writes the sizes;
    `DashOverview.sizeRow` calls it), with how far a long bulletin's note grows in `dash-notes-need.js`, with Coming Up in `dash-coming-up.js`: the Competencies tile (Curricular | Core) is `dash-competencies.js` and the left tile is the Inbox (`dash-inbox.js`;
    a quiz's stack, `dash-inbox-quiz.js`;
    the queue it draws, `dash-inbox-queue.js`;
    its two views, To Grade stacks `dash-inbox-stacks.js` and Roll Call `dash-inbox-rollcall.js`;
    the nothing-waiting line and the scan targets `dash-inbox-targets.js`;
    and the file drop on Roll Call `dash-inbox-drop.js`;
    `dash-inbox-model.js` keeps only the grading order) where the class takes work, else Recent Assessments (`dash-recent.js`)
  - `page-assignments.js`;
    its assessment form's competency picker (Choose Competencies, the Codes and List views, the focus box and type to narrow) is `assign-competency-picker.js`;
    the descriptor bar (a rubric level's or a competency level's wording while it is hovered, focused or held, on the class grid and in the grader) is `assign-descriptor-bar.js`.
    Its toolbar (the views, Search with Filter in its end, Show, the filter chips, ⋯ and + New Assessment with its ▾) is `assign-toolbar.js`, with Show's rules in `assign-show.js` (Assess only). The three views, Assess | Calendar | Bulk Edit, are a switch, or one button with a menu where the switch does not fit, in `assign-views.js` and `assign-views.css` (docs/decisions/2026-12-02-assignments-views-switch.md); it is the only way between them.
    The calendar (the Calendar view; docs/plans/assignments-calendar-plan.md) is `assign-calendar.js` (its state, what it reads, the month's bar, the foot and its clicks), with `assign-calendar-layout.js` (the pure rules: the six weeks, the rows, the parts of a bar; unit tested), `assign-calendar-draw.js` (the weeks, bars and foot) and `assign-calendar-form.js` (the form brought into view, and the keyboard back when it closes); changing a piece there (B2) is `assign-calendar-bars.js` (one bar in one week, its handles), `assign-calendar-rules.js` (what a drag or a typed date does; pure, unit tested), `assign-calendar-edit.js` (selecting, every change, Undo and its line), `assign-calendar-selbar.js` (the selected piece's fields, in the month's bar), `assign-calendar-save.js` (one piece's dates and late work saved in the order the server takes), `assign-calendar-drag.js` (dragging) and `assign-calendar-events.js` (clicks and keys), styled by `assign-calendar-edit.css`; its menus, No School days, hiding and drawing a new assessment (B3) are `assign-calendar-keep.js` (what it keeps on the device), `assign-calendar-menu.js` (a menu at the pointer, the page's CardMenu), `assign-calendar-actions.js` (the bar's and the day's menus), `assign-calendar-act.js` (what their items do; the foot's No Due Date and N Hidden), `assign-calendar-days.js` (No School This Day and School Is On This Day), `assign-calendar-new.js` (a new assessment drawn across days) and `assign-calendar-menu-events.js` (opening them), styled by `assign-calendar-menus.css`; the calendar's own look is `assign-calendar.css`.
    Bulk Edit (the Bulk Edit view, one row per assessment) is `assign-list.js`; its Students Send and Late Work columns, the Closed filter and Reopen are `assign-list-work.js`, styled by `assign-list-work.css`; the bar's Late Work… and Dates… menus are `assign-list-bulk.js`, and it hides the student list, which stays as it was, through `student-list-keep.js` and `student-list-keep.css` (any view marked `data-hides-student-list`, the calendar too), which also dim the sidebar button there; the toolbar's class picker shows in such a view whatever the saved preference (`assignments.css`).
    a recording in the grader (behind the build flag `recordings`; AssignGraderWork asks `GraderAudio.has` and takes its pane, bar and mount, so there is no per-kind switch) is `grader-audio.js` (the pane, the memory kept on the device), with `grader-audio-model.js` and `grader-audio-keymap.js` (the pure parts, unit tested), `grader-audio-html.js`, `grader-audio-play.js` (the player and what it paints), `grader-audio-comments.js` (comments at a moment, the ▶ chip on a rubric card), `grader-audio-events.js` and `grader-audio-keys.js` (clicks and keys), `grader-audio-link.js` (a link in place of a recording) and `grader-audio-again.js` (a recording sent again) and, for more than six parts or more than two people, `grader-audio-group.js` (the header, All Parts and Who Spoke; the pure parts in `grader-audio-group-model.js`), styled by `grader-audio.css` and `grader-audio-group.css`; the Transcript panel under its comments (the students' transcript or one made on the teacher's own computer by `shared/transcribe.ts`; it hooks in with three one-line calls) is `grader-transcript.js` with `grader-transcript-model.js` (pure, unit tested), `grader-transcript-html.js`, `grader-transcript-run.js` and `grader-transcript-events.js`, styled by `grader-transcript.css`;
    a pair or group piece whose rows split (a row Graded Individually, or a member apart on one row; `docs/plans/graded-for-plan.md`, G3) is drawn in the grader by `grader-group-rows.js` (what is read, the members card's grade and the grid's HTML; it hooks in with one-line calls in `assign-grader-keys.js`, `assign-grader-parts.js` and `assign-grader-work.js`), `grader-group-rows-kinds.js` (what a member's line holds on each kind of rubric: the four levels or a Six-Point rubric's own columns, an Advanced Rubric's checklist with each member's own ticks, a Single-Point rubric's Work On and Went Beyond), `grader-group-rows-notes.js` (the comment boxes: each member's on a row Graded Individually, with any other comment they hold there, and the group's on a row the lead is apart on), `grader-group-rows-draw.js` (the rows changed in place after each draw; on a group's row the lead is apart on, every control is the group's or absent), `grader-group-rows-act.js` (clicks, keys, the menus) and `grader-group-rows-back.js` (Back to Group Grade on a row: its question, in the phone's words, and Undo), styled by `grader-group-rows.css`;
    on the same pieces the page's own grading list draws each row of a group's block through `assign-group-lines.js` (a line for each member on a row Graded Individually and for each member apart on a row, the group's line drawn for a member with the group on it, and Fill Row on every line the block shows), styled by `assign-group-lines.css`;
  - `page-student.js`;
    its Overview's Your Competencies (the level split, Strongest and Next to Work On, and the ranking the Competencies tab's line shares) is `student-comps.js`;
    the Overview's grade Over the Year and each piece's feedback in All Your Work are `student-overview.js`;
    its Work tab, and the Work Wall (one assessment's work side by side), are `work-wall.js` (See the Work's glance is `shared/work-glance.ts`;
    a student's writing, as the grader's first page and as a sheet of its first lines where a thumbnail would be, is `shared/writing-work.ts`; a .doc or Pages file a student handed in as it is, behind the build flag keepFile, is `shared/kept-file.ts`, with Demo Mode's sample from `shared/seed-kept-file.ts`), a student's pages one at a time over the screen `shared/work-viewer.ts`, with every picture of student work loaded through `shared/work-thumbs.ts`, which hands what a screen lets go to `shared/work-kept.ts` (each picture held once for the page; a thumbnail kept in memory for the next draw, within a size limit, ten idle minutes and one class; nothing on disk);
    the Grades tab's Group By (which assessments fall in each category, unit, type or rubric) is `student-groups.js`;
    the Edit Student dialog (also opened from the Term Questionnaire) is `student-edit-dialog.js`
  - `page-gradebook.js`;
    its toolbar (Search with Filter in its end, Show, the filter chips, ⋯, + New Assessment) and its filter panel are `gradebook-toolbar.js`;
    its Export CSV is `gradebook-csv.js`, and the grid's hover, scroll sync, sticky Overall column, header height and slanted headers are `gradebook-chrome.js`, and the names column's fitted and dragged width is `gradebook-name-width.js`
  - `bulletins-format.js`: the Bulletins words (day headings, times, kind label, header notes) and the focus keepers, shared by the page and the Dashboard tile
  - `page-bulletins.js`: Bulletins (`/bulletins`), a one-way class feed, on since B1g (the `bulletins` build switch); its data is `shared/data-bulletins.ts` and its styles `bulletins.css`; Edit's files are `bulletin-edit-files.js`
  - `page-observations.js`; its bar (Search with Filter in its end, Show, the filter chips) and its filter panel are `obs-toolbar.js`
  - `page-starters.js`: Observations › Starters (`/observations/starters`)
  - `page-reports.js`: Reporting, with two tabs (Term Questionnaire and Print Reports);
    its toolbar (the Ready count and its track, ⋯, Approve and Next ›, the student picker, Parts, Print Reports) is `report-toolbar.js`.
    The Term Questionnaire is `report-questionnaire.js` (one student at a time: the boxes of what happened in class and the Teacher Comment, kept as the comment's rows;
    it is being split into `report-qn-*.js` pieces, `report-qn-browse-cases.js` holds Browse Sentences' cases and `report-qn-voice-observations.js` holds the Observations card, the student's Voice card and the class's report parts, the page itself is `report-wc*.js` (Write Comments, `docs/plans/write-comments-plan.md`: `report-wc.js` the page, `-env`, `-boxes` and `-boxes-more` what each box holds, `-draw` its markup, `-habits` the Work Habits switches (In the Comment), `-act` what a press does to the comment, `-comment` the Teacher Comment card, `-class` the For the Class box and the Required rows, `-card` the header, sliders and attendance, `-look` the student list's reasons, `-host` what it asks of the main file, `-parts` the plain functions), the split plan being `docs/plans/questionnaire-file-map.md`);
    its Comment Bank is data in `shared/comment-bank.js` and a pure engine in `teacher/comment-bank.ts` (`facts` reads one student's term from the data layer;
    `context`, `fits`, `fill`, `parts` decide what is offered).
    Generate assembles a draft from the bank's sentences;
    no model writes text (docs/DECISIONS.md).
    Progress Reports are One Report (docs/DECISIONS.md, "One Report"): `report-one.js` (`ReportOne`: the parts, the four Setups, the model saved as `reportConfig.one`, the readers that turn a class's saved Quick Report choices or built form into a model without rewriting either, and `layoutStudent`, which answers `page-reports.js`'s layout seam for the preview, the fit line, Everyone, Print Reports and the printed copies), `report-one-panel.js` (the panel: Setup, Changes Apply To, the parts in print order with a switch each, options, Feedback Pages, Add a Part;
    `report-one-opts.js` draws an option's text, date or lines row), `report-one-page.js` (what the pages do on screen: Hide, leave a row off, rename a heading, Choose Assessments, Edit Questions and Edit Wording;
    everything it adds is `no-print`) and `report-one-comment.js` (the Teacher Comment edited where it prints, tracked, saved to the Term Questionnaire;
    unsaved changes never print).
    `report-sheets.js` reads the saved form model and is the placing engine (`pack`: rows fill a side, a table splits between its rows under "(continued)", the Parent / Guardian Response docks at the foot of the last side);
    `report-blocks.js` draws each block;
    `report-response.js` draws the Parent / Guardian Response and places it (docked at the foot of the last side, or after the part above it);
    `report-legend.js` draws the BC Proficiency Scale;
    `report-student-page.js` draws the Student Page's code in the letterhead and the Student Page part;
    `grade-report.js` draws the Assessments table, the Categories summary, the grade line and the Feedback Pages;
    `report-issues.js` keeps the printed copies.
    Nothing in these computes a grade.
    Every report surface (these, Print Grades, Export) reads grades through `report-scores.js` (`ReportScores`): one table says which set of scores each surface uses (all work today), `withReportScores` runs a report in it, and its readers are the only way a report file reads a score, comment, note, tick or status from the data layer.
    `tests/report-score-seam.test.js` holds that.
- Shared desktop UI shell: `teacher/ui.ts`

The desktop app is a single-page app on real paths: `/dashboard`, `/assignments`, `/gradebook`, `/observations`, `/observations/starters`, `/reports` and `/student?id=…`.
Netlify serves `teacher/app.html` at each of them and `teacher/router.ts` draws the page with `history.pushState`;
the list is repeated in `netlify.toml`, `sw.js` and the local servers (`scripts/dev-local.mjs`, `scripts/e2e-server.mjs`), and `tests/app-routes.test.js` keeps them in step.
Old `/teacher/app.html#/…` links are rewritten to the clean address at boot.
Page modules render into shared mount points for the dock, sidebar, page toolbar, and main content area.
The Reports page's scripts (`report-sheets.js` to `page-reports.js`) are not in `teacher/app.html`: `teacher/router.ts` loads them on demand, in order, the first time the Reports route opens (`_onDemand`), and `sw.js` precaches them so Reports still opens offline. A file in such a list that is a module is loaded with its own `import()`, written in `teacher/router-imports.ts`; the rest by a script tag.
Assignments' rubric scripts (`rubric-library.js`, `rubric-bank.js`) load the same way before Assignments first draws.
Scripts one button uses load the first time it is pressed, through `Router.withScripts`: `grades-print.js` (Print Grades), `grading-setup-copy.js` with `grading-setup-copy-dialog.js` (Copy Grading Setup) and `vendor/qrcode.js` (any sheet of QR slips or student cards, in `QrSlips.printSheet`);
a file that cannot be fetched brings up a Try Again question.
`tests/reports-on-demand.test.js` checks every on-demand file is precached, exists and is not also a tag.
Each list's files keep their own `import()`, run one after the other, rather than one entry module that imports them all: WebKit keeps an entry whose import failed as failed, so Try Again after a dropped connection would never load it (measured Dec 13 2026: an entry whose one import failed failed on every later `import()` in WebKit, and loaded on the second in Chromium; a file imported by itself loaded on the second try in both).
The other app files fetched on demand (the curriculum banks, the sentence bank, Demo Mode's sample class, Add Work's Word converter and the Word equations) are fetched where they are needed, each by its own `import()` with a literal path; `sw.js` names each, and `tests/sw-precache.test.js` reads the `import()` paths and fails on one it does not name. The vendor libraries (`vendor/qrcode.js`, mammoth, fflate, jsQR, ExcelJS, Sentry's SDK) are still fetched by a script tag.

### Mobile PWA

- Entry point: `teacher-mobile/index.html`. How it boots, in order:
  - in `<head>`, `shared/sentry-init.js` and `shared/motion-safety.js`, classic scripts that run while the page is read;
  - in `<body>`, the loading screen's first frame (drawn by the page itself), then an inline script that sets `window.__ENV` and `window.__MOBILE`, then `vendor/supabase.min.js`;
  - `shared/entry-guard.js`, a classic script: if a file does not download, or throws as it runs, or nothing has arrived for 45 s while the page is on screen, it turns the hopping logo into FullVision Could Not Open with Try Again (a reload), or after a throw draws its own over everything, and the page behind it goes `inert` and hears no key; a failed download or a hang is reported once to Sentry, and a throw is left to `sentry-init.js`, which has reported it. Its tag also names the page's early list, `teacher-mobile/entry-early.js` (`data-fv-early`), which it starts with `import()` the moment it runs: the page's first six files, through `shared/supabase.ts`, so the loading line, the outbox's IndexedDB and the session's restore start as soon as those files and the guard have arrived, not when the last file has. On a bandwidth-limited cold load that is still near the end (Fast 3G: 34.4 s, as every file); the request order is left for Vite (docs/plans/es-modules-plan.md, "Early files");
  - one module tag, `teacher-mobile/entry.js` (marked `data-fv-entry`), which imports every file the page runs, in the order they run (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"). `scripts/modules/entry.mjs` wrote it from the page's old tags; a new file is a new import line there, and `tests/setup-mobile.js` loads the same list (but `shell.js`, which boots). The build gives the page a `modulepreload` link for the early list, the entry and every file they reach, level by level: the early list, the entry, the early files and the entry's other files, then what those import (so the early files' own imports, `outbox-store.js`'s five, come near the end), all before the classic scripts at the end of `<body>` (`scripts/modulepreload.mjs`);
  - an inline script that registers `sw.js` once the page has loaded.
- Shell: `teacher-mobile/shell.ts`, with `tab-bar.js` (the tab bar, and the tab last used on this device, which the app reopens on), `tab-slide.js` (a tapped tab slides the page the way the tab lies in the bar, under a still top bar, as the student page's tabs do), `pull-refresh.js` (pull to refresh), `screen-keep.js` (what a screen keeps when it is drawn again after a sync: its scroll, its open rows and, in the grader, the same students with the same one on screen) `tab-room.js` (measures how much of the page's bottom the tab bar covers, so content ends just above it, from the Home Screen as in Safari) and `pin-page.js` (puts the page back at the top when iOS leaves it scrolled;
  the page is pinned to the screen and only each screen's content scrolls)
- Shared pieces: `components.js` (`MComponents` / `MC`;
  `MC.tabBar` is the top bar of every tab: the class name at the left with its class list, the Demo pill, the sync dot and ⋯), `tabs.css` (the tabs' top bar, Observe and Bulletins), `observe.css` (Observe in the new look: the observation sheet, sweep, pickers, quick menu, follow-up sheet and cards), `card-stack.js`, `student-card.js` (the Students card), `students.css` (the card's and the profile's styles)
- Main tab modules:
  - `tab-students.js`, with `students-list.js` and `student-detail.js` (the profile: the student's own words first, an open concern's follow-up, + Observe with their words quoted)
  - `tab-observe.js`
  - `tab-bulletins.js` with `bulletins-model.js` (the feed as data) and `bulletins-bubbles.js` (the feed drawn as the students' bubbles by `s/bulletins-view.ts`, "8 Not Seen" and the answers under each) and `bulletins-seen.js` (the Seen sheet's markup: who has not seen it, who answered what, Delete) and `bulletins-edit.js` (⋯ under a sent bulletin: Edit and Delete, and an edit's draft, Save and what it sends) and `bulletins-write.js` (the Write a Bulletin sheet's markup, for a new bulletin and an edit) and `bulletins-pin-done.js` (the tick that clears a reminder's bar from this phone, as a student's does): Bulletins, the fourth tab, on since B1g (Post a Photo on Add Work's camera screen, Write a Bulletin, who has seen each one);
    a post with a photo or a file waits in the photo queue through `shared/data-bulletins-queue.ts`
  - `tab-grade.js`: the list of assessments and the speed grader, with `sweep.js` and `grade-photos.js` (the student's work on a grading card and a student's To Grade list), `grade-quiz.js` (a quiz in To Grade: counted as on the desktop through `shared/grader-quiz.ts` and `teacher/quiz-results.ts`, which the phone loads for it; its sheet says it is graded in its card on Assignments, on a computer), `grade-writing.js` (writing sent with the work, and the teacher's comments on it, on the card), `grade-kept.js` (a .doc or Pages file a student handed in as it is, with its download, from `shared/kept-file.ts`) and `grade-writing-comments.js` (pinning, editing and deleting those comments on the phone), `grade-audio.js` with `grade-audio-model.js`, `grade-audio-player.js`, `grade-audio-wave.js`, `grade-audio-moments.js` and `grade-audio-comment.js` (a student's recording on the card: parts, wave, playback, lock-screen controls and Comment at a Moment; behind the `recordings` flag), `crit-own.js` (Line for One Student: a line under a group's criterion comment for one member alone), `grade-group-rows.js` with `grade-group-moves.js`, `grade-group-row-back.js` (whether Back to Group Grade on a row asks, its sentence, and its Undo, from G1's answers) and `group-rows.css` (a group's card when its rows are graded two ways: The Group's rows, then each member's own rows under their name and grade; one member graded separately on a row and Back to Group Grade, which asks first and offers Undo; Grade Separately and Back to Group Grade for a whole member; the row's moves write through `Grader.apartOnRow` in `shared/grader.ts`), `revision-sheet.js` (the Return for Revision sheet, in the phone's form rows), `grade-take-back.js` (Take Back a returned grade beside Returned on one student's card, with Undo), `team-phone.js` with `team-phone-change.js` (Groups Asking: the Grade row's pill and the sheet, behind `workTogether`), `settings-sheet.js` (the Settings sheet from the top bar, in the same form rows), `grade-look.js` (the grader's frame: the name in the top bar, the class list with a name held to peek at the paper, the ⋯ sheet, All Caught Up, the comment last written waiting as a suggestion, and a return held seven seconds for Undo), `grade-reader.js` with `grade-reader-bar.js` (Full Screen scoring: the paper on a black page with one criterion at a time; the bar floats over the paper and a sideways swipe on it changes criterion), `grade.css` (the Grade list and the grader's styles), `level-sheet.js` (press and hold a level for its words), `student-look.js` (the Students card and the profile in the new look), `add-work.js` (Add Work: photographing a student's paper work), `split-scan.js` with `split-scan-model.js` (Split a Scan: one PDF of the class's pages cut into each student's work, on the desktop's Add Work for the Class modules, which the phone loads too) and `markup.js` (Mark Up: drawing on a page of the work)
- It also loads `shared/obs-capture.ts`, `shared/obs-card.ts`, `shared/obs-follow-ups.ts` (follow-ups under an observation, as the desktop's Observations page also shows them) and `shared/work-viewer.ts`, `shared/writing-html.ts`, `shared/writing-work.ts`, `shared/work-glance.ts` and `shared/work-wall.ts` (the Work Wall, from the Grade tab's row menu) from the desktop.

The mobile experience reuses the same shared auth, data, queue, and calculation layers as desktop, but presents them through a separate shell and touch-first UI.

### Student page

- Entry point: `s/index.html`. How it boots, in order:
  - in `<body>`, the loading screen's first frame inside `#app` (drawn by the page itself, the same picture as the Home Screen launch image), then an inline script that sets `window.__ENV`, then `shared/motion-safety.js`, a classic script that runs while the page is read;
  - `shared/audio-squeeze-pcm.js` and `-stream.js`, classic `defer` scripts that run before the entry (they read and set nothing another file uses as it loads; `scripts/modules/entry-checks.mjs` checks that);
  - `shared/entry-guard.js`, a classic script whose tag says `data-fv-words="student"`: if a file does not download, or throws as it runs, or nothing has arrived for 45 s while the page is on screen, it draws its own screen over the first frame, This Page Could Not Open with Try Again (a reload), in a student's words. Its screen is outside `#app`, which `s/student.ts` draws over, and while it is up the rest of the page is `inert` with its live regions off. The page loads no Sentry, so nothing is reported;
  - one module tag, `s/entry.js` (marked `data-fv-entry`), which imports every file the page runs, in the order they run (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"). `scripts/modules/entry.mjs` wrote it from the page's old tags; a new file is a new import line there, and the student page's test context (`tests/helpers/student-page-context.js`) runs the same list. The build gives the page a `modulepreload` link for the entry and every file it reaches (`scripts/modulepreload.mjs`). Files fetched later by `import()` (the grade files, Send Work's, the screen files' second try in `s/student.ts`) are not in the entry.
    The page registers no service worker and names no release: on a teacher's device, where the worker is installed, its files come from the network first (`sw.js`, "a page that names no release").
    A student reaches it with a code from a printed student card (the student's page for a class).
    The server answers every request through the `student-submit` edge function (`supabase/functions/student-submit/`);
    a teacher's browser has cards made through the `teacher-cards` edge function (`supabase/functions/teacher-cards/`), which draws each code once and keeps nothing.
- `s/student.ts` is the shell; `s/questionnaire.ts` draws a reflection's questions. Questionnaire slips and phone report links are gone (`migrations/2026112414`).
- A card is `s/app.ts` (the card, Is This You?, After Done, Switching Classes, the page's frame and its four tabs) and `s/assignments.ts` (To Do, Sent, Back and All Assignments).
  Both draw from `shared/student-view.ts`, the one builder the student page and Preview as Student share, and from `s/page-view.ts`, the one drawing of a class's page (a pure function of the view, with its look in `s/page-view.css`), which Preview as Student loads too;
  Reflections (the questionnaires) is `s/page-reflections.ts` beside it. See Your Work, with Show Marks, is `s/page-work.ts` beside it, as are returned writing and the teacher's comments on it (`s/writing-returned.ts`).
  On a returned pair or group piece, `s/row-owner.ts` (with `row-owner.css`) marks each row You or Your Group from the page's `row_owner`; Demo Mode's sample of it is `s/row-owner-demo.ts` (`#demo-card-split`).
- `s/home-screen-card.ts` (with `home-screen-card.css`) is the Add to Home Screen card: on an iPhone or iPad in Safari, on the card sign-in screen and once on the page after sign-in, until Not Now (kept on the device under `sp-a2hs-dismissed`, outside the sign-out wipe).
  A Home Screen app has its own storage, so the card comes before the sign-in.
- Card screens that come with a piece of work: `s/send.ts` (Check and Send: photographing and sending work, Unsend or Replace; its ways in follow the teacher's five ticks through `s/send-ways.ts`, and `s/send-ways-held.ts` holds what the piece no longer takes when the ticks change while it is open), with Write Your Work behind the build flag `studentWriting` (`s/send-writing.ts` on Check and Send;
  the editor is `s/writing.ts`, with `s/writing-view.ts` drawing it, `s/writing-edit.ts` keeping the page in the rule's shape, `s/writing-keys.ts` its keys and pastes, and `s/writing-drafts.ts` its drafts;
  behind the build flag `writingMarks`, Highlight, Superscript and Subscript in `s/writing-marks-edit.ts` and the colour row and Symbols panel in `s/writing-symbols.ts` with `s/writing-symbols-press.ts`, the rule's part in `shared/writing-marks-rule.ts` and the look in `shared/writing-marks.css`, and Word equations as text in `shared/word-equations.ts`;
  a Word file chosen becomes writing through `s/send-word.ts`, with `s/send-word-view.ts` drawing Check Your Writing `s/send-word-keep.ts` keeping its draft, pictures and file, `s/send-kept.ts` Send Just the File for a Pages or .doc file (behind keepFile), and `s/send-word-from.ts` the Google Docs, Word and Pages sheet, and `shared/word-writing.ts`, fetched the first time a Word file is chosen, reading it with mammoth.js in `vendor/mammoth/`), `s/feedback.ts` (See Your Work, with the teacher's marks and Show Marks), `s/handouts.ts` (a teacher's handout, one page at a time) and `s/reflect.ts` (Reflect on Feedback and the teacher's answer).
- Recordings (docs/plans/audio-submissions-plan.md), behind the build flag `recordings`: `s/rec.ts` is the entry and `s/rec-press.ts` the one table of presses. The screens are `s/rec-home.ts` (Your Recording), `s/rec-ready.ts` (Get Ready and its 3, 2, 1), `s/rec-record.ts` and `s/rec-script.ts` (Record Here and Show My Script), `s/rec-listen.ts` (Listen Back), `s/rec-sheet.ts` (a part opened), `s/rec-flow.ts` (start, stop, keep, a recording kept from before), `s/rec-safety.ts` and `s/rec-recover.ts` (the take's safety copy through `TakeSync` as it records, a take brought back from it, and the sign-out and 24-hour rules), `s/rec-actions.ts` and `s/rec-drag.ts` (rename, move, delete), `s/rec-play.ts` (playing) and `s/rec-ui.ts` (the small pieces), with `s/rec.css`, `s/rec-list.css` and `s/rec-live.css`. They read and write through `s/rec-data.ts` (`RecData`, whole in Demo Mode) and the audio engine in `shared/audio-*.js`. A chosen file, or an older iPhone's AAC take, is made smaller before it goes up by `s/rec-file-squeeze.ts` through `shared/audio-squeeze.ts` (`AudioSqueeze`: Opus in WebM, in the worker `shared/audio-squeeze-worker.js` with libopus from `vendor/opus/`; the pure parts `audio-squeeze-pcm.js`, `-stream.js`, `-resample.js`, `-webm.js`, `-read.js`), which also decodes Opus for a device that cannot play it. Work Together (`workTogether`) is `s/team-model.ts`, `s/team-view.ts` and `s/team.ts` with `s/team-data.ts` and `s/team-data-demo.ts`.
- `s/student-data.ts` turns the student's page reply into the shape `shared/calc.ts` reads, so a result on the student page is worked out by the same code as the teacher's gradebook cell.
  `calc.js` and `constants.js` are fetched only when the list is about to open, so a slip never loads them.
- A real card asks the student-submit routes: `card-routes.ts` (card, verify, add-card, page, seen, done), `forms-routes.ts` (Reflect's questionnaires), `send-routes.ts`, `feedback-routes.ts`, `handout-routes.ts` and `revision-routes.ts`.
  Demo Mode (`/s/#demo-card`, with variants such as `#demo-card-send`) answers the same routes on the device and sends nothing.
  Send Work, Reflect on Feedback and the rest of the page sit behind the per-class build switch (`course.student_page_enabled`) described below, and a class's page is drawn exactly as before when they are off.

### The App Icon Count (push)

- The home-screen icon's number (`docs/plans/badge-push-plan.md`): a teacher's To Grade.
  While the app is open it sets the number itself.
  While it is closed, the number comes by push, for teachers only (Colin, Nov 30;
  the student page gets no push): `migrations/2026113002_app_icon_push.sql` keeps one `push_subscription` row a teacher's phone that asked, works out each number in SQL every 2 minutes (pg_cron), and when one rose asks the `badge-push` edge function (`supabase/functions/badge-push/`) to send.
  Not applied or deployed until Colin's OK.
- What a push carries: `{count, kind: 'teacher'}` and nothing else (no name, class or title), encrypted to the phone's own key (RFC 8291) with web-push 3.6.7, so the push services (Google's, Apple's, Mozilla's, Microsoft's) carry it without reading it;
  they see only that a push went to a phone.
  At most one a phone every 15 minutes, only when the number went up.
  The rows stay in ca-central-1, and `badge-push` refuses to run anywhere else.
- The teacher's number is a port of `GraderWork.classWorkCounts(cid).tograde`; `migrations/local-test/badge_push.py` runs the app's own code beside it (through `badge_push_counts.mjs`) over every grade-state case and a class with every kind of work.

## Shared client architecture

### Script and module model

The app is strict TypeScript with no framework runtime (about 25 files the browser loads by address, and the data banks, stay `.js` with JSDoc types): browser-global IIFE modules being converted to ES modules, which Vite bundles for the deploy (Build and publish, below). How the code behind a screen is shaped (a view from state, one click listener, a redraw on change) is [`screens.md`](screens.md).

Shared runtime modules load before desktop or mobile page modules, in this order on the desktop (the classic tags in `teacher/app.html`, then the imports of `teacher/entry.js`; `tests/docs-sync.test.js` checks it):

- `shared/sentry-init.js`
- `shared/motion-safety.js` (a stalled animation clock cannot leave a dialog, sheet, menu or toast invisible: an animation still unfinished soon after its own end is finished; the phone and the student page load it too)
- `shared/device.js` (phone or desktop; on an iPad it sets `html.fv-tablet`, which `teacher/tablet.css` styles while the iPad is upright)
- Supabase SDK (`vendor/supabase.min.js`)
- `shared/entry-guard.js` (Could Not Open with Try Again when the entry cannot open; see Desktop SPA)
- `shared/scan-label-look.js` (the sticker reader's looking half, a classic `defer` script shared with its worker; it runs before the entry's files, so `shared/scan-label-read.ts` finds `ScanLabelLook` set when it reads `MAX_LOOKS` as it loads)
- `shared/html.ts` (`esc`, the one escape helper, and `` html`…` ``, `raw` and `setHtml`, which new screens build their HTML with: [`screens.md`](screens.md))
- `shared/seg-glide.ts` (every slider's lit pill glides to its new place; the phone loads it too)
- `shared/open-glide.ts` (a dialog grows out of what was pressed to open it: the grader)
- `shared/build-flags.ts` (`BuildFlags.on`: unfinished work stays behind a flag, off until a test or reviewer sets its localStorage key; the phone and the student page load it too)
- `shared/outbox-store.ts` (where the outbox keeps its entries, behind one interface: IndexedDB `fv-outbox` through the modules it imports, `outbox-idb.js`, `outbox-idb-store.js`, `outbox-idb-first.js`, `outbox-notes.js` and `outbox-old.js`; the two localStorage values with the `outboxIdb` switch off or no IndexedDB; docs/plans/outbox-indexeddb-plan.md; it opens the store as it loads, and `offline-queue.js`, near the end, takes it. On the desktop and the phone it is one of the early files the guard starts (`teacher/entry-early.js`, `teacher-mobile/entry-early.js`), so IndexedDB opens and reads beside the page's other downloads (on a bandwidth-limited cold load still near the end: docs/plans/es-modules-plan.md, "Early files"))
- `shared/link-nav.js`
- `shared/loading-screen.ts` (fills the empty `#app-loading` with the logo and its changing line; the phone and the student page load it too. On the desktop and the phone it is an early file, so the line shows while the other files download (on a bandwidth-limited cold load still near the end); on the student page it runs once every file has arrived, and the page's own first frame stands until then)
- `shared/app-level.ts` (this copy's number, sent with every Supabase call, and the client's fetch that hears a function refuse a copy too old for it: docs/plans/old-app-version-check-plan.md)
- `shared/supabase.ts`
- `shared/constants.ts`
- `shared/line-icons-more.ts` (line icons added to `LINE_ICONS` after `constants.js` reached its size limit: calendar, termEnd, unlock, later, earlier)
- `shared/reporting-term-presets.ts`
- `shared/data-utilities.ts` (the small helpers every file uses: student names, dates, colours, ids and RPC results)
- `shared/data-report-notes.ts` (the notes on a score: rubric criterion notes, competency comments, the overall comment and the Note for the Report)
- `shared/data-scoring.ts` (points-mode helpers, assignment statuses (excused, not submitted) and group grading)
- `shared/score-own-total.ts` (a points score's own total, `score.out_of`: a student's score out of their own smaller total when a quiz question does not count for them; the data layer's and the grader's helpers for it)
- `shared/data-shape-upgrades.ts` (student migration, and where scores are kept and saved: the rubric key upgrade, getScores, saveScores)
- `shared/data-draft-returned.ts` (Draft and Returned: the grade rows, the returned set, and the student page's switch; the state they keep stays in data.js)
- `shared/data-server-rows.ts` (the server's rows: reading and keeping each student's returned grade, and the Return and unreturn writes)
- `shared/data-quiz-copy.ts` (a quiz in a grade's copy: each student's confirmed try, marking and For the Student notes, and the Draft and Returned rule run on Confirm and a note; migration 2026120505)
- `shared/data-resources.ts` (handouts and links on an assignment: adding and removing them, reading the server's list, and a handout's upload)
- `shared/data-map-helpers.ts` (learning-map helpers: id mapping for a payload, whether a record's create still waits in the outbox and the id a later save names it by, a rubric's rows registered before a save, rows registered after a create, the server's map in the cache, Demo Mode's built-in map, curriculum tags sent up)
- `shared/data-list-saves.ts` (the saves of one list, for units, categories, rubrics and the learning map: each save handed to the outbox when it is made, the baseline moved at hand-over and put back when a save fails)
- `shared/rubric-rows-as-sent.ts` (which server row each new criterion and checkbox of a rubric save became, matched against what the save sent, never by its place in the rubric as it is now; whether the teacher has removed it since; and the read of the new ids, tried again or made by the next page when it fails)
- `shared/data-dibels.ts` (DIBELS benchmark scores: reading, saving and loading a class's raw scores; the period and field lists stay in data.js)
- `shared/data-write-scores.ts` (saving one score cell and score statuses to the server: the score's type, the cache update, the score and status RPCs)
- `shared/data-landing.ts` (landing: the first load of the class list from the server or this device, degraded mode and its recovery, `initAllCourses`)
- `shared/data-class-bundle.ts` (class loading: the class bundle and how it fills the cache, saved copies and their checks, page locks, applying a class's row and settings; `_applyBundleCourseConfig` is here)
- `shared/saved-copy-cleanup.ts` (making room: when storage is full or a class has not been opened for 14 days, a class's copies that its load brings back whole are removed, never a value only here, and never while the outbox holds a save)
- `shared/data.ts`
- `shared/data-rpc-wrappers.ts` (the `window.v2` server calls: one small wrapper per RPC, from subjects and categories to reports and the assessment detail; `shared/data.ts` makes `window.v2` and the plumbing they call)
- `shared/data-learning-map.ts` (the learning map: its sections, tags and competency groups, removed sections, and its save to the server)
- `shared/data-categories.ts` (categories: an assessment's category, the save to the server, the category write guard and Class Settings' category draft)
- `shared/data-rubrics.ts` (rubrics: the save to the server, Advanced Rubric checkboxes, printed rubrics and competency descriptors)
- `shared/data-assessments.ts` (assessments: the save to the server, duplicate, tags and collab, and clearing the marks of deleted work)
- `shared/data-recently-deleted-snap.ts` (Recently Deleted: what a delete takes out of a class, and putting it back)
- `shared/data-recently-deleted.ts` (Recently Deleted: a deleted assessment hidden for 30 days, Undo, Restore, Delete Forever, the list; Demo Mode's `gb-deleted-<class>`)
- `shared/data-group-rows.ts` (group work graded two ways: a pair or group piece's rows for The Group or for Each Student, and a member apart on one row; what the group's copy carries and compares, and the two keys' save and load)
- `shared/data-group-rows-set.ts` (the writers for those settings, each with a read-only answer saying what it would move)
- `shared/data-config-settings.ts` (class settings: saveConfig, getCourseConfig and saveCourseConfig, the changed-only settings patch and the old-settings write guard)
- `shared/data-observations.ts` (observations: quick observations, sentence starters, custom tags and the tag resolver)
- `shared/data-term-ratings.ts` (term ratings and report preferences: the Term Questionnaire's ratings, comments and attendance, the report setup, and the teacher's card, dashboard and view settings)
- `shared/data-student-records.ts` (student records: flags, goals and goal dates, Core Competency self-assessments, reflections and notes; and the class's modules)
- `shared/student-records-sync.ts` (what a class load adds for them: the two reads the class download does not carry, the one-time set-aside of what the server lacks, the sends for a class made on this device, and the first send of a report layout)
- `shared/data-student-cards.ts` (student cards: the printed cards that open a student's page, and Cards Work Until)
- `shared/data-work-until.ts` (when a piece stops taking late work: Until a day before the due date reads and saves as Yes, Marked Late; Until End of Term closes on the last day of the term that holds the due date; the choices of the form's late-work row)
- `shared/data-work-kinds.ts` (the five kinds of work a piece takes: Photos, Files, Text Editor, Recording and Link read from its Student Work answers as the server reads them; a save that would leave a piece taking work with no kind on is refused; `WorkKinds` for the form and the student page)
- `shared/data-student-work.ts` (student work: what students sent and the settings that let them send, group work's reader, work a teacher adds, and the same for a signed-in teacher from the server)
- `shared/data-assessment-dates.ts` (an assessment's dates and its Late Work moved together: the two writes sent one after the other, in the order the server accepts)
- `shared/late-work.ts` (Late Work: its choices with their words and icons, the words for one piece's setting, whether students can send to a piece today, and setting it)
- `shared/data-teacher-writing.ts` (a teacher hands in writing for a student: Add Work with a Word file, and the Word file itself kept and downloaded)
- `shared/data-handout-files.ts` (handouts on an assessment: a handout file, a web page, a text file or an EPUB, added, uploaded to its own bucket and opened; and a PDF handout's page opened)
- `shared/data-feedback-live.ts` (Mark Up and Reflect on Feedback for a signed-in teacher: the server's marks, reflections and revision requests, laid over with this device's writes not yet answered)
- `shared/data-markup.ts` (Mark Up: the teacher's marks on a page of student work as Demo Mode keeps them, the readers both kinds of class share, and Return with the marks)
- `shared/data-markup-student.ts` (Mark Up as the student sees it: the given marks on their pages, and how many)
- `shared/take-back-match.ts` (which open revision a queued Take Back cancels; no imports, so the feedback layer reads it)
- `shared/data-take-back.ts` (Take Back a returned grade: the row at once, take_back_return per student, and its own put-back)
- `shared/data-writing-comments.ts` (Write Your Work: the teacher's comments pinned to passages of a student's writing, saved as Mark Up is and given at Return)
- `shared/data-reflect.ts` (Reflect on Feedback: a student's reflection on returned work, the class's Reflect on Feedback and Show My Learning switches, and Send Answer)
- `shared/data-bulletins.ts` (Bulletins: the class's bulletins read and written, a waiting bulletin kept as Not Sent Yet, a photo or PDF uploaded to its own bucket, who has seen it)
- `shared/bulletins-refusals.ts` (Bulletins: the server's refusals in plain sentences, and the class's date)
- `shared/data-bulletins-demo.ts` (Bulletins in Demo Mode, kept on the device)
- `shared/data-bulletin-files.ts` (Bulletins: Edit's Save for a sent bulletin, its kind and its files added or taken off)
- `shared/data-revisions.ts` (Revisions: returning work for another try, its edit and Take Back, the student's revision in Demo Mode, and Before and After)
- `shared/data-roster.ts` (the class list: students, enrolment, adding and editing a student, and the roster helpers)
- `shared/data-withdrawn.ts` (withdrawn students: withdrawing and re-enrolling, the Withdrawn list, permanent delete, and putting a withdrawn student's marks aside)
- `shared/withdrawn-never-sent.ts` (a student withdrawn before they ever reached the server: one who holds work is re-enrolled, sent, and withdrawn again once their own save is in the outbox)
- `shared/data-overrides.ts` (hand-set levels: the teacher's section overrides with their reasons, and the calculated level shown beside one)
- `shared/data-profile-summaries.ts` (student profile summaries: each student's flags, goals, reflections, hand-set levels and notes as a class loads)
- `shared/data-courses-terms.ts` (classes and reporting terms: create, rename, archive and delete a class, the grading scale, reporting terms, switching class and blocks)
- `shared/photo-expiry.ts` (the warning before a class's photos are deleted for going a year unopened: one line per class on the Dashboard and the phone's Students screen)
- `shared/data-demo.ts` (Demo Mode: the sample class's script, the student features switch, Reset Demo Data and Leave Demo Mode)
- `shared/data-curriculum-index.ts` (the BC curriculum index and the learning map built from it)
- `shared/outbox-mirror.ts` (the tab's copy of the outbox: reads hand out lists of their own, and a save sends the store the difference; `outbox-mirror-idb.js`, which it imports, is the copy of a store that answers late)
- `shared/change-age.ts` (how long ago a change was made, sent with six saves so the newer change wins; the list of those saves)
- `shared/offline-queue.ts`
- `shared/overwrite-count.ts` (counts, for Sentry only, how often a score that waited in the outbox meets a newer one on the server; reads, never writes)
- `shared/auto-update.ts`
- `shared/app-old.ts` (after such a refusal: holds the outbox, reloads a tab in the background, and shows a tab in use the FullVision Was Updated card)
- `shared/stale-release.ts`
- `shared/quiz-try-rules.ts`: the rules a quiz try follows on the server, written once for the device (migration 2026120702; passages, slice T7):
  `quizAnswerText`, a typed answer trimmed of ASCII white space and the no-break spaces 160 and 8239 (the student page, Test an Answer, Demo Mode's Count As Right),
  and `quizItemOrder`, the order a try shows a matching or ordering question's items in, drawn with md5 as `student_submit._quiz_questions` draws it, so `quizTryChoices` gives every teacher read (Preview as a Student) and Demo Mode the order the student saw; `quizNewQuestionOrder`, a new try's question order as `student_submit._quiz_new_order` makes it (a passage's questions together), for Demo Mode; and `quizKeepPassages`, a passage's questions together as the student sees them. `shared/calc.ts` uses the trim too (a blank answer, Ignore Extra Spaces).
  Loaded before `shared/calc.ts` here and on the phone, and before `s/quiz-model.ts` on the student page.
- `shared/calc.ts`
- `shared/grade-state.ts` (the Draft and Returned rule; a class whose student page is off returns every save at once)
- `shared/grader.ts` (`Grader`, the one module a screen writes a grade through)
- `shared/grader-quiz.ts` (`GraderQuiz`: a quiz counts in To Grade while an answer waits, behind the `quizCard` switch)
- `shared/quiz-piece.ts` (`QuizPiece`: a quiz piece's dropped points and waiting students from the class bundle, 2026120507; who a Return leaves out)
- `shared/rubric-draft.ts`
- `shared/rubric-checks.ts`
- `shared/rubric-comments.ts` (`RubricComments`, the Comment Bank per rubric: pure helpers and the two Add to Bank writes)

The phone loads the same list with these differences: it leaves out `shared/link-nav.js` and `shared/reporting-term-presets.ts`;
it loads `shared/rubric-draft.ts` later, after `shared/student-voice.ts` and before `shared/competency-wording.ts` (`teacher-mobile/entry.js`), not in its place in the list;
and it adds `shared/sign-in.ts` right after `shared/supabase.ts`.
It also loads `shared/data-bulletins-queue.ts` after the Bulletins files (the phone's Bulletins tab, slice B1f: a post with a photo waits in the photo queue).

Desktop or mobile modules then layer on top of that shared runtime.

### Other shared modules

- `shared/recording-model.ts`, `shared/data-recordings.ts`, `shared/data-recordings-shape.ts` (the shape the live half's answers are put in, and a comment list held until it saves), `shared/seed-recordings.ts` (audio submissions' seam: a recording's arithmetic as pure functions; what the teacher reads of a sent recording, kept in `localStorage` in Demo Mode; the sample recording, called by `seed-data.js`) and `s/rec-data.ts` (the student page's recordings, complete in Demo Mode, `RecData.demo(preset)`; `s/rec-data-files.ts` gives its demo parts their object URLs, and `s/rec-data-split.ts` splits a part as the server's `rec_part_split` does: a second part on the same file), with `s/rec-shape.ts` (the one shape and set of refusal codes its screens read) and `s/rec-words.ts` (a sentence for each refusal). Their live halves, `shared/data-recordings-live.ts` (`RecordingDataLive`: `list_course_recordings` and the teacher's three recording writes) and `s/rec-data-live.ts` (`RecDataLive`: the student-submit `rec-*` routes), load right after each and are reached only outside Demo Mode. `shared/recording-over.ts` (`RecordingOver`) puts how far a sent recording ran past the piece's Maximum Length beside its length for the teacher ("6:40 (1:40 over)"); the student page's side of the limit is `s/rec-limit.ts`. Loaded after `shared/rubric-comments.ts`, outside the numbered core list.
- `s/take-sync.ts` (`TakeSync`, a take saved to the server as it is recorded: the seam the recorder calls, `begin`, `push`, `flush`, `closing`, `kept`, `dropped`, `unfinished`, `recover`, `carry`), with `s/take-sync-queue.ts` (the one queue: order, retry with backoff, offline, link batches), `s/take-sync-device.ts` (unsent pieces on the device, tied to the student, through `AudioRecStore`) and `s/take-sync-demo.ts` (Demo Mode's half, with `sim` to lose a device, kill the network or add a second device). The live half, `s/take-sync-live.ts` (`TakeSyncLive`: the student-submit `rec-take-*` routes in `supabase/functions/student-submit/take-routes.ts`, over `migrations/2026120108_recording_takes.sql` and the private bucket `student-takes`), loads after them and is reached only outside Demo Mode. Loaded after `shared/audio-wave.ts`. Contract: `tests/helpers/take-contract.js`.

Modules in `shared/` that are not in the boot list above, each loaded by the page that needs it:

- `shared/handout-files.ts`: a teacher's web page, text file or EPUB made ready to attach as a handout, its pictures put inside it (the assessment form's + Add a File).
- `shared/website-ask.ts`: "Open this website in a new tab?", the one question asked before a web address leaves FullVision (a link in a handout, a link on a bulletin); it opens the site in a new tab with no referrer only on Open Website.
- `shared/data-quizzes.ts`: a quiz's questions, settings and answer key for the teacher (`list_quiz`, `save_quiz`;
  Demo Mode keeps the key apart from the questions), on since Q6 (the `quizzes` build switch;
  an old `fv-build-quizzes` key changes nothing). Each kind's key is checked in `shared/data-quiz-kinds.ts`, loaded before it, a quiz's passages (slice T7) in `shared/data-quiz-passages.ts`, and Demo Mode's stores are read once while unchanged through `shared/data-quiz-read.ts`. A picture on a question (slice T6) is kept and sent by `shared/data-quiz-pictures.ts` (records, reading, copying) and `shared/data-quiz-pictures-send.ts` (held until the save, then the photo queue, `start_quiz_picture_upload` and `finish_quiz_picture_upload`), made 1600 px WebP on the device by `shared/quiz-picture-shrink.ts`.
  The sent tries are `shared/data-quiz-tries.ts`; the teacher's overrides on one answer or one question (Change Points, Doesn't Count, a note's switch, Full Points, Drop This Question, Count As Right; migration 2026120501) are `shared/data-quiz-overrides.ts`.
  The assessment form's Quiz card is `teacher/quiz-builder.ts` (its drawing in `teacher/quiz-card-draw.ts`, its styles in `teacher/quiz.css`), drawn from `teacher/question-cards.ts`'s pieces.
  With the `quizCreator2` build switch (on since C2; a device can turn it off, which draws the card as before) the card is the Quiz Creator (`docs/plans/quiz-board-build-plan.md`, slices C1 and C2): `teacher/quiz-creator.ts` (a key change on Done, its Undo and how many scores it moves, Copy, Move, Remove), `teacher/quiz-creator-keys.ts` (its clicks, menus and Escape), `teacher/quiz-creator-edit.ts` (the open question and Preview as a Student), `teacher/quiz-creator-short.ts` (a Short Answer's accepted answers, Spelling, Other Answers and Test an Answer, behind `quizTypes`, slice T1), `teacher/quiz-creator-blanks.ts` (Fill in the Blanks: the Sentence, Make a Blank, Also Accept, Spelling and Word Bank, behind `quizTypes`, slice T2), `teacher/quiz-creator-match.ts` (Matching: the pairs, Extra Matches, Matches Can Repeat and Scoring, behind `quizTypes`, slice T3), `teacher/quiz-creator-order.ts` (Ordering: the items in the Right Order, Move Up and Move Down, Add Item and Scoring, behind `quizTypes`, slice T4), `teacher/quiz-creator-number.ts` (Number With a Unit: Unit, Fractions Accepted, Unit Required and Missing Unit, behind `quizTypes`, slice T5), `teacher/quiz-creator-level.ts` (a Text question: Long Answer, Assessed By Points or Level, and the four Descriptors from the competency's wording, behind `quizTypes`, slice T8), `teacher/quiz-creator-passage.ts` and `teacher/quiz-creator-passage-draw.ts` (a Passage: its title and text, the questions under it kept together, Add Passage, Move Up and Move Down, Remove Passage and Hide Passage in the preview, behind `quizTypes`, slice T7), `teacher/quiz-creator-picture.ts` (a picture on any question: Add Picture, Paste, Drop or Choose a Picture, its Description for Screen Readers, Replace and Remove, behind `quizTypes`, slice T6), `teacher/quiz-creator-side.ts` (Evidence by Competency and Quiz Settings, slice C2), `teacher/quiz-creator-draw.ts` (rows, head and the switch between the two drawings) and `teacher/quiz-creator.css`.
  A quiz's results and Confirm are `teacher/quiz-results.ts`; the line on its card that opens them ("12 Answered · Confirm Levels") is `teacher/quiz-card-line.ts`, which asks a signed-in class's server whether it keeps quizzes before it draws, then reads each card's quiz four at a time.
  Behind the `quizCard` build switch (off, quiz board slice G3) the card's body is that quiz graded in place, By Student: `teacher/quiz-card-grade.ts` (the state, what a click writes, the keys; it reads `QuizResults.model` and writes a level, mark or status through `Grader`, a Text answer's points through `QuizTries.mark` and a comment through `QuizOverrides.note`), `teacher/quiz-card-grade-draw.ts` (the bar, the students, the level control, Score, Complete and Incomplete), `teacher/quiz-card-grade-answers.ts` (the answers, the points box, the comment and its switch), `teacher/quiz-card-kit.ts` (the one points box and comment box every view draws, how a points box is read, and the try and key order a student's answers are read in), `teacher/quiz-card-level.ts` (a Text answer assessed by level: the four levels to pick from, By Student and By Question, and its descriptor, behind `quizTypes`, slice T8) and `teacher/quiz-card-grade.css`. The results screen stays, opened by Results Screen on the card.
  The card's By Question (quiz board slice G4) and the overrides on one answer: `teacher/quiz-card-groups.ts` (one question's answers folded into rows; French ignores case and extra spaces, never accents), `teacher/quiz-card-override.ts` (what Change Points, Points for This Answer, Back to the Key, Count As Right, Doesn't Count, Give Everyone Full Points, Drop This Question and a comment for everyone write, through `QuizOverrides` and `QuizTries`), `teacher/quiz-card-question-draw.ts` and `teacher/quiz-card-question.ts` (the drawing, the clicks and keys) and `teacher/quiz-card-question.css`.
  The card's By Competency, Update and Return (quiz board slice G5): `teacher/quiz-card-update.ts` splits `GraderWork.quizConfirmPlan` into what Confirm still has to confirm and what an update moves (a score Confirm wrote that its suggestion has since left; a level picked by hand is never moved), draws "Now Proficient" with Use It, Update N Levels, the "N Changed" filter and Update and Return N, and puts back a group points change; `teacher/quiz-card-undo.ts` keeps the Undo after Confirm or an Update until a draft it left is returned; `teacher/quiz-card-competency.ts` draws By Competency; `teacher/quiz-card-observe.ts` is Record an Observation for These N; `teacher/quiz-results-same.ts` says whether the try that counts is the one that was confirmed.
  Writes Later (quiz board slice H2, migration 2026120801, behind `quizCard` and `quizBlocks`): `shared/data-quiz-later.ts` (`QuizLater`: each student's day on the piece, `quizLater` from the class bundle's `quiz_later`, set through `set_quiz_write_later`; when the quiz is open to that student, who the answers wait for, and `canFillBlank`, which keeps Mark Missing off a student whose day has not passed) and `teacher/quiz-card-later.ts` (the card's Writes Later segment, its "On" day, "Writes Dec 9" in the list and "Answers Wait for Ethan" on the bar). The student's side is `s/quiz-later.ts`.
  Corrections (quiz board slice H3, migration 2026120802, behind `quizCard` and `quizBlocks`): Quiz Settings' Corrections row (`teacher/quiz-creator-side.ts`; `quiz.corrections`, saved by `save_quiz`), the points a right fix earns back in `shared/calc.ts` (`_quizFixed`, read from each try's `fixes` in `list_quiz_tries`), `teacher/quiz-card-fix.ts` (every fix on its answer with Half Back, All Back, Fixed or Fix Not Right, Fixed To and What Went Wrong, "· N Sent Fixes" on the line and "N Students Sent Fixes" on the filter, Changed Since Returned, and Show Answers to Everyone; Update and Return is the card's own), `shared/data-quiz-fix.ts` (`QuizFixData`: Show Answers to Everyone through `close_quiz_fixes`), `s/quiz-fix.ts` (`StudentQuizFix`: Fix It and What Went Wrong under each answer that can be fixed, Send Fixes through the `quiz-fix` route) and `s/quiz-fix-demo.ts` (`StudentQuizFixDemo`: what `quiz_result` and `quiz_fix` answer for Demo Mode and Preview as a Student, by the server's rule).
  Results by Question on the Class Results panel for a quiz piece (slice G9) is `teacher/class-results-quiz.ts` (styles `teacher/class-results-quiz.css`): one row a question from `QuizResults.model`'s counted tries; a row opens the quiz on that question.
  A quiz starts only from New Quiz; Remove Quiz on the Quiz card takes it off. The form's Student Work card is `teacher/assign-form-work.ts` with its rows in `teacher/assign-form-card.ts`, its answers in `teacher/assign-form-rec.ts`, "<First Name> Sees" in `teacher/assign-form-peek.ts`, the Students row's group switches in `teacher/assign-form-groups.ts`, Grade Individually under each row of pair and group work in `teacher/assign-form-each.ts` (its Save question, writes and Undo in `teacher/assign-form-each-save.ts`, through `Grader.gradeRowIndividually`), and their styles in `teacher/assign-form-card.css` (`docs/plans/student-work-card-plan.md`).
- `teacher/preview-send.ts`: Hand In My Work inside Preview as Student.
  It holds a small stand-in for `StudentPage` so the student page's own Check and Send screen (`s/send.ts`, `s/send-note.ts`, `s/send-writing.ts`, `s/send-word-from.ts`, `s/send-word-view.ts`, `s/send-word-keep.ts`, `s/send-word.ts`, `s/send-ways.ts`, `s/send-ways-held.ts`, loaded in the teacher app;
  Write It Here never shows there, since the editor is not loaded) runs in Demo Mode's in-memory path;
  it has no `askClass`, so no route to `student-submit` is ever asked, and closing the preview drops the photos.
- `s/quiz-model.ts`, `s/quiz-view.ts`, `s/quiz.ts`, `s/quiz.css`: a quiz on the student's page, on since Q6 (the `quizzes` build switch;
  `docs/plans/quizzes-plan.md` Q3b).
  The model reads the `quiz` route's reply and saves each answer as it changes (`quiz-save`, quietly retried, kept on the tab until it lands and wiped at every sign-out);
  the view draws it, from `s/question-kinds.ts`'s controls, on the student page and inside Preview as Student (`teacher/preview-student.ts`, which sends nothing);
  `s/quiz.ts` asks the routes.
  The key is never on the device.
  Demo Mode has a sample quiz kept in the tab's memory.
- `shared/quiz-blanks.ts` and `s/quiz-blanks.ts`: Fill in the Blanks (slice T2, behind `quizTypes`).
  The shared file reads a blanks answer the same way on both sides (its blanks' ids, the form the server keeps, the words blank by blank);
  the student's file draws the Word Bank and a box in each blank, all one width, and reads the boxes. Both load before `s/quiz-model.ts`, on the student page and in the teacher app.
  Marking is `quizBlanksRight` in `shared/calc.ts`.
- `shared/quiz-match.ts` and `s/quiz-match.ts`: Matching (slice T3, behind `quizTypes`).
  The shared file reads a matching answer the same way on both sides (its items, the form the server keeps, the pairs as words);
  the student's file draws each item with a drop-down of the matches and reads them (a match picked twice leaves the first item unless Matches Can Repeat). Both load before `s/quiz-model.ts`, on the student page and in the teacher app.
  Marking is `quizMatchRight` in `shared/calc.ts`.
- `shared/quiz-order.ts` and `s/quiz-order.ts`: Ordering (slice T4, behind `quizTypes`).
  The shared file reads an ordering answer the same way on both sides (the form the server keeps, an item's words, the order place by place);
  the student's file draws the items with Move Up and Move Down, starting in the try's order, moves an item in place (it glides, the focus stays on the button, a screen reader hears the new place) and reads the order. Both load before `s/quiz-model.ts`, on the student page and in the teacher app.
  Marking is `quizOrderRight` in `shared/calc.ts`.
- `shared/quiz-number.ts` and `s/quiz-number.ts`: Number With a Unit (slice T5, behind `quizTypes`).
  The shared file reads a number typed as text the same way on both sides (a decimal point or comma, with Fractions a fraction or a mixed number, then the unit), its read-back ("= 2.25", "Not a Number") and the fractions a number is;
  the student's file draws the box with the unit beside it and the read-back under it, and keeps the text as typed when it reads as a number. A number question with no unit and no Fractions is drawn and kept as before. Both load before `s/quiz-model.ts`, on the student page and in the teacher app.
  Marking is `quizNumberResult` in `shared/calc.ts`.
- `s/quiz-picture.ts`: a picture on a quiz question wherever it is shown (slice T6, behind `quizTypes`): under the question's words with its Description as alt text, View Full Size (a dialog with Close), a small picture for a row that is a button; on the student page through the `quiz-picture` route, on the teacher's pages through `shared/data-quiz-pictures.ts`.
- `s/quiz-passage.ts`: a Passage on the student's page (slice T7, behind `quizTypes`): the passage drawn once above its questions, with Hide Passage and Show Passage, the passage and its questions one group a screen reader names by the passage's title; when answering, when the quiz comes back, and in Preview as Student. The questions under a passage stay together (`quizNewQuestionOrder` and `quizKeepPassages` in `shared/quiz-try-rules.ts`). A passage scores nothing.
- `s/quiz-level.ts`: a Text question on the student's page (slice T8, behind `quizTypes`): one line with Long Answer off, and on a question assessed by level, Levels under the box, opening the four descriptors; once returned, the level the answer was given, coloured, with its descriptor (`student_submit.quiz_result`, 2026120803). A level-assessed question is worth no points; how its level feeds the competency is `QUIZ_LEVEL_RULES` in `shared/calc.ts`.
- `s/quiz-changed.ts`: a question the teacher changed while the student writes (Stage 3, artboard PhoneChanged, behind `quizBlocks`): "Changed" where Answered stands and "Your teacher changed this question. Check your answer." under its words, on a question this open try answered before its latest change (`versions` and `changed` from the `quiz` route, migration 2026120901), with Keep My Answer; Pick Up Where You Left Off says how many changed and Carry On goes there first. Each save sends the version shown; a save that finds the page behind asks `quiz` again quietly and draws the changed cards in place, never the one being typed in. The answer is always kept. The same in Demo Mode (`StudentPage._test.quizDemoChange`).
- `teacher/view-as-student.ts`: View as Student, the ways into Preview as Student from a student's own page, an assignment card's ⋯ menu and the Bulletins page, shown only for a class whose Student Page is on (`ViewAsStudent.buttonHtml`, `menuItemHtml`;
  the student is the one Class Settings would preview).
- `shared/handout-viewer.ts`: a handout file opened over the page, a web page or a book only in the sealed frame `shared/handout-frame.html` (the student page and Preview as Student).
- `shared/sign-in.ts`: what the two sign-in screens (`login.html` and the phone's sign-in card) share: Try Demo Mode, the Restore Account prompt, where a password reset link lands, Check Your Inbox after Create Account.
- `shared/device.js`: tells a phone from a desktop (`isPhone`, `prefersMobileApp`, `teacherAppPath`), so a teacher lands in the right app; loaded by `login.html` and `launch.html`.
- `teacher/team-teacher-model.ts`, `team-dialog.js`, `team-asking.js`, `team-change.js`, `team-change-move.js` and `team-hooks.js` (with `team.css`): the teacher's group screens on the desktop, behind `workTogether`. Groups Asking (`TeamAsking`, the dialog the card's "3 Groups Asking" and the Inbox card open), Change Groups (`TeamChangeDialog`, from the card's ⋯ menu; drag and the Move To… menu in `TeamChangeMove`), the words and the draft's arithmetic (`TeamTeacherModel`), and `TeamHooks`, the one-line calls today's pages make (`assign-grader-queue.js`, `assign-dibels.js`, `dash-inbox-stacks.js`). The phone's half is `teacher-mobile/team-phone.ts`.
- `shared/team-groups.ts`, `shared/data-teams.ts`, `shared/data-teams-demo.ts` and `shared/data-teams-live.ts`: Work Together, groups students make themselves with a code, as the teacher sees them (`TeamRequests`: the groups asking for an OK, OK and Say No, Change Groups, Made by Students), behind the `workTogether` build switch. The rules Change Groups follows are `TeamGroups`, plain functions; Demo Mode keeps the groups in `localStorage` (`data-teams-demo.js`). The student's half is `s/team-data.ts` (`TeamData`), with Demo Mode's made-up world in `s/team-data-demo.ts` and a real card's routes in `s/team-data-live.ts`. Signed in, `data-teams-live.js` calls `list_team_requests`, `answer_team_request` and `change_groups` (`migrations/2026120103_teams.sql`). `docs/plans/audio-submissions-plan.md`, "The teams seam".
- `shared/core-self.ts`: which reporting term the Core Competency self-assessments are read for, and each student's step in it (the teacher's student page, `teacher/page-student.ts`, and the dashboard's Core Competencies card read it, so they agree on the term).
- `shared/questionnaire-templates.ts`: the questionnaire templates the database seeds, generated by `scripts/questionnaire_templates.py --js`; Demo Mode and a signed-out page read them from here. Do not edit it by hand.
- `shared/photo-shrink.ts`: every photo is made smaller before it uploads (type check, shrink to a JPEG, upright orientation, GPS and camera details dropped); it builds no HTML and sends nothing.
- `shared/photo-readers.ts`: the PDF reader `shared/photo-shrink.ts` asks for, backed by pdf.js in `vendor/pdfjs/`, fetched only when a PDF is first opened.
- `shared/photo-queue.ts`: photos waiting to send, kept in IndexedDB until the server has them (the outbox in `shared/offline-queue.ts` holds JSON and cannot hold a photo);
  it has no network code, the caller supplies the upload.
  The student page and both teacher apps use it.
- `shared/markup-draw.ts`: Mark Up's drawing and hit-testing, plain functions over a page's marks, so the desktop's Mark Up and the phone's draw and erase the same way (`window.MarkupDraw`).
- `shared/markup-paint.ts`: the teacher's saved marks laid over each page of the work wherever it shows (the phone's card, Full Screen, the peek, the work viewer), never burned into the photo (`window.MarkupPaint`).
- `shared/bank-comment.js`, `shared/bank-proficiency.js`, `shared/bank-core-competencies.js` and `shared/bank-sets.js`: slices of the BC curriculum bank, built by `scripts/build-curriculum-bank.mjs` from `data/bc-*.json` (do not edit).
  They are the wording Generate uses to name a competency and its next step, the four level descriptors for printed Tag Rubrics (loaded when a rubric is printed), each Core Competency's name and description (loaded the first time the assessment form's hover shows) and the per-course-set wording.

### Static and lazy-loaded assets

- `curriculum_data.js` and `curriculum_by_course.json` are the static BC curriculum index the app loads, generated from the bank in `data/bc-curriculum-*.json` by `scripts/build-curriculum-bank.mjs` (Ministry text, folders and codes, I Can statements).
  Treat them as reference data, not core boot state, and regenerate rather than edit them.
- `shared/seed-data.js` builds the Demo Mode sample class.
- `shared/auto-update.ts` reloads a long-open tab after a deploy at a safe moment, without a prompt.
- `shared/stale-release.ts` (Vite build only) reloads a tab whose release is gone, when an `import()` fails and the site's page names another entry file; the teacher's pages through `shared/auto-update.ts`'s check.

## Boot and session flow

### Desktop boot

Desktop boot is orchestrated by `Router.boot()` in `teacher/router.ts`:

1. `requireAuth()` is asked, not waited for
2. `initAllCourses({ signInCheck })`: with this teacher's class list saved on the device it returns at once and the server's list answers beside the re-check; otherwise it waits for the re-check first
3. `initData(activeCourseId)`
4. `loadSeedIfNeeded()`
5. `migrateAllStudents()`
6. route initial render

Until the re-check passes the page is locked, nothing is sent, and no server answer is shown (`class-loading-plan.md`, "Start-up order").

### Mobile boot

Mobile boot in `teacher-mobile/shell.ts` follows the same core pattern:

1. check session
2. `initAllCourses()`
3. `initData(activeCourseId)`
4. `loadSeedIfNeeded()`
5. `migrateAllStudents()`
6. render the active mobile tab shell

### Authentication behavior

`shared/supabase.ts` owns:

- Supabase client initialization
- sign-in and sign-up
- password re-authentication for sensitive actions
- session refresh
- sign-out and local data clearing
- unauthenticated redirects back to `login.html`

The current account lifecycle also includes:

- restore-on-sign-in handling for soft-deleted teacher accounts
- long-form session-expiry recovery for narrative/reporting surfaces
- full local data wipe on sign-out for shared-device safety

## Data and persistence model

### Core model

The current app is local-first in the UI, but not local-only in source of truth.

At runtime, the client uses:

- in-memory `_cache` for synchronous reads
- localStorage as durable browser cache and offline fallback. Every key is listed in `shared/storage-kinds.ts` as a saved copy, a value that is only here, or a view setting; `tests/storage-kinds.test.js` fails on one that is not
- explicit Supabase RPC dispatch for server persistence
- `window.v2Queue` for queued retry behavior when applicable

This is no longer the older generic “local blob plus background bridge” design. The active model is domain-specific dispatch over the v2 RPC surface.

### Boot reads

Global boot state is loaded by `initAllCourses()` and `initData()` in `shared/data.ts`.

Current signed-in flow:

- `bootstrap_teacher(...)` ensures teacher bootstrap state exists
- `list_teacher_courses()` provides course-level boot metadata
- `get_class_bundle(courseId)` hydrates the active course cache in one request (gradebook, learning map, rubrics, observations, term ratings, report config); `get_gradebook(courseId)` is the fallback when the bundle RPC isn't available
- `get_student_profile(enrollmentId)` supports deeper student detail reads

Legacy per-course fan-out reads are no longer the active architecture.

### Writes

Every write takes the same path (`docs/write-path-plan.md`):

1. **The device first.** A save changes the in-memory cache and the class's saved copy in localStorage (`gb-<field>-<cid>`), so the screen never waits for the network.
   Saved copies are read and written only through `shared/class-copies.ts` (`ClassCopies`; in the data layer `_readCopy` and `_saveCopy`), so they can move to IndexedDB (`docs/plans/class-copies-indexeddb-plan.md`).
2. **Only what changed.** A whole-list save (`saveScores`, `saveAssessments`, `saveStudents` and the rest) compares the list with the server-state baseline (`_SERVER_STATE_FIELDS`): what the server is believed to hold, set when the class loads and advanced as each change is handed to the outbox.
   It sends one call for each record that differs.
   Before the class has loaded from the server there is no baseline, and a save compares with this tab's own copy (`_keptText`, for scores and statuses) or the saved copy.
   A one-cell writer (a level, a point score, a comment) sends its cell and advances the baseline for that cell only (`_rememberScoreCell`).
3. **Through the outbox.** Every write RPC goes through `_writeRpc` into `window.v2Queue` (`shared/offline-queue.ts`; "Offline and retry" below). Nothing writes to Supabase another way. Demo Mode sends nothing.
4. **Safe to send twice.** Where an RPC takes `p_idempotency_key` (`FV_IDEMPOTENT_RPCS`), the call carries its outbox entry's id, so a retry after a lost answer makes no second row.
   The old one-cell score writes overwrite by student and assessment and take no key (CLAUDE.md rule 7).
5. **Local ids become server ids.** A create returns at once with a local id.
   A write that names a record whose create is still queued waits behind it (`blocked_on`).
   When the create lands, `_onCreateLanded` re-keys the cache, the saved copy, the baseline and the queued writes, and tells the other tabs (`_broadcastRekey`).
6. **A write that does not get through.** When the outbox is full it refuses the write (`_onWriteRefused`): the record's row goes back into the baseline so the next save sends it again, and the sync dot turns red.
   A write the server rejects goes to the failed list, and its baseline row goes back the same way (`_baselineUndo`).
7. **The data-loss guard.** `saveScores` refuses a save that would drop more than half of a class's students, or more than 70% of its score entries, compared with the saved copy, so an empty list passed by mistake cannot clear the class.
   Marks of work and students that are gone do not count (S19-B3).
   A tab that is behind the saved copy is still blocked, and its mark is not saved ("Cross-tab behavior and other devices").
8. **Undo sends twice, on purpose.** `Grader.undoCell`, `Grader.undoOnPhone` and `restoreScoreCells` save the list and then send the change again: in one case the second send is the only one that puts the mark back on the server (DECISIONS, "Undo keeps its second send").

#### Class settings

The decisions are in `docs/DECISIONS.md`, "Class settings on two computers"; these are the engineering choices that carry them out.

- **A save sends what changed.** `saveCourseConfig` and `updateCourse` send `update_course(p_course_id, p_patch)`.
  `saveCourseConfig` builds the patch from the settings, then drops every key equal to the copy this page started from: a clone taken when the class loaded from the server or was last saved (the `courseConfigs` server-state baseline), or, while the class has not loaded from the server this session, a clone of what the page read from the browser's storage (`_settingsRead`), never the storage as another tab has since left it.
  A save that changes nothing sends nothing.
- **A load replaces the device's copy.** `_applyBundleCourseConfig` takes every setting from the course row, the calculation method and decay weight included;
  `_applyBundleCourseRow` refreshes the class list's row (name, grading style, time zone, late work policy).
  The older load (`get_gradebook`) does the same.
  This device's queued changes are laid back over the row (`_unsentCourseChanges`), and a row edited while a load is in flight is left for the next pass.
- **Two devices changing the same setting:** the later save stays, and neither is told. This was not asked of the owner; it is what `update_course` does.
- **A copy saved before the fix** may hold the device's own old method beside an unchanged version number, for which the server answers "not modified".
  The saved copy's record carries `settings: 1` once its settings came from the server;
  a copy without it is shown at once but downloaded in full once.
- **A method the server never got.** When the course row has never been updated since it was made (`updated_at` equals `created_at`), no computer has changed a setting of the class on the server, so a method or decay weight this device holds that differs is not an old copy: it is sent up once instead of overwritten.
  This is a class restored from a backup by the build before the fix, which sent the server Average 65% whatever the backup held.
  `restoredCourse` in `shared/backup-restore.ts` now takes the method from the backup's settings.
- **What a queued settings write carries.** Each patch this build queues carries the mark `_changed_only`, taken out as it is sent (`_sendableCoursePatch`, in the one place every `update_course` passes).
  An unmarked patch naming a setting only a whole copy ever carried is an older build's: it is compared with the server's row (`_oldSettingsWrite`) and dropped if nothing differs, discarded if anything does.
- **A discarded write** (`_discardWrite`) tells Sentry the kind of write, never its content;
  has the class read again;
  and is kept in the failed list with no retry, so the sync dot is red.
  No later write and no page load clears it until its class has been read again from the server (`until_reload`, `markReloaded` in `shared/offline-queue.ts`), and it goes with the page load after that.
  Two classes are never read again, so the class list ends it (`_releaseDiscardsByClassList`, `releaseDiscarded`): a class gone from `list_teacher_courses` at once, an archived one at the next page load (a write discarded on the page itself stays).
  Until the class has loaded again, the load's "send up a setting only this device has" rule stands aside for it (`noSendUp`), so nothing of the discarded save reaches the server by another route.
- **Categories.** Class Settings' Save Categories and its drag read `list_categories`, compare it with the list the form was opened with, and send, asked of the server directly and never left in the outbox (`saveCategoriesNow`, `reorderCategoriesNow`).
  A drag made with other edits unsaved waits for Save, because `reorder_categories` numbers only the rows it is sent.
  Copy Grading Setup checks first (`categoriesStillCurrent`) and saves through the outbox with the list it was made over kept beside it (the entry's `guard`).
  A `save_categories` that waited in the outbox (a retry, a later page) is read against the server first (`_guardCategorySave`): already there, dropped;
  the list it was made over, sent;
  anything else, discarded.
  An older build's entry has no guard, so it goes only when the server already holds its list.
  Copy Grading Setup's guard also names the class copied from (`guard.copy`), so a copied list discarded this way leaves the same note on the class as one not copied at once.
- **A save or drag sent with no answer** is kept as `tried` (in memory, and in the draft below, new rows with a `key`).
  A server list equal to it is this computer's own save, never "changed on another device";
  edits typed after it are unsaved edits over that list.
  A save held back because this computer's other writes had not gone (`why: 'waiting'`) is not said to need a connection.
  Discard My Changes with such a list outstanding reads the server's list and shows it (`_cmCatFollowServer`), or does so the next time Class Settings draws the categories if there is no connection.
  A category list that reaches the server clears the class's "not copied" note (`_clearCategoriesNotCopied`).
- **Nothing typed is lost with a refused category save.** `gb-category-draft-<cid>` keeps the unsaved edits (no connection) or what was typed (changed elsewhere) on the device until saved, discarded or dismissed, and the note Copy Grading Setup leaves on a class whose categories it did not copy.
  It is kept apart from the class's saved copy: neither the 14-day purge nor the removal of the oldest saved copy when storage is full takes it.
  Storage the browser clears itself does.

### Offline and retry

`shared/offline-queue.ts` (`window.v2Queue`) is the outbox. Its header holds the full rules; in short:

- **Kept until the server accepts it.** Entries live in IndexedDB (`fv-outbox`, one record each, each change a compare-and-set in a transaction), with a note in localStorage (`fv-oq-j:<id>`) until each new one commits, and survive a reload. With the `outboxIdb` switch off or no IndexedDB they live in localStorage (`fv-sync-queue-v1`), as before. The data layer waits for `v2Queue.ready()` before it reads them.
  Network errors, timeouts and server errors retry with backoff (1 s, 5 s, 30 s, then every 60 s) for as long as it takes.
  Over 500 entries (or, on localStorage, about 5 MB), a new write is refused.
- **Order.** Writes to one record (the entry's key) go one at a time, in order;
  different records go in parallel, up to six at once.
  A write to a whole column (`clear_column_scores`, `delete_assessment`) waits for the column's earlier writes and holds back the later ones.
  An unsent cell write is replaced by a newer write to the same cell, so a cell changed three times offline sends once.
- **One tab sends.** Every tab shares the outbox. The tab holding the Web Lock `fv-outbox-v2` (`fv-sync-queue-v1` on localStorage, as in a tab of an older build) sends (a lease with a heartbeat where Web Locks are missing); the others queue and ask it to send over a BroadcastChannel.
- **Rejected writes.** A validation, permission or not-found error moves the entry to the failed list (`fv-sync-dead-letter-v1`) at once, without holding up the rest.
  On the next page load each is sent once more;
  rejected again, it is dropped and reported to Sentry.
- **Waiting.** An expired session that a token refresh can't fix pauses the whole outbox until the teacher signs in again.
  Writes also wait while cloud sync is paused (degraded) and while start-up's sign-in check runs.
  Each entry belongs to the user who made it;
  one made by someone else is discarded, never sent.
- **What the teacher sees.** Only the sync dot (`getSyncDotState`, desktop and phone): green saved, yellow syncing, red a problem, with the reason in its tooltip (offline, signed out, some changes couldn't be saved).
  No count, banner or list for sync problems (CLAUDE.md rule 5).
  The phone also shows an offline banner while the browser has no connection (`m-offline-banner`);
  it says nothing about saving.
- **An older score over a newer one.** The server keeps no version for a score: the last write to arrive wins.
  `shared/overwrite-count.ts` counts how often a score that waited in the outbox lands over a newer one from another device, and sends the count to Sentry (DECISIONS, "Older scores landing over newer ones: measured before anything is built").
- **What is only on a device.** `shared/device-only-count.ts` counts, once a day on a signed-in device, how much teacher data it holds that the server has not got, and how often each load-time send fired since its last report, and sends Sentry one line of kinds, counts and sizes (`docs/plans/device-only-to-server-plan.md`, slice 1). The class load and `_sendUpCurriculumTags` tell it when a send fires; it reads and changes nothing else.

### Draft and Returned, and student cards

Behind a per-class switch (`course.student_page_enabled`, off for every class until its teacher turns it on in Class Settings › Student Page, which every class has;
`docs/plans/student-page-build-plan.md`).
With the switch off none of this runs and nothing here is asked of the server.

- **The two settings** (`student_page_enabled`, `return_grades`) are columns on `course`.
  They reach the client on the course row inside `get_class_bundle`.
  The switch counts for a signed-in teacher only once the server has said it is on (`_serverSaysStudentPage`, kept in the class's saved-copy record, not in its settings object): a value the device merely holds (a restored backup, a copied class) shows nothing and sends nothing.
  The switch is the first card on Class Settings › Student Page, for every class (`teacher/cm-student-page.ts`).
- **They are sent only by the actions that change them**, through `saveReturnSettings`: the Return Grades choice, the build switch, and a class made on the device going up with the choice it was made with (Duplicate Class).
  `saveCourseConfig` sends neither and cannot change either, so a device holding an old copy of a class's settings cannot put an old choice back by saving something else.
  A change that starts a class holding grades (the switch on, When I Return Them) is asked of the server directly and made on the device only when the server has answered.
  A change that stops it first asks the server how many grades wait (`course_draft_count`), then is made on the device and queued;
  the server returns what waits by a trigger and the device does the same to its rows.
- **The rows** (one per student per assessment: Draft or Returned, and what the student was last given) are kept by database triggers (`grade_return`).
  The client reads them with `list_course_grade_returns` after the class loads, after a change from another device, and once its own writes have landed, into the `gradeReturns` cache Demo Mode also uses.
  Between a save and that read the row is the one `shared/grade-state.ts` works out: the same rule as the triggers, held to them by `tests/fixtures/grade-state-cases.json`.
  Rows read from before a newer local change are never applied.
  A DIBELS benchmark has no row on either side.
- **Return** (`Grader.returnGrades`) is optimistic on the device and goes to the server as `return_grades`, one call for each student, through the outbox under the cell's key (`cell:<student>:<assessment>`), so it follows that cell's score writes;
  the outbox also holds it behind any queued write to the whole student or the whole piece of work, and such a write behind it.
- **A refused write** of a Return or of either setting has the class read again whole (settings and rows), and that read is retried like any failed class load, so the device converges on the server.
  So does an ask of the server that fails or goes unanswered (a change that starts holding, the count of drafts): the server may have made the change and only its answer been lost.
- **Student cards** (`teacher/student-cards.ts`): `issue_student_cards` and `list_student_cards` are asked for online with the teacher waiting;
  `mark_student_cards_printed` goes through the outbox.
  A signed-in teacher's card codes are held in memory only, and are read only while the Student Cards list is on the page.
  Cards print on the eight-to-a-page sheet in `teacher/qr-slips.ts` (`QrSlips.printSheet`).
- **Demo Mode** runs all of it on the device (`gb-grade-returns-<cid>`, `gb-student-cards-<cid>`) and sends nothing.

### Cross-tab behavior and other devices

- **Another device.** The open class subscribes to its row in `course_sync_cursor` (Supabase Realtime).
  When the class's version moves and it is not this page's own change coming back (`_isOwnChangeEcho`), the class is read again with `get_class_bundle`, which answers "not modified" when the version is the one this page holds.
  A channel that reconnects checks the class again, because events sent while it was down are not replayed.
- **A refresh waits.** `_handleExternalCourseUpdate` waits until nothing is waiting in the outbox and the class has had no local edit for two seconds (`_REFRESH_QUIET_MS`).
  A field edited while the refresh was fetching is not overwritten;
  it is fetched again after the next pause (`_refreshMustSkip`).
  Offline, a refresh never runs.
- **Another tab.** Tabs share the saved copy and the outbox.
  A save posts on the BroadcastChannel `td-data-sync` (the storage event where BroadcastChannel is missing), and another tab with the class open refreshes the same way.
  Re-keys are posted too, so every tab swaps a local id for its server id.
- **Each tab's own copy of the marks.** For scores and statuses each tab keeps the text it last read or wrote (`_keptText`).
  A whole-list save works out its change against that, not against the saved copy as another tab left it, so a points mark, a clear or an Undo in one tab no longer clears marks made in the other (`docs/plans/one-mark-save-design.md`, step 4).
- **The open gap.** A tab that is behind still saves other whole lists (work, roster, categories, settings) from its old copy, over the other tab's newer one in the saved copy, and a mark it enters after another tab's fill is blocked by the guard and not saved.
  The server is mostly safe, because saves send only what differs from the tab's own baseline;
  the saved copy is not, and in Demo Mode it is all there is.
  The fix waits until every save goes through one write path (`docs/plans/stale-tab-plan.md`).

## Domain architecture

### Teacher-facing scope

FullVision is organized around a teacher-owned data model:

- teachers
- courses
- students and enrollments
- assessments and scores
- observations
- term/report artifacts (`term_rating`: the comment as plain text, the six work habits, approval, attendance totals)
- preferences and report configuration

The app is designed around teacher-owned classroom workflows. Students have no logins and there is no parent portal: a student opens the student page with a printed card, and sees only what the teacher has returned.

### Grading model

The current grading architecture supports two parallel grading pipelines:

- proficiency reporting
- letter/percentage reporting

Courses select a `grading_system` of:

- `proficiency`
- `letter`
- `both`

Current desktop grading behavior is category-driven:

- categories drive the letter/percentage pipeline
- proficiency remains based on sections, tags, and score evidence
- desktop assignments, gradebook, and report/header flows now use category-aware logic

This means the older “summative/formative is the primary grading architecture” framing is no longer accurate as a system-level description.

## Demo data

Demo Mode is the only sample data.
`shared/seed-data.js` builds the Science 8 sample class, local-only, without Supabase.
Signed-in teachers start with no classes;
the Welcome Class bootstrap was removed on 2026-10-13 (`migrations/20261013_bootstrap_without_welcome_class.sql`).

## Deployment architecture

### Build and publish

- `scripts/build.sh` builds `dist/` with Vite (`scripts/build-vite.sh`, `vite.config.mjs`; `docs/plans/vite-plan.md`): each of the five pages (`login.html`, `health.html`, `teacher/app.html`, `teacher-mobile/index.html`, `s/index.html`) loads its code as a few files in `bundle/`, named after their contents and kept by browsers for a year, with a source map beside each.
  Everything a page loads by address is copied as written: the help site, the curriculum bank, `vendor/`, the classic scripts, `sw.js`
- for one release, `dist/` also carries the old source tree at its old addresses (`teacher/`, `teacher-mobile/`, `shared/`, `s/`, `login.css`; listed in `dist/.vite/carried.txt`; a `.ts` file goes as the `.js` it was, its types stripped by `scripts/source-as-js.mjs`), so a tab still open on the release before the switch can load a file it has not asked for yet.
  No built page loads them and the worker does not install them; slice 6 removes them
- `scripts/build-old.sh` is the old build, the source tree copied into `dist-old/`, its `.ts` files as `.js` (`scripts/source-as-js.mjs`): tested nightly (`.github/workflows/old-build.yml`) and the way back until slice 6 removes it
- Netlify publishes `dist/` from the `production` branch; a release is one pull request from `main` into `production`, and merging to `main` deploys nothing
- `netlify/edge-functions/inject-env.js` injects `SUPABASE_URL` and `SUPABASE_KEY` into HTML responses
- the same edge function sets a per-request CSP nonce

### Local signed-in development

`scripts/dev-local.mjs` mirrors the Netlify HTML injection behavior locally:

- serves files directly from the repo
- injects Supabase env vars into HTML
- sets a CSP matching production behavior closely enough for local auth testing

### Service worker and PWA behavior

- `sw.js` is registered by both desktop and mobile entry points
- the manifest and service worker provide installability and cached asset behavior
- each release gives `sw.js` a new cache name and, from `scripts/sw-fingerprints.mjs`, a SHA-256 for every precached file but the HTML pages;
  the new worker's install copies a file from the previous cache only when the old version recorded the same fingerprint and the stored bytes hash to it, and downloads the rest (`docs/plans/caching-plan.md`, step 3).
  The source `sw.js` has no fingerprints and downloads everything
- a file the install saved is answered from that saved copy without asking the network, but only for a page that names the worker's own release: the build writes the cache name into `login.html`, `launch.html`, `teacher/app.html` and `teacher-mobile/index.html` as `<meta name="fv-release">` (`scripts/sw-release-pages.mjs`), and the worker reads it from each page it hands over.
  HTML is always asked of the network first.
  A page from another release, a page with no tag (the student page) and a page the worker has lost track of get their files from the network first (`docs/plans/caching-plan.md`, section 8)
- the App Icon Count (`docs/plans/badge-push-plan.md`): `sw.js` also takes the teacher's push messages (`{count, kind: 'teacher'}` from the `badge-push` edge function), the tap on their notification and `pushsubscriptionchange`.
  The student page has no worker: a student's icon number is set when the page is open and never pushed (DECISIONS, "The App Icon Count", 5).
  `shared/app-badge.ts` puts the number on the icon and holds the browser's push subscription (the server's VAPID public key is its `VAPID_PUBLIC_KEY`);
  `shared/app-badge-teacher.ts` works out To Grade and keeps the server told (`save_push_subscription`, `delete_push_subscription`);
  `s/icon-count.ts` works out the student's number

## Source-of-truth documents

This file is intentionally high-level. For authoritative detail, use:

- [`README.md`](../README.md) for repo entry and run instructions
- [`CLAUDE.md`](../CLAUDE.md) for the working rules every session follows
- [`docs/ROADMAP.md`](ROADMAP.md) for the open-work list and [`docs/DECISIONS.md`](DECISIONS.md) for settled decisions
- [`docs/backend-design/HANDOFF.md`](backend-design/HANDOFF.md) and [`codex.md`](../codex.md) for history (not maintained)
- [`schema.sql`](../schema.sql) and [`docs/backend-design/rls-policies.sql`](backend-design/rls-policies.sql) for deployed reference artifacts
- [`docs/backend-design/read-paths.md`](backend-design/read-paths.md) and [`docs/backend-design/write-paths.md`](backend-design/write-paths.md) for backend design detail

## What this document should not carry

To reduce future drift, this file should not become:

- a task tracker
- a migration diary
- a production incident log
- a list of temporary test counts
- a duplicate of `HANDOFF.md`

If a fact is expected to change frequently, it belongs in the handoff or backlog docs, not here.

- Recordings on the Assignments page and in the Inbox (behind the `recordings` flag): `teacher/assign-audio.ts` (the chip, Listen to All, the inline player; hooks in `assign-dibels.js`, `assign-grader-queue.js`, `assign-rubric-grading.js`, `assign-grader-parts.js`), `assign-audio-model.js` (pure sums), `assign-audio-wave.js`, `assign-audio-play.js` (one player at a time), `assign-audio-bar.js`, `assign-audio-events.js`, `assign-audio-inbox.js` (the Inbox's recording sheet; hooks in `dash-inbox-queue.js` and `dash-inbox-stacks.js`).
