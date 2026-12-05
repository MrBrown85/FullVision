# A Student's Own Total in a Returned Grade's Copy (2026120504, 2026-12-05)

`quiz_own_total_copy.py` proves `../2026120504_quiz_own_total_copy.sql` (G7 of the Quiz Answers Board build, `docs/plans/quiz-board-build-plan.md`) on a database rebuilt from the repo, which has G1, G2 (`score.out_of`) and 2026120503 as live will have them. A grade's copy (`_grade_copy`, which `grade_return` keeps as the working, returned and previous copy and the student page reads through `_grade_copy_in_use`) gains `out_of` on points work with a score and a total; a change of the total alone now changes the copy, so it makes a draft on a returned grade. `_grade_copy_remap` keeps it and `get_withdrawn_student_records` sends each score's `out_of`. No column, table, row or grant changes. The database it is given is only a template: each scenario runs on its own copy.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database, ICU en-US
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db_c> node ../../scripts/db-rebuild.mjs --check   # and one in C
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 quiz_own_total_copy.py
```

Scenarios: `copy`, `returned` (the own total changed alone makes a draft; before the file it did not; returning sends 8 out of 9; the earlier copy is kept as previous; a first return carries it; in-use and remap), `withdrawn`, `apply` (fingerprints, pre-check counts 0 and 0, each guard stops, a score with a total and a grade_return row stops the file, only the four functions change, no row changes, a second run changes nothing, ASCII), `undo`, `collations` (ICU en-US and C give the same md5s and post-check rows).

Live read on 2026-12-05 (SELECT only): the four functions match `migrations/baseline/`; `score.out_of` exists; no score has an own total, so no copy changes.

Result on 2026-12-05, PostgreSQL 17 (Postgres.app), on databases rebuilt from this branch's baseline (`--check`: both match): 89 of 89 ok (ICU en-US and C in one run). The baseline printed from a database with the file applied (`scripts/db-baseline.sql`, `--import`; `checks.txt` kept) is in this pull request. Never run against `gradebook-prod`.

Since the repo's baseline (`migrations/baseline/`) now carries this file, a database rebuilt from it already has it. The harness then runs `quiz-own-total-copy-undo.sql` first (its `world` setup) to put the template back as live had it before the file, and checks that; no step by hand.
