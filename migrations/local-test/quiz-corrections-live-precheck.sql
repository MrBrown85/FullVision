-- Read-only pre-check, before the apply of migrations/2026120802_quiz_corrections.sql (2026-12-08).
-- SELECTs only, catalog only. It returns the rows that differ from what the file was written and tested against.
-- No rows means ready. Run it with public on the search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)', '4adcd313f4839af851fc514729ff7e96'),
    ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.list_quiz_tries(uuid)', 'f74c48af8efd2dc251bbd4b7d43d9a1e'),
    ('public.save_quiz(uuid,jsonb,uuid)', '450b803d67b609db84966c21a7af3fe7'),
    ('student_submit._quiz_questions(uuid,jsonb)', '45b77116ae56a65b8686021536d40c17'),
    ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
    ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
    ('student_submit.quiz_result(text,uuid,uuid,text)', 'b6a161785de01b03a86f9fbc8b5a2df8')
    -- FINGERPRINTS-END
),
patched(sig) as (values ('public.list_quiz_tries(uuid)'), ('public.save_quiz(uuid,jsonb,uuid)'),
                        ('student_submit.quiz_result(text,uuid,uuid,text)')),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'a table named quiz_fix is already there', 'quiz_fix'
     where to_regclass('public.quiz_fix') is not null
    union all
    select 'quiz already has a column the file adds', a.attname::text
      from pg_attribute a where a.attrelid = 'public.quiz'::regclass and a.attname in ('corrections', 'fixes_closed_at') and not a.attisdropped
    union all
    select 'a function the file makes is already there', p.oid::regprocedure::text
      from pg_proc p
     where p.proname in ('quiz_fix', 'close_quiz_fixes')
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own the functions it patches and the quiz table', current_user::text
     where exists (select 1 from pg_proc p
                    where p.oid in (select to_regprocedure(x.sig) from patched x)
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
        or (select relowner from pg_class where oid = to_regclass('public.quiz'))
               is distinct from (select oid from pg_roles where rolname = current_user)
)
select * from checks order by check_name collate "C", value collate "C";
