# The Newer Mark Wins (2026121801, 2026-12-18)

`mark-newer-wins-test.sql` proves `../2026121801_mark_newer_wins.sql` on a throwaway PostgreSQL 17 (ICU en-US) rebuilt from the repo and proved equal to the baseline before the file (`scripts/db-rebuild.mjs --check`). Never against `gradebook-prod`.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check
psql -h 127.0.0.1 -p <port> -U postgres -d <copy> -f ../2026121801_mark_newer_wins.sql
psql -h 127.0.0.1 -p <port> -U postgres -d <copy> -f ../../tests/db/helpers.sql -f ../../tests/db/seed.sql -f mark-newer-wins-test.sql
```

What it changes: adds `mark_change` (when each part of a mark was last changed, kept when the mark is cleared), `fv_private.mark_held`, `mark_stamp` and `mark_freeze_score`, and `p_made_ms_ago` on the seven one-cell mark saves. Clear Row and Clear Column keep their time for what they clear. No existing row is rewritten.

Result on 2026-12-18, PostgreSQL 17 (Postgres.app):

- **Rule:** 35 cases, all ok: points, status, Overall Comment, competency, criterion, check box, Clear, Clear Row, Clear Column, a mark from before the file, points through `upsert_tag_score`, another teacher's ids (refused as before, no time kept), a visitor (no read).
- **Race:** two sessions saving one mark at once, in both orders (newer first, older first). The second waited on the first's lock; the newer value was kept both times.
- **Apply:** applied twice to one copy; the second run changes nothing. Each guard stops the file with nothing changed: a replaced function not as tested, a second function of the name, `mark_change` owned by another role.
- **Undo:** `mark-newer-wins-undo.sql` puts every function of `public` and `fv_private` back to the baseline's md5 and grants, twice in a row, and the file applies again after it. On a database without the file it changes nothing.
- **Security rule tests:** `npm run test:db` on the rebuilt baseline with the file: every test passed, `mark_change` included (`tests/db/table-owners.mjs`).

On `gradebook-prod`: `mark-newer-wins-live-fingerprints.sql` (expected no rows) and `mark-newer-wins-live-counts.sql` (expected 0) go first, then the file, then `mark-newer-wins-live-postcheck.sql` (every row `ok`). Apply it before the app's change is released.
