-- Read-only fingerprint check for migrations/2026121501_idempotency_keys_seven.sql (2026-12-15). Not yet run on
-- gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. The first seven are the ones the file replaces; the last two are the idempotency
-- helpers it calls. Run it with public on the search path (as Supabase's SQL editor does): an md5 of
-- pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo with
-- scripts/db-rebuild.mjs --check, which proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.save_term_rating(uuid,integer,jsonb)', '007074d658bae37e5c732e5c9b2bae67'),
    ('public.save_report_config(uuid,jsonb,text)', '76935688bbcb3d03bb6161a7beb8b02a'),
    ('public.update_course(uuid,jsonb)', '3d391cf6046f55d0079dcf8b6bb590b1'),
    ('public.upsert_goal(uuid,uuid,text)', 'b7f9c91b2de19909b69ac248a8b6ee9c'),
    ('public.upsert_core_self_assessment(uuid,text,text,integer,text,text)', 'e47429ffb5f8423810a384f493565a46'),
    ('public.upsert_reflection(uuid,uuid,text,integer)', 'af5edcf362c45bb2c2a26f7c712546a4'),
    ('public.save_term_attendance(uuid,integer,integer,integer)', '7d3e45e3d5294cd37d384389ad3d65de'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
