# Lighter Migrations: Rehearsal in CI, Review Scaled to Risk

Not built. Colin asked for it on Dec 1 2026. Slices M1 to M4 change only docs, CI and scripts: no SQL applied, no grade change, nothing a teacher sees.

Unchanged: Colin sees the SQL and says yes before anything is applied (CLAUDE.md rule 1); a migration is applied only through Supabase's own tools, signed in as Colin, and no database password is stored anywhere; one migration pull request at a time; guards first, one transaction, safe to run twice, plain ASCII; rule 2 for grades and deletes.

## Two tiers

Every new migration says its tier on the line after its title: `-- Tier: additive` or `-- Tier: full`.

**Additive** meets all of these: it only adds (new functions, triggers, tables, columns with a constant default, indexes, grants; no `create or replace` of a function on live, no `drop`, no change to an existing column's type or rule); it changes at most 100 existing rows, with the count and its query in the header; it refuses nothing the app already sends; a new trigger that writes a second table gets a race scenario in its rehearsal. It needs a guard on its own names, its rehearsal passing in CI, an undo, a postcheck and Colin's yes. It does not need a live fingerprint file, a separate precheck file or a hand-run rehearsal.

**Full** is everything else, with every item in `docs/migrations.md` as today, plus the rehearsal in CI.

## Slices

- **M1. The tiers in `docs/migrations.md`.** A section "Two tiers"; each item of "Ready to apply means" says whether the additive tier needs it. `tests/docs-sync.test.js` holds the section's name.
- **M2. The rehearsal runs in CI.** The `db-rules` job (`.github/workflows/ci.yml`) gains a step after `npm run test:db`: list the migration files the pull request adds; read each one's `-- Rehearsal: migrations/local-test/<name>.py` line; build two template databases from the repo (`db-rebuild.mjs --check`), ICU `en-US` as live and `C`; run each script against each; any failure fails the step. It needs `pg8000==1.31.6` and no secret. Add Supabase's default privileges to the stand-in roles (`migrations/baseline/00-supabase-stubs.sql`), so a function that forgets `service_role` fails in CI (it passed locally and failed only live on Dec 1, fixed by `2026120202`).
- **M3. Headers machines read.** `tests/migration-headers.test.js` checks each migration added after this slice for `-- Tier:`, `-- Rehearsal:`, `-- Undo:` and `-- After:` lines naming files that exist, plain ASCII with no backslash-u, and `begin;` … `commit;`. For an additive file: no `create or replace function` of a name in `migrations/baseline/function-md5.txt`, and no `drop`.
- **M4. The after-state by one command.** `scripts/db-after.mjs <migration.sql>`: rebuild an empty database from the repo, apply the file, print `scripts/db-baseline.sql` and `scripts/schema-snapshot.sql`, write `migrations/baseline/` (keeping `checks.txt`) and `docs/schema.generated.sql`, with the same `search_path` as CI's read-only role; end with `db-rebuild.mjs --check` on a fresh database.

Order: M1 and M3 in either order; M2 after M3; M4 any time. Each its own pull request.

## For Colin (nothing waits on these)

1. **Point-in-time recovery** (a Supabase Pro add-on; check the price). With it, undo files could become optional for the additive tier.
2. **Supabase Branching** (a database copy per pull request, migrations applied on merge). Not recommended now: it costs compute per branch, changes who applies migrations, and needs a check that branches stay in `ca-central-1`. M2 gives most of the benefit for nothing.

Done means a small additive migration takes about 20 minutes of a person's time from written to applied.
