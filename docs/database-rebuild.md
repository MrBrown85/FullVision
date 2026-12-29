# Rebuilding the old tables from the repo

**This page is about the old tables** (`public`, `student_submit` and `fv_private`),
which are kept until after July 2027. The live ones (`fv`) are made from the
files in `database/`: `npm run test:database` makes them, tests them and throws
them away (`database/README.md`), and `npm run test:saves:new` runs the app on
them (`e2e-saves/README.md`).

An empty PostgreSQL 17 on your own computer, loaded from files in this repo,
ends up with the same structure as the old part of `gradebook-prod`. Structure means schemas,
tables, columns, keys, indexes, triggers, row security policies, functions,
procedures and grants. No data.

This is the base for tests of the security rules (who can read which rows)
and for a rehearsed restore. Never run any of it against `gradebook-prod` or
any Supabase project. `scripts/db-rebuild.mjs` refuses any host but
`127.0.0.1`.

## Where the structure comes from

Two committed sources, both read from the live database's system catalogs,
never from a row of an app table. Both leave out the new database's functions in
`public` (the `new_database` list in `scripts/schema-snapshot.sql` and
`scripts/db-baseline.sql`):

- **`docs/schema.generated.sql`**, the snapshot CI keeps equal to live. It
  gives the tables: columns, defaults, constraints, indexes and triggers.
- **`migrations/baseline/`**, printed by `scripts/db-baseline.sql` and run by
  the Database baseline workflow (`.github/workflows/db-baseline.yml`) as the
  read-only `fv_schema_reader` role. It gives what the snapshot cannot:

| File                    | What it holds                                                                                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `00-supabase-stubs.sql` | Written by hand: the pieces Supabase gives every project that the app's SQL names (below). The only file not printed from live.                                                               |
| `05-schemas.sql`        | `student_submit` and `fv_private`.                                                                                                                                                            |
| `10-types.sql`          | Types (`public.score_result`), enums and domains.                                                                                                                                             |
| `20-sequences.sql`      | Sequences an identity column does not make for itself.                                                                                                                                        |
| `30-functions.sql`      | Every function and procedure in `public`, `student_submit` and `fv_private`, whole, as `pg_get_functiondef` prints it.                                                                        |
| `40-views.sql`          | Views, each after the views it reads.                                                                                                                                                         |
| `50-table-extras.sql`   | Policies (permissive or restrictive), identity columns, the realtime publication's table, the trigger on `auth.users`, the policies on `storage.objects`, and the event trigger `ensure_rls`. |
| `60-grants.sql`         | Grants to `anon`, `authenticated`, `service_role` and `public` on the app's schemas, tables, sequences, columns, routines and types.                                                          |
| `function-md5.txt`      | One line per function and procedure: its signature, the md5 of its definition, and the definition's length. For the proof.                                                                    |
| `checks.txt`            | Information only, not loaded: extensions, schemas, event triggers, default privileges, and anything the baseline does not rebuild.                                                            |

Left out on purpose: `fv_legacy` (old calculation code no role can reach)
and `fv_backup` (copies of rows).

The stubs give an empty PostgreSQL: the roles `anon`, `authenticated`,
`service_role` and `authenticator`; `auth.uid()`, `auth.jwt()`, `auth.role()`
and `auth.users`; `storage.buckets`, `storage.objects` and
`storage.foldername()`; `pgcrypto` and `uuid-ossp` in `extensions`; the
`supabase_realtime` publication; and empty stand-ins for pg_cron, pg_net and
Vault. They are written from what the app names, not copied from Supabase.

## The order a rebuild loads

`scripts/db-rebuild.mjs` loads each step in one transaction and stops at the
first error, printing the statement that failed:

1. the stubs, the schemas, the types and the sequences;
2. the tables from the snapshot, with bare columns;
3. the functions and procedures (`check_function_bodies` is off: a body is
   read when it runs, so the order needs nothing else first);
4. from the snapshot: defaults, constraints (foreign keys last), indexes,
   triggers, and row security on;
5. views, then `50-table-extras.sql`, then grants.

## The local copy

A bigger rebuild of the old tables that stays on this Mac, full of made-up classes, for load tests and for trying their
functions at size. No row comes from the live database, and it costs nothing.

```bash
npm run local-db -- build        # 1,000 teachers, 4,000 classes, 112,000 students; about 9 GB, replaces the last one
npm run local-db -- build 100    # a small one
npm run local-db -- load         # the load test, below
npm run local-db -- stop         # and start, and status
```

It lives in `~/FullVision-Database` and answers only on this computer, at
`postgresql://postgres@127.0.0.1:54417/fullvision`. `scripts/local-db.mjs` proves the structure with `--check`, makes
one teacher through the app's own write functions (`scripts/local-db/first-teacher.sql`), then copies that teacher with
new ids (`copy-teacher.sql`) and checks every link between rows. It needs PostgreSQL 17's programs, from Postgres.app or
the folder `PG_BIN` names. To act as a teacher, set `request.jwt.claims` and the role `authenticated`, as
`first-teacher.sql` does.

Every teacher has the same classes under other ids. There are no student pages, photos, quizzes or sign-in passwords.
Its speed is this Mac's, not Supabase's.

### The load test

`npm run local-db -- load` does two things.

1. **Calls every function the app may call, once,** as one teacher, and undoes it (`scripts/local-db/try-each.sql`). It
   names the ones that read other teachers' rows one by one: quick today, slower with each teacher who joins.
2. **Keeps 10, 40, then 100 teachers busy at once,** each going straight on to the next thing: one opening of a class to
   every 20 marks (`scripts/local-db/load/`).

Each night `.github/workflows/load-nightly.yml` runs it on a GitHub runner with 100 teachers, and fails if a middle time
is over its limit: about three times what that runner took on its first run (at 100 at once, 407 ms to open a class and
100 ms to save a mark). The runner has a few cores, so its times are many times the Mac's below.

Dec 22 2026, the old tables, 1,000 teachers and 7.9 million marks, on an M5 Pro Mac. Nothing failed.

| At once | Open a class: middle | Slowest 1 in 20 | Save a mark: middle | Slowest 1 in 20 | Marks a second |
| ------- | -------------------- | --------------- | ------------------- | --------------- | -------------- |
| 10      | 17 ms                | 31 ms           | 3 ms                | 7 ms            | 2,100          |
| 40      | 22 ms                | 43 ms           | 12 ms               | 17 ms           | 2,900          |
| 100     | 39 ms                | 63 ms           | 31 ms               | 46 ms           | 2,900          |

- **One everyday read went through every teacher's classes:** `list_teacher_courses`, asked each time FullVision opens.
  The index on `course.teacher_id` leaves out archived classes, so it could not be used. An index on the whole column,
  `course_teacher_all_idx`, was added to live on Dec 22 2026 (`migrations/2026122201_course_teacher_all_idx.sql`): ten
  times faster at 4,000 classes. `clear_data` and `import_json_restore` asked the same way, and are rare.
- **Deleting has the same gap in a few small tables:** no index leads from an assessment to its bulletins, a student to
  their reminders, or an observation to its follow-ups.
- **Room:** about 9 MB a teacher, with four classes of 28 and 30 assessments each. Around 70% is the history of marks
  and returns, not the marks.
- **82 functions refused the example values,** most because the made-up classes have no quizzes, bulletins, photos or
  student pages. Those are not covered.
- These are the database's own times, on this Mac. The network, sign-in and Supabase's server are not in them, so they
  show which queries are slow, not how many teachers the live one can hold.

## Rebuild on this Mac

The way without Postgres.app. A local PostgreSQL 17 runs from
an npm package, in a folder outside the repo. Nothing is added to
`package.json`.

```bash
mkdir -p ~/align-db-scratch && cd ~/align-db-scratch
npm init -y && npm install embedded-postgres@17.11.0-beta.19   # newest 17.x; the untagged latest is 18
B=$PWD/node_modules/@embedded-postgres/darwin-arm64/native/bin
$B/initdb -D $PWD/data -U postgres -A trust -E UTF8
$B/pg_ctl -D $PWD/data -o "-p 54417 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" -l $PWD/pg.log start
```

The package has no `psql`. `db-rebuild.mjs` runs whatever `PSQL` names, so on
this Mac point it at a small stand-in that talks to Postgres through the
`pg8000` Python package (`python3 -m pip install --target <dir> pg8000`). It
needs to handle only `-f`, `-c`, `-1`, `-A`, `-t` and `-q`, in the order
given, and to report an error as `psql:<file>:<line>: ERROR: ...`. On a
computer with `psql`, leave `PSQL` unset.

Then, from the repo:

```bash
$PSQL postgresql://postgres@127.0.0.1:54417/postgres -c "create database fv_rebuild"
DATABASE_URL=postgresql://postgres@127.0.0.1:54417/fv_rebuild node scripts/db-rebuild.mjs --check
```

Stop the server when you finish: `$B/pg_ctl -D $PWD/data stop`. Roles belong
to the whole server, so a second database on it reuses them. The stubs make
a role only when it is missing.

## What the proof compares

`--check` proves the rebuild three ways.

1. **The snapshot.** It runs `scripts/schema-snapshot.sql`, the query CI
   runs against live, on the rebuilt database, and compares the answer with
   `docs/schema.generated.sql`. The policies in that answer come from
   `50-table-extras.sql`, not from the snapshot, so they are checked against
   a second source. The query runs with a search path of `pg_catalog` alone,
   which prints every name with its schema, as the live answer does.
2. **The functions.** It runs `scripts/db-baseline.sql` on the rebuilt
   database and compares its `function-md5.txt` with the committed one.
3. **The grants.** The same run's `60-grants.sql` against the committed one.
   The other printed parts are compared too.

One difference is accepted, by name: a few check constraints that live stores with a nested `AND` or `OR` (written with `between` or `in`), which PostgreSQL flattens when printed and loaded again. The check accepts a difference only on those constraints, and only when the lines are equal once every bracket is taken out (`scripts/db-rebuild.mjs` lists them).

## The security rule tests

`npm run test:db` (`tests/db/run.mjs`) rebuilds the structure into a fresh database with `--check`, then tests who can see what. Point `DATABASE_URL` at any database on a local PostgreSQL 17 server; the run makes its own database beside it and drops it (`KEEP_DB=1` keeps it). CI runs it on every pull request in the Database Rules job. It seeds two teachers, A and B (`tests/db/seed.sql`), and checks:

- **Tables.** Each table has an owner in `tests/db/table-owners.mjs` (a new table fails until someone decides). As A, no read returns B's rows, no write reaches them; a visitor reads and writes nothing.
- **Functions.** A visitor may run none. Each function A may run is called with B's ids and with A's own (`tests/db/function-args.mjs`); B's rows must not change or come back.
- **Every save function checks ownership** (`tests/db/definer-owners.mjs`). Each `SECURITY DEFINER` function a teacher may run must, in its own text, call an ownership helper (`fv_owns_course`, `fv_owns_enrollment`, `fv_owns_assessment`, `fv_owns_term_rating` or a cell helper), compare `teacher_id` with `auth.uid()`, or be on that file's allow-list with its reason.
- **Owner only** (`tests/db/owner-only.mjs`). A function with no fixed `search_path` is listed there with its reason, and no role but its owner may run it (`docs/decisions/2026-12-10-security-advisor-accepted.md`).
- **The student page.** Only `service_role` may run anything in `student_submit`.
- **The student routes**, below.

Not covered: Storage files, Supabase's settings, and any change to `gradebook-prod` since the baseline was refreshed.

### The student routes

The edge functions reach the database as their own logins, `fv_student_submit` and `fv_teacher_cards` (`migrations/2026112402_edge_function_logins.sql`). On Dec 10 2026 students could not hand in revisions because `fv_student_submit` lacked EXECUTE on four functions. So `tests/db/student-routes.mjs`, on the same database:

1. **The logins.** `tests/db/login-grants.mjs` makes both logins and replays every grant, revoke and drop the migrations make for them, in order. A migration that adds a function for an edge function must grant it to that login itself.
2. **Least privilege.** Each login uses only `student_submit`, touches no table, view or sequence, and runs exactly the `student_submit` functions its edge function's code names.
3. **Journeys.** `tests/db/student-routes.sql` makes a class; the teacher-cards handler issues two cards; the student-submit handler (run under Node) takes every student route as a phone sends it, each statement as `fv_student_submit`. Each route must answer `ok`, and the teacher's functions must read back what the student did.
4. **Coverage.** Every `student_submit.<fn>(` in `supabase/functions/student-submit/*.ts` runs in a journey, or is in `NOT_COVERED` with the reason.

A failure names the route, its answer and the database's error. To run only this part against a kept database: `DATABASE_URL=<that database> node tests/db/student-routes.mjs`.

## What is not covered

- **Data.** No rows, ever. No student data leaves `gradebook-prod`.
- **Storage files** and the `student-photos` bucket's row in
  `storage.buckets`. They are data, held by Supabase's Storage service.
- **Sign-in accounts** (`auth.users` rows) and the rest of Supabase's own
  `auth` schema.
- **Secrets**: Vault entries, API keys, the edge functions' environment.
- **Edge functions** (`supabase/functions/`). They deploy separately. The
  student routes test runs their handlers' database calls, not the deployed
  functions, their secrets or Storage.
- **Scheduled jobs.** pg_cron's jobs are rows in `cron.job`. The functions
  they call are in the baseline.
- **Default privileges** (what a new object gets). `checks.txt` lists them.
  Every object that exists has its grants in `60-grants.sql`.
- **Comments** on tables and functions.
- **Supabase's own pieces** beyond the stubs: the real `auth`, `storage` and
  `realtime` schemas, its event triggers and its extensions.

## Refreshing the baseline when a migration lands

When a migration is applied to `gradebook-prod`, CI's snapshot check makes
the same PR update `docs/schema.generated.sql`. Then refresh the baseline:

1. Run the workflow: Actions, Database baseline, Run workflow (or
   `gh workflow run db-baseline.yml --ref <branch>`).
2. Download its output:
   `gh run download <run id> -n db-baseline -D /tmp/fv-baseline`.
3. Write it into `migrations/baseline/`:
   `node scripts/db-rebuild.mjs --import /tmp/fv-baseline/db-baseline.out`.
4. Rebuild a fresh local database with `--check`. All three must match.
5. Refresh `types/database.d.ts` (below).
6. Commit the changed files.

A baseline left stale shows itself: `--check` fails on the snapshot or on the
functions as soon as `docs/schema.generated.sql` moves on.

## Refreshing types/database.d.ts

`types/database.d.ts` holds TypeScript types for the tables and functions in
`public`. The type check (`npm run typecheck`) uses it to check each server
call in `shared/data-rpc-wrappers.ts` against the real function. It is
generated from a local rebuild, never from `gradebook-prod`, and never edited
by hand. Refresh it after the baseline is refreshed (step 5 above).

Supabase's generator, `@supabase/postgres-meta`, reads the local database
and needs no Docker. Install it outside the repo:

```bash
mkdir -p ~/align-types-scratch && cd ~/align-types-scratch
npm init -y && npm install @supabase/postgres-meta@0.100.0
```

Rebuild a fresh local database with `--check` (above), then, from the repo,
with the database's address in `DB`:

```bash
DB=postgresql://postgres@127.0.0.1:54417/fv_rebuild
GEN=~/align-types-scratch/node_modules/@supabase/postgres-meta/dist/server/server.js
{
  printf '%s\n' '// Generated by @supabase/postgres-meta 0.100.0 from a local rebuild of gradebook-prod (scripts/db-rebuild.mjs), schema public only. Do not edit.' \
    '// To refresh: docs/database-rebuild.md, "Refreshing types/database.d.ts".'
  PG_META_DB_URL=$DB PG_META_GENERATE_TYPES=typescript PG_META_GENERATE_TYPES_INCLUDED_SCHEMAS=public node $GEN 2>/dev/null |
    perl -0pe 's/\nexport const Constants = \{.*?\} as const\n?/\n/s'
} > types/database.d.ts
npm run typecheck
```

The `perl` line drops the generator's `Constants` object: a value can't sit in a
`.d.ts` file, nothing reads it, and the type check reads every `.d.ts` in `types/`.

The generator prints warnings about Sentry and Node versions on stderr; they
are harmless. Prettier skips the file (`.prettierignore`). If the type check
then fails, a wrapper no longer matches its server function: read the error
before changing anything.
