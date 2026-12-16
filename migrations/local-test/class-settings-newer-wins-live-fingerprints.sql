-- Read-only fingerprint check for migrations/2026121607_class_settings_newer_wins.sql (2026-12-16). Not yet run on gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. First the one the file replaces; then the functions it calls or relies on (2026121601's clock among them).
-- Run it with public on the search path (as Supabase's SQL editor does): an md5 of pg_get_functiondef depends on it.
-- The expected values were read on a database rebuilt from the repo with scripts/db-rebuild.mjs --check, which
-- proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.update_course(uuid,jsonb,uuid)', 'd3395f642adf6bab91793182b5f099d9'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
