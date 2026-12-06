-- Read-only post-check, after the apply for migrations/2026120506_quiz_types.sql (2026-12-05).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22'),
    ('public.save_quiz(uuid,jsonb,uuid)', '120f34d32d38203d2259d8df0078afe4'),
    ('student_submit._quiz_new_order(uuid)', '8303f7bac78e3026473a56e7e9de7929'),
    ('fv_private.quiz_json(uuid)', 'dba6b553b4da4593c86be7f712101ea2'),
    ('student_submit._quiz_questions(uuid,jsonb)', 'c2695cc7d4f7a6f3f595388fdb36eaa0'),
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '54ac030fb8bc5a774f70d5a29a6387c3'),
    ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '820c0e796b988a98e6a4a1f4918c369e'),
    ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'a8480533e9755f21fcfd3c099206d16f'),
    ('public.list_quiz_tries(uuid)', 'f74c48af8efd2dc251bbd4b7d43d9a1e'),
    ('public.level_quiz_answer(uuid,uuid,integer,uuid)', '2eb83e0132ab87da65451793aad0bae5'),
    ('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', '4adcd313f4839af851fc514729ff7e96')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'the new columns and their checks',
       case when (select count(*) from pg_attribute where not attisdropped and (attrelid, attname, atttypid) in (
                    ('public.quiz_question'::regclass, 'body', 'jsonb'::regtype), ('public.quiz_question'::regclass, 'passage_id', 'uuid'::regtype),
                    ('public.quiz_key'::regclass, 'rules', 'jsonb'::regtype), ('public.quiz_answer'::regclass, 'given_level', 'smallint'::regtype))) = 4
             and (select count(*) from pg_constraint where conname in ('quiz_question_body_check', 'quiz_question_passage_fkey',
                    'quiz_key_rules_check', 'quiz_answer_given_level_check')) = 4
             and pg_get_constraintdef((select oid from pg_constraint where conrelid = 'public.quiz_question'::regclass
                                                                     and conname = 'quiz_question_kind_check')) like '%order%'
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'quiz_passage: row security on, no policy, no client role may touch it',
       case when (select relrowsecurity from pg_class where oid = 'public.quiz_passage'::regclass)
             and not exists (select 1 from pg_policy where polrelid = 'public.quiz_passage'::regclass)
             and not has_table_privilege('anon', 'public.quiz_passage', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.quiz_passage', 'select, insert, update, delete')
             and not has_table_privilege('service_role', 'public.quiz_passage', 'select, insert, update, delete')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'a teacher may run level_quiz_answer; a visitor and the service role may not',
       case when has_function_privilege('authenticated', 'public.level_quiz_answer(uuid,uuid,integer,uuid)', 'execute')
             and not has_function_privilege('anon', 'public.level_quiz_answer(uuid,uuid,integer,uuid)', 'execute')
             and not has_function_privilege('service_role', 'public.level_quiz_answer(uuid,uuid,integer,uuid)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'no client role may run quiz_answer_of',
       case when not has_function_privilege('authenticated', 'fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', 'execute')
             and not has_function_privilege('anon', 'fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', 'execute')
             and not has_function_privilege('service_role', 'fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'the student page may still run quiz_save; a teacher and a visitor may not',
       case when has_function_privilege('service_role', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'execute')
             and not has_function_privilege('authenticated', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'execute')
             and not has_function_privilege('anon', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'execute')
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'no student_submit function but quiz_result names quiz_key',
       case when not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                              where n.nspname = 'student_submit' and p.proname <> 'quiz_result' and p.prokind in ('f', 'p')
                                and strpos(pg_get_functiondef(p.oid), 'quiz_key') > 0)
            then 'ok' else 'NOT AS EXPECTED' end;
