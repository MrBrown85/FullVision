# Testing report-form migrations on a throwaway Postgres

`harness.sql` is a stand-in for the parts of `gradebook-prod` the three
report-form migrations touch: the `anon` / `authenticated` / `service_role` roles, `auth.uid()`
read from `request.jwt.claim.sub`, the `teacher`, `course`, `student` and
`enrollment` tables with RLS, `fv_idempotency` with `fv_idem_check` /
`fv_idem_store`, `fv_owns_course` / `fv_owns_enrollment`, and two seeded
teachers (A owns course `aaaaaaaa-…` with two students, B owns `bbbbbbbb-…`
with one).

`run.py file.sql…` splits each file into statements and runs them in order.
`functional.py` runs every RPC as Teacher A, then as Teacher B, then with no
JWT, then as `anon`, inside one transaction that is rolled back.

```bash
PGPORT=54329 python3 run.py harness.sql ../20261020_report_template.sql ../20261020_report_issue.sql ../20261020_guardian.sql
PGPORT=54329 python3 functional.py
```

Needs the `pg8000` package (pure Python; point `PG8000_PATH` at it if it is
not installed) and an empty database (`PGHOST`, `PGPORT`, `PGDATABASE`,
`PGUSER`, `PGPASSWORD`). Never point it at `gradebook-prod`.

Result on 2026-10-20 (Postgres 17.10, local): 46 of 46 checks pass. The run
found one defect, fixed before the apply: `jsonb_typeof(form->'front') =
'array'` is NULL when `front` is missing, and a NULL check passes, so a form
with no `front` array was accepted. The check now wraps it in `coalesce`.

## One file per migration's tests

How each later migration was rehearsed on this harness, and what the run found, is its own file in [`sections/`](sections/), named `YYYY-MM-DD-short-name.md` by the day of the run (`sections/2026-11-30-the-app-icon-count.md`). Until 2026-11-30 they were sections of this file; they were moved unchanged, one section a file, so "above" and "below" in them mean earlier and later in this file's old order, which the dates mostly follow. Paths in them are relative to this folder, where the harness runs (`../2026113002_app_icon_push.sql` is in `migrations/`).

A new migration's rehearsal goes in a new file there, never in this one, so two pull requests never append to the same lines (`docs/decisions/2026-12-01-conflict-proof-shared-files.md`). Its first line is `# The section's title (migration id, YYYY-MM-DD)`, the shape the moved files have. `tests/docs-sync.test.js` holds the names and that this file gains no `##` section.
