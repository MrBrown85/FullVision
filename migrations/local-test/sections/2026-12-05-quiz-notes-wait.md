# Quiz Notes Wait for Return (2026120503, 2026-12-05)

`quiz_notes_wait.py` proves `../2026120503_quiz_notes_wait.sql` (G7 of the Quiz Answers Board build, `docs/plans/quiz-board-build-plan.md`) on a database rebuilt from the repo, which already has G1 (2026120501, applied). In a class that holds grades until Return, `student_submit.quiz_result` sends a For the Student note only if it was last written at or before the student's last return; elsewhere it sends it once the quiz is returned, as G1 did. No column or table is added: `quiz_review.updated_at` is the note's age. The database it is given is only a template: each scenario runs on its own copy, made and dropped there.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database, ICU en-US
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db_c> node ../../scripts/db-rebuild.mjs --check   # and one in C
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 quiz_notes_wait.py
FV_NONSUPER=<role> ... python3 quiz_notes_wait.py                                                      # as a role that is not a superuser
```

What it checks, in six scenarios (the module's docstring says each in full): `held` (a note written before the return reaches the student at the return; one written, changed or switched after it waits, and the earlier version is not sent in its place; the next return sends the notes as they are; an Only Me note never; a note on a blank answer; with the answers too); `atonce` (a class that returns every save: a later note shows at once); `same` (the view is exactly G1's; Grade Only sends no question; a quiz not returned sends nothing; stable); `apply` (the fingerprint check returns no rows, the pre-check only count rows and counts the notes that would wait, each guard stops with the catalog unchanged, only `quiz_result` changes, no row changes, a second run changes nothing, the post-check, plain ASCII); `undo` (puts `quiz_result` back at G1's md5 with no row touched; a second run, and a database without the file, change nothing; a changed function stops it); `collations` (ICU en-US and C give the same md5 and post-check rows and the same held view).

Result on 2026-12-05, PostgreSQL 17.12 (Postgres.app), on databases rebuilt from `main`'s baseline at `e2da78299` (`--check`: all three match): 78 of 78 ok (ICU `en-US` and C in one run), and 85 of 85 as a role that is not a superuser (`FV_NONSUPER`). The whole file run with `psql -v ON_ERROR_STOP=1` twice: ok, and the post-check's 5 rows all ok. The baseline printed from that database (`scripts/db-baseline.sql`, `--import`; `checks.txt` kept) rebuilds and passes `--check`. Never run against `gradebook-prod`.

Since the repo's baseline (`migrations/baseline/`) now carries this file, a database rebuilt from it already has it. The harness then runs `quiz-notes-wait-undo.sql` first (its `world` setup) to put the template back as live had it before the file, and checks that; no step by hand. Re-run by the reviewer after main and G2 (2026120502): 78 of 78 ok, ICU en-US and C.
