# Every Writer of Marks Takes the Class Lock First (2026121101, 2026-12-11)

`marks_lock.py` proves `../2026121101_marks_lock_class_first.sql`. Its template is a database rebuilt from this branch's baseline (live's structure, 2026121004 and 2026121005 included), seeded once with teachers A and B as `grade_audit.py` seeds it (`tests/db/seed.sql`, through the app's own functions); every scenario runs on its own copy. `fingerprints` writes the md5 lists the file, the undo and the two read-only checks carry.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database, ICU en-US
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> python3 marks_lock.py    # all, about 20 minutes
```

What it changes: thirteen functions that write scores and marks call one of three new functions (`fv_private.mark_lock_first`, `class_lock_first`, `delete_lock_first`) before their first score or mark row, so every path locks a parent row, then the class's `course_sync_cursor` row, then the rows under it. No table, row, trigger or grant on a table changes. The migration's header says each in full.

What it checks (the module's docstring says each in full): `same` (every call of `grade_audit.py`'s `mark_steps`, a status, a score, a restore twice, a rubric copy and move, a competency, a withdrawn student and a piece deleted, and refusals as a visitor and as teacher B: the same answers, the same rows and the same history before and after the file); `reach` (each new function locks nothing for B or a visitor while A waits; anon and service_role may not run them; only the owner and authenticated in the ACLs); `apply` (the pre-check; each guard; only the sixteen functions change; no row changes; second run; post-check; a stray grant seen by the post-check and revoked by a run of the file; plain ASCII); `undo` (a no-op before the file; the thirteen back byte for byte and the three gone, every row kept; second run; the file applies again as the first time); `wait` (the file applies at once with a save open; after it a tick waits for the class before its row); `locks` (below).

**Lock order (`locks`, docs/migrations.md item 8).** `grade_audit.py`'s `mark_locks` matrix, its 19 real writers and parent lockers (a level on an existing and a new cell, a competency level, a tick, an untick, a rubric move, the three clears, a restore, a score, a term rating, the Student Work and recording settings, a student deleted, the piece deleted, a competency deleted, a criterion removed, a phone subscribed), each against each in both orders, the first paused just before each of six shared resources (the class cursor, the piece, each student, the teacher, a level row): 2,166 runs in each state, as live is (2026121005 applied) and with this file, on copies of one seeded database so every id is the same.

Result on 2026-12-11, PostgreSQL 17.12 (Postgres.app), ICU `en-US`, on a template rebuilt from this branch's baseline (`--check`: all three match): 126 of 126 ok. `locks`: as live is, 55 and 58 deadlocks on two runs (which pairs meet depends a little on timing), 14 of them with a single save in them; with the file, none on either of two runs. They were between a save, a clear, a move, a restore, a deleted piece, student or competency and a removed criterion: one locked a mark or score row and then the class, the other the class and then the rows.

A first draft changed only the three single saves (`upsert_rubric_score`, `upsert_tag_score`, `set_rubric_check`): 45 deadlocks left, 5 of them new (a save against a rubric move or a restore, each of which still locked a mark row before the class). Every writer in the matrix was then brought into the one order, and the matrix came out clean.

Live, read-only, before the apply: `marks-lock-live-precheck.sql`. Run on gradebook-prod on 2026-12-11 (SELECT only, through the Supabase tool): PostgreSQL 17, authenticated may use `fv_private`, and every one of its 19 functions as expected, so the thirteen and the three relied on are the bodies this file was written against, and the three new ones are absent.

Applied to gradebook-prod on 2026-12-11 on Colin's OK, as one migration named `marks_lock_class_first` through the Supabase tool: the pre-check 21 of 21 ok just before, the file's own last check passed (all sixteen functions as written), and `marks-lock-live-postcheck.sql` 22 of 22 ok after.

Not run: a C-collated database (nothing in the file sorts or compares text; classes are locked in uuid order); as a role that is not a superuser.
