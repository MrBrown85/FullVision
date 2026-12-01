-- Read-only. Before 2026120108_recording_takes.sql: every function it calls or patches, as it was tested against,
-- and nothing of its own there yet. Expected: no rows. A row names what differs: stop, nothing is applied. (Built from
-- the migration's own lists by takes.py fingerprints.)
select v.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            -- FINGERPRINTS-BEGIN live
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('public._work_drop_expired(uuid)', '659e74fa25d56fbbb1f154e23a1e5e5e'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', 'e853e9783617262a5c501d0c65369b81'),
            ('public.photo_lifecycle_nightly()', '76aa51008badb967db9eec0ae138d570')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'public.recording_take', 'already there', 'absent' where to_regclass('public.recording_take') is not null
union all
select 'bucket student-takes', 'already there', 'absent' where exists (select 1 from storage.buckets where id = 'student-takes')
union all
select 'student_submit.rec_take_start', 'already there', 'absent'
 where exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'student_submit' and left(p.proname, 9) = 'rec_take_');
