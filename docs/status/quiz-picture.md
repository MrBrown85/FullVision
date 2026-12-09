# Quiz Picture on a Question

A picture on any quiz question (slice T6 of `docs/plans/quiz-board-build-plan.md`, Stage 4; artboard Types2;
`docs/decisions/2026-12-08-quiz-pictures.md`), behind the `quizTypes` build switch, on since Dec 8 2026 (`docs/status/quiz-types-on.md`). In a pull request,
not merged; it stacks on T8 Text Assessed by Level (#2469) and the slices under it. Migration
`2026120804_quiz_pictures.sql`, not applied: the private bucket `quiz-pictures` and its four policies, the table
`quiz_picture`, `start_quiz_picture_upload`, `finish_quiz_picture_upload`, `set_quiz_picture_description`,
`list_quiz_pictures` and `student_submit.quiz_picture`; it replaces no function and changes no row. The
`student-submit` edge function changes (the `quiz-picture` route, a question's picture passed on, the removal worker
for the new bucket) and must be deployed before the switch turns on.

- **The Quiz Creator** (`teacher/quiz-creator-picture.js`; `shared/quiz-picture-shrink.js`): Add Picture on every open
  question; Paste, Drop or Choose a Picture; the picture made 1600 px and WebP on the device (JPEG in Safari), 2 MB at
  most; Description for Screen Readers beside it, Description Needed until it is written, and the save held until
  then; Replace and Remove; a HEIC the browser cannot open named plainly. Preview as a Student shows it with View Full
  Size.
- **Kept and sent** (`shared/data-quiz-pictures.js`, `shared/data-quiz-pictures-send.js`): held on the page until the
  assessment is saved, then in the photo queue, started once `save_quiz` has answered, uploaded to its one name and
  finished, as a handout file is; a Description changed later goes through the outbox. Copying a quiz copies its
  pictures under new ids, with the source's own Description and type read from the server first; a source that cannot
  be read, or a start refused, is let go with the sync dot saying so. A class deleted on this device forgets what it
  kept.
- **The nightly sweep** (migration `2026120902_quiz_picture_sweep.sql`, applied on live Dec 9 2026;
  `docs/decisions/2026-12-08-quiz-picture-sweep.md`): `photo_lifecycle_nightly` also deletes, in every class, the
  pictures no question of their quiz names a day after their start, ready or still uploading, and 0804's trigger
  queues each file for removal. A picture a question names is never touched.
- **Follow-up**: a picture a question names whose upload never finished (still uploading past its two hours) is
  cleaned only when another picture is added to that quiz (0804's own sweep); the nightly run leaves it, because a
  question names it.
- **The student page** (`s/quiz-picture.js`): the picture under the question's words, its Description as alt text;
  View Full Size opens it alone over the page with Close, and Escape, Close or a press outside close it. The same when
  the quiz comes back, and in Preview as Student. One that cannot be shown says "The picture can't be shown." in its
  place, with no View Full Size. Checked at each Text Size in the page's font and a wide one, at 390
  and 246 px, in WebKit.
- **The card and Class Results**: By Question shows the open question's picture with View Full Size; Class Results
  shows a small picture in the question's row, and the row's name says it has one.
- **Demo Mode**: the sample class's Reading a Plant Trial and the student page's sample quiz have a bar graph of the
  bean trial on "What was different between the two trays?" (an app file, `assets/sample-quiz/bean-trial.svg`).
- **Not built**: a picture on each choice (Colin: the question only); print (quizzes do not print). Open for Colin:
  see the pull request.
