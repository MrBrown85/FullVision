-- Read-only post-check, after the apply of migrations/2026120507_quiz_bundle_dropped.sql (2026-12-05).
-- SELECTs only, catalog only. Every row should say ok. Run it with public on the search path, as Supabase's SQL
-- tools do.
select check_name, case when good then 'ok' else 'NOT OK' end as result
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('get_class_bundle is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)'))) = '86c3e4f0cb2a4da8c3f6fd39fed5365e'),
    ('review_quiz_answer is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)'))) = '387dae89b22a94ae607f54ee8d18c96c'),
    ('the trigger function is live''s',
     md5(pg_get_functiondef(to_regprocedure('public._touch_course_sync_cursor_from_trigger()'))) = '225aac90e5534c2826298d084e77991c'),
    -- FINGERPRINTS-END
    ('get_class_bundle is run by a teacher', has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')),
    ('get_class_bundle is not run by a visitor', not has_function_privilege('anon', 'public.get_class_bundle(uuid,bigint)', 'execute')),
    ('quiz_question moves the class version', exists (select 1 from pg_trigger where tgrelid = 'public.quiz_question'::regclass
        and tgname = 'course_sync_cursor_quiz_question_gradebook' and tgenabled = 'O')),
    ('quiz_answer moves the class version', exists (select 1 from pg_trigger where tgrelid = 'public.quiz_answer'::regclass
        and tgname = 'course_sync_cursor_quiz_answer_gradebook' and tgenabled = 'O')),
    ('quiz_review moves the class version', exists (select 1 from pg_trigger where tgrelid = 'public.quiz_review'::regclass
        and tgname = 'course_sync_cursor_quiz_review_gradebook' and tgenabled = 'O')),
    ('quiz_attempt has no new trigger: a student''s send moves nothing', not exists (select 1 from pg_trigger
        where tgrelid = 'public.quiz_attempt'::regclass and tgname like 'course_sync_cursor%'))
  ) as v(check_name, good)
 order by check_name collate "C";
