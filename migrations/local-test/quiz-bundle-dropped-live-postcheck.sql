-- Read-only post-check, after the apply of migrations/2026120507_quiz_bundle_dropped.sql (2026-12-05).
-- SELECTs only, catalog only. Every row should say ok. Run it with public on the search path, as Supabase's SQL
-- tools do.
select check_name, case when good then 'ok' else 'NOT OK' end as result
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('get_class_bundle is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.get_class_bundle(uuid,bigint)'))) = '34f907b4d3dc6f442f37e4f82267fd55'),
    ('review_quiz_answer is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)'))) = '387dae89b22a94ae607f54ee8d18c96c'),
    ('student_submit.page is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.page(text,uuid,text)'))) = '446c4bba14ce21ba775f453fa6b4ed34'),
    ('save_quiz is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.save_quiz(uuid,jsonb,uuid)'))) = '450b803d67b609db84966c21a7af3fe7'),
    ('set_quiz_question_for_everyone is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.set_quiz_question_for_everyone(uuid,text,uuid)'))) = 'bf5e7f9eff36a09e330e5fe3ff8fa3b8'),
    ('_assessment_draft_guard is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._assessment_draft_guard()'))) = '31eca49f234aab74ef77949c0eba75b5'),
    ('the trigger function is live''s',
     md5(pg_get_functiondef(to_regprocedure('public._touch_course_sync_cursor_from_trigger()'))) = '225aac90e5534c2826298d084e77991c'),
    -- FINGERPRINTS-END
    ('get_class_bundle is run by a teacher', has_function_privilege('authenticated', 'public.get_class_bundle(uuid,bigint)', 'execute')),
    ('get_class_bundle is not run by a visitor', not has_function_privilege('anon', 'public.get_class_bundle(uuid,bigint)', 'execute')),
    ('student_submit.page is run by the edge function alone', has_function_privilege('service_role', 'student_submit.page(text,uuid,text)', 'execute')
        and not has_function_privilege('authenticated', 'student_submit.page(text,uuid,text)', 'execute')),
    ('the six triggers are there', (select count(*) from pg_trigger
        where tgname in ('course_sync_cursor_quiz_question_gradebook', 'course_sync_cursor_quiz_question_gone_gradebook',
                         'course_sync_cursor_quiz_answer_gradebook', 'course_sync_cursor_quiz_review_gradebook',
                         'course_sync_cursor_quiz_review_added_gradebook', 'course_sync_cursor_quiz_review_gone_gradebook')
          and tgenabled = 'O' and tgfoid = to_regprocedure('public._touch_course_sync_cursor_from_trigger()')) = 6),
    ('each update trigger fires only on a changed value, a review row only with a reason', (select count(*) from pg_trigger
        where tgname in ('course_sync_cursor_quiz_question_gradebook', 'course_sync_cursor_quiz_answer_gradebook',
                         'course_sync_cursor_quiz_review_gradebook', 'course_sync_cursor_quiz_review_added_gradebook',
                         'course_sync_cursor_quiz_review_gone_gradebook') and tgqual is not null) = 5),
    ('quiz_attempt has no new trigger: a student''s send moves nothing', not exists (select 1 from pg_trigger
        where tgrelid = 'public.quiz_attempt'::regclass and tgname like 'course_sync_cursor%'))
  ) as v(check_name, good)
 order by check_name collate "C";
