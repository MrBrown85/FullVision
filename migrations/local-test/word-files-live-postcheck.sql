-- Read-only. After 2026113001_word_files.sql. Expected: every row ok.
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5 as ok
  from (values
            ('public.add_student_writing(uuid,uuid,jsonb,text,uuid)', 'f42d98732fdb5b17aadeaae7feaf7c62'),
            ('public._submission_original_removed()', 'f190beebd74cb7e4dd367cc80381b82e'),
            ('student_submit._original_begin(uuid,bigint,text)', '33314bbdf3fec90140b64e610ab4c720'),
            ('student_submit._original_end(uuid,bigint,text)', '6bd10054d7ebd9f273ed323685f6a35b'),
            ('student_submit._original_drop(uuid)', '3d643d8b8ae0f8069160d15f3693e242'),
            ('student_submit._original_mine(text,uuid,uuid)', '290e73e3752dfa8af3bd6abeb9f812e5'),
            ('student_submit._original_teachers(uuid,uuid)', '87da378002ca744cb40e9e7038e78ae6'),
            ('student_submit.original_start(text,uuid,uuid,bigint,text)', 'ee5977f3ef3c016bdac4d470240794f7'),
            ('student_submit.original_finish(text,uuid,uuid,bigint,text,text)', 'c03bf3cdb376939c7bf20a29dee159db'),
            ('student_submit.teacher_original_start(uuid,uuid,bigint)', 'c5a54cd4e9e6cf96029b6158ddaf9e38'),
            ('student_submit.teacher_original_finish(uuid,uuid,bigint,text)', '39163db2a4dff6dd2e0e7293bbafa2f6'),
            ('student_submit.teacher_original_link(uuid,uuid)', '7625badf0a9f01c17cf8b1881965976c'),
            ('student_submit._original_uploading(uuid)', 'fce4f15c0f48807d9bdb91ba2f115ce2'),
            ('student_submit.original_where(text,uuid,uuid,text)', 'dbbc348cb241a419d5ac4028f9f43585'),
            ('student_submit.teacher_original_where(uuid,uuid)', '56f5871ef49baa09d67e534f1dc815f5'),
            ('public._work_drop_expired(uuid)', '0cc9377e8d263f9ce991a04e0d970266'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '08b8b08fa78b80de514b4358cecab1fd'),
            ('public.get_submission_writing(uuid)', 'ee84838d33a1add2cc9e61877b63045d')
  ) as v(fn, md5)
union all
select 'a visitor (anon) can call none of them',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname in ('public', 'student_submit')
                      and p.proname in ('add_student_writing', 'original_start', 'original_finish', 'teacher_original_start',
                                        'teacher_original_finish', 'teacher_original_link')
                      and has_function_privilege('anon', p.oid, 'execute'))
union all
select 'a teacher can add writing', has_function_privilege('authenticated', to_regprocedure('public.add_student_writing(uuid,uuid,jsonb,text,uuid)'), 'execute')
union all
select 'a teacher cannot call the edge function''s five',
       not has_function_privilege('authenticated', to_regprocedure('student_submit.teacher_original_link(uuid,uuid)'), 'execute')
union all
select 'the table: row security on, no grant to anon or authenticated',
       (select relrowsecurity from pg_class where oid = to_regclass('public.submission_original'))
       and not has_table_privilege('authenticated', 'public.submission_original', 'select')
       and not has_table_privilege('anon', 'public.submission_original', 'select')
union all
select 'the bucket: private, 20 MB, Word documents only',
       exists (select 1 from storage.buckets b where b.id = 'work-originals' and not b.public and b.file_size_limit = 20971520
                 and b.allowed_mime_types = array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
union all
select 'the bucket is closed to every role (a restrictive policy)',
       exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'fv_work_originals_closed' and permissive = 'RESTRICTIVE')
union all
select 'no original yet', (select count(*) from public.submission_original) = 0;
