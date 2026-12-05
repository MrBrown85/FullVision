-- Read-only post-check, after the apply for migrations/2026120503_quiz_notes_wait.sql (2026-12-05).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
select 'fingerprint ' || v.sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(v.sig))) = v.after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') end as value
  from (values
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4')
  ) as v(sig, after_md5)
union all select 'the student page may still run quiz_result; a teacher and a visitor may not',
       case when has_function_privilege('service_role', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
             and not has_function_privilege('authenticated', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
             and not has_function_privilege('anon', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
             and (not exists (select 1 from pg_roles where rolname = 'fv_student_submit')
                  or has_function_privilege('fv_student_submit', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute'))
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'quiz_result is stable',
       case when (select provolatile from pg_proc where oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)')) = 's'
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'no student_submit function but quiz_result names quiz_key or quiz_review',
       case when not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                              where n.nspname = 'student_submit' and p.proname <> 'quiz_result' and p.prokind in ('f', 'p')
                                and (strpos(pg_get_functiondef(p.oid), 'quiz_key') > 0 or strpos(pg_get_functiondef(p.oid), 'quiz_review') > 0))
            then 'ok' else 'NOT AS EXPECTED' end;
