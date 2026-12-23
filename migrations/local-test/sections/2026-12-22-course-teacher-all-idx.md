# The Class List's Index (2026122201, 2026-12-22)

`../2026122201_course_teacher_all_idx.sql` proved on the local copy with 1,000 made-up teachers (`npm run local-db`, `docs/database-rebuild.md`) and on a throwaway rebuild from the repo. Never against `gradebook-prod`.

```bash
npm run local-db -- start
psql postgresql://postgres@127.0.0.1:54417/fullvision -1 -f ../2026122201_course_teacher_all_idx.sql
psql postgresql://postgres@127.0.0.1:54417/fullvision -c "drop index if exists public.course_teacher_all_idx"
FV_DB_TEST_APPLY=migrations/2026122201_course_teacher_all_idx.sql DATABASE_URL=postgresql://postgres@127.0.0.1:54417/postgres npm run test:db
```

What it changes: one index on `course (teacher_id)`, archived classes included. No row is changed.

Result on 2026-12-22, PostgreSQL 17 (Postgres.app), 4,000 classes:

- **Before:** the class list's question read the whole `course` table (`Seq Scan`). Asked once for each of the 1,000 teachers: 148 ms.
- **After:** it reads the index (`Bitmap Index Scan on course_teacher_all_idx`). The same 1,000: 15 ms. A question that leaves archived classes out still uses `course_teacher_idx`.
- **Apply:** applied twice to one copy; the second run changes nothing.
- **Undo:** `drop index if exists public.course_teacher_all_idx`, twice in a row; the times went back to the first figure and the file applied again after it.
- **Security rule tests:** `npm run test:db` with the file, and again with the index in `docs/schema.generated.sql`: every test passed, and the rebuild matched the snapshot.

Applied to `gradebook-prod` on 2026-12-22 (migration `course_teacher_all_idx`), on Colin's word that day. Before it: 5,088 classes, 903 archived, three indexes on `course`. After it: the index is there and valid, and the same 5,088 classes.
