-- Read-only. After 2026120106_keep_pages_doc.sql. Expected: every row ok. (Built from the migration's own lists.)
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5 as ok
  from (values
            ('student_submit._kept_class_full(uuid,bigint)', '637869dd1603073d7298b10482a11a81'),
            ('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)', '6cad26ead7d49b75e855c88f3fd107e3'),
            ('student_submit.file_where(text,uuid,uuid,text)', '1583a32cd1b682950d6e52453ea1a23d'),
            ('student_submit.file_finish(text,uuid,uuid,bigint,text,text)', '7453ad9bd13ea406d56223554a944552'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 'ac971be89e84e18103eea2e7be220ab6'),
            ('public._work_check_send_files(uuid,jsonb)', '14dbca114cd45cbf7e0a462fd8e21c15'),
            ('public._submission_json(uuid)', '23f9fc6b3022f46b88ee2733c2b2adc2'),
            ('student_submit.work(text,uuid,text)', '99e40fcbb96e14a007e674d99adc0f31'),
            ('student_submit.teacher_original_link(uuid,uuid)', 'a714a04ebd64eef0459b4fab7a9acf8d')
  ) as v(fn, md5)
union all
select 'no signed-in or visiting role can call the three',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'student_submit' and p.proname in ('file_start', 'file_where', 'file_finish', '_kept_class_full')
                      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))
union all
select 'the edge function can call the three',
       has_function_privilege('service_role', to_regprocedure('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)'), 'execute')
       and has_function_privilege('service_role', to_regprocedure('student_submit.file_where(text,uuid,uuid,text)'), 'execute')
       and has_function_privilege('service_role', to_regprocedure('student_submit.file_finish(text,uuid,uuid,bigint,text,text)'), 'execute')
union all
select 'the bucket: private, 20 MB, Word, older Word and Pages files',
       exists (select 1 from storage.buckets b where b.id = 'work-originals' and not b.public and b.file_size_limit = 20971520
                 and b.allowed_mime_types = array['application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                                  'application/msword', 'application/vnd.apple.pages'])
union all
select 'the bucket is still closed to every role (a restrictive policy)',
       exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'fv_work_originals_closed' and permissive = 'RESTRICTIVE')
union all
select 'every kept file''s name is <class>/<submission>.<docx, doc or pages>', not exists (select 1 from public.submission_original
                 where path not in (course_id::text || '/' || submission_id::text || '.docx', course_id::text || '/' || submission_id::text || '.doc',
                                    course_id::text || '/' || submission_id::text || '.pages'))
union all
select 'the table: still no grant to anon or authenticated',
       not has_table_privilege('authenticated', 'public.submission_original', 'select')
       and not has_table_privilege('anon', 'public.submission_original', 'select');
