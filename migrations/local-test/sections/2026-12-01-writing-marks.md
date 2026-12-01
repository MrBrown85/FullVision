# Writing marks (2026120105, 2026-12-01)

One file, `../2026120105_writing_marks.sql`, **applied** to `gradebook-prod` on Dec 1 2026 at 12:56 UTC as migration `writing_marks` (sha256 `57fd9318…`; the text sent checked against the file; post-check every row ok). A run of a student's writing may carry a highlight (`h`: `y`, `g`, `b` or `p`), `sup: true` or `sub: true` (never both). It patches one function, `public._writing_runs(jsonb)`, behind its live md5 (`04fc22dfbf4abd15a9cd0fb4d0ff2d2d`, read on live Dec 1 2026, with `_writing_plain` at `a3879b9da077187277c9b3a882f6ebab`), to `d624a01f71eac86a4f4fe867306864ba`. Nothing else changes: the plain text, the tables' checks, grants and every row stay as they are (live had 0 drafts and 0 sent writings on Dec 1). Plan: `docs/plans/audio-submissions-plan.md`, W1. Files: `writing-marks-live-fingerprints.sql` (no rows means ready), `-live-postcheck.sql` (every row ok), `-undo.sql` (refuses while any writing holds a mark; then puts the function back byte for byte), harness `writing_marks.py`, which checks every case of `tests/fixtures/writing-rule.json`, the old ones and the new `marks` section, against the database.

```bash
$PSQL postgresql://postgres@127.0.0.1:5543/postgres -c "create database fv_marks template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'"
$PSQL postgresql://postgres@127.0.0.1:5543/postgres -c "create database fv_marks_c template template0 locale_provider libc locale 'C'"
DATABASE_URL=postgresql://postgres@127.0.0.1:5543/fv_marks node scripts/db-rebuild.mjs --check     # and the same for fv_marks_c
export PGPORT=5543 PGHOST=127.0.0.1 PGUSER=postgres PG8000_PATH=<pg8000 folder>
PGDATABASE=fv_marks python3 writing_marks.py        # every scenario; or name some: rule rows apply undo
PGDATABASE=fv_marks_c python3 writing_marks.py
DATABASE_URL=postgresql://postgres@127.0.0.1:5543/postgres FV_DB_TEST_APPLY=migrations/2026120105_writing_marks.sql npm run test:db
```

Result on 2026-12-01, PostgreSQL 17.12 (Postgres.app), on databases rebuilt with `--check` from the branch: under ICU en-US **91 of 91**; under C **91 of 91**. `npm run test:db` with the file: every security rule test passed. Not verified here: the edge function against the live project (deploy `student-submit` after the file; `writing-routes.ts` applies the same rule first).

What you accept by applying this: a student's writing may hold the four highlight colours, superscript and subscript. Nothing changes for anyone until `student-submit` is deployed and the app turns `writingMarks` on.
