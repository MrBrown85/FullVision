# Split Here on a part kept on the server (2026120203, 2026-12-01)

**Not applied.** `../2026120203_split_recording_part.sql` lets two parts share one stored file: `recording_part.file_id` (null on every existing row) names the part whose file a split half plays, the path is no longer unique (a plain index `recording_part_path`; the path check reads `coalesce(file_id, id)`), and `student_submit.rec_part_split` (the edge function's `rec-part-split` route) makes the second half. It patches five functions behind their live md5s: `_recording_part_removed` (a file is queued only when no part plays it), `_work_class_full` (a file counts once), `rec_part_start` and `_take_hour_bytes` (the hourly upload limit leaves split halves out), `rec_links` (each part says its `file`, which the edge function checks). Files: `split-part-live-precheck.sql` (no rows means ready), `split-part-live-counts.sql` (the same numbers before and after: no row changes), `split-part-live-postcheck.sql` (every row ok), `split-part-undo.sql` (PART 0, the stop that deletes nothing: the route refused; the rest is the full removal, which refuses while a split half is kept), harness `split_part.py` with its scenarios in `split_part_scenarios.py`, and `split-part-run.sh` (both collations from a fresh rebuild, in one run).

```bash
export PATH=<PostgreSQL 17 bin>:$PATH PGPORT=<a throwaway cluster> PG8000_PATH=<pg8000 folder>
zsh migrations/local-test/split-part-run.sh                         # from the repo's root: rebuild with --check, ICU en-US and C, every scenario
(cd migrations/local-test && PGDATABASE=fv_sp python3 split_part.py fingerprints)   # only after changing a function body
```

Scenarios (`split_part_scenarios.py`'s docstring says what each checks): `split`, `rules` (only who recorded the part; a partner moves a part between the halves; another group, class, a teacher or a visitor cannot; sent, closed, Send Work off, a locked card, 60 parts, signed out), `files` (one link for both halves; delete one and the other plays; the last one queues the file once; a split of a split; hidden while sent; the piece, the student, the class and the 365-day rule with both halves; the unfinished-upload sweep; the teacher's read), `counts`, `race` (two splits at once, a split against a delete, a split against a move: twenty rounds each), `rows` (applied over parts recorded, sent and uploading: no row changes), `apply`, `undo`.

Result on 2026-12-01, PostgreSQL 17.12 (Postgres.app), on databases rebuilt with `--check` from `main` at `177234a0`: under ICU en-US **88 of 88**; under C **88 of 88**, in one run of `split-part-run.sh`.

`docs/schema.generated.sql`, `migrations/baseline/` and `types/database.d.ts` are kept as live will be after this file (printed from a local rebuild with it applied, with live's search path; the seven constraints `docs/database-rebuild.md` names kept in live's form, `checks.txt` unchanged). The harness takes the template back to live before the file with `split-part-undo.sql` first; the undo leaves one dropped-column slot on `recording_part`, which nothing reads.

Not verified here: Storage itself (the harness's `storage.objects` is a stand-in); the edge function on Supabase's runtime (its unit tests run under Node: `tests/student-submit-recording-routes.test.js`, and the split contract through the real handler: `tests/rec-split-contract-live.test.js`).
