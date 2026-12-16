-- Read-only fingerprint check for migrations/2026121606_student_note_newer_wins.sql (2026-12-16). Not yet run on
-- gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. They are the functions the file calls or relies on, and upsert_note and delete_note,
-- which it leaves beside the new one. Run it with public on the search path (as Supabase's SQL editor does): an md5
-- of pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo with
-- scripts/db-rebuild.mjs --check, which proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
    ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
    ('public.upsert_note(uuid,text,uuid)', '765184040461474bda28769d7d9131e4'),
    ('public.delete_note(uuid)', 'd0ed8d4155433f12c3eefd1a4a7762d4')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
