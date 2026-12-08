-- Read-only post-check, after the apply for migrations/2026120805_quiz_types_finish.sql (2026-12-08).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('student_submit._quiz_questions(uuid,jsonb)', 'ecd2deb4726f41d8c61b8587f1e221fc'),
    ('student_submit._quiz_new_order(uuid)', '228c204183510957587d892752c0a4c5'),
    ('public.get_class_bundle(uuid,bigint)', 'f1a9e13f5b152e62feeda5f5fb3d934b'),
    ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'cd248a5baed76c86c268ff175f083533'),
    ('fv_private.quiz_unit_hidden(uuid)', 'ebe8b3bbe6ceffda94fe2ac1c5a140b3'),
    ('fv_private.quiz_spelled(text,jsonb)', 'ddfffc6748b06e74cef65b1df48b204b'),
    ('fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb)', '93318727292749165377bfeb14057068'),
    ('fv_private.quiz_on_paper(double precision)', '8add8efde6dbeb0137c88c6ce827f867'),
    ('fv_private.quiz_number_unit(text)', '4622e176234fdf37d7fa6cf6af8d1465'),
    ('fv_private.quiz_number_read(jsonb,jsonb)', 'f9654342018cfbbb21d237dcdfe9c302'),
    ('fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb)', 'bf8edcd224c3ff953b0a4e79543d90f7'),
    ('fv_private.quiz_key_touch()', '12378a8998248f5509d246ab46560d8a'),
    ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public.save_quiz(uuid,jsonb,uuid)', '7451c53dc2ab32a435431866e8b27353'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '0032aafee443fb255a08226dbe256fbe')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'grants: no visitor, teacher or service role may run the eight new functions or the two student helpers',
       case when not exists (
                select 1 from unnest(array['fv_private.quiz_unit_hidden(uuid)', 'fv_private.quiz_spelled(text,jsonb)',
                                           'fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb)', 'fv_private.quiz_key_touch()',
                                           'fv_private.quiz_on_paper(double precision)', 'fv_private.quiz_number_unit(text)',
                                           'fv_private.quiz_number_read(jsonb,jsonb)', 'fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb)',
                                           'student_submit._quiz_questions(uuid,jsonb)', 'student_submit._quiz_new_order(uuid)']) f(fn),
                              unnest(array['anon', 'authenticated', 'service_role']) r(role)
                 where has_function_privilege(r.role, f.fn, 'execute')) then 'ok' else 'NOT AS EXPECTED' end
union all select 'grants: a teacher may run get_class_bundle and set_quiz_accepted, a visitor may not',
       case when has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')
             and has_function_privilege('authenticated', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'execute')
             and not has_function_privilege('anon', 'public.get_class_bundle(uuid,bigint)', 'execute')
             and not has_function_privilege('anon', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'execute') then 'ok'
            else 'NOT AS EXPECTED' end
-- The edge function's own login (live only) keeps EXECUTE on the student's quiz routes, which call the replaced
-- helpers as their owner. Where the role does not exist (a rehearsal database) there is nothing to keep.
union all select 'grants: fv_student_submit may still run quiz and quiz_result',
       case when not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then 'ok'
            when has_function_privilege('fv_student_submit', 'student_submit.quiz(text,uuid,uuid,text,boolean)', 'execute')
             and has_function_privilege('fv_student_submit', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute') then 'ok'
            else 'NOT AS EXPECTED' end
union all select 'the trigger on quiz_key',
       case when (select count(*) from pg_trigger t
                   where t.tgrelid = 'public.quiz_key'::regclass and not t.tgisinternal and t.tgenabled = 'O'
                     and t.tgname = 'course_sync_cursor_quiz_key_gradebook'
                     and t.tgfoid = to_regprocedure('fv_private.quiz_key_touch()')) = 1 then 'ok'
            else 'NOT AS EXPECTED' end
union all select 'the trigger on a question''s body',
       case when (select count(*) from pg_trigger t
                   where t.tgrelid = 'public.quiz_question'::regclass and not t.tgisinternal and t.tgenabled = 'O'
                     and t.tgname = 'course_sync_cursor_quiz_question_body_gradebook'
                     and t.tgfoid = to_regprocedure('public._touch_course_sync_cursor_from_trigger()')) = 1 then 'ok'
            else 'NOT AS EXPECTED' end
union all select 'quiz_result is the only student_submit function that names the key',
       case when not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                              where n.nspname = 'student_submit' and p.proname <> 'quiz_result' and p.prokind in ('f', 'p')
                                and strpos(pg_get_functiondef(p.oid), 'quiz_key') > 0) then 'ok'
            else 'NOT AS EXPECTED' end;
