# The bundle sends created_at (S0-M4, 2026-11-10)

`../2026111001_assessment_created_at_in_bundle.sql` patches `get_class_bundle`
and `get_gradebook` in place so each assessment carries its `created_at`.
Tested here only (no Supabase branch, never `gradebook-prod`).

Two more files build what it needs on top of the score paths:

- `bundle-prelude.sql`: `get_class_bundle` and `get_gradebook`. No one
  migration holds either whole. Each is the migration that last wrote it in
  full, then every later in-place patch run as its migration wrote it, in
  file order, and printed with `pg_get_functiondef` (the file's header lists
  them: 17 patches for the bundle, 3 for `get_gradebook`). Both come out as
  the live functions were before S0-M4 (md5 `119165287207814181c5875d81451147`,
  length 22538, and `2876cd40c373b8a59bff4464008c8601`, length 6816; the
  orchestrator confirmed both against `gradebook-prod` on Nov 10 before the
  migration was applied), which is what the migration's own check expects.
  S0-M4 was applied the same day, so `live-function-md5.txt` now holds the
  two as they are after it, and a harness that wants today's live functions
  loads this file and then the migration. Also
  `fv_owns_term_rating`, and four stand-ins for the server's old grade
  calculation that `get_gradebook` calls for its cells (`fv_assessment_overall`
  and three more): they have the live signatures and return nothing, because
  the migration does not touch that part.
- `bundle-tables.sql`: the 17 other tables `get_class_bundle` reads, from the
  live snapshot (`python3 make-score-tables.py bundle`).

```bash
PGPORT=54329 PGDATABASE=fv_bundle python3 run.py harness.sql score-prelude.sql score-tables.sql \
  bundle-prelude.sql bundle-tables.sql
PGPORT=54329 PGDATABASE=fv_bundle python3 bundle_created_at.py
```

`bundle_created_at.py` makes a class with five pieces (two with one date and
one display order, made a second apart), reads both payloads as Teacher A,
Teacher B, with no JWT and as anon, applies the migration and reads them
again. Every assessment then has `created_at`, equal to the table's to the
microsecond; every other key of both payloads is the same, compared key by
key; the other callers get what they got; owner, grants, SECURITY DEFINER,
volatility and `search_path` are unchanged and each body is the old one plus
the one key; no row changes and no class's sync version moves; a browser
sending the version it holds is still told `not_modified`; a second run
changes nothing; and a body that is not the expected one stops the file at
its first check with nothing changed. It starts from the two functions as
the migration's check expects them and, after the migration, compares both
with the live fingerprints of today.

Result on 2026-11-10, on Postgres 17.11 and on 18.6: 39 of 39 (40 while the
fingerprint file still held the functions from before the migration; four
checks on the starting point became two, and one on the result was added).
On a database with the score paths alone `score_rpcs.py` is unchanged, and `make-score-tables.py` still
writes `score-tables.sql` byte for byte.
