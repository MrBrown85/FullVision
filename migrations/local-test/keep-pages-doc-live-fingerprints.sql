-- Read-only. Before 2026120106_keep_pages_doc.sql: every function it calls or patches, as it was tested against,
-- the table and bucket as 2026113001 made them, and nothing of its own there yet. Expected: no rows. A row names
-- what differs: stop, nothing is applied. (Built from the migration's own lists.)
select v.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 'f9a5a0b8a32f4f4d11e8a0715472db6a'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '3fb68d3590a8d265c9343d3743589131'),
            ('public._work_check_send_files(uuid,jsonb)', '69c4c4be2414afec4c99b428846a2cf3'),
            ('public._submission_json(uuid)', 'fe00bc0b12796163e57c273831213cae'),
            ('student_submit.work(text,uuid,text)', '2f8c6e8f284e051320620700bc6b054d'),
            ('student_submit.teacher_original_link(uuid,uuid)', '7625badf0a9f01c17cf8b1881965976c')
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'public._work_drop_expired(uuid)', coalesce(md5(pg_get_functiondef(to_regprocedure('public._work_drop_expired(uuid)'))), 'absent'),
       'as live has it, or as 2026120101 leaves it'
 where coalesce(md5(pg_get_functiondef(to_regprocedure('public._work_drop_expired(uuid)'))), 'absent')
       not in ('0cc9377e8d263f9ce991a04e0d970266', '659e74fa25d56fbbb1f154e23a1e5e5e')
union all
select 'public.submission_original_path_shape', coalesce((select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = to_regclass('public.submission_original') and c.conname = 'submission_original_path_shape'), 'absent'), '.docx only'
 where (select pg_get_constraintdef(c.oid) from pg_constraint c
         where c.conrelid = to_regclass('public.submission_original') and c.conname = 'submission_original_path_shape')
       is distinct from 'CHECK ((path = ((((course_id)::text || ''/''::text) || (submission_id)::text) || ''.docx''::text)))'
union all
select 'bucket work-originals', coalesce((select array_to_string(allowed_mime_types, ',') from storage.buckets where id = 'work-originals'), 'absent'),
       'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
 where (select allowed_mime_types from storage.buckets where id = 'work-originals' and not public and file_size_limit = 20971520)
       is distinct from array['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
union all
select 'student_submit.file_start', 'already there', 'absent'
 where to_regprocedure('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)') is not null;
