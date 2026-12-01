# Observation follow-ups (2026111703, 2026-11-17)

One file, `../2026111703_observation_follow_ups.sql`, **not applied**, 23 KB. It adds `observation.follow_up_of` (references `observation`, on delete cascade, indexed) and `observation.follow_up_kind` (four kinds or null, only on a follow-up), both null on every row; `fv_private.observation_follow_up_rule()` on `observation` and `observation_student` (same class, one level, the link and the class never change, no students of a follow-up's own); `create_observation_follow_up` (with `p_created_at`, the moment the teacher saved it: refused more than 5 minutes ahead, the observation's own time when earlier than it, now() when null) and `update_observation_follow_up` (idempotent, run as the teacher); and patches `get_class_bundle`, `get_observations` and `import_json_restore` in place, each md5-checked before and after. It changes no existing row. `observation_follow_ups.py` runs on a database rebuilt from the repo (`scripts/db-rebuild.mjs --check`), which has the same function md5s as gradebook-prod:

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:54491/fu_base node scripts/db-rebuild.mjs --check   # an empty database
PGPORT=54491 PGDATABASE=fu_base python3 observation_follow_ups.py                                 # every scenario
DATABASE_URL=postgresql://postgres@127.0.0.1:54491/postgres \
  FV_DB_TEST_APPLY=$PWD/migrations/2026111703_observation_follow_ups.sql npm run test:db         # the rule tests, with the file
```

Scenarios (the script's docstring says what each checks): `rules` (the two functions as A, B, signed out and a visitor; kinds, words, idempotency; the rule at the table and through `update_observation`; the check; the cascade), `readers` (every reader of observations: the bundle's list, total, follow-ups and profiles, `get_observations` with paging and every filter, the Term Questionnaire's picker, a withdrawn student's records, the profile lists, deleting a withdrawn student; no `student_submit` function names the tables), `same` (with no follow-up, 20 answers byte for byte as before but the new empty `follow_ups`), `dates`, `purge` (`fv_retention_cleanup` purging a class and a teacher that hold follow-ups), `restore`, `race` (follow-up and delete in both orders, two follow-ups at once, three rounds, connections of their own), `apply` (three guards, only the header's changes, no row, attributes and grants kept, the header's md5s, pre-check, post-check, a second run, lock timeout, size), `undo` (the table lock before its checks; nothing without the file; stops while a follow-up exists; the fast stop; catalog and rows as before but two dropped-column slots; a second run; the file applies again).

Result on 2026-11-17, PostgreSQL 17.12 (Postgres.app), from an empty database: **162 of 162** after the review of PR 1508 (`p_created_at`, the undo's table lock, the purge): rules 39, readers 18, same 24, dates 6, purge 4, restore 8, race 19, apply 23, undo 15, and 6 setup steps. `npm run test:db` with the file loaded: every rule test passed (348 functions, `create_observation_follow_up` and `update_observation_follow_up` refused B's ids by the ownership check); without it, as before (345).

On the dates: `create_observation` stamps an observation when it reaches the server, so an observation and its follow-up made offline together would have the follow-up dated before its observation. Refusing that would leave the follow-up as a dead letter, so the follow-up takes its observation's time instead.

The pre-check (`observation-follow-ups-live-precheck.sql`, catalog facts only, returns only the rows that differ) was run read-only on gradebook-prod on Nov 17 and returned no rows. The review changes did not alter its list of "before" fingerprints.

After the apply, read-only on gradebook-prod: `score-rows-class-live-postcheck.sql` ok on all 39 rows; the three new functions' md5s equal a local apply of the same file, and `get_assessment_detail`'s is unchanged; the row counts unchanged (2,882, 1,220, 7,173, 1,876, 0); `score-rows-class-live-read.sql` (the class with the most grades, loaded as its teacher through `get_class_bundle`) 814 scores, 299 levels, 1,916 criterion levels and 103 ticks, each equal to the table's count for that class.

Not verified here: PostgREST's schema cache and the app's calls through it, gradebook-prod itself.
