-- Read-only fingerprint check for migrations/2026121601_newer_change_wins.sql (2026-12-16). Not yet run on
-- gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every
-- one matches, byte for byte. The first six are the ones the file replaces (as 2026121501 left them); then the two
-- read functions it replaces in place; then the functions it calls or relies on. Run it with public on the search
-- path (as Supabase's SQL editor does): an md5 of pg_get_functiondef depends on it. The expected values were read on a
-- database rebuilt from the repo with scripts/db-rebuild.mjs --check, which proves it equal to migrations/baseline/.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.upsert_goal(uuid,uuid,text,uuid)', 'c4c2f407c50c816c0d6fd874ba6a3503'),
    ('public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'c019fde1b7c57cee556427063bf1e031'),
    ('public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'eb04b16bc2a1abe99bc67c8eda63d4c8'),
    ('public.save_report_config(uuid,jsonb,text,uuid)', '64e06df136b44696455ff215eb8714bb'),
    ('public.save_term_rating(uuid,integer,jsonb,uuid)', '93c4268142993cc02faa11f6e74b2e70'),
    ('public.save_term_attendance(uuid,integer,integer,integer,uuid)', '30fce7ae2f0bcfb3d2ef0726e44f8924'),
    ('public.list_course_core_self_assessments(uuid)', '395341fe366b06dc7268426062a304b8'),
    ('public.list_course_goal_dates(uuid)', 'c79450f6c6f57ba2464fc883b4c3cf38'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d'),
    ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
    ('public._touch_course_sync_cursor_from_trigger()', '225aac90e5534c2826298d084e77991c'),
    ('student_submit.answer(text,uuid,uuid,jsonb,text)', '342ecc1d9858264f8f4b420b9934c38d')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
