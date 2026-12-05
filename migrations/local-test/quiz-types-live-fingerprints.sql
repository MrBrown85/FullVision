-- Read-only fingerprint check for migrations/2026120506_quiz_types.sql (2026-12-05). Not yet run on gradebook-prod.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means every one
-- matches, byte for byte. Run it with public on the search path (as Supabase's SQL editor does): an md5 of
-- pg_get_functiondef depends on it. The expected values are migrations/baseline/function-md5.txt's, read again on a
-- database rebuilt from the repo with scripts/db-rebuild.mjs --check.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4'),
    ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
    ('student_submit._quiz_new_order(uuid)', '60094583822902bdafa8b0623942e9ef'),
    ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b'),
    ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be'),
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '106de8942ce40ccc9d51c35d2e4e328a'),
    ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e'),
    ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97'),
    ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
