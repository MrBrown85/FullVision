-- Read-only fingerprint check for migrations/2026120601_revision_note_optional.sql (2026-12-06). Not yet run on
-- gradebook-prod as a file; the same md5s were read there on Dec 6 (all matched).
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. The first two are the ones the file patches; the rest read what_to_fix and pass it
-- through unchanged, which the pull request relies on. Run it with public on the search path (as Supabase's SQL
-- editor does): an md5 of pg_get_functiondef depends on it. The expected values were read on a database rebuilt from
-- the repo with scripts/db-rebuild.mjs --check, which proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '0f3cc087f25815ba377919f68b870f36'),
    ('public.set_revision_request(uuid,jsonb,uuid)', '6f9fb14cc1c8ced04cca7e0302c40b13'),
    ('public._revision_json(uuid)', '4ea85d4b58243fc0d6512b31ac6d165e'),
    ('public.list_course_feedback(uuid)', '7fbe6b367a0c28fd4dd2b894f0dc7711'),
    ('student_submit._rec_revision(uuid,uuid)', 'ad98585019e97d0100494eccbfa2ac42'),
    ('student_submit._rec_state(uuid,uuid,uuid[],jsonb)', '2d93efd08fe32dbfe0b87e3354faf085'),
    ('student_submit.feedback(text,uuid,text)', '73b78adc4b6661bc99ca0eaebf2e81bb')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
