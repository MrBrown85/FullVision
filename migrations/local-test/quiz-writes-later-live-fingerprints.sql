-- Read-only fingerprint check for migrations/2026120801_quiz_writes_later.sql (2026-12-08). Run on gradebook-prod
-- read-only on 2026-12-08: no rows.
-- ONE select, catalog only (pg_proc and pg_get_functiondef; no row of any table is read). It returns ONLY the
-- functions whose live definition differs from the one the file was built and tested against: no rows means
-- every one matches, byte for byte. Run it with public on the search path (as Supabase's SQL editor does): an
-- md5 of pg_get_functiondef depends on it. The expected values were read on a database rebuilt from the repo
-- (scripts/db-rebuild.mjs --check) with 2026120702 applied, as live has it.
select v.sig, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') as live
  from (values
    -- FINGERPRINTS-BEGIN live
    ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._term_last_day(jsonb,date)', '34b133733b06360dbb295ecb19a8ae9d'),
    ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.get_class_bundle(uuid,bigint)', '34f907b4d3dc6f442f37e4f82267fd55'),
    ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
    ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
    ('student_submit.quiz_list(text,uuid,text)', '51453e03b4293ff17eb598ab653dc0f2'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22'),
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'f9db4df40fe4c349eeca8c96ba26e911'),
    ('student_submit.quiz_send(text,uuid,uuid,text)', 'ebd17424915013d30d69e83c50f1f7de')
    -- FINGERPRINTS-END
  ) as v(sig, expected)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') is distinct from v.expected
 order by v.sig collate "C";
