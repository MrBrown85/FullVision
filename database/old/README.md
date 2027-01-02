# The Old Tables

The tables in `public` (with the schemas `student_submit` and `fv_private`) that FullVision ran on until December 29 2026. They are kept until after July 2027, are not locked, and are deleted only on Colin's word. No screen reads or saves a class there.

## What Still Runs on Them

- A copy of a teacher's account row, which Delete My Account and Restore Account change on both sides (`database/stays/`).
- The app icon count sent to a phone while FullVision is closed (`badge-push`).
- The jobs in `database/jobs.sql`: `fv-forget` deletes there what the live tables deleted for good, and `fv_photo_removal`, `fv_photo_lifecycle_daily`, `fv_retention_cleanup_daily` and `fv_idempotency_cleanup` clear what is past its days. `database/README.md`, "Beside today's database, and the move", says what closing them needs.

`docs/ARCHITECTURE.md`, "The database", has the rest.

## Their Change Files

The SQL run on them (`migrations/`, with its rehearsals in `local-test/`) left the tree on December 31 2026. Git has it all under the tag `before-lean`:

```bash
git show before-lean:migrations/<file>.sql     # one file
git checkout before-lean -- migrations         # the whole folder, to read
```

## Rebuilding Them

This folder and `docs/schema.generated.sql` make an empty copy, structure only, for the security rule tests (`npm run test:db`, CI's Database Rules job), the move's tests (`database/move/`) and the old app's saves (`e2e-saves/`). Never run any of it against `gradebook-prod`; `scripts/db-rebuild.mjs` refuses any host but this computer.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres npm run test:db
DATABASE_URL=<an empty database> node scripts/db-rebuild.mjs --check
```

`--check` proves the copy three ways against the snapshot, `function-md5.txt` and `60-grants.sql`. PostgreSQL 17 must be made with `-E UTF8`, or the function lengths differ.

`00-supabase-stubs.sql` is written by hand, and the new database's tests load it too. `login-grants.sql` is the two edge-function logins' rights on `student_submit`. The other files are printed from live by `scripts/db-baseline.sql`.

**If live's old tables change,** CI's snapshot check fails until `docs/schema.generated.sql` is updated. Then run the Database baseline workflow (`gh workflow run db-baseline.yml`), download its `db-baseline` artifact, and `node scripts/db-rebuild.mjs --import db-baseline.out`. Then put back `bootstrap_teacher`, `soft_delete_teacher` and `restore_teacher` as they were here (`30-functions.sql`, `function-md5.txt`): live's ask the new tables, which this copy doesn't have. They are left out of the snapshot for the same reason, and `database/shape.sql` compares them.

CI reads live as the read-only role `fv_schema_reader` (secret `FV_SCHEMA_READER_URL`), made by `before-lean:migrations/20261012_ci_schema_reader_role.sql`.

## The Local Copy

`npm run local-db -- build` (or `build 100`) fills a copy on this Mac with made-up classes, and `-- load` times it. `load-nightly.yml` does the same each night. It needs PostgreSQL 17's programs (Postgres.app, or `PG_BIN`).

## types/database.d.ts

The types of the old `public` functions, for the old data layer's type check. To remake it, rebuild a local copy and run Supabase's generator (`@supabase/postgres-meta` 0.100.0, installed outside the repo) on it for the schema `public`, dropping its `Constants` object.
