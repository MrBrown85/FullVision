# The nightly jobs run again (2026120107, 2026-12-01)

**Not applied.** `../2026120107_nightly_jobs_commit.sql` takes the `SET search_path` clause off `public.photo_lifecycle_nightly()` and `public.grade_return_repair_nightly()` (2026112701 added it). PostgreSQL refuses `COMMIT` in a routine with a `SET` clause, so on live both pg_cron jobs (`fv_photo_lifecycle_daily`, `fv_grade_return_repair_daily`) have failed every night since Nov 27 2026 at their first `COMMIT`. Their bodies are unchanged: every name in them is schema-qualified and every function they call pins its own path. Files: `nightly-jobs-live-fingerprints.sql` (no rows means ready), `nightly-jobs-live-preflight.sql` (read-only, one statement: what the first runs will delete or change), `nightly-jobs-live-postcheck.sql` (every row ok), `nightly-jobs-undo.sql`, harness `nightly_jobs.py`.

```bash
export PATH=<PostgreSQL 17 bin>:$PATH PGPORT=<a throwaway cluster> PGHOST=127.0.0.1 PGUSER=postgres PG8000_PATH=<pg8000 folder>
PGDATABASE=fv_nj python3 nightly_jobs.py        # on a database rebuilt with --check (ICU en-US); and fv_nj_c (C)
```

The `cron` scenario runs every `fv_*` job's exact command text, read from the migrations that schedule it, as pg_cron does (its own connection, autocommit, top-level, psql's simple protocol). It is what was missing: 2026112701 was rehearsed only on the catalog, and the lifecycle harnesses that called the procedure were older and ran it through their own test code. Without this file the scenario fails (the two `call` jobs stop at their first `COMMIT`); with it every job runs, twice. `hostile` runs both with a hostile `search_path` (look-alike tables and a lying `now()` ahead of `public`) and touches only the real tables. `apply` covers the guards, a second run, the postcheck, the pre-flight and the undo.

Result on 2026-12-01, PostgreSQL 17 (Postgres.app), databases rebuilt with `--check` from `main` at `d59e5f16`: ICU en-US **38 of 38**, C **38 of 38**; without the file, `cron` fails as live does.

`migrations/baseline/` is kept as live will be after this file (`30-functions.sql` without the two `SET` lines, `function-md5.txt` with the new md5s and lengths), proved by a rebuild with `--check`; `docs/schema.generated.sql` does not change (it does not print a routine's settings: a rebuild with the file applied gives the committed snapshot but for the seven constraints `docs/database-rebuild.md` already names). So after the apply, CI's `checks` needs only a re-run. The harness puts the clause back first (`nightly-jobs-undo.sql`) to start each scenario from live's state before the file.
