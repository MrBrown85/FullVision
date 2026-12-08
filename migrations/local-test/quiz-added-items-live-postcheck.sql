-- Read-only post-check, after the apply for migrations/2026120702_quiz_added_items.sql (2026-12-07).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'f9db4df40fe4c349eeca8c96ba26e911'),
    ('student_submit._quiz_new_order(uuid)', '8303f7bac78e3026473a56e7e9de7929'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'grants: only the service role may run quiz_save, and no one but the owner _quiz_questions (fv_student_submit, live only, left out)',
       case when (select coalesce(string_agg(p.proname || ':' || case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end, ','
                                             order by p.proname collate "C"), '')
                    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   where p.oid in (to_regprocedure('student_submit._quiz_questions(uuid,jsonb)'),
                                   to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'))
                     and a.grantee <> p.proowner
                     and (a.grantee = 0 or a.grantee::regrole::text <> 'fv_student_submit')) = 'quiz_save:service_role'
            then 'ok' else 'NOT AS EXPECTED' end;
