# Quiz Pictures Never Saved Are Swept Each Night (2026-12-08)

The follow-up `docs/decisions/2026-12-08-quiz-pictures.md` point 8 left open ("there is no nightly sweep for it yet"),
asked for in the build brief of Dec 8 2026: sweep pictures unsaved for over a day in the existing nightly job, queue
their files for removal as 0804's removal path does, and never touch a picture a question names. Migration
`migrations/2026120902_quiz_picture_sweep.sql` (not applied).

## What was decided

1. **What is swept.** A `quiz_picture` row that no question of its own quiz names (archived questions count), started
   over a day before the run, whether ready or still uploading. A question of another quiz naming it does not keep it:
   only its own quiz can show it.
2. **Never a named picture.** A picture a question of its quiz names is never touched by the nightly run, whatever its
   status. (0804's per-quiz sweep, run when a picture is added, still drops an upload not finished in two hours.)
3. **Where.** In the nightly job `fv_photo_lifecycle_daily` (`photo_lifecycle_nightly`), after its loop over classes:
   a second loop over every class with such a picture, one class a transaction, as the first loop works. A failure in
   one class is logged as an error and counted, and the rest go on.
4. **How a file goes.** Deleting the row lets 0804's trigger `quiz_picture_removed` queue its file in
   `submission_file_removal` (bucket `quiz-pictures`), with the reason `quiz_picture_unsaved`; the edge function's
   removal worker deletes it, as every other removed file. The class's log row is `expired` with
   `{"quiz_pictures": n}`, as handouts never finished are logged.
5. **Locks.** The class's lock first, then the picture rows; a picture row another session holds is passed by and
   taken the next night. Every teacher write that touches a picture takes the class's lock before any picture row, so
   the two never deadlock.
6. **A class in the trash** is swept too: its pictures no question names were never shown anywhere.

## What it does not change

- No grade, score or question. No picture a question names.
- 0804's own sweep when a picture is added, and every other part of the nightly run, are as they were.
- On live, read-only, Dec 8 2026: no quiz picture exists yet, so the first night sweeps none.
