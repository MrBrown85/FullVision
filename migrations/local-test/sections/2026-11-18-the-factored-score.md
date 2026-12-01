# The factored score (2026111808, 2026-11-18)

One file, `../2026111808_factored_score.sql`, **applied to gradebook-prod on Nov 18** (Colin's OK; live then read every "after" md5 in its header). It adds `assessment.students_see_factored` (false on every row), `p_students_see_factored` (last) on `create_assessment`, and replaces `update_assessment`, `get_class_bundle`, `get_gradebook`, `duplicate_assessment` and `student_submit.page`, each guarded by its md5 in `migrations/baseline/function-md5.txt` (Nov 18). `get_class_bundle`'s own comments lose their box-drawing characters (plain hyphens), so the file is plain ASCII; nothing else in it changes.

Run on PostgreSQL 17.11 (embedded-postgres), rebuilt from the repo and proved equal to live (`scripts/db-rebuild.mjs --check`):

- Apply, a second run (no change), undo (`factored-score-undo.sql`: all six fingerprints back to live's, the column gone), apply again: all clean.
- `FV_DB_TEST_APPLY=migrations/2026111808_factored_score.sql npm run test:db`: every security rule test passed.
- As a seeded teacher: create with it on (true) and without (false); update off, on, another key (kept), and a non-boolean (refused, 22023); `get_class_bundle`, `get_gradebook` and Duplicate carry it; `student_submit.page` through a device session as `service_role` sends it on all 12 pieces, true on the one switched on.

After the apply, read-only on gradebook-prod: `score-rows-class-live-postcheck.sql` ok on all 39 rows; the three new functions' md5s equal a local apply of the same file, and `get_assessment_detail`'s is unchanged; the row counts unchanged (2,882, 1,220, 7,173, 1,876, 0); `score-rows-class-live-read.sql` (the class with the most grades, loaded as its teacher through `get_class_bundle`) 814 scores, 299 levels, 1,916 criterion levels and 103 ticks, each equal to the table's count for that class.

Not verified here: PostgREST's schema cache, the edge functions, gradebook-prod itself.
