-- Read-only fingerprint check for migrations/2026121001_bulletin_kind_and_files.sql (2026-12-09).
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. Run it with public on the search path (as Supabase's SQL editor does): an md5 of
-- pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo
-- (scripts/db-rebuild.mjs --check): every function the file calls, relies on or patches.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
    ('fv_private.bulletin_json(uuid)', 'a9ff292bcbce828af1020e58a5dae1c1'),
    ('fv_private.bulletin_audience(uuid)', '0cd8d6cc98739a5b53af1916ac0d0be3'),
    ('fv_private.bulletin_pinned_now(boolean,date,text)', '3d68484d7051fd8f380fe2a84c401546'),
    ('fv_private.bulletin_file_path(uuid,uuid,integer)', '382dc77b5c162295891790d42fb13763'),
    ('fv_private.bulletin_file_path_parts(text)', '91ebfc1cf60827326b6b56db3bca3d66'),
    ('fv_private.bulletin_file_upload_allowed(text)', '8a17cc9d6971e5d3e9dc8e3e8975c8aa'),
    ('fv_private.bulletin_file_read_allowed(text)', 'a7ac859897b34bceedc19e79bec0db1d'),
    ('fv_private.bulletin_file_removed()', 'f5d9ff024d8f189564993de228d302b0'),
    ('public.post_bulletin(uuid,jsonb,jsonb,uuid)', 'b383dee60c48bea8edf769bdfd2a4a41'),
    ('public.list_bulletins(uuid)', 'fc94d54275b68e231365361c0ba2815a'),
    ('public.delete_bulletin(uuid,uuid)', '8e7cca634add4151e773ac344b8d1331'),
    ('student_submit.bulletins(text,uuid,text)', '4753e0fa8727403e1311be6c224fd025'),
    ('student_submit.bulletin_file_links(text,uuid,uuid,text)', '5e93daec794c4f5f5b936c385e4905ca'),
    ('student_submit._bulletin_visible(uuid,uuid)', 'cab9dc514218ac1839b112895e2baa11'),
    ('fv_private.bulletin_patched(bulletin,jsonb,boolean)', 'c89216a349964fc16d39033a365ccaf6'),
    ('public.edit_bulletin(uuid,jsonb,uuid)', '5583fb3f7d1191e57e439870646ba6e7'),
    ('public.finish_bulletin_file(uuid,uuid)', '5ff81d27ecf035324eaf5782a899d8f9'),
    ('fv_private.bulletin_drop_expired(uuid)', '387a8b7f2cdbdd200903a12664e4f8a4')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
