# Group Rows: collab_config Keeps Keys It Does Not Know (no migration, 2026-12-02)

`group-rows-keys.sql` proves that the two keys group work graded two ways adds to `assessment.collab_config` (`eachStudent`, `apart`; `docs/plans/graded-for-plan.md` (removed; in git history), G1) need no migration: the four server paths that write `collab_config` keep keys they do not know. It runs in one transaction and rolls back.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node scripts/db-rebuild.mjs     # an empty local database
psql postgresql://postgres@127.0.0.1:<port>/<db> -v ON_ERROR_STOP=1 -f group-rows-keys.sql
```

What it checks: `save_collab` stores the config it is given; the `assessment_team_guard` trigger (`_team_guard`) puts back a group students made that a save left out and keeps the save's other keys (it merges with `||`); `_team_sync` rewrites the groups after a member leaves and keeps the rest (`coalesce(collab_config, '{}') || …`, less `pairs` when pairs become groups); `change_groups` writes the teacher's groups and keeps the rest (`(coalesce(collab_config, '{}') - 'pairs') || …`). When `change_groups` leaves no group at all the piece becomes Individual and its `collab_config` is null, every key with it, as `save_collab` does for Individual; the two keys are ignored on Individual work.

Result on 2026-12-02, PostgreSQL 17 (Postgres.app), on a database rebuilt from `main`'s baseline: 4 of 4 ok. Never run against `gradebook-prod`.
