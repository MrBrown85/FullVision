# Bulletin Emoji Reactions (2026121902, 2026-12-19)

`../2026121902_bulletin_emoji_reactions.sql` proved on a throwaway PostgreSQL 17 (ICU en-US) rebuilt from the repo (`scripts/db-rebuild.mjs --check`). Never against `gradebook-prod`.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check
psql -h 127.0.0.1 -p <port> -U postgres -d <db> -f ../2026121902_bulletin_emoji_reactions.sql
psql -h 127.0.0.1 -p <port> -U postgres -d <db> -f bulletin-emoji-reactions-undo.sql
FV_DB_TEST_APPLY=migrations/2026121902_bulletin_emoji_reactions.sql DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/postgres npm run test:db
```

What it changes: a bulletin's reaction is one of Messages' six emoji. Got It and Done already kept become a thumbs up.

Result on 2026-12-19, PostgreSQL 17 (Postgres.app):

- **Apply:** on a fresh rebuild, and again after the undo.
- **Undo:** written and tested after the file was live. `bulletin-emoji-reactions-undo.sql` puts the three functions back to the md5s the file was written against and the check back to the three old words; twice in a row, and the file applies again after it. With seven sample rows, a thumbs up went back to Got It, a question stayed, and the four reactions with no old word were deleted, as its header says.
- **Security rule tests:** `npm run test:db` with the file: every test passed.

Applied to `gradebook-prod` on 2026-12-19: 25 rows became a thumbs up, and `fv_student_submit` could still run `bulletin_react`.
