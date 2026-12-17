# The Student Page Says Whose Each Row Is (2026120206, 2026-12-02)

`student-page-row-owner.sql` proves `../2026120206_student_page_row_owner.sql` (G5 of group work graded two ways, `docs/plans/graded-for-plan.md` (removed; in git history)) on a throwaway database rebuilt from the repo. It first puts back the live page with the undo (the baseline holds the page as it will be after the apply), then seeds a class of six with a signed-in device, saves each student's page, applies the migration, checks, applies it again, runs the undo twice, and checks again. It commits, so the database is spent:

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database
psql postgresql://postgres@127.0.0.1:<port>/<db> -v ON_ERROR_STOP=1 -f student-page-row-owner.sql
```

What it checks: (1) a linked member's `row_owner.mine` is the piece's `eachStudent` rows and the rows they alone are apart on, in uuid order; (2) no student's page holds a row a group-mate is apart on; (3) a student Graded Separately and one excluded get no field; (4) Individual work (keys left in its `collab_config`), points work and a group piece with neither key send nothing; (5) ids match in any case and go out lower-case, and what is not a row id is left out (a list left empty sends nothing); (6) every page is byte for byte as before apart from `row_owner`; (7) `student_submit.page` stays STABLE SECURITY DEFINER with its search_path and runs for `service_role` only, and `_row_owner` runs for no client role; (8) a second run changes nothing; (9) the undo puts back the live page (md5 `0caa34be2c4c9f26f36a6776664d1bfa`), drops `_row_owner`, and every page is as before, run twice.

Result on 2026-12-02, PostgreSQL 17 (Postgres.app), ICU `en-US`, on a database rebuilt from `main`'s baseline (`--check`: all three match): 9 of 9 ok. The baseline then printed from a rebuild with the migration applied (`scripts/db-baseline.sql`, `--import`; `checks.txt` kept) passes `--check`, and the security rule tests on it (`npm run test:db`) pass: 141 functions in `student_submit`, all refused to a teacher and a visitor. Never run against `gradebook-prod`.

After review, the same day: the migration ends with a post-check that each function came out at the md5 the baseline records (`student_submit.page` `b7a634670f440fb67b6470a2c94f8154`, `student_submit._row_owner` `559ce9b65f6b8d35be49997fda899532`) and that no client role can run `_row_owner`; anything else raises and rolls the whole file back. Rerun on a fresh rebuild: 9 of 9 ok. A copy of the file expecting a wrong md5 for `_row_owner` raised "did not come out as written" and left the live page (`0caa34be…`) with no `_row_owner`; the file as written then applied cleanly at both md5s.
