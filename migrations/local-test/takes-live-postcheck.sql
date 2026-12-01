-- Read-only. After 2026120108_recording_takes.sql. Expected: every row ok. (Built from the migration's own lists by
-- takes.py fingerprints.)
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5 as ok
  from (values
            -- FINGERPRINTS-BEGIN postcheck
            ('public._take_prefix(public.recording_take)', '99f46c1952f76e805db172c6d65ee6c7'),
            ('public._take_landed(public.recording_take)', '61e5603cbf5e3a6d4f508fabf1464740'),
            ('public._take_last_at(public.recording_take)', '1d8fc83343dce2378df526b83e2f84cc'),
            ('public._take_expire(uuid)', 'eaf68a631105c19c58f59fc9e40c2714'),
            ('public._recording_take_removed()', '4dc3f3d52877a001cee13d8aa14e0475'),
            ('public._recording_take_left()', '956900604668bcb7d6d297709b569ac3'),
            ('student_submit._take_json(public.recording_take,text)', 'a15c4d251d61ba25aacad0f9a7051cbf'),
            ('student_submit._take_paths(public.recording_take,integer,integer)', '5d3432c8dcdd522f62c2634ceddb3d33'),
            ('student_submit._take_hour_bytes(uuid)', '6f46562acac23bf76b6b9aa2385ce50e'),
            ('student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)', 'd75e3db8e2dbbf4e575bf2d28933e25c'),
            ('student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)', '013650da65f77d4d93ed441713d44de3'),
            ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e1b5762bc51a1ad2579320cdd5af4176'),
            ('student_submit.rec_take_read(text,uuid,uuid,integer,text,text)', 'b6772bb0c34cfbf145ecb9a67595620a'),
            ('student_submit.rec_take_drop(text,uuid,uuid,text)', 'd1cd4c885b93395f2229c32dda869cec'),
            ('public._work_drop_expired(uuid)', '6bcb1445bfd4c7d2ece79572aa23f9b0'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '35af498b2f15304d9a0c9328a27644d0'),
            ('public.photo_lifecycle_nightly()', '18251ff27e181b468803616208e46931'),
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
