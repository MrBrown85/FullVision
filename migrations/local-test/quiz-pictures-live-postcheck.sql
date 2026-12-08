-- Read-only post-check, after the apply of migrations/2026120804_quiz_pictures.sql (2026-12-08).
-- SELECTs only: the catalog and the bucket's row. Every row should say ok. Run it with public on the search path, as
-- Supabase's SQL tools do. A grant check skips the live-only role fv_student_submit, which holds EXECUTE on
-- student_submit's functions.
select check_name, case when good then 'ok' else 'NOT OK' end as result
  from (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public._quiz_picture_bucket() is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_bucket()'))) = '1cbb96831723870e73d8a40832a2cd74'),
    ('public._quiz_picture_max_bytes() is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_max_bytes()'))) = '4ddda914ff9adcfbf76477e207cc7dc7'),
    ('public._quiz_picture_path(uuid,uuid,uuid,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_path(uuid,uuid,uuid,text)'))) = 'beedb8f04c87569ba6ce38491332da12'),
    ('fv_private.quiz_picture_path_parts(text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('fv_private.quiz_picture_path_parts(text)'))) = 'dc9509168224d870893822041877bae5'),
    ('public._quiz_picture_object(text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_object(text)'))) = 'a5ce20ae0f89494c76291e5302de6c35'),
    ('public._quiz_picture_description(text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_description(text)'))) = '03214d0b4ef6750db83f3169b18ddebb'),
    ('public._quiz_picture_json(uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_json(uuid)'))) = 'fe9cc0c811e7428ad429e3d6bf863a56'),
    ('public._quiz_picture_sweep(uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_sweep(uuid)'))) = '1ec12d3f29a1a20aee87e4b23c78beb1'),
    ('public._quiz_picture_removed() is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_removed()'))) = '753430c306d8a145ff4e5df697ed2642'),
    ('public._quiz_picture_unlinked() is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public._quiz_picture_unlinked()'))) = 'f7e677d141e1b93a0273aeec38d6710c'),
    ('fv_private.quiz_picture_upload_allowed(text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('fv_private.quiz_picture_upload_allowed(text)'))) = 'ee258b56699ae3b19d0c93d233d7d283'),
    ('fv_private.quiz_picture_read_allowed(text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('fv_private.quiz_picture_read_allowed(text)'))) = 'dc57584437c2c38897154b93d8dc7db4'),
    ('public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)'))) = '23aa6f7bb4bd60ec94f7acf38578c996'),
    ('public.finish_quiz_picture_upload(uuid,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.finish_quiz_picture_upload(uuid,uuid)'))) = '9ed0f4d2dff942ce43e4b84e3b6060e9'),
    ('public.set_quiz_picture_description(uuid,text,uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.set_quiz_picture_description(uuid,text,uuid)'))) = 'e230bc5df2b04a64876d573d1835b238'),
    ('public.list_quiz_pictures(uuid) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('public.list_quiz_pictures(uuid)'))) = '506b00d5f466cfdf2ce876fc010e9cb8'),
    ('student_submit.quiz_picture(text,uuid,uuid,uuid,text) is as the file leaves it',
     md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_picture(text,uuid,uuid,uuid,text)'))) = '08685ffe3dec6e7c8ad3e5c71859e61f')
    -- FINGERPRINTS-END
    , ('the bucket quiz-pictures is private, 2 MB, WebP and JPEG only', exists (
        select 1 from storage.buckets b where b.id = 'quiz-pictures' and b.public = false and b.file_size_limit = 2097152
           and b.allowed_mime_types = array['image/webp', 'image/jpeg'])),
    ('storage.objects has the twenty-three policies, these four among them',
        (select count(*) from pg_policy where polrelid = 'storage.objects'::regclass) = 23
        and (select count(*) from pg_policy where polrelid = 'storage.objects'::regclass and polname in
             ('fv_quiz_pictures_read', 'fv_quiz_pictures_upload', 'fv_quiz_pictures_teachers_only', 'fv_quiz_pictures_fence')) = 4),
    ('storage.objects has row security on', (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass)),
    ('quiz_picture has row security on and no policy', (select relrowsecurity from pg_class where oid = 'public.quiz_picture'::regclass)
        and not exists (select 1 from pg_policy where polrelid = 'public.quiz_picture'::regclass)),
    ('quiz_picture is read by no visitor or teacher', not has_table_privilege('anon', 'public.quiz_picture', 'select')
        and not has_table_privilege('authenticated', 'public.quiz_picture', 'select')
        and not has_table_privilege('authenticated', 'public.quiz_picture', 'insert')),
    ('the teacher''s four are run by a teacher and not a visitor',
        has_function_privilege('authenticated', 'public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.finish_quiz_picture_upload(uuid,uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.set_quiz_picture_description(uuid,text,uuid)', 'execute')
        and has_function_privilege('authenticated', 'public.list_quiz_pictures(uuid)', 'execute')
        and not has_function_privilege('anon', 'public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)', 'execute')
        and not has_function_privilege('anon', 'public.list_quiz_pictures(uuid)', 'execute')),
    ('the student''s is run by the edge function alone', has_function_privilege('service_role', 'student_submit.quiz_picture(text,uuid,uuid,uuid,text)', 'execute')
        and not exists (
        select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         where p.oid = to_regprocedure('student_submit.quiz_picture(text,uuid,uuid,uuid,text)') and a.grantee <> p.proowner
           and (a.grantee = 0 or a.grantee::regrole::text not in ('service_role', 'fv_student_submit')))),
    ('the helpers are run by their owner alone (the two the policies call: and signed-in teachers)', not exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         where n.nspname in ('public', 'fv_private') and p.proname in ('_quiz_picture_bucket', '_quiz_picture_max_bytes',
               '_quiz_picture_path', 'quiz_picture_path_parts', '_quiz_picture_object', '_quiz_picture_description',
               '_quiz_picture_json', '_quiz_picture_sweep', '_quiz_picture_removed', '_quiz_picture_unlinked',
               'quiz_picture_upload_allowed', 'quiz_picture_read_allowed')
           and a.grantee <> p.proowner
           and not (p.proname in ('quiz_picture_upload_allowed', 'quiz_picture_read_allowed') and a.grantee <> 0
                    and a.grantee::regrole::text = 'authenticated'))),
    ('the two triggers are there', exists (select 1 from pg_trigger where tgrelid = 'public.quiz_picture'::regclass and tgname = 'quiz_picture_removed')
        and exists (select 1 from pg_trigger where tgrelid = 'public.quiz_question'::regclass and tgname = 'quiz_question_picture'
                       and tgdeferrable and tginitdeferred))
  ) as v(check_name, good)
 order by check_name collate "C";
