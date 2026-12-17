# Grade Individually Kept on a Rubric's Criteria (2026120207, 2026-12-02)

`rubric_grade_individually.py` proves `../2026120207_rubric_grade_individually.sql` (G6 of group work graded two ways, `docs/plans/graded-for-plan.md` (removed; in git history), `docs/status/graded-for-g6.md` (removed; in git history)) on a database rebuilt from the repo. The database it is given is only a template: each scenario runs on its own copy, made and dropped there. `fingerprints` writes the md5 lists the migration, the undo and the three read-only files carry.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> python3 rubric_grade_individually.py
```

What it checks, in four scenarios:

- `upsert`: a rubric save as the app in teachers' browsers sends it (no `grade_individually` key, named arguments, and eight and nine positional ones) keeps what is stored; true and false set it; null keeps it; a new criterion with no key is false; anything else is refused with 22023 and nothing saved; the comment bank and every other criterion field save as before; the idempotency key replays; the class's sync cursor moves; another teacher's rubric is refused.
- `readers`: `get_class_bundle` carries `grade_individually` on each criterion and nothing else new; `duplicate_course` copies it; `import_json_restore` reads it (missing or not a boolean is false, a restore over the same ids too); the student page carries no such key and its definition is unchanged; `get_assessment_detail` (the class's teacher only) shows it.
- `apply`: each guard stops with the catalog unchanged; only what the header names changes; no row changes and every criterion reads false; the md5s; a second run changes nothing; the fingerprints, pre-check and post-check files; a save in flight is waited for, or the file stops on the lock timeout with nothing applied; plain ASCII, no backslash.
- `undo`: PART 0 puts the four functions back at live's md5s and keeps the column and its values (a save then ignores the key); PART 1 alone stops until PART 0 has run; the full removal refuses while a criterion is ticked, then leaves the catalog and every row as before; a second run; the file applied again after it.

Result on 2026-12-02, PostgreSQL 17.12 (Postgres.app), on databases rebuilt from `main`'s baseline (`--check`: all three match): 91 of 91 ok in ICU `en-US`, and 91 of 91 in C. The whole file run with `psql -v ON_ERROR_STOP=1` twice: ok, and the post-check's 17 rows all ok. The baseline then printed from that database (`scripts/db-baseline.sql`, `--import`; `checks.txt` kept) rebuilds and passes `--check` in ICU and in C, and the security rule tests on it (`npm run test:db`) pass. Never run against `gradebook-prod`.
