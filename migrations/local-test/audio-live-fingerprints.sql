-- Read-only. Before 2026120101_audio.sql: every function the three files call or patch, as they were tested
-- against, and nothing of their own there yet. Expected: no rows. A row names what differs: stop, nothing is applied.
select v.fn, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as live, v.md5 as tested
  from (values
            -- FINGERPRINTS-BEGIN live
            ('public._assessment_work_json(uuid)', 'e281660216f4186fe3f374eeacaf2fe6'),
            ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
            ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', '08b8b08fa78b80de514b4358cecab1fd'),
            ('public._photo_log(uuid,text,integer,jsonb)', '53859922b32f0e4f2da95052edc130e2'),
            ('public._revision_settle(uuid,uuid,boolean)', '5abc02afbaa29294cdb317838657b37c'),
            ('public._revision_state(uuid)', '894bb53b0ad066e21f36c3a8038d5c6c'),
            ('public._work_class_full(uuid,jsonb)', '5ba6a4c79d6862b3b9543be420bca532'),
            ('public._work_class_max_bytes()', '3c5df6fb4a11ae55005ec87362fdf95e'),
            ('public._work_class_max_pages()', 'b8ccccd702ef8a8260bd7cf54bc9982a'),
            ('public._work_drop_expired(uuid)', '0cc9377e8d263f9ce991a04e0d970266'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('public._work_max_bytes()', '1384cb1ea953d11cea982d60d87e5421'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public.photo_lifecycle_nightly()', '02e987d7a5a8759031be114b90465854'),
            ('student_submit._grading_started(uuid,uuid)', '059a3ce924808dc33421cee5912b0066'),
            ('student_submit._group_members(uuid,uuid)', 'b38b1af6f2dc142c94ce1cca454fd0fb'),
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
            ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
 where coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5
union all
select t, 'already there', 'absent'
  from unnest(array['public.recording_part', 'public.submission_recording', 'public.recording_comments',
                    'public.recording_transcript', 'public.submission_link']) t
 where to_regclass(t) is not null
union all
select 'bucket student-audio', 'already there', 'absent' where exists (select 1 from storage.buckets where id = 'student-audio')
union all
select 'public.assessment.' || a.attname, 'already there', 'absent'
  from pg_attribute a
 where a.attrelid = 'public.assessment'::regclass and not a.attisdropped
   -- self_groups and self_group_max may be there already: 2026120103_teams.sql adds them the same way.
   and a.attname in ('takes_recording', 'recording_minutes', 'recording_minutes_per', 'takes_link')
union all
select n.nspname || '.' || p.proname, 'already there', 'absent'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where (n.nspname = 'student_submit' and (p.proname = 'rec' or left(p.proname, 4) in ('rec_', '_rec')))
    or (n.nspname = 'public' and (left(p.proname, 5) = '_rec_' or p.proname in ('_recording_part_removed', '_submission_recording_removed',
                                  'list_course_recordings', 'save_recording_comments', 'save_recording_transcript', 'set_assessment_recording')))
    or (n.nspname = 'fv_private' and p.proname = 'audio_read_allowed');
