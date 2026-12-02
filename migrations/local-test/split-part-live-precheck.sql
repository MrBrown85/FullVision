-- Read-only. Before 2026120203_split_recording_part.sql, on live. Expected: no rows. A row names what differs: stop,
-- nothing is applied. (The md5 lists are built from the migration's own by split_part.py fingerprints.)
select v.fn as what, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            -- FINGERPRINTS-BEGIN live
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('student_submit._rec_part_json(public.recording_part)', 'c6bd6a3e846d58ad06d76e378809ee41'),
            ('public._rec_kept_ms(jsonb)', 'b0d090f901ddbced6ba7823308c40888'),
            ('public._recording_part_removed()', 'ccb924bbe5e9b6d8d9fe2217cc1edb36'),
            ('public._work_class_full(uuid,jsonb)', 'dd7995cc01d7b0655483e9c0d05ec035'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', 'b9676023ebe75f158f1d25f574832eb5'),
            ('student_submit._take_hour_bytes(uuid)', '6f46562acac23bf76b6b9aa2385ce50e'),
            ('student_submit.rec_links(text,uuid,uuid,text)', 'f449fcb817ba321671147fb3723c9e8a')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select 'public.recording_part columns', coalesce((select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
          from pg_attribute a where a.attrelid = to_regclass('public.recording_part') and a.attnum > 0 and not a.attisdropped), 'absent'), 'as tested'
 where coalesce((select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
          from pg_attribute a where a.attrelid = to_regclass('public.recording_part') and a.attnum > 0 and not a.attisdropped), 'absent') <>
       -- FINGERPRINTS-BEGIN columns
       'id uuid, course_id uuid, assessment_id uuid, enrollment_id uuid, position integer, name text, ms integer, keep jsonb, peaks jsonb, speakers uuid[], mime text, declared_bytes bigint, bytes bigint, sha256 text, status text, path text, request_id uuid, removed_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, ready_at timestamp with time zone'
       -- FINGERPRINTS-END
union all
select 'recording_part_path_key (unique path)', 'missing', 'there'
 where not exists (select 1 from pg_constraint where conrelid = to_regclass('public.recording_part') and conname = 'recording_part_path_key')
union all
select 'student_submit.rec_part_split', 'already there', 'absent'
 where exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'student_submit' and p.proname = 'rec_part_split');
