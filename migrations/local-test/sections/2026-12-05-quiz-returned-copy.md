# A Student Sees the Quiz as Last Returned (2026120505, 2026-12-05)

`quiz_returned_copy.py` proves `../2026120505_quiz_returned_copy.sql` (G7c of the Quiz Answers Board build, `docs/plans/quiz-board-build-plan.md`; `docs/decisions/2026-12-05-quiz-returned-copy.md`) on a database rebuilt from the repo, which has G1, 2026120503 and 2026120504 as live will have them. A grade's copy (`_grade_copy`) gains `quiz`: the confirmed try, its marking and its For the Student notes. `_grade_copy_remap` keeps it; `confirm_quiz` and `note_quiz_answer` take the class's lock first and settle each student they change; `quiz_result` reads the quiz from the copy the student is given (the returned copy while a draft waits). Existing rows: every grade with a confirmed try gets the new working copy; a returned grade held for Return whose quiz is newer than what the student sees becomes a draft that keeps what they see. No column, table or grant changes. The database it is given is only a template: each scenario runs on its own copy.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database, ICU en-US
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db_c> node ../../scripts/db-rebuild.mjs --check   # and one in C
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 quiz_returned_copy.py
```

Scenarios: `before` (the two live bugs, without the file), `held`, `atonce`, `race` (two connections, each order: Return and a note, a review, a Confirm; a Confirm and a score; a score and a note), `backfill` (each live bug and each kind of row made before the file: every quiz_result the same after it, the rows that become to return), `apply`, `undo` (grade_return as it was before the file), `collations`.

Every quiz harness now starts from the template as live had it before its own file through one helper, `quiz_overrides.rewind`: each later file's undo, newest first (an undo changes nothing on a database without its file). `quiz_returned.py` is history: since 2026120501 its own scenarios stop at bad_quiz; it stays as the world the later harnesses build on.

Result on 2026-12-05, PostgreSQL 17 (Postgres.app), on databases rebuilt from this branch's baseline (`--check`: all match, ICU en-US and C): `quiz_returned_copy.py` 130 of 130, `quiz_overrides.py` 240 of 240, `quiz_notes_wait.py` 92 of 92, `quiz_own_total_copy.py` 105 of 105. The baseline printed from a database with the file applied (`scripts/db-baseline.sql`, `--import`; `checks.txt` kept) is in this pull request. Never run against `gradebook-prod`.
