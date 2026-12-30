# The New Database

The live database since December 29 2026 (`docs/decisions/2026-12-26-a-new-data-layer-and-database.md`). It is inside the Supabase project `gradebook-prod`, beside the old tables, which this page calls today's. The files here make an empty one, on a throwaway PostgreSQL on this computer and on GitHub, and that is the only place the tests run. Changing a file here changes nothing live: how a change gets there is in `docs/migrations.md`.

- `tables/`: one file per table, loaded in the order of their numbers. Each carries its own rules.
- `functions/`: one file per function.
- `tests/`: run with `npm run test:database`, and on Demo Mode's stand-in with `npm run test:demo-server`. They make a database from these files, use it as a signed-in person would, and throw it away. Its owner is no superuser, as on Supabase (`throwaway.mjs`), so what live would refuse is refused here.

## Rules

1. **Nobody touches a table.** Tables are in the schema `fv`, where signed-in people and visitors have no rights at all. What the app may do is a function in `public`, which asks who is calling first.
2. **A row cannot point outside its class.** A row under a class carries `class_id`, and its keys to other rows include it.
3. **Ids are made on the device.** No table makes its own id.
4. **A new thing or setting is a table or column and its line in `tables/095-field.sql`.** Its times, Undo, delete and restore come with it (`functions/thing-land.sql`). Fields marked `^` there say what there is one of it for, as one goal for a student on a competency; its id is worked out from them (`layer/slot.ts`).
5. **A student is a place in one class; a person is who they are.** `fv.person` is kept once for each teacher, so a name put right in one class is right in the others.
6. **No mark is ever moved.** A mark on a rubric names its row, or in a copy the row it was first copied from (`copy_of`).
7. **What a student sees is a copy.** A Return makes it, of the grade (`functions/mark-return.sql`) and of the marks on their work (`functions/markup-give.sql`). `functions/student-grade.sql` and `student-marks.sql` are the one place it is read.
8. **A stored file's row comes first.** A device may put a file up only for a row its class has, and never over one that has arrived (`functions/stored-file.sql`).
9. **A printed copy never changes.** Its fields are fixed once it is made, and its pages come only when asked for (`functions/printed-pages.sql`).
10. **What a teacher notes never reaches a student.** `functions/student-reads.sql` is the one place a student's page reads bulletins, forms and feedback, and it reads no observation, goal, level set by hand or note.
11. **A teacher's own things are in their own place.** Starters, kept sentences, wording and choices sit under the teacher's id, as a class's things do under the class's (`functions/me.sql`). No other adult reaches them.
12. **A student's page has functions of its own.** They are in the schema `student_submit` (`functions/student-*.sql`), with the names and answers the page's server and the iPhone app already use. Only that server's login runs them, and each asks `fv.visit_of` first whose page it is.
13. **Work a student sends is a hand-in only once every file of it is stored.** Until then it is in `fv.sending`, for two hours (`functions/student-send.sql`). A recording's parts are the group's in `fv.recording_part`, before it is handed in and after; the hand-in has a copy of them as they were sent (`functions/student-soundsend.sql`). One cut off is in `fv.take`, its pieces in a bucket of their own, `student-takes`.
14. **Three things delete for good.** Delete Permanently on a student (`functions/student.sql`) and Delete Forever on work or a rubric (`functions/clear-out.sql`), the nightly `fv.clear_out()` on the privacy page's schedule (the same file), and the page's server, which takes out of storage the files that leaves behind (`functions/removal.sql`). Everything else deleted is only gone, and can come back until then. Change a length of time there and `privacy.html` changes with it. An account goes 30 days after `gone_at` on its `fv.teacher` row. It follows Delete My Account on today's side (below).

## Beside today's database, and the move

The new database is in schemas of its own: `fv`, and `student_new` for what the page's server calls (`student_submit` in these files). `node scripts/beside-today.mjs` prints the SQL that added it; `beside-undo.sql` takes it out. Neither touches today's tables or functions.

`move/` moves one class whole from today's tables, which it only reads: `select fv_move.move('<class>')`. It stops at anything the new tables have no place for (`900-whole.sql`), and until every stored file is copied. Then `select * from fv_move.missing('<class>')` must be empty: each value in today's rows is in the new ones, or named in `fv_move.left_behind` with why (`910-check.sql`).

**The clock was stopped for good on December 29, 2026.** From then on what an old app still saves to today's tables comes over one way, by a job of its own ("Late, with the clock stopped", below). Until then `call fv_move.keep_all()` ran by it (`fv-move-keep` in pg_cron, each minute). It takes each class with something new in a transaction of its own (`290-keep.sql`), so a save waits for no class but its own, and does two things:

- **Late marks:** what a device still sends to today's tables is brought to the new ones, by the time it was really made (`130-late.sql`).
- **Late changes:** what a teacher adds, changes or deletes in today's app lands on the new side as an edit of its own time, so the newer stands (`125-take.sql`). Today's rows don't say what was changed in them, so each field is compared with a fingerprint of what it said when both sides were last the same (`fv_move.agreed`). An old edit a device sends late counts from when it arrived, as it does in today's app.
- **Files wait to be copied** (`node scripts/copy-class-files.mjs <class>`). A page added to work already on the new side waits alone, and new work or a handout waits whole (`fv_move.waiting`). Everything else in the class crosses meanwhile.
- **The way back:** what is made on the new side is copied to today's tables (`2*-back-*.sql`), deletions too. Today's triggers are held off meanwhile, so only a device's own save moves the times in today's `course_sync_cursor`. Its number moves once, so a phone that has the class open loads it again.

`select * from fv_move.watch where trouble is not null` names a class it could not do, and why. **To go back:** run `call fv_move.keep_all()` and `call fv_move.forget_all()` once more, stop the clock, `node scripts/copy-class-files.mjs <class> --back` for each class, and serve today's app again. Not copied back: handouts of a kind today can't hold. Not brought over: how a teacher likes each screen of today's app.

**Deleted for good** is carried by a job of its own, `call fv_move.forget_all()` each ten minutes, because it goes on after the clock has stopped, until today's tables are deleted (`move/280-forget.sql`). A trigger notes the id of each thing as the new side deletes it for good (`fv_move.forgotten`). Today's row of that id is then deleted with today's own triggers on, and its stored files join today's own queue. The clock does the same for a class before it brings anything over, or the row would come back. A row that is only missing on the new side is never deleted: it may be a late save. What can't be deleted stays noted, is tried again, and fails the job's run: `select * from fv_move.forgotten where done_at is null`.

After the clock stops, these go on: `fv-clear-out`, `fv-removal`, `fv-forget`, and today's `fv_photo_removal`, which empties today's queue, `fv_photo_lifecycle_daily`, `fv_retention_cleanup_daily` and `fv_idempotency_cleanup`. However today's tables are closed, their owner must still be able to delete from them and write to `submission_file_removal`. Today's `fv_retention_cleanup` goes by what was marked there before the stop, so a class put back since loses its old copy, and only that. `fv_move.take_out` refuses while `fv-forget` is there: a class that is out would lose stored files it needs.

**Late, with the clock stopped:** `call fv_move.late_all()` each ten minutes (`fv-late`, `move/295-late-alone.sql`). It looks at a class only when today's side moved since it was last looked at, brings what is new there, and never writes to today's tables. Marks, comments and Returns go by their real time. Any other edit is brought unless that field was edited on the new side since both were last the same, and is dated just after that moment, so an edit from a device that was offline still wins. Nothing deleted here comes back, and a delete there deletes nothing here. What was left, and why, is in `fv_move.left_there`: ids only. Work, a handout or a bulletin whose files aren't copied shows to nobody (`why = 'waits for its files'`): copy them with the script, and the next run brings it. The job takes itself away once today's tables are gone.

**Accounts.** One is closed, and kept after all, on today's `public.teacher`. `fv.clear_out()` gives `fv.teacher` the same day each night, with the clock running or stopped, and deletes a closed account only once today's own nightly job has: while Keep My Account can still say yes, nothing has gone. Deleting a sign-in in Supabase closes the account, and it has the same 30 days.

**Before today's tables are locked**, `stays/` must go in, or nobody can sign in: today's `bootstrap_teacher` adds to `teacher_preference` with the teacher's own rights. The ones in `stays/` have the same names and answers, ask `fv.teacher`, and go on working when today's tables are gone. `beside-undo.sql` doesn't take them out.
