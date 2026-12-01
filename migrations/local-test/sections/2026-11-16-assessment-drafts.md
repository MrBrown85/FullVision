# Assessment drafts (2026111701, 2026-11-16)

One file, `../2026111701_assessment_drafts.sql`, **not applied**. It adds `assessment.is_draft` (false on every row), the trigger `assessment_draft_guard` (Unassign refused with `draft_has_work`, P0001, while a student has a result or work), `p_is_draft` (last) on `create_assessment`, and replaces 16 functions, each guarded by the md5 read from gradebook-prod on Nov 16. `assessment_drafts.py` runs on a database rebuilt from the repo and proved equal to live (`scripts/db-rebuild.mjs --check`; all 343 function md5s equal live's), not on `harness.sql`:

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:54461/drafts_live node scripts/db-rebuild.mjs --check   # an empty database
PGPORT=54461 PGDATABASE=drafts_live python3 assessment_drafts.py                                  # every scenario
```

Scenarios (the script's docstring says what each checks): `student` (each of 13 routes gives a Draft the byte-for-byte answer it gives the same piece dated in the future, names nothing of it, and gives it back once assigned), `create`, `update` (17 kinds of student result or work each refuse Unassign; 5 things that do not), `copies` (bundle, gradebook, Duplicate, Teams import, restore), `rls`, `race` (four orders and a send holding the class's lock, three rounds each, on connections of their own; twenty sends and Unassigns started at once, no deadlock; the trigger with its class lock taken out lets the first race through, as it must), `apply` (five guards, a second run, only is_draft added to each body, the header's md5s, pre-check, post-check, lock timeout), `undo` (PART 1, the fast stop, drops only the trigger and the file puts it back; PART 2 refuses while a Draft exists; catalog and rows as before but one dropped-column slot on `assessment`; a second run; a database without the file).

Result on 2026-11-16, PostgreSQL 17.11 (embedded-postgres): **166 of 166** after the review of PR 1484 (the trigger no longer takes the piece's row for update; the 40P01 the review reported did not reproduce on this build, with either trigger): student 35, create 7, update 40, copies 8, rls 27, race 17, apply 18, undo 14. The pre-check, run read-only on gradebook-prod (17.6) the same day: every fingerprint ok; 149 assessments, 0 dated in the future, 146 with a result or work, 73 empty score rows and 2 seen-only grade_return rows (neither blocks).

After the apply, read-only on gradebook-prod: `score-rows-class-live-postcheck.sql` ok on all 39 rows; the three new functions' md5s equal a local apply of the same file, and `get_assessment_detail`'s is unchanged; the row counts unchanged (2,882, 1,220, 7,173, 1,876, 0); `score-rows-class-live-read.sql` (the class with the most grades, loaded as its teacher through `get_class_bundle`) 814 scores, 299 levels, 1,916 criterion levels and 103 ticks, each equal to the table's count for that class.

Not verified here: PostgREST's schema cache and the app's calls through it, the edge functions, gradebook-prod itself. `tests/db/run.mjs` rebuilds from `migrations/baseline/`, so it covers this file only after the baseline is refreshed following the apply.
