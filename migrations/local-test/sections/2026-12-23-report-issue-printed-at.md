# A Printed Copy Says When It Was Printed (2026122302, 2026-12-23)

`../2026122302_report_issue_printed_at.sql` proved on the local copy with 1,000 made-up teachers (`npm run local-db`, `docs/database-rebuild.md`). Never against `gradebook-prod`. **Not applied: Colin decides.**

```bash
npm run local-db -- start
psql postgresql://postgres@127.0.0.1:54417/fullvision -XqAt -f report-issue-printed-at-trial.sql
psql postgresql://postgres@127.0.0.1:54417/fullvision -f ../2026122302_report_issue_printed_at.sql
psql postgresql://postgres@127.0.0.1:54417/fullvision -f report-issue-printed-at-undo.sql
FV_DB_TEST_APPLY=migrations/2026122302_report_issue_printed_at.sql DATABASE_URL=postgresql://postgres@127.0.0.1:54417/postgres npm run test:db
```

What it changes: `create_report_issue` gains a last argument, `p_made_ms_ago` (default null), how long ago the copy was printed. No table and no row is changed.

Before the run the local copy's `create_report_issue` had the md5 read from live that day, `14790ed39e4831db3c1f5901e6d7127f`.

Result on 2026-12-23, PostgreSQL 17 (Postgres.app). Each trial called the function by name, as a signed-in teacher, and was rolled back; the days are the ones `list_report_issues` then gave:

| Sent                            | Before the file   | After it           | After the undo    |
| ------------------------------- | ----------------- | ------------------ | ----------------- |
| As the app sends it now, no age | Saved, today      | Saved, today       | Saved, today      |
| Printed 18 days ago             | No such function  | Saved, 18 days ago | No such function  |
| The same key again, with an age | No such function  | The same copy      | No such function  |
| The same key again, without one | A copy of its own | The same copy      | A copy of its own |
| An age of null                  | No such function  | Saved, today       | No such function  |
| A day in the future             | No such function  | Saved, today       | No such function  |
| Ten years ago                   | No such function  | Saved, 180 days    | No such function  |
| Another teacher's class         | No such function  | Refused (P0002)    | No such function  |
| A student of another class      | No such function  | Refused (22023)    | No such function  |
| A visitor may run it            | No                | No                 | No                |

- **Apply:** applied twice to one copy; the second run left every function and grant in `public` and `fv_private` as the first did (one md5 over all 473).
- **Undo:** `report-issue-printed-at-undo.sql`, twice in a row, and once where the file had never run; that md5 went back to the first.
- **Guard:** with `create_report_issue` changed by hand, both files stopped and changed nothing.
- **Concurrency:** two sessions sent one copy under one key at once, the first held open for two seconds; one row, and both were given its id.
- **Security rule tests:** `npm run test:db` with the file applied; every test passed.

After it is applied: `schema.sql`, `docs/schema.generated.sql`, `migrations/baseline/` and `types/database.d.ts` are refreshed from live (`docs/database-rebuild.md`). `tests/db/function-args.mjs` needs nothing: an argument with a default is left out there.

Not proved: PostgREST itself choosing the function. A call goes by argument names, and the trial calls it that way.
