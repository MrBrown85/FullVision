-- Read-only pre-check, before the apply for migrations/2026120901_quiz_changed_while_writing.sql (2026-12-09).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets). Only the count rows mean ready. Run it with public on the search path, as Supabase's
-- SQL tools do: an md5 of pg_get_functiondef depends on it.
with want(sig, md5) as (values
    -- The four functions the file replaces or patches, as live has them (md5 of pg_get_functiondef), and those it
    -- relies on and leaves alone: the only writer of a question, a key and a passage (save_quiz), what quiz_save
    -- calls, what quiz calls, and the student's other quiz functions, which read no version.
    -- FINGERPRINTS-BEGIN precheck
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'a4df6f6d689772ffa0a2e3e111aa7957'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '606955fa0f0010656eabbd8eb187c4c6'),
    ('public.list_quiz_tries(uuid)', '39e2c292575b577a47640efe4414a681'),
    ('student_submit._quiz_questions(uuid,jsonb)', 'ecd2deb4726f41d8c61b8587f1e221fc'),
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
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own quiz_save, quiz, _quiz_questions and list_quiz_tries', current_user::text
     where exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'),
                                    to_regprocedure('student_submit.quiz(text,uuid,uuid,text,boolean)'),
                                    to_regprocedure('public.list_quiz_tries(uuid)'),
                                    to_regprocedure('student_submit._quiz_questions(uuid,jsonb)'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
    union all
    select 'quiz_save is not one function', count(*)::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'student_submit' and p.proname = 'quiz_save'
    having count(*) <> 1
    union all
    select 'a column of the file''s is there already', a.attrelid::regclass::text || '.' || a.attname
      from pg_attribute a
     where ((a.attrelid in ('public.quiz_question'::regclass, 'public.quiz_answer'::regclass) and a.attname = 'version')
            or (a.attrelid = 'public.quiz_attempt'::regclass and a.attname in ('changed_at_send', 'versions_shown'))) and not a.attisdropped
    union all
    select 'a trigger of the file''s name is there already', t.tgname::text
      from pg_trigger t where t.tgname in ('quiz_question_seen', 'quiz_key_unit_seen', 'quiz_passage_seen', 'quiz_attempt_sent')
    union all
    -- What the file meets: every question reads version 1 and every answer none (read as 1), so nothing shows until a
    -- teacher changes a question after the apply.
    select 'count: questions (each reads version 1)', (select count(*) from public.quiz_question)::text
    union all
    select 'count: open tries with an answer (their answers read version 1)',
           (select count(distinct a.attempt_id) from public.quiz_answer a join public.quiz_attempt t on t.id = a.attempt_id
             where t.sent_at is null)::text
)
select * from checks order by check_name collate "C", value collate "C";
