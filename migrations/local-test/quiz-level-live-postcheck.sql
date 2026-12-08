-- Read-only post-check, after the apply for migrations/2026120802_quiz_level.sql (2026-12-08).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.confirm_quiz(uuid,jsonb,uuid)', '06ab90c56347cd27aa8c84c5b78e15ea'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'c55cc4a474d79165f71ae5a5cfde3ae0'),
    ('public.level_quiz_answer(uuid,uuid,integer,uuid)', '2eb83e0132ab87da65451793aad0bae5'),
    ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
    ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
    ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
    ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'grants: a teacher may run confirm_quiz, a visitor may not',
       case when has_function_privilege('authenticated', 'public.confirm_quiz(uuid,jsonb,uuid)', 'execute')
             and not has_function_privilege('anon', 'public.confirm_quiz(uuid,jsonb,uuid)', 'execute') then 'ok'
            else 'NOT AS EXPECTED' end
union all select 'grants: only the service role may run quiz_result (fv_student_submit, live only, left out)',
       case when (select coalesce(string_agg(case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end, ','
                                             order by a.grantee), '')
                    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   where p.oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)')
                     and a.grantee <> p.proowner
                     and (a.grantee = 0 or a.grantee::regrole::text <> 'fv_student_submit')) = 'service_role'
            then 'ok' else 'NOT AS EXPECTED' end;
