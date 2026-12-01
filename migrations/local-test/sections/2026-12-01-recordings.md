# Recordings (2026120101, 2026120102, 2026120104, 2026-12-01)

Three files, **not applied**: `../2026120101_audio.sql` (the bucket `student-audio`, five tables, the six settings on a piece, `write_log`'s `recording` kind, five functions patched behind their live md5s), `../2026120102_audio_routes.sql` (the thirteen `student_submit.rec_*` functions behind the edge function's `rec-*` routes, and their helpers) and `../2026120104_audio_teacher.sql` (`list_course_recordings`, `save_recording_comments`, `save_recording_transcript`, `set_assessment_recording`). Plan: `docs/plans/audio-submissions-plan.md`, "The database". `2026120103_teams.sql` (another slice) adds `self_groups` and `self_group_max` with the same definitions; the two apply in either order. Files: `audio-live-fingerprints.sql` (no rows means ready), `audio-live-precheck.sql` (only the two count rows), `audio-live-postcheck.sql` (every row ok), `audio-undo.sql` (PART 0, the stop that deletes nothing: every recording call refused; the rest is the full removal, which refuses while a part, sent recording, link or setting is kept), harness `audio.py` with its scenarios in `audio_scenarios.py`.

```bash
$PSQL postgresql://postgres@127.0.0.1:5541/postgres -c "create database fv_au template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'"
$PSQL postgresql://postgres@127.0.0.1:5541/postgres -c "create database fv_au_c template template0 locale 'C'"
DATABASE_URL=postgresql://postgres@127.0.0.1:5541/fv_au node scripts/db-rebuild.mjs --check     # and the same for fv_au_c
export PGPORT=5541 PGHOST=127.0.0.1 PGUSER=postgres PG8000_PATH=<pg8000 folder>
PGDATABASE=fv_au python3 audio.py fingerprints   # only after changing a function body: rewrites the md5 lists
PGDATABASE=fv_au python3 audio.py                # every scenario; or name some: parts group send unsend race
PGDATABASE=fv_au_c python3 audio.py
DATABASE_URL=postgresql://postgres@127.0.0.1:5541/postgres \
  FV_DB_TEST_APPLY=migrations/2026120101_audio.sql,migrations/2026120102_audio_routes.sql,migrations/2026120104_audio_teacher.sql npm run test:db
```

Scenarios (`audio_scenarios.py`'s docstring says what each checks): `parts`, `group`, `send`, `unsend`, `feedback`, `link`, `teacher`, `isolation`, `removal`, `race`, `review` (the independent review's cases), `again` (Sent Again), `marks`, `apply`, `undo`. `race` runs two members of a group moving parts, sending and unsending, and a third student recording in the same class, at once, twenty rounds. `apply` also applies the teams file's two columns before and after these files and finds the same catalog but for the columns' places on the table.

Result on 2026-12-01, PostgreSQL 17.12 (Postgres.app), on databases rebuilt with `--check` from `main` at `fbb15dda` plus the plan: under ICU en-US **261 of 261**; under C **261 of 261** (after the review's fixes, Dec 1: every scenario in one run, and `parts` again after it met the new 3-uploading limit). `npm run test:db` with the three files and without them: every security rule test passed (the five tables seeded for both teachers; the four teacher functions ran as A and changed nothing of B's). Read-only on gradebook-prod, Dec 1: `audio-live-fingerprints.sql` no rows (again after the review's fixes); `audio-live-precheck.sql` only its two count rows (206 pieces, 15 write_log rows).

Not verified here: PostgREST's schema cache; Storage's own enforcement of the bucket's size and types and of the three policies (the harness's `storage.objects` is a stand-in with row security); the edge function on Supabase's runtime (its unit tests run under Node: `tests/student-submit-recording-routes.test.js`); a real browser recording through the routes.

What you accept by applying this: nothing changes for anyone until the edge function is deployed and an app with the recordings flag on is released. After that, students' recordings are kept in this project's storage, in Canada, as their photos are; a part stays until its student deletes it (once sent, until the sent recording goes), or its piece, student or class goes, or the class goes unopened for 365 days. A teacher reads only a part sent in a class of theirs. A comment at a moment counts as grading started, so the group can no longer Unsend. Deleting a student keeps a recording they sent onto a partner's work, with the teacher's comments. One student's uploads can never fill the class.
