-- Read-only. After 2026120203_split_recording_part.sql, on live. Expected: every row ok. (The md5 list is built from
-- the migration's own by split_part.py fingerprints.)
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) = v.md5 as ok
  from (values
            -- FINGERPRINTS-BEGIN postcheck
            ('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)', 'b068acbcfc0fa7d7bc77189512c93535'),
            ('public._recording_part_removed()', '3ade9dae83e384e350b822011c3ddab8'),
            ('public._work_class_full(uuid,jsonb)', 'f63d13d315a5ec33310ad6a26d7b2240'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', '9181024c1de56b7dfdfaf44ea40a6351'),
            ('student_submit._take_hour_bytes(uuid)', 'b0c88952815d0b87885c5834306639c9'),
            ('student_submit.rec_links(text,uuid,uuid,text)', 'a2d425246349070937dabe1983d7bbdd'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('student_submit._rec_part_json(public.recording_part)', 'c6bd6a3e846d58ad06d76e378809ee41'),
            ('public._rec_kept_ms(jsonb)', 'b0d090f901ddbced6ba7823308c40888')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'the edge function can call rec_part_split; no visitor or signed-in teacher can',
       has_function_privilege('service_role', to_regprocedure('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)'), 'execute')
       and not has_function_privilege('anon', to_regprocedure('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)'), 'execute')
       and not has_function_privilege('authenticated', to_regprocedure('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)'), 'execute')
union all
select 'recording_part: file_id there, the path no longer unique but indexed, its check by file_id',
       exists (select 1 from pg_attribute where attrelid = 'public.recording_part'::regclass and attname = 'file_id' and not attisdropped
                 and atttypid = 'uuid'::regtype)
       and not exists (select 1 from pg_constraint where conrelid = 'public.recording_part'::regclass and conname = 'recording_part_path_key')
       and to_regclass('public.recording_part_path') is not null
       and pg_get_constraintdef((select oid from pg_constraint where conrelid = 'public.recording_part'::regclass
                                  and conname = 'recording_part_path_shape')) like '%COALESCE(file_id, id)%'
union all
select 'no part has a file_id yet (every existing row as it was)', not exists (select 1 from public.recording_part where file_id is not null)
union all
select 'every path is still one part''s', not exists (select 1 from public.recording_part group by path having count(*) > 1);
