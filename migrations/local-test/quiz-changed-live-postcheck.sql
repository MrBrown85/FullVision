-- Read-only post-check, after the apply for migrations/2026120901_quiz_changed_while_writing.sql (2026-12-09).
-- SELECTs only. Every row says ok. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, after_md5) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)', 'a19e744cb9fc03bb26fb84a8ab6f71a2'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', 'f45a35d6dd85b1b1c0261b377665365a'),
    ('public.list_quiz_tries(uuid)', 'cbd3dd99631ef1edce26b9b70dbfc51d'),
    ('student_submit._quiz_questions(uuid,jsonb)', 'd6d95110d58e1bdabee736d4bb9e5457'),
    ('public.save_quiz(uuid,jsonb,uuid)', '7451c53dc2ab32a435431866e8b27353'),
    ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'cd248a5baed76c86c268ff175f083533'),
    ('public.set_quiz_question_for_everyone(uuid,text,uuid)', 'bf5e7f9eff36a09e330e5fe3ff8fa3b8'),
    ('fv_private.quiz_unit_hidden(uuid)', 'ebe8b3bbe6ceffda94fe2ac1c5a140b3'),
    ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
    ('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', '4adcd313f4839af851fc514729ff7e96'),
    ('student_submit.quiz_send(text,uuid,uuid,text)', 'bdbf749a3debbbb67c8e70c42afdd05f'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '0032aafee443fb255a08226dbe256fbe')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || sig as check,
       case when md5(pg_get_functiondef(to_regprocedure(sig))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(sig))), 'absent') end as value
  from want
union all select 'the six-argument quiz_save is gone',
       case when to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)') is null then 'ok' else 'NOT AS EXPECTED' end
union all select 'columns: quiz_question.version integer not null default 1, quiz_answer.version integer, quiz_attempt.changed_at_send and versions_shown jsonb',
       case when (select string_agg(a.attrelid::regclass::text || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || ' '
                                    || a.attnotnull::text || ' ' || coalesce(pg_get_expr(d.adbin, d.adrelid), '-'), ', '
                                    order by a.attrelid::regclass::text collate "C")
                    from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                   where ((a.attrelid in ('public.quiz_question'::regclass, 'public.quiz_answer'::regclass) and a.attname = 'version')
                          or (a.attrelid = 'public.quiz_attempt'::regclass and a.attname in ('changed_at_send', 'versions_shown'))) and not a.attisdropped)
                 = 'quiz_answer.version integer false -, quiz_attempt.changed_at_send jsonb false -, quiz_attempt.versions_shown jsonb false -, quiz_question.version integer true 1'
            then 'ok' else 'NOT AS EXPECTED' end
union all select 'triggers: the four, each on its table',
       case when (select count(*) from pg_trigger t
                   where (t.tgname = 'quiz_question_seen' and t.tgrelid = 'public.quiz_question'::regclass)
                      or (t.tgname = 'quiz_key_unit_seen' and t.tgrelid = 'public.quiz_key'::regclass)
                      or (t.tgname = 'quiz_passage_seen' and t.tgrelid = 'public.quiz_passage'::regclass)
                      or (t.tgname = 'quiz_attempt_sent' and t.tgrelid = 'public.quiz_attempt'::regclass)) = 4 then 'ok' else 'NOT AS EXPECTED' end
union all select 'grants: only the service role may run quiz_save (fv_student_submit, live only, left out)',
       case when (select coalesce(string_agg(case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end, ','
                                             order by a.grantee), '')
                    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   where p.oid = to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)')
                     and a.grantee <> p.proowner
                     and (a.grantee = 0 or a.grantee::regrole::text <> 'fv_student_submit')) = 'service_role'
            then 'ok' else 'NOT AS EXPECTED' end
-- The edge function's own login (live only) must run the new quiz_save, and keeps quiz (create or replace keeps
-- grants). Where the role does not exist (a rehearsal database) there is nothing to keep.
union all select 'grants: fv_student_submit may run quiz_save and quiz',
       case when not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then 'ok'
            when has_function_privilege('fv_student_submit', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)', 'execute')
             and has_function_privilege('fv_student_submit', 'student_submit.quiz(text,uuid,uuid,text,boolean)', 'execute') then 'ok'
            else 'NOT AS EXPECTED' end
union all select 'grants: a teacher may run list_quiz_tries, a visitor may not',
       case when has_function_privilege('authenticated', 'public.list_quiz_tries(uuid)', 'execute')
             and not has_function_privilege('anon', 'public.list_quiz_tries(uuid)', 'execute') then 'ok' else 'NOT AS EXPECTED' end
union all select 'grants: no one but the owner may run the seven helpers',
       case when not exists (select 1 from unnest(array['fv_private.quiz_question_seen()', 'fv_private.quiz_key_unit_seen()',
                                                         'fv_private.quiz_passage_seen()', 'fv_private.quiz_try_changed(uuid)',
                                                         'fv_private.quiz_try_sent()', 'fv_private.quiz_shown_body(uuid,text,jsonb)',
                                                         'fv_private.quiz_seen(text,jsonb,jsonb)']) f(fn)
                              where has_function_privilege('anon', f.fn, 'execute') or has_function_privilege('authenticated', f.fn, 'execute')
                                 or has_function_privilege('service_role', f.fn, 'execute')) then 'ok' else 'NOT AS EXPECTED' end;
