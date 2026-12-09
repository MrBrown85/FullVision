-- Read-only fingerprint check for migrations/2026120902_quiz_picture_sweep.sql (2026-12-08).
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. Run it with public on the search path (as Supabase's SQL editor does): an md5 of
-- pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo
-- (scripts/db-rebuild.mjs --check). None is changed by 2026120901.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public._photo_log(uuid,text,integer,jsonb)', '53859922b32f0e4f2da95052edc130e2'),
    ('public._quiz_picture_removed()', '753430c306d8a145ff4e5df697ed2642'),
    ('public._quiz_picture_path(uuid,uuid,uuid,text)', 'beedb8f04c87569ba6ce38491332da12'),
    ('public._quiz_picture_bucket()', '1cbb96831723870e73d8a40832a2cd74'),
    ('public.photo_lifecycle_nightly()', '18251ff27e181b468803616208e46931')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
