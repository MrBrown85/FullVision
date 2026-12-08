-- Read-only post-check, after the apply of migrations/2026120801_quiz_writes_later.sql (2026-12-08).
-- SELECTs only, catalog only. Every row should say ok. Run it with public on the search path, as Supabase's SQL
-- tools do. A grant check skips the live-only role fv_student_submit, which holds EXECUTE on student_submit's
-- functions.
select check_name, case when good then 'ok' else 'NOT OK' end as result
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.get_class_bundle(uuid,bigint) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)'))) = 'd4a7746139c21204ada79f487decb663'),
    ('student_submit.quiz(text,uuid,uuid,text,boolean) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz(text,uuid,uuid,text,boolean)'))) = '606955fa0f0010656eabbd8eb187c4c6'),
    ('student_submit.quiz_list(text,uuid,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_list(text,uuid,text)'))) = '4ee1ddd51e69a92d942ffc469ed6e6a0'),
    ('student_submit.quiz_result(text,uuid,uuid,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))) = '496123daef86f4439ef9d05011573579'),
    ('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'))) = 'a4df6f6d689772ffa0a2e3e111aa7957'),
    ('student_submit.quiz_send(text,uuid,uuid,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_send(text,uuid,uuid,text)'))) = 'bdbf749a3debbbb67c8e70c42afdd05f'),
    ('student_submit._quiz_window(uuid,uuid,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit._quiz_window(uuid,uuid,uuid)'))) = '95b9ce9e70fc54e503a7d5a84c1dcbea'),
    ('public.set_quiz_write_later(uuid,uuid,date,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.set_quiz_write_later(uuid,uuid,date,uuid)'))) = '5a32c09c5159bcd192a847b7169044a0'),
    ('student_submit._quiz_window with two arguments is gone (nothing calls it)',
     to_regprocedure('student_submit._quiz_window(uuid,uuid)') is null),
    -- FINGERPRINTS-END
    ('set_quiz_write_later is run by a teacher', has_function_privilege('authenticated', 'public.set_quiz_write_later(uuid,uuid,date,uuid)', 'execute')),
    ('set_quiz_write_later is not run by a visitor', not has_function_privilege('anon', 'public.set_quiz_write_later(uuid,uuid,date,uuid)', 'execute')),
    ('the one-student window is run by its owner alone', not exists (
        select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         where p.oid = to_regprocedure('student_submit._quiz_window(uuid,uuid,uuid)') and a.grantee <> p.proowner
           and (a.grantee = 0 or a.grantee::regrole::text <> 'fv_student_submit'))),
    ('quiz_write_later has row security on and no policy', (select relrowsecurity from pg_class where oid = 'public.quiz_write_later'::regclass)
        and not exists (select 1 from pg_policy where polrelid = 'public.quiz_write_later'::regclass)),
    ('quiz_write_later is read by no visitor or teacher', not has_table_privilege('anon', 'public.quiz_write_later', 'select')
        and not has_table_privilege('authenticated', 'public.quiz_write_later', 'select')
        and not has_table_privilege('authenticated', 'public.quiz_write_later', 'insert')),
    ('get_class_bundle is run by a teacher', has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')),
    ('the student routes are run by the edge function', has_function_privilege('service_role', 'student_submit.quiz(text,uuid,uuid,text,boolean)', 'execute')
        and has_function_privilege('service_role', 'student_submit.quiz_result(text,uuid,uuid,text)', 'execute')
        and not has_function_privilege('authenticated', 'student_submit.quiz(text,uuid,uuid,text,boolean)', 'execute'))
  ) as v(check_name, good)
 order by check_name collate "C";
