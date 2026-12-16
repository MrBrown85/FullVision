-- Read-only fingerprint check for migrations/2026121605_term_rating_ie_date_to_approve.sql (2026-12-16). Not yet
-- run on gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. The first is the one the file changes (as 2026121601 left it); then the functions it
-- calls. Run it with public on the search path (as Supabase's SQL editor does): an md5 of pg_get_functiondef depends
-- on it. The expected values were read on a database rebuilt from the repo with scripts/db-rebuild.mjs --check,
-- which proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', '20b0f9f312c2465a6e143a220ba8fae4'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d'),
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
    ('fv_private.newer_wins_since()', '09ecb1d0ec3c788bf2003344ba626e87')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
