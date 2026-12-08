-- Read-only pre-check, before the apply of migrations/2026120801_quiz_writes_later.sql (2026-12-08).
-- SELECTs only, catalog only. It returns the rows that differ from what the file was written and tested against.
-- No rows means ready. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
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
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'a table named quiz_write_later is already there', 'quiz_write_later'
     where to_regclass('public.quiz_write_later') is not null
    union all
    select 'a function the file makes is already there', p.oid::regprocedure::text
      from pg_proc p
     where p.proname = 'set_quiz_write_later'
        or (p.proname = '_quiz_window' and p.pronamespace = 'student_submit'::regnamespace and p.pronargs <> 2)
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own the functions it patches and the quiz table', current_user::text
     where exists (select 1 from pg_proc p
                    where p.oid in (select to_regprocedure(w.sig) from want w)
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
        or (select relowner from pg_class where oid = to_regclass('public.quiz'))
               is distinct from (select oid from pg_roles where rolname = current_user)
)
select * from checks order by check_name collate "C", value collate "C";
