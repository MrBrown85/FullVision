# Idempotency Keys Kept 30 Days (2026121502, 2026-12-15)

`idempotency_keys_keep_30_days.py` proves `../2026121502_idempotency_keys_keep_30_days.sql`, migration M1b of `docs/plans/device-only-to-server-plan.md` (slice 2, "Idempotency keys"), from the independent review of M1. Its template is a database rebuilt from the repo and proved equal to the baseline (`scripts/db-rebuild.mjs --check`). The rebuilt database has pg_cron's tables as stand-ins and no job in them, so each copy is given the job as live has it: section 3 of `20260423_write_path_idempotency.sql`, run as written, with the owner and active columns live's `cron.job` has. Teachers A and B are seeded by `tests/db/seed.sql`, because a key needs a teacher.

```bash
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> python3 idempotency_keys_keep_30_days.py
```

What it changes: the command of the pg_cron job `fv_idempotency_cleanup`, from deleting keys older than 24 hours to deleting keys older than 30 days, through `cron.schedule` with the job's own name (the same job id, schedule and owner). No table, function or grant changes.

What it checks, in five scenarios (the module's docstring says each in full): `cleanup` (the job's command run as pg_cron runs it: before the file a 25-hour key goes; after it, keys of 25 hours, 29 days and 29 days 23 hours stay and keys of 30 days 1 hour and 31 days go, for both teachers, and no other row; the command is the one the migrations schedule last; a keyed call finds a 29-day key's answer); `apply` (the fingerprint check returns no rows and the pre-check one `size` row whose numbers match the table; the guard stops with the job and catalog unchanged on no job, two jobs of the name, another command, another schedule, another owner, and pg_cron missing, and the pre-check names each; only the job's command changes; no app table's row changes; a second run; the post-check's five rows ok; plain ASCII, no backslash); `undo` (no change without the file; after it, the 24-hour command back on the same job, and the next run removes a 25-hour key; a second run; the file applies again); `stubshape` (the same with `cron.job` as the stand-in has it, without the owner and active columns); `both` (M1 and this file apply in either order).

A deliberate break was tried once to see the checks bite: with the file's command set to 7 days, the file's own last check stopped it and 11 checks failed.

Result on 2026-12-15, PostgreSQL 17.12 (Postgres.app), on a database rebuilt from main's baseline at `20711a3dc`: 54 of 54 ok. The whole file run with `psql -v ON_ERROR_STOP=1` twice on a copy with live's job: ok, and the post-check's five rows ok. `nightly_jobs.py cron` (which runs every job's command as the migrations schedule it last) passes with this file: 20 of 20. Never run against `gradebook-prod`.

Not yet run on `gradebook-prod`: `idempotency-keys-keep-30-days-live-fingerprints.sql` (read-only, expected no rows) and `idempotency-keys-keep-30-days-live-precheck.sql` (read-only, expected one `size` row and no `problem` row) go first, then the file on Colin's OK, then `idempotency-keys-keep-30-days-live-postcheck.sql`. The pre-check's `size` row says how big `fv_idempotency` will grow: rows of the last day × 30, and bytes in proportion.
