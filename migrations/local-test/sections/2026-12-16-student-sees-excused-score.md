# A Student Sees the Grade Kept Under Excused (2026121609, 2026-12-16)

`../2026121609_student_sees_excused_score.sql` changes one read-only function, `student_submit._returned_grade`: its `grade` and `previous` are null under Missing only, no longer under Excused. Decision: `docs/decisions/2026-12-16-student-sees-excused-score.md`. Never against `gradebook-prod`.

How it was run: a throwaway PostgreSQL 17.12 (Postgres.app), a database made ICU en-US (`create database … template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'`), rebuilt from the repo with `scripts/db-rebuild.mjs --check` (every part matches), then a copy seeded with `tests/db/helpers.sql`, `tests/db/seed.sql` and `rls_test.seed(…)` for one teacher. The probe returns the seed's points piece (score 9) to its first student and reads `_returned_grade(…)->'grade'->>'value'` under each status.

| Status  | Before | After apply | After undo |
| ------- | ------ | ----------- | ---------- |
| none    | 9      | 9           | 9          |
| Late    | 9      | 9           | 9          |
| Excused | hidden | **9**       | hidden     |
| Missing | hidden | hidden      | hidden     |

Also run: the file applied twice (the second run passes its guard on the new md5 and changes nothing); `student-sees-excused-score-undo.sql` puts the old body back (md5 `21706ae9eec783107d9da24e52e1855a`); with a different body in place the file stops at its guard with nothing changed. After the apply the baseline (`30-functions.sql`, `function-md5.txt`, new md5 `8e9e5d14f15206b58d3c2c319f27493d`, 1,853 characters) rebuilds and `--check` matches.

Live before the apply (read-only, Dec 16): `md5(pg_get_functiondef('student_submit._returned_grade(uuid,uuid)'::regprocedure))` is `21706ae9eec783107d9da24e52e1855a`, the guard's expected value. Applied to `gradebook-prod` Dec 16, 2026 on Colin's OK; after it the live md5 is `8e9e5d14f15206b58d3c2c319f27493d`.
