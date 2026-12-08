-- Read-only pre-check, before the apply for migrations/2026120506_quiz_types.sql (2026-12-05).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets; it changes none of them). Only count rows means ready. Run it with public on the search
-- path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- What the file calls, replaces or patches, as live has them (md5 of pg_get_functiondef).
    -- FINGERPRINTS-BEGIN precheck
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit._quiz_window(uuid,uuid)', '10572e581a47d50642bad04d30cc1717'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean)', '0746b4af4f1cadd75b86cc20f49931d3'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '214618207d5f941083f2661864e69d22'),
    ('public.save_quiz(uuid,jsonb,uuid)', '412d387d0faec274502ac7100ef9180e'),
    ('student_submit._quiz_new_order(uuid)', '60094583822902bdafa8b0623942e9ef'),
    ('fv_private.quiz_json(uuid)', '1c8599062880527b4a8ad9abd4bb7b2b'),
    ('student_submit._quiz_questions(uuid,jsonb)', '774274b707ad660b1d3f2d023edf13be'),
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', '106de8942ce40ccc9d51c35d2e4e328a'),
    ('public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)', '1222e55ae9915bc81c6194abb8b9050e'),
    ('public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', '53bb673558885d4e7ac2208637275e97'),
    ('public.list_quiz_tries(uuid)', '78f60342e82639073b9a30eb9d9ab44e')
    -- FINGERPRINTS-END
),
cols(t, want) as (values
    ('public.quiz_question', 'id uuid not null, assessment_id uuid not null, position integer, kind text not null, prompt text not null, choices jsonb, multiple boolean not null, points numeric not null, tag_id uuid, archived_at timestamp with time zone, created_at timestamp with time zone not null, updated_at timestamp with time zone not null, for_everyone text'),
    ('public.quiz_key', 'question_id uuid not null, answer jsonb, tolerance numeric, why text, accepted jsonb'),
    ('public.quiz_answer', 'attempt_id uuid not null, question_id uuid not null, assessment_id uuid not null, answer jsonb not null, saved_at timestamp with time zone not null, given_points numeric, note text')
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'a function named level_quiz_answer or quiz_answer_of is already there', p.oid::regprocedure::text
      from pg_proc p where p.proname in ('level_quiz_answer', 'quiz_answer_of')
    union all
    select 'public.quiz_passage is already there', 'yes' where to_regclass('public.quiz_passage') is not null
    union all
    select c.t || ' columns', coalesce(s, 'absent')
      from cols c, lateral (select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum) as s
                              from pg_attribute where attrelid = to_regclass(c.t) and attnum > 0 and not attisdropped) x
     where s is distinct from c.want
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own the quiz tables and quiz_save', current_user::text
     where (select relowner from pg_class where oid = 'public.quiz_question'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or (select relowner from pg_class where oid = 'public.quiz_key'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or (select relowner from pg_class where oid = 'public.quiz_answer'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or (select proowner from pg_proc where oid = to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'))
           is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    -- What the file meets. It changes none of these rows.
    select 'count: quiz questions (each gets body and passage_id null; every one passes the widened checks)', (select count(*) from public.quiz_question)::text
    union all
    select 'count: answer keys (each gets rules null)', (select count(*) from public.quiz_key)::text
    union all
    select 'count: answers (each gets given_level null)', (select count(*) from public.quiz_answer)::text
)
select * from checks order by check_name collate "C", value collate "C";
