# Rebuilding the database from the repo

An empty PostgreSQL 17 on your own computer, loaded from files in this repo,
ends up with the same structure as `gradebook-prod`. Structure means schemas,
tables, columns, keys, indexes, triggers, row security policies, functions,
procedures and grants. No data.

This is the base for tests of the security rules (who can read which rows)
and for a rehearsed restore. Never run any of it against `gradebook-prod` or
any Supabase project. `scripts/db-rebuild.mjs` refuses any host but
`127.0.0.1`.

## Where the structure comes from

Two committed sources, both read from the live database's system catalogs,
never from a row of an app table:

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

## Rebuild on this Mac

This Mac has no Postgres, `psql` or Docker. A local PostgreSQL 17 runs from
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

**Result (2026-11-13, PostgreSQL 17.11):** all three match. The one
difference the check accepts, by name: `rubric_score_modifier_check`,
`tag_score_modifier_check`, (since 2026111801, Nov 18)
`bulletin_file_page_count_check` and (since 2026120101, Dec 1)
`recording_part_name_check`, `recording_part_speakers` and
`submission_link_url_check`, and (since 2026120106) `submission_original_path_shape`.
Live stores them with a nested `AND` (they were written with `between`), or
a nested `OR` for the last (written with `in`), and printed and loaded again PostgreSQL
flattens it. The two allow the same rows. The check accepts a difference only
on those constraints, and only when the lines are equal once every bracket is
taken out.

## The security rule tests

`npm run test:db` (`tests/db/run.mjs`) rebuilds the structure into a fresh
database, with `--check`, and then tests who can see what on it. Point
`DATABASE_URL` at any database on a local PostgreSQL 17 server; the run
makes its own database beside it and drops it at the end (`KEEP_DB=1` keeps
it). CI runs it on every pull request, in the Database Rules job, against a
`postgres:17` container. No secrets, no data.

It seeds two teachers, A and B, through the app's own write functions where
it can (`tests/db/seed.sql`). Then, with every table and function read from
the catalogs at that moment:

- **Tables.** Each table must have an owner in `tests/db/table-owners.mjs`,
  so a new table fails the run until someone decides whose rows it holds.
  Acting as A, no read returns a row of B's, no update or delete reaches
  one, and a copy of B's row is refused. A visitor who is not signed in
  reads and writes nothing.
- **Functions.** A visitor may run none. Each function A may run is called
  with B's ids and again with A's own (`tests/db/function-args.mjs` builds
  the arguments). B's rows must not change, A's rows must not take in B's
  words, and nothing of B's may come back. The run prints how each call was
  refused, and lists the few it could not prove.
- **Every save function checks ownership** (`tests/db/definer-owners.mjs`).
  A `SECURITY DEFINER` function runs as its owner, so row security does not
  stop it; Supabase's advisor lists each one a teacher may run (lint 0029),
  by design, since every write goes through one. Each must, in its own text,
  call an ownership helper (`fv_owns_course`, `fv_owns_enrollment`,
  `fv_owns_assessment`, `fv_owns_term_rating` or a cell helper), compare a
  `teacher_id` with `auth.uid()`, or be on that file's short allow-list with
  its reason. A comment or a message naming a helper does not count. A new
  function fails the run until it does one of these. Then a sample of saves
  and reads across scores, comments, classes, students, bulletins and
  quizzes is called with B's ids, and with A's own class and one of B's ids:
  each must be refused (or, for the mixed calls, leave B's rows alone),
  while the same call with A's own ids runs and acts.
- **Owner only** (`tests/db/owner-only.mjs`). Every function with no fixed
  `search_path` (the advisor's lint 0011) is listed there with its reason,
  and no role but its owner may run one: not PUBLIC, a visitor, a teacher,
  `service_role` or either edge-function login. It runs after the student
  routes, so the logins hold the grants the migrations give them
  (`docs/decisions/2026-12-10-security-advisor-accepted.md`).
- **The student page.** Only `service_role`, the edge functions' key, may
  run anything in `student_submit`. A teacher and a visitor are refused.

- **The student routes** (`tests/db/student-routes.mjs`), below.

What this proves: the row security policies, grants and functions, as last
refreshed into `migrations/baseline/`, keep the two teachers apart. What it
does not cover: the files in Storage, Supabase's settings (sign-in, the API
server, keys), or any change made to `gradebook-prod` since the baseline was
refreshed. On this Mac, run it with the `PSQL` stand-in above, or Postgres.app's
own `psql`.

### The student routes

The edge functions reach the database as their own logins, `fv_student_submit`
and `fv_teacher_cards` (`migrations/2026112402_edge_function_logins.sql`), not
as a role the baseline knows. On Dec 10 2026 students could not hand in
revisions or typed work because `fv_student_submit` lacked EXECUTE on four
functions, and nothing in CI could see it. So, after the rule tests, on the
same database:

1. **The logins.** `tests/db/login-grants.mjs` makes both logins as
   2026112402 makes them and replays, in the order they were applied, every
   grant, revoke and drop the migrations make for them. 2026112402's loop
   grants by name, so it is replayed against the functions that existed when
   it ran (a later function of the same name got nothing from it on live, and
   gets nothing here). A migration that adds a function for an edge function
   must grant it to that login in the migration itself.
2. **Least privilege.** Each login uses only the schema `student_submit`,
   reads and writes no table, view or sequence, runs no function in `public`
   or `fv_private`, and runs exactly the `student_submit` functions its edge
   function's code names: one it cannot run fails the run, and so does one
   it can run but never calls.
3. **Journeys.** `tests/db/student-routes.sql` makes a class of teacher A's
   through the app's own functions. The teacher-cards handler issues two
   students their cards as `fv_teacher_cards`, and the student-submit
   handler (`supabase/functions/student-submit/handler.ts`, run under Node)
   takes the student routes as a phone sends them: sign in, the page, Send
   Work, Unsend, Replace, a revision, Write Your Work and its Word file, a
   .doc handed in as it is, feedback, a reflection and a reply, a quiz with
   its picture, result and fix, a questionnaire, bulletins, handouts, a
   group, recordings and a link, a take saved as it is recorded, and the
   teacher's Word file and Sweep. Every statement the handler makes runs as
   `fv_student_submit` (`SET ROLE`), as written, with the session token
   hashed and the address keyed as the function makes them. Storage is a
   stand-in in memory that writes each object's row in `storage.objects`.
   Each route must answer `ok`, and the teacher's own functions must read
   back what the student did.
4. **Coverage.** Every `student_submit.<fn>(` in
   `supabase/functions/student-submit/*.ts` must run in a journey, or be
   named in `NOT_COVERED` in `student-routes.mjs` with the reason.

A failure names the route, what it answered, and the database's own error,
for example `Send My Revision: started (route revise-start) answered 500 ...;
the database said: student_submit.revision_start: permission denied for
function revision_start`. To run only this part against a database the rule
tests kept (`KEEP_DB=1`):
`DATABASE_URL=<that database> node tests/db/student-routes.mjs`. It adds
about 3 seconds to the run.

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
call in `shared/data-rpc-wrappers.js` against the real function. It is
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
  PG_META_DB_URL=$DB PG_META_GENERATE_TYPES=typescript PG_META_GENERATE_TYPES_INCLUDED_SCHEMAS=public node $GEN 2>/dev/null
} > types/database.d.ts
npm run typecheck
```

The generator prints warnings about Sentry and Node versions on stderr; they
are harmless. Prettier skips the file (`.prettierignore`). If the type check
then fails, a wrapper no longer matches its server function: read the error
before changing anything.
