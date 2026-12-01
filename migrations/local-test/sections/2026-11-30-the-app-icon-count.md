# The App Icon Count (2026113002, 2026-11-30, applied Dec 1)

One file, `../2026113002_app_icon_push.sql`, **applied Dec 1 2026** on Colin's OK as migration `app_icon_push`: the server for the number on a teacher's home-screen icon (`docs/plans/badge-push-plan.md`, PR 2). Push is for teachers only (Colin, Nov 30): nothing in it is the student page's. It adds `public.push_subscription` (one row a teacher's phone that asked; row security on, no policy, no grant), the teacher's `save_push_subscription` and `delete_push_subscription` (idempotent), the number (`public.fv_teacher_to_grade`, a port of `GraderWork.classWorkCounts(cid).tograde`, callable by no API role), the sender's `fv_private.badge_push_call` (pg_cron, every 2 minutes, through pg_net and two Vault secrets), `badge_push_due` and `badge_push_done` (for the badge-push edge function's own login, `fv_badge_push`), and `badge_push_check` (hourly: fails while a phone has waited more than 30 minutes). It changes nothing that exists. Undo: `app-icon-push-undo.sql`. Harness: `badge_push.py`, with `badge_push_counts.mjs`, which loads the app's own data layer, Draft and Returned and grader (shared/*.js) signed in, with a stand-in Supabase client whose rpc() runs each call in the test database as the teacher through psql, and asks `GraderWork.classWorkCounts` and `workCounts`.

```bash
$PSQL postgresql://postgres@127.0.0.1:54491/postgres -c "create database fv_badge template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'"
$PSQL postgresql://postgres@127.0.0.1:54491/postgres -c "create database fv_badge_c template template0 locale 'C'"
DATABASE_URL=postgresql://postgres@127.0.0.1:54491/fv_badge node scripts/db-rebuild.mjs --check     # and the same for fv_badge_c
export PGPORT=54491 PGHOST=127.0.0.1 PGUSER=postgres PG8000_PATH=<pg8000 folder>   # psql on PATH too (badge_push_counts.mjs)
PGDATABASE=fv_badge python3 badge_push.py fingerprints   # only after changing a function body: rewrites the final md5 list
PGDATABASE=fv_badge python3 badge_push.py                # every scenario; or name some: cases kinds access due apply
PGDATABASE=fv_badge_c python3 badge_push.py
DATABASE_URL=postgresql://postgres@127.0.0.1:54491/postgres FV_DB_TEST_APPLY=migrations/2026113002_app_icon_push.sql npm run test:db
```

Scenarios (the script's docstring says what each checks): `cases` and `kinds` are the parity suite; `access`, `due`, `apply`. `cases` runs every case of `tests/fixtures/grade-state-cases.json` in a class of its own with both students' work handed in, and after every step compares the class's To Grade from SQL with the app's (92 checks). `kinds` builds a class with every kind of work twice (When I Return Them and As Soon As I Save) and compares piece by piece, then the classes that count nothing, and `fv_teacher_to_grade` as their sum. Mutating the SQL (the Overall Comment, a ticked checkbox, a criterion's own line, a group counting once, a revision sent, a One per Group send) each fails it.

Result on 2026-11-30, PostgreSQL 17 (Postgres.app), on databases rebuilt with `--check` from `main` at `ae6d4a5b`: under ICU en-US **203 of 203**; under C **203 of 203**. `npm run test:db` passes with the file loaded (the new table seeded for both teachers, the two teacher functions run as A and changed nothing of B's) and without it. A teacher with 6 classes, 30 students and 60 pieces each, every piece handed in: `fv_teacher_to_grade` in 0.27 s.

What the parity does not cover: a revision handed in is written as `revision_finish` leaves it (the request's grade mark and returned date set directly), not through the student's revision routes; work a teacher's device has queued and not yet sent (the app counts its own outbox; the server cannot); a class the app has not loaded yet (the server counts every class not archived). Not verified here: pg_net and Vault on live, the edge function on Supabase's runtime (Deno), and real push services.
