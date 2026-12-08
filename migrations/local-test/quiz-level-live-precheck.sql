-- Read-only pre-check, before the apply for migrations/2026120803_quiz_level.sql (2026-12-08).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- row (what the file meets). Only the count row means ready. Run it with public on the search path, as Supabase's
-- SQL tools do: an md5 of pg_get_functiondef depends on it.
with want(sig, md5) as (values
    -- The two functions the file changes, as live has them (md5 of pg_get_functiondef), and those it relies on and
    -- leaves alone: what gives a level (level_quiz_answer), the grade's copy quiz_result reads the marking from, and
    -- what quiz_result calls.
    -- FINGERPRINTS-BEGIN precheck
    ('public.confirm_quiz(uuid,jsonb,uuid)', '33a12ff2fb7aedb0174eb78a951365ce'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', '236b911d6dc093d59df5dee7d13b1075'),
    ('public.level_quiz_answer(uuid,uuid,integer,uuid)', '2eb83e0132ab87da65451793aad0bae5'),
    ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
    ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
    ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
    ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a')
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
    select 'the role running this does not own confirm_quiz and quiz_result', current_user::text
     where exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('public.confirm_quiz(uuid,jsonb,uuid)'),
                                    to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
    union all
    select 'confirm_quiz or quiz_result is not one function', count(*)::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'public' and p.proname = 'confirm_quiz') or (n.nspname = 'student_submit' and p.proname = 'quiz_result')
    having count(*) <> 2
    union all
    -- What the file meets: no question is assessed by level yet, so no marking can name a level.
    select 'count: Text questions assessed by level (descriptors in body.levels)',
           (select count(*) from public.quiz_question x where x.kind = 'text' and jsonb_typeof(x.body->'levels') = 'array')::text
)
select * from checks order by check_name collate "C", value collate "C";
