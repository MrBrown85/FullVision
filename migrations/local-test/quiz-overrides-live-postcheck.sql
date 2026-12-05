-- Read-only post-check, after the apply for migrations/2026120501_quiz_overrides.sql (2026-12-05).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7'),
    ('public.save_quiz(uuid,jsonb,uuid)', 'b171e71680cf637a0a3631dea8af73e7'),
    ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e'),
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
    ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be'),
    ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
    ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b'),
    ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e'),
    ('public.confirm_quiz(uuid,jsonb,uuid)', 'f7eb9fca29dfd3780aa1eb63d39ba25e'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '4c24cd84522f1dcf9ddb3bfa1c599806'),
    ('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', '2ce2ba55fc43a4d312e5023b589a195b'),
    ('public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '4fa22174eb40a48a0630e1b2f05f662a'),
    ('public.set_quiz_question_for_everyone(uuid,text,uuid)', 'c40080474dd74123ff4d3247142ab784'),
    ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'one function of each new name',
       case when (select count(*) from pg_proc
                   where proname in ('review_quiz_answer', 'note_quiz_answer', 'set_quiz_question_for_everyone', 'set_quiz_accepted')) = 4
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'quiz_question.for_everyone: text, with its check',
       case when exists (select 1 from pg_attribute where attrelid = 'public.quiz_question'::regclass and attname = 'for_everyone'
                          and atttypid = 'text'::regtype and not attnotnull and not attisdropped)
             and exists (select 1 from pg_constraint where conrelid = 'public.quiz_question'::regclass and conname = 'quiz_question_for_everyone_check')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'quiz_key.accepted: jsonb, with its check',
       case when exists (select 1 from pg_attribute where attrelid = 'public.quiz_key'::regclass and attname = 'accepted'
                          and atttypid = 'jsonb'::regtype and not attnotnull and not attisdropped)
             and exists (select 1 from pg_constraint where conrelid = 'public.quiz_key'::regclass and conname = 'quiz_key_accepted_check')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'quiz_review: row security on, no policy, no client role may touch it',
       case when (select relrowsecurity from pg_class where oid = 'public.quiz_review'::regclass)
             and not exists (select 1 from pg_policy where polrelid = 'public.quiz_review'::regclass)
             and not has_table_privilege('anon', 'public.quiz_review', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.quiz_review', 'select, insert, update, delete')
             and not has_table_privilege('service_role', 'public.quiz_review', 'select, insert, update, delete')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'a teacher may run the four new functions; a visitor and the service role may not',
       case when (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                                  and not has_function_privilege('service_role', f, 'execute'))
                    from unnest(array['public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
                                      'public.set_quiz_question_for_everyone(uuid,text,uuid)', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)']) f)
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'the student page may still run quiz_result; a teacher and a visitor may not',
       case when has_function_privilege('service_role', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
             and not has_function_privilege('authenticated', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
             and not has_function_privilege('anon', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
             and (not exists (select 1 from pg_roles where rolname = 'fv_student_submit')
                  or has_function_privilege('fv_student_submit', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute'))
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'no student_submit function but quiz_result names quiz_key or quiz_review',
       case when not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                              where n.nspname = 'student_submit' and p.proname <> 'quiz_result' and p.prokind in ('f', 'p')
                                and (strpos(pg_get_functiondef(p.oid), 'quiz_key') > 0 or strpos(pg_get_functiondef(p.oid), 'quiz_review') > 0))
            then 'ok' else 'NOT AS EXPECTED' end
-- Meaningful only right after the apply: once teachers use the card these rows read NOT AS EXPECTED, as they should.
union all select 'no override, note, dropped question or accepted answer yet',
       case when not exists (select 1 from public.quiz_review)
             and not exists (select 1 from public.quiz_key where accepted is not null)
             and not exists (select 1 from public.quiz_question where for_everyone is not null)
            then 'ok' else 'NOT AS EXPECTED' end;
