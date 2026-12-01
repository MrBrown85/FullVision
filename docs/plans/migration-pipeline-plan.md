# Lighter migrations: rehearsal in CI, review scaled to risk (2026-12-01)

**Status.** A plan. Nothing is built. Colin asked for it on Dec 1 ("Yes, write the plan") after migration `2026120201_until_not_before_due.sql` took hours for three small triggers. Slices M1 to M4 change only docs, CI and scripts: no SQL is applied, no grade changes, nothing a teacher sees. The two decisions at the end are Colin's and nothing waits on them.

**What it is for.** Every migration now gets the full process in `docs/migrations.md`, whatever its risk. Most of the time goes on work a machine could do: running the rehearsal by hand on the Mac, under two collations, and rebuilding the baseline and `docs/schema.generated.sql` as live will be after the apply. Best practice for a small team with one live database is to test every migration automatically against a copy built like production, on every pull request, and to scale human review to risk (Fowler, "Evolutionary Database Design"; Humble and Forsgren, _Accelerate_; Nygard and Kleppmann on expand and contract). FullVision already has the hard parts: the repo rebuilds an empty PostgreSQL 17 to equal live (`scripts/db-rebuild.mjs --check`), CI catches drift (`checks`, the schema snapshot), and the `db-rules` job already rebuilds in a throwaway `postgres:17` service and runs `npm run test:db`. This plan finishes the job.

**What stays exactly as it is.** Colin sees the SQL and says yes before anything is applied (CLAUDE.md rule 1). A migration is applied only through Supabase's own tools, signed in as Colin; no database password is ever stored at GitHub or anywhere else (DECISIONS, Nov 17 2026). One migration pull request at a time ("More than one pull request", `docs/testing.md`). Guards first, one transaction, safe to run twice, plain ASCII. Rule 2 still applies to anything that changes a grade or deletes data.

## Two tiers

Every new migration says its tier on its first line after the title: `-- Tier: additive` or `-- Tier: full`.

**Additive.** It meets all of these:

- It adds and does not patch: new functions, triggers, tables, columns with a constant default, indexes, grants. No `create or replace` of a function that already exists on live, no `drop`, no `alter` of an existing column's type or rule.
- It changes at most 100 existing rows, and its header gives the count read from live with the query that read it.
- It refuses nothing the app already sends (item 9 of `docs/migrations.md`).
- A new trigger that writes a second table also gets a race scenario in its rehearsal. That is the one place an additive change can add a lock to an existing write.

An additive migration needs: a guard on its own names (absent, or exactly this file's), its rehearsal passing in CI (M2), an undo, a postcheck, and Colin's yes to the SQL. It does **not** need a live fingerprint file (it patches nothing), a separate precheck file (the counts are in the header), or a hand-run rehearsal on the Mac.

**Full.** Everything else: anything that patches a function already on live, changes more than 100 rows, deletes, or tightens a rule. It keeps every item in `docs/migrations.md` as today, with the rehearsal also running in CI.

`2026120201_until_not_before_due.sql` would have been additive: three new triggers and their functions, one row changed, and a race scenario because one trigger writes `quiz`.

## Slices

**M1. The tiers in `docs/migrations.md`.** A new section, "Two tiers", with the lists above. The existing "Ready to apply means" becomes the full tier's list, with a line at the top of each item saying whether the additive tier needs it. `tests/docs-sync.test.js` holds the section's name. Docs only.

**M2. The rehearsal runs in CI.** The `db-rules` job (`.github/workflows/ci.yml`) gains one step after `npm run test:db`:

1. List the migration files this pull request adds (`git diff --name-only --diff-filter=A origin/main... -- 'migrations/2*.sql'`). None: the step ends.
2. For each, read its rehearsal script from the header line `-- Rehearsal: migrations/local-test/<name>.py` (M3 makes the line required).
3. Make two template databases from the repo (`db-rebuild.mjs --check`): ICU `en-US`, as live, and `C`. Run the script against each (`PGDATABASE=<template> python3 <script>`). The scripts already take the template, copy it per scenario, and print `N passed, M failed`; any failure fails the step.
4. `FV_DB_TEST_APPLY` already applies the new files before the security tests, so `test:db` covers them unchanged.

The rehearsal database must grant what Supabase's default privileges grant: on Dec 1 a revoke list that left out `service_role` passed every local test and failed only the live postcheck (fixed by `2026120202`). M2 adds those default privileges to the stand-in roles (`migrations/baseline/00-supabase-stubs.sql`), so a new function that forgets `service_role` fails in CI.

It needs `pg8000` (`pip install pg8000==1.31.6`) and nothing else: no secret, no network beyond the package. `postgres:17` builds ICU databases. The job keeps its 15-minute limit; today's rehearsal takes under two minutes for both collations. The job stays inside the required `test-and-format` check, so a failing rehearsal blocks the merge.

**M3. Headers that machines read.** `tests/migration-headers.test.js` checks every migration added after this slice (by date in its name) for: a `-- Tier:` line, a `-- Rehearsal:` line naming a file that exists, `-- Undo:` and `-- After:` lines naming files that exist, plain ASCII with no backslash-u, and `begin;` … `commit;`. For an additive file it also checks there is no `create or replace function` of a name already in `migrations/baseline/function-md5.txt`, and no `drop`. That makes "additive" something CI proves, not something the writer claims.

**M4. The baseline and snapshot "as after", by one command.** `scripts/db-after.mjs <migration.sql>` does what was done by hand on Dec 1: rebuild an empty database from the repo, apply the file, print `scripts/db-baseline.sql` and `scripts/schema-snapshot.sql` from it, and write `migrations/baseline/` (keeping `checks.txt`, which only live can print) and `docs/schema.generated.sql`. It prints the snapshot with the same `search_path` as CI's read-only role, so trigger lines say `public._fn()` as live's do; on Dec 1 the local print left the prefix off and three lines had to be fixed by hand. It ends by running `db-rebuild.mjs --check` on a fresh database from what it wrote. A migration pull request then carries the after-state in one step, and one re-run of `checks` after the apply turns it green, as `docs/testing.md` asks.

Order: M1 and M3 can go together or in either order. M2 after M3 (it reads the header lines). M4 is independent. Each is its own pull request. None needs the database lane.

## What this does not change, and two decisions for Colin

- **Applying stays by hand, signed in as Colin.** Some teams apply migrations from the pipeline on merge. That needs either a database credential at GitHub, which the privacy decision rules out, or Supabase Branching (below).
- **Decision 1: point-in-time recovery.** The usual safety net for a live database is restoring to any minute, not a hand-written undo for each change. Supabase sells it as an add-on to the Pro plan; check the current price before deciding (it was roughly $100 a month when last seen, unverified). With it, undo files could become optional for the additive tier. Without it, they stay.
- **Decision 2: Supabase Branching.** Each pull request gets its own copy of the database's structure, and Supabase applies the repo's migrations to it, and to production on merge, through its GitHub link, so no password is stored at GitHub. It is the closest thing to a full pipeline. It costs compute time for every branch, changes how migrations are applied (by merge, not by Colin's hand), and needs a privacy check that branches stay in `ca-central-1`. Not recommended now: M2 gives most of the testing benefit for nothing.

## Done means

A small additive migration goes from written to applied in about 20 minutes of a person's time: write it, open the pull request, CI rehearses it under both collations and runs the security tests, Colin reads the SQL and says yes, apply, re-run `checks`, merge.
