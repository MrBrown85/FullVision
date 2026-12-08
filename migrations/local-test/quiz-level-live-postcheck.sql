-- Read-only post-check, after the apply for migrations/2026120803_quiz_level.sql (2026-12-08).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.confirm_quiz(uuid,jsonb,uuid)', '332a220a1e9b58ea2968b6ca7879438a'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'de08171506b08e15efb7b72a81a002fe'),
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
            then 'ok' else 'NOT AS EXPECTED' end
-- The edge function's own login (live only) keeps EXECUTE on quiz_result: create or replace keeps grants. Where the
-- role does not exist (a rehearsal database) there is nothing to keep.
union all select 'grants: fv_student_submit may still run quiz_result',
       case when not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then 'ok'
            when has_function_privilege('fv_student_submit', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute') then 'ok'
            else 'NOT AS EXPECTED' end;
