# Keep Office Files (2026121901, 2026-12-19)

`../2026121901_keep_office_files.sql` proved on a throwaway PostgreSQL 17 (ICU en-US) rebuilt from the repo (`scripts/db-rebuild.mjs --check`). Never against `gradebook-prod`.

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/<db> node ../../scripts/db-rebuild.mjs --check
psql -h 127.0.0.1 -p <port> -U postgres -d <db> -f ../2026121901_keep_office_files.sql
psql -h 127.0.0.1 -p <port> -U postgres -d <db> -f keep-office-files-undo.sql
FV_DB_TEST_APPLY=migrations/2026121901_keep_office_files.sql DATABASE_URL=postgresql://postgres@127.0.0.1:<port>/postgres npm run test:db
```

What it changes: the bucket `work-originals` takes six more types, `submission_original_path_shape` takes six more endings, and `student_submit.file_start` takes six more kinds. No row is changed.

Result on 2026-12-19, PostgreSQL 17 (Postgres.app):

- **Apply:** applied twice to one copy; the second run changes nothing. The guard stops the file with nothing changed if `file_start` is not as 2026120106 left it. Grants on `file_start` kept.
- **Undo:** `keep-office-files-undo.sql` puts `file_start` back to the baseline's md5 (`cc05cace…`), the name check back to its old text exactly, and the bucket to its three types; twice in a row, and the file applies again after it. It stops, changing nothing, while a kept file ends with a new kind.
- **Security rule tests:** `npm run test:db` with the file: every test passed, including a PowerPoint file handed in by a student through the edge function's own handler and seen kept by the teacher.

Applied to `gradebook-prod` on 2026-12-19 (migration `keep_office_files`): afterwards the bucket had nine types, the name check took `.numbers`, `file_start` took `pptx`, and `fv_student_submit` could still run it. The live `file_start` md5 (`1d25f1f7…`) equals the rehearsal's.
