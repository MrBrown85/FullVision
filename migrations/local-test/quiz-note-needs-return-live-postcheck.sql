-- Read-only post-check, after the apply for migrations/2026120505_quiz_note_needs_return.sql (2026-12-05).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
select 'fingerprint ' || v.sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(v.sig))) = v.after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(v.sig))), 'absent') end as value
  from (values
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '3c58d43e878481c65c64ec27b61b1ec1'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'cc857da0800cce5904b570e291db03a4')
  ) as v(sig, after_md5)
union all select 'a teacher may run note_quiz_answer; a visitor may not',
       case when has_function_privilege('authenticated', 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', 'execute')
             and not has_function_privilege('anon', 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end;
