# No School Days on the Server (2026121602, 2026-12-16)

`server_move_2.py no_school_day` proves `../2026121602_no_school_day.sql`, migration M12 of the move of device-only teacher work to the server (step 2). Its template is a database rebuilt from the repo and proved equal to the baseline (`scripts/db-rebuild.mjs --check`), which must hold 2026121601 (M9): the file relies on its clock, `fv_private.change_time`. The repo's baseline already holds the file, so the script first takes its template back with `no-school-day-undo.sql`, then seeds teachers A and B with `tests/db/seed.sql` through the app's own functions; every scenario runs on its own copy, made and dropped by the script. Never against `gradebook-prod`.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check     # an empty local database, ICU en-US
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db_c> node ../../scripts/db-rebuild.mjs --check   # and one in C
PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> FV_C_DB=<db_c> python3 server_move_2.py no_school_day
FV_NONSUPER=<role> ... python3 server_move_2.py no_school_day          # as a role that is not a superuser
python3 server_move_2.py no_school_day fingerprints                    # writes the md5 lists into the file and its two checks
```

What it makes: the table `no_school_day` (one row for each class and day, with what the day moved), its policy `no_school_day_via_course`, the sync-cursor trigger, and `set_no_school_day` and `list_no_school_days`. No existing table, row, function or grade changes.

The five scenarios (the module's docstring says each in full): `rule` (below); `race` (two writers meet, 40 times each); `apply` (the pre-check returns no rows; a changed clock stops the file with the catalog unchanged; only what the file names is made; a teacher and the service role may run the functions and no one else, the student page's logins nothing; no existing row changes; a second run changes nothing; the post-check says ok on every row; plain ASCII, no backslash); `undo` (leaves the catalog as before the file, twice, and on a database without it; the file applies again after); `collations` (the same md5s and post-check rows under ICU `en-US` and under C).

`rule`: the owner marks a day and the moves are saved in order, each with its piece's id written in; a piece of another class, one that does not exist and one deleted since are left out and the rest of the day is saved (rev 1); lists of different lengths, a move that is not an object and more than 500 moves are refused (22023); the class's version moves, and does not for a change that is dropped; another teacher is refused (42501) and lists and reads nothing; a visitor may not run the function or read the table; no one signed in is PT401; the same key twice writes once; School Is On made an hour before the mark changes nothing, a newer one empties the row and keeps it, and an older mark arriving late does not bring the day back; deleting the class removes its days. `race`: a second change to a new day waits for the first's transaction and the newer stands; an older and a newer change to one day beside a save of a piece of the class, 40 times, with no error and the newer standing each time; one key from two sessions writes once.

Result on 2026-12-16, PostgreSQL 17 (Postgres.app), on databases rebuilt from this branch's baseline (`--check`: all match), in ICU `en-US` with C beside it for `collations`: 50 of 50 ok, and 57 of 57 as a role that is not a superuser. `npm run test:db` passes on a database rebuilt from this branch, with a row of each new table seeded for both teachers.

Not yet run on `gradebook-prod`. Apply after 2026121601, before the app that calls it is released: `no-school-day-live-precheck.sql` first (read-only, catalog only, expected to return no rows), then the file on Colin's OK, then `no-school-day-live-postcheck.sql` (every row `ok`). `no-school-day-undo.sql` drops the functions and the table with their rows; release the app without the calls before running it.
