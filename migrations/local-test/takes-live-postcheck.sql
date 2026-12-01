-- Read-only. After 2026120107_recording_takes.sql. Expected: every row ok. (Built from the migration's own lists by
-- takes.py fingerprints.)
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5 as ok
  from (values
            -- FINGERPRINTS-BEGIN postcheck
            ('public._take_prefix(public.recording_take)', 'fb8736194662e184fc62f8c57bae78ff'),
            ('public._take_landed(public.recording_take)', '4d375a2ed67b93e316fc9917ed4d84cb'),
            ('public._take_last_at(public.recording_take)', 'a9d961ac71b76b72e7949572d59b79eb'),
            ('public._take_expire(uuid)', '4c493d051285510ccef057b9be7f74ec'),
            ('public._recording_take_removed()', '4dc3f3d52877a001cee13d8aa14e0475'),
            ('public._recording_take_left()', '1565ec17048d74df7047699a6a9391a0'),
            ('student_submit._take_json(public.recording_take,text)', '78860ae1a58e498746a902173c6e0354'),
            ('student_submit._take_paths(public.recording_take,integer,integer)', '035f2c80f304a6eb1002335cd38690c0'),
            ('student_submit._take_hour_bytes(uuid)', '049f5412935f70910e0ac2020b7611f9'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', '0b1c06779335cbbd5537193c93a0d6e9'),
            ('student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)', 'a7c3a5188d02d8a24e4ce7b295671316'),
            ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e1b5762bc51a1ad2579320cdd5af4176'),
            ('student_submit.rec_take_read(text,uuid,uuid,integer,text,text)', 'b6772bb0c34cfbf145ecb9a67595620a'),
            ('student_submit.rec_take_drop(text,uuid,uuid,text)', 'd1cd4c885b93395f2229c32dda869cec'),
            ('public._work_drop_expired(uuid)', 'a4691034dafbb0a15df4654e15655852'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '9865a1574ac02c32ec82a7d22a904a54'),
            ('public.photo_lifecycle_nightly()', '10f5b8bbf1cda1555eae3ce3013d5764'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'no visitor or signed-in teacher can call this file''s functions',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where ((n.nspname = 'student_submit' and (left(p.proname, 9) = 'rec_take_' or left(p.proname, 6) = '_take_'))
                           or (n.nspname = 'public' and (left(p.proname, 6) = '_take_' or p.proname in ('_recording_take_removed', '_recording_take_left'))))
                      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))
union all
select 'the edge function can call the five routes, and no helper',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'student_submit' and left(p.proname, 9) = 'rec_take_' and has_function_privilege('service_role', p.oid, 'execute')) = 5
       and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                        where ((n.nspname = 'student_submit' and left(p.proname, 6) = '_take_')
                               or (n.nspname = 'public' and (left(p.proname, 6) = '_take_' or p.proname in ('_recording_take_removed', '_recording_take_left'))))
                          and has_function_privilege('service_role', p.oid, 'execute'))
union all
select 'the bucket: private, 256 KB, application/octet-stream only',
       exists (select 1 from storage.buckets b where b.id = 'student-takes' and not b.public and b.file_size_limit = 262144
                 and b.allowed_mime_types = array['application/octet-stream'])
union all
select 'the bucket is closed to every role (a restrictive policy), and no other policy names it',
       exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'fv_student_takes_closed' and permissive = 'RESTRICTIVE')
       and not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname <> 'fv_student_takes_closed'
                        and (coalesce(qual, '') like '%student-takes%' or coalesce(with_check, '') like '%student-takes%'))
union all
select 'the table: row security on, no grant to any API role',
       (select relrowsecurity from pg_class where oid = to_regclass('public.recording_take'))
       and not has_table_privilege('authenticated', 'public.recording_take', 'select')
       and not has_table_privilege('anon', 'public.recording_take', 'select')
       and not has_table_privilege('service_role', 'public.recording_take', 'select')
union all
select 'the three triggers', (select count(*) from pg_trigger where tgname in ('recording_take_removed', 'recording_take_left')) = 3
union all
select 'no take yet', not exists (select 1 from public.recording_take);
