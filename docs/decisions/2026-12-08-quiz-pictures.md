# A Picture on a Quiz Question: Where It Is Kept and How It Is Made (2026-12-08)

Built as T6 of the Quiz Answers Board build, Stage 4 (`docs/plans/quiz-board-build-plan.md`, "T6 Picture storage";
artboard Types2). The storage design there was shown to Colin first; his calls with the brief: a picture is at most
2 MB, 1600 px on its long side, on the question only (not on each choice, as the board draws), and HEIC is taken where
the browser can open it. Points 3, 5 and 8 below were found while building and wait for his OK (the pull request asks).
Migration `migrations/2026120804_quiz_pictures.sql` (not applied).

## What was decided

1. **Kept in Canada, never public.** One private Storage bucket, `quiz-pictures`, in `gradebook-prod` (`ca-central-1`),
   2 MB a file, WebP and JPEG only. A picture's name is `<class>/<quiz>/<picture>.webp` (or `.jpg`). Nothing goes to
   another service. A teacher reads and uploads only through the bucket's own row-security policies (their own
   class's picture; an upload only to the one name of a picture still uploading, within two hours, never over a
   file); a student only through the `student-submit` edge function's `quiz-picture` route, as a link that works for
   10 minutes.
2. **One row a picture.** `quiz_picture` (id, quiz, class, Description for Screen Readers of 1 to 300 characters, type,
   size, uploading or ready). A question names its picture in its body (`picture`, a version-4 UUID made on the
   teacher's device), which `save_quiz` already takes on every kind; no existing function is replaced.
3. **Made on the teacher's device.** Drawn again at 1600 px on the long side, never larger, on white, and saved as
   WebP, which drops the photo's location and camera details. Safari cannot make WebP from a canvas, so a teacher on a
   Mac or an iPad gets a JPEG made the same way (its bytes are also cleared of any EXIF, XMP or comment block). The
   quality steps down until the file is 2 MB at most; one still over is refused in plain words.
4. **HEIC.** Taken where the browser can open it (Safari on a Mac or an iPad; an iPhone's photo picker hands over a
   JPEG already). Where it cannot (Chrome and Edge on Windows, Chrome on a Chromebook), the Quiz Creator says "This
   picture type can't be opened here. Save it as JPEG or PNG and try again." No HEIC decoder is vendored, and none is
   added.
5. **The Description is required.** A picture with none shows Description Needed and the assessment does not save
   until it is written. It is the picture's alt text everywhere the picture is shown. It is kept with the picture, not
   in the question, so changing it later is its own write (`set_quiz_picture_description`), sent after the quiz's save.
6. **Sent as a handout file is.** Chosen, the picture is held on the page until the assessment is saved; then it waits
   in the photo queue on the device, `start_quiz_picture_upload` names its path once `save_quiz` has answered, the
   file uploads, and `finish_quiz_picture_upload` marks it ready. Both are idempotent. Offline, each step waits.
7. **Where the student sees it.** Under the question's words, on the student page, in Preview as a Student, in the
   Quiz Creator's preview, on the card's By Question and as a small picture on Class Results, with View Full Size
   wherever it is not inside a row that is itself a button.
8. **Removed.** A picture no question of its quiz names any more (its question's picture removed or replaced, or the
   question deleted) is removed when the save commits; a removed quiz, assessment or class (the 30-day purge, as
   handouts) takes its pictures. Each file is deleted by the removal queue (`submission_file_removal`), as a removed
   handout's pages are. A picture uploaded and never saved to a question (the form was cancelled) is swept the next
   time a picture is added to that quiz, once a day old; there is no nightly sweep for it.
9. **Copied.** Copying a quiz copies each picture to a new id under the new quiz, so each class's quiz stands alone.

## What it does not change

- No grade, no score and no marking: a picture scores nothing.
- `save_quiz`, `quiz_result`, `confirm_quiz` and the student's quiz functions are not replaced; the edge function
  passes a question's picture id on.
- Questions with no picture, and every existing quiz, are as they were.
