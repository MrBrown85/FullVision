-- Read-only post-check, after the apply of migrations/2026120802_quiz_corrections.sql (2026-12-08).
-- SELECTs only, catalog only. Every row should say ok. Run it with public on the search path, as Supabase's SQL
-- tools do. A grant check skips the live-only role fv_student_submit, which holds EXECUTE on student_submit's
-- functions.
select check_name, case when good then 'ok' else 'NOT OK' end as result
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.save_quiz(uuid,jsonb,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.save_quiz(uuid,jsonb,uuid)'))) = '7451c53dc2ab32a435431866e8b27353'),
    ('public.list_quiz_tries(uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.list_quiz_tries(uuid)'))) = '39e2c292575b577a47640efe4414a681'),
    ('student_submit.quiz_result(text,uuid,uuid,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))) = 'ecc3e88eade09b1196ca0dafb2e94c6b'),
    ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)'))) = '2046b1f068dec7c99c2f1e5a01b9431b'),
    ('public.close_quiz_fixes(uuid,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.close_quiz_fixes(uuid,uuid)'))) = 'e99eed3877efcaaa940e228a18f8f21a'),
    -- FINGERPRINTS-END
    ('close_quiz_fixes is run by a teacher and no visitor', has_function_privilege('authenticated', 'public.close_quiz_fixes(uuid,uuid)', 'execute')
        and not has_function_privilege('anon', 'public.close_quiz_fixes(uuid,uuid)', 'execute')),
    ('quiz.fixes_closed_at is a timestamptz', exists (
        select 1 from pg_attribute where attrelid = 'public.quiz'::regclass and attname = 'fixes_closed_at'
           and atttypid = 'timestamptz'::regtype and not attisdropped)),
    ('quiz_fix is run by the edge function', has_function_privilege('service_role', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'execute')),
    ('quiz_fix is run by no visitor or teacher', not exists (
        select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         where p.oid = to_regprocedure('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)') and a.grantee <> p.proowner
           and (a.grantee = 0 or a.grantee::regrole::text not in ('service_role', 'fv_student_submit')))),
    ('quiz_fix has row security on and no policy', (select relrowsecurity from pg_class where oid = 'public.quiz_fix'::regclass)
        and not exists (select 1 from pg_policy where polrelid = 'public.quiz_fix'::regclass)),
    ('quiz_fix is read by no visitor, teacher or service role', not has_table_privilege('anon', 'public.quiz_fix', 'select')
        and not has_table_privilege('authenticated', 'public.quiz_fix', 'select')
        and not has_table_privilege('authenticated', 'public.quiz_fix', 'insert')
        and not has_table_privilege('service_role', 'public.quiz_fix', 'select')),
    ('quiz.corrections is text, none, half or all, or null', exists (
        select 1 from pg_attribute where attrelid = 'public.quiz'::regclass and attname = 'corrections' and atttypid = 'text'::regtype)
        and exists (select 1 from pg_constraint where conrelid = 'public.quiz'::regclass and conname = 'quiz_corrections_check')),
    ('save_quiz and list_quiz_tries are run by a teacher', has_function_privilege('authenticated', 'public.save_quiz(uuid,jsonb,uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.list_quiz_tries(uuid)', 'execute')
        and not has_function_privilege('anon', 'public.save_quiz(uuid,jsonb,uuid)', 'execute')),
    ('quiz_result is run by the edge function alone', has_function_privilege('service_role', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
        and not has_function_privilege('authenticated', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute'))
  ) as v(check_name, good)
 order by check_name collate "C";
