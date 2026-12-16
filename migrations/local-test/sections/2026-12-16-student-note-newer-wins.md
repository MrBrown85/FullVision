# A Student's Note, the Newer Change Wins (2026121606, 2026-12-16)

`student_note_newer_wins.py` proves `../2026121606_student_note_newer_wins.sql`, migration M18 of the move of device-only teacher work to the server (step 5c). Its template is a database rebuilt from the repo and proved equal to the baseline (`scripts/db-rebuild.mjs --check`), seeded once per run with teachers A and B by `tests/db/seed.sql`; every scenario runs on its own copy. The repo's baseline already holds the file, so the script first takes its template back to before it with `student-note-newer-wins-undo.sql`. Never against `gradebook-prod`.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # ICU en-US; and one more in C
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 student_note_newer_wins.py
```

What it changes: adds `note_state` (when a student's note was last changed, kept when the note is empty) and `set_student_note(p_enrollment_id, p_body, p_idempotency_key, p_made_ms_ago)`. One call replaces every note row of the student, or clears it; an older change than what the student holds changes nothing and is no error. Colin's call, Dec 16: a note replaced by a newer one is gone; two devices' texts are not joined. `upsert_note` and `delete_note` stay for the released app. No existing row is rewritten.

What it checks: `rule`, `race`, `apply`, `undo`, `collations` (the module's docstring says each in full).

Result on 2026-12-16, PostgreSQL 17 (Postgres.app), templates rebuilt from this branch's baseline (`--check`: all match): 66 checks in ICU en-US with C beside it for `collations`; one failed only because the first template was made with a C collation, and the `collations` scenario passes (9 of 9) on a template made as en_US.UTF-8 with ICU en-US.

Not yet run on `gradebook-prod`: `student-note-newer-wins-live-fingerprints.sql` and `student-note-newer-wins-live-precheck.sql` (read-only, expected no rows) and `student-note-newer-wins-live-counts.sql` (read-only) go first, then the file on Colin's OK, then `student-note-newer-wins-live-postcheck.sql` (every row `ok`). Apply it before the app's change is released.
