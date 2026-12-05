-- Read-only pre-check, before the apply for migrations/2026120501_quiz_overrides.sql (2026-12-05).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets; it changes none of them). Only count rows means ready. Run it with public on the
-- search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- What the file calls, patches or relies on, as live has them (md5 of pg_get_functiondef).
    -- FINGERPRINTS-BEGIN precheck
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
    ('fv_private.quiz_json(uuid)', 'c1d41659890c23cb02d0f517cd5c037d'),
    ('public.list_quiz_tries(uuid)', 'e929cbfe0aa1130741bd2b3af1615a2d'),
    ('public.confirm_quiz(uuid,jsonb,uuid)', 'ee23f2910b1484f18a41ea76b08f0846'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '30ae0744d9bc53043e6df40dbee5274c')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'a function of a new name is already there', p.oid::regprocedure::text
      from pg_proc p
     where p.proname in ('review_quiz_answer', 'note_quiz_answer', 'set_quiz_question_for_everyone', 'set_quiz_accepted')
    union all
    select 'public.quiz_review is already there', 'yes' where to_regclass('public.quiz_review') is not null
    union all
    select 'public.quiz_question columns', coalesce(s, 'absent')
      from (select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum) as s
              from pg_attribute where attrelid = to_regclass('public.quiz_question') and attnum > 0 and not attisdropped) t
     where s is distinct from 'id uuid not null, assessment_id uuid not null, position integer, kind text not null, prompt text not null, choices jsonb, multiple boolean not null, points numeric not null, tag_id uuid, archived_at timestamp with time zone, created_at timestamp with time zone not null, updated_at timestamp with time zone not null'
    union all
    select 'public.quiz_key columns', coalesce(s, 'absent')
      from (select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum) as s
              from pg_attribute where attrelid = to_regclass('public.quiz_key') and attnum > 0 and not attisdropped) t
     where s is distinct from 'question_id uuid not null, answer jsonb, tolerance numeric, why text'
    union all
    select 'public.quiz_attempt columns', coalesce(s, 'absent')
      from (select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum) as s
              from pg_attribute where attrelid = to_regclass('public.quiz_attempt') and attnum > 0 and not attisdropped) t
     where s is distinct from 'id uuid not null, assessment_id uuid not null, enrollment_id uuid not null, try integer not null, question_order jsonb, started_at timestamp with time zone, sent_at timestamp with time zone, reopened_at timestamp with time zone, marked jsonb, marked_at timestamp with time zone, created_at timestamp with time zone not null'
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own the quiz tables and quiz_result', current_user::text
     where (select relowner from pg_class where oid = 'public.quiz_question'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or (select relowner from pg_class where oid = 'public.quiz_key'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or (select proowner from pg_proc where oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))
           is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    -- What the file meets. It changes none of these rows.
    select 'count: quiz questions (each gets for_everyone null)', (select count(*) from public.quiz_question)::text
    union all
    select 'count: answer keys (each gets accepted null)', (select count(*) from public.quiz_key)::text
    union all
    select 'count: sent tries', (select count(*) from public.quiz_attempt where sent_at is not null)::text
    union all
    -- Notes the released app wrote through mark_quiz_answer (quiz_answer.note): never shown to a student, before
    -- or after this file. The released app sends none (it always sends null).
    select 'count: answers with an old note (quiz_answer.note)', (select count(*) from public.quiz_answer where note is not null)::text
    union all
    select 'count: confirmed markings', (select count(*) from public.quiz_attempt where marked is not null)::text
)
select * from checks order by check_name collate "C", value collate "C";
