# Keep Pages and .doc (2026120106, 2026-12-01)

One file, `../2026120106_keep_pages_doc.sql`, **not applied**. A `.pages` or older `.doc` file that can't become writing is handed in as it is (Send Just the File) and kept for the class's teacher to download (Colin, Dec 1: "Pages and .doc files are kept for you as downloads too"). Plan: `docs/plans/word-files-plan.md`, "Keep .pages and .doc". It lets the bucket `work-originals` take `application/msword` and `application/vnd.apple.pages`, replaces `submission_original_path_shape` with one that takes `.docx`, `.doc` or `.pages` (the kind is the name's ending, so no column is added), adds `student_submit.file_start`, `file_where` and `file_finish` for the edge function and the helper `_kept_class_full`, and patches five functions by exact edits behind their live md5s: `_send_begin` (a send started by `file_start` may have no pages), `_work_check_send_files` (no files is a finish for a send holding a ready kept file), `_submission_json` and `student_submit.work` (`kept` on the teacher's and the student's lists), `teacher_original_link` (`kind`). Files: `keep-pages-doc-live-fingerprints.sql` (no rows means ready), `-live-postcheck.sql` (every row ok), `-undo.sql` (refuses while a `.doc` or Pages file is kept; then puts every function, the bucket and the path check back byte for byte), harness `keep_pages_doc.py`. The three SQL side files are built from the migration's own lists.

The live fingerprints were read on Dec 1 (read-only `select`, about 09:20 UTC): all eleven functions the file calls or patches match, the bucket is as 2026113001 made it, and `submission_original` has no rows.

```bash
$PSQL postgresql://postgres@127.0.0.1:5544/postgres -c "create database fv_kf template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'"
$PSQL postgresql://postgres@127.0.0.1:5544/postgres -c "create database fv_kf_c template template0 locale 'C'"
DATABASE_URL=postgresql://postgres@127.0.0.1:5544/fv_kf node scripts/db-rebuild.mjs --check     # and the same for fv_kf_c
# The rebuild makes no Storage rows: the bucket as 2026113001 made it, once per template.
$PSQL postgresql://postgres@127.0.0.1:5544/fv_kf -c "insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('work-originals', 'work-originals', false, 20971520, array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'])"
export PGPORT=5544 PGHOST=127.0.0.1 PGUSER=postgres PG8000_PATH=<pg8000 folder>
PGDATABASE=fv_kf python3 keep_pages_doc.py      # every scenario; or name some: send replace refused unchanged remove roles race apply undo
PGDATABASE=fv_kf_c python3 keep_pages_doc.py
DATABASE_URL=postgresql://postgres@127.0.0.1:5544/postgres FV_DB_TEST_APPLY=migrations/2026120106_keep_pages_doc.sql npm run test:db
```

Result on 2026-12-01, PostgreSQL 17 (Postgres.app), on databases rebuilt with `--check` from the branch: under ICU en-US **101 of 101**; under C **101 of 101**. `npm run test:db` with the file: every security rule test passed (there the rebuilt database has no bucket row, and the file changes no bucket). Not verified here: PostgREST's schema cache, Storage's own enforcement of the bucket's types, and the edge function against the live project.

What you accept by applying this: nothing changes for anyone until the edge function is deployed and the app released with `keepFile` on. After that, a student can hand in a `.doc` or Pages file as it is; it is kept in this project's storage, in Canada, for the class's teacher to download and can't be marked up in FullVision, until its submission goes or Keep Photos Until removes it. A class's kept `.doc` and Pages files may hold 2 GB together.
