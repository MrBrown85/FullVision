# Categories Carry a Version (2026121606, 2026-12-16)

`categories_version.py` proves `../2026121606_categories_version.sql`, migration M15 of the move of device-only teacher work to the server (step 3). Its template is a database rebuilt from the repo and proved equal to the baseline (`scripts/db-rebuild.mjs --check`); if the template already holds the file it is taken back with the file's undo first. It is seeded once per run with teachers A and B by `tests/db/seed.sql` through the app's own functions, and every scenario runs on its own copy (`step3_common.py`). Never against gradebook-prod.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database, ICU en-US
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> python3 categories_version.py
FV_NONSUPER=<role> ... python3 categories_version.py                                                    # as a role that is not a superuser
```

What it changes: `course` gains `categories_version` (0 on every class) and `categories_version_xact`; a trigger on `category` raises the version once in each transaction that writes a category; `save_categories` and `reorder_categories` gain `p_if_version` and `p_idempotency_key` (the old signatures are dropped in the same transaction), lock the class's row, and refuse a save made over an older version with SQLSTATE `PT409`. `reorder_categories` now refuses an id that is not a category of the one class. No category, weight or grade changes.

What it checks, in five scenarios: `version` (exactly one step for a save that deletes two rows, inserts one and updates three; one for each other writer, and for an accepted save that changes nothing; `course.updated_at` never moves); `stale` (a stale version is refused and changes nothing; a save with no version, the released app's, saves as today and still raises the version; the same key twice is one save; another teacher and another class's ids are refused); `race` (two sessions saving over the same version at once, 200 times: exactly one wins, the other gets `PT409`; a category save beside a score write and a student's questionnaire answer in the same class, 200 times: no deadlock); `apply` (pre-checks return no rows, the guard stops with nothing changed, only what the file names changes, no existing row changes, a second run changes nothing, the post-check); `undo` (the fast stop and the full removal, each twice, and the file again after each).

Result on 2026-12-16, PostgreSQL 17 (Postgres.app), ICU `en-US`, on a database rebuilt from the baseline before the file: 66 of 66 ok, and 72 of 72 as a role that is not a superuser (`FV_NONSUPER`, 100 runs of each race). `npm run test:db` passes on a database rebuilt from this branch's baseline, which holds the file. Not run in a C-locale database: the file sorts and compares no text.

Not proved here: that PostgREST answers `PT409` as HTTP 409 with `code: 'PT409'` (no PostgREST on this Mac; it is its documented rule for `PT` codes, and `PT401` is used the same way already).
