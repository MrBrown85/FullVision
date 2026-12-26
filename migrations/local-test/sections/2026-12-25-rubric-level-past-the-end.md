# A Rubric Level Past the End (2026122501, 2026-12-25)

`../2026122501_rubric_level_past_the_end.sql` proved on the local copy with 1,000 made-up teachers (`npm run local-db`, `docs/database-rebuild.md`). Never against `gradebook-prod`.

```bash
npm run local-db -- start
psql postgresql://postgres@127.0.0.1:54417/fullvision -f ../2026122501_rubric_level_past_the_end.sql
psql postgresql://postgres@127.0.0.1:54417/fullvision -f rubric-level-past-the-end-undo.sql
```

What it changes: one check on `rubric_score`. No row is changed.

Result on 2026-12-25, PostgreSQL 17 (Postgres.app), 4,288,000 rubric scores:

- **Before:** 4 with +1 and 1 with −1 are refused.
- **After:** both are kept; a + or − of 2 is still refused.
- **Apply:** twice in a row, no error.
- **Undo:** the check went back to its old text.

Applied to `gradebook-prod` on 2026-12-25 (migration `rubric_level_past_the_end`), on Colin's word that day: 8,754 rubric scores before it and after, and the new check is on.
