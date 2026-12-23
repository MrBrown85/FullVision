# Printed Copies Reach the Account Again (2026122301, 2026-12-23)

`../2026122301_report_issue_form_one.sql` proved on the local copy with 1,000 made-up teachers (`npm run local-db`, `docs/database-rebuild.md`). Never against `gradebook-prod`.

```bash
npm run local-db -- start
psql postgresql://postgres@127.0.0.1:54417/fullvision -f ../2026122301_report_issue_form_one.sql
psql postgresql://postgres@127.0.0.1:54417/fullvision -f report-issue-form-one-undo.sql
```

What it changes: the one rule `report_issue_form_check`, so a copy's setup may be nothing, the older `{ front: [...] }`, or the `{ one: {...} }` the app has sent since One Report. No function and no row is changed.

Before the run the local copy matched live: the same rule text, and the same `md5(pg_get_functiondef('public.create_report_issue'))`.

Result on 2026-12-23, PostgreSQL 17 (Postgres.app). Each trial called `create_report_issue` as a signed-in teacher with six setups, in a transaction that was rolled back:

| Setup sent         | Old rule | New rule |
| ------------------ | -------- | -------- |
| None               | Saved    | Saved    |
| `{ front: [...] }` | Saved    | Saved    |
| `{ one: {...} }`   | Refused  | Saved    |
| `{ one: [1] }`     | Refused  | Refused  |
| `{}`               | Refused  | Refused  |
| `[1]`              | Refused  | Refused  |

- **Apply:** applied twice to one copy; the second run changes nothing.
- **Undo:** `report-issue-form-one-undo.sql`, twice in a row; the rule's text went back to the first, character for character, and the trial gave the old column again. With a `{ one: {...} }` copy saved it stops and changes nothing. The file applied again after it.
- **Concurrency:** no function is changed and the rule is checked a row at a time, so two saves cannot affect each other through it; none was run.
- **Not run here:** `npm run test:db`. CI runs it on the pull request, with the rule in `docs/schema.generated.sql`.

Applied to `gradebook-prod` on 2026-12-23 (migration `report_issue_form_one`), on Colin's word that day ("Yes, apply it"). Before it: 162 copies, 270 sheets, none the wider rule would refuse. After it: the rule is the rehearsed one and valid, the same 162 copies and 270 sheets, and `create_report_issue` unchanged.

Not proved: a teacher's own print saving its copy. The nightly test of this table now sends the shape the app sends (`e2e-real/persistence/report-issues.spec.js`); until this change it sent none, which is how it passed for six weeks while every real copy was refused.
