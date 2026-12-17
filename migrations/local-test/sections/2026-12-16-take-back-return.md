# Take Back a Returned Grade (2026121701 and 2026121702, 2026-12-16)

`take_back_return.py` proves `../2026121701_take_back_return.sql` (the teacher's side) and `../2026121702_take_back_student_reads.sql` (what the student page is sent). They are one change in two files so that each is small enough to send whole. Template, copies and seeding as `step3_common.py`; the template is a database rebuilt from the repo before the two files (`scripts/db-rebuild.mjs --check`). Never against gradebook-prod.

```bash
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> python3 take_back_return.py
FV_NONSUPER=<role> ... python3 take_back_return.py apply undo rule order      # as a role that is not a superuser
```

The scenarios: `cases` (every case of `tests/fixtures/grade-state-cases.json`, the same file `shared/grade-state.js` runs, with its 18 Take Back cases); `rule` (a same-key retry, the history row, `not_holding`, DIBELS, another teacher, a visitor, the held Note for the Report, Opened, the counts, history kept with a deleted piece and gone with its student, its class and after 2 years); `order` (an older Return after a newer Take Back and the reverse, through each of the three Return functions; a late Return; what a skipped student does not get; the class switch made before a Take Back); `reads` (marks, a pair's marks, writing comments, the count, the revision and the reflection hidden and shown again; `reply`, `reflect` and `revision_start` refused; a piece cleared and taken back, with Mark Up); `repair`; `race` (Take Back, `update_course`, Return Work and two score saves at once, 150 rounds, then the switch to As Soon As I Save against a Take Back, 50 rounds); `apply`; `undo`.

What the run found, fixed before this was written:

- The second file's last check counted the edge function's login as a stray grant, and would have refused on live.
- The plan skips any Return older than the row's newest change. In a class that returns every save at once, a save is timed by the server as it lands, so a Return for Revision made offline just after it would look older and be dropped. The Return functions skip only in a class that holds grades, the only kind where a grade can be taken back.
- A Return that gives marks on a grade already returned now dates the row too, so an older Take Back arriving later does not hide them.

Result on 2026-12-16, PostgreSQL 17 (Postgres.app), ICU `en-US`: 252 of 252 ok, and 94 of 94 for `apply`, `undo`, `rule` and `order` as a role that is not a superuser. PostgreSQL counted no deadlock. Not run in a C-locale database or under other time zones: times are written as UTC text in a fixed format, as 2026121608 does.
