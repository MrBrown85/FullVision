-- Read-only. After 2026120101, 02 and 03. Expected: every row ok.
select 'function as tested: ' || v.fn as what, md5(pg_get_functiondef(to_regprocedure(v.fn))) is not distinct from v.md5 as ok
  from (values
            -- FINGERPRINTS-BEGIN postcheck
            ('public._work_drop_expired(uuid)', '659e74fa25d56fbbb1f154e23a1e5e5e'),
            ('public._photo_keep_class(uuid,timestamp with time zone)', 'e853e9783617262a5c501d0c65369b81'),
            ('public._work_class_full(uuid,jsonb)', 'dd7995cc01d7b0655483e9c0d05ec035'),
            ('public.photo_lifecycle_nightly()', '9d10506d4bfe6b73f412f59b497a6ee1'),
            ('public._assessment_work_json(uuid)', '7d6c4ec11842c13d6d1c2da74f2e868b'),
            ('public._rec_keep_ok(jsonb,integer)', '1d9eaeb330b119f84e90956baf9efee0'),
            ('public._rec_peaks_ok(jsonb)', 'b9d72f497f527a8532bc8b4a4a83a449'),
            ('public._rec_transcript_ok(jsonb)', '93e2f65771ffb15a61db1b9d27cd106a'),
            ('public._rec_kept_ms(jsonb)', 'b0d090f901ddbced6ba7823308c40888'),
            ('public._recording_part_removed()', 'ccb924bbe5e9b6d8d9fe2217cc1edb36'),
            ('public._submission_recording_removed()', '45e45cb40151404fd40c8f5776830117'),
            ('fv_private.audio_read_allowed(text)', '044bc0dd7907b077abc46371f3a938ca'),
            ('student_submit._rec_members(uuid,uuid)', '905b57388936d3aa8c1113c70840ae2b'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', '323fad058910c01e936cd4b5ddb7a063'),
            ('student_submit._rec_sent(uuid,uuid[])', '7b16204300e046db7e5b29e37a4f2308'),
            ('student_submit._rec_grading(uuid,uuid[],uuid)', 'ef73aedfa6fd9baf25888a3fdc23221a'),
            ('student_submit._rec_returned(uuid,uuid)', '70083dea34bb05998092b630b2709018'),
            ('student_submit._rec_name(text)', 'e3bc2c231f1e5cc0cd7a019e77199eb9'),
            ('student_submit._rec_part_json(recording_part)', 'c6bd6a3e846d58ad06d76e378809ee41'),
            ('student_submit._rec_parts_json(uuid,uuid[])', '0f3d47ac052279460d6616b6766524ef'),
            ('student_submit._rec_state(uuid,uuid,uuid[],jsonb)', '2d93efd08fe32dbfe0b87e3354faf085'),
            ('student_submit._rec_attach_target(jsonb,uuid,uuid,uuid)', '3af94410edbdfdc018afb4793b9e33f3'),
            ('student_submit._rec_revision(uuid,uuid)', 'ad98585019e97d0100494eccbfa2ac42'),
            ('student_submit._rec_locked(uuid,uuid[])', 'cfd81264c5e903136536bc52e4832794'),
            ('student_submit._rec_revision_target(jsonb,uuid,uuid)', 'f0f454b4a4255a7eab13028e062667df'),
            ('student_submit.rec_list(text,uuid,text)', '2d82529ce775a1765bab7e98173436fd'),
            ('student_submit.rec(text,uuid,uuid,text)', 'f01311f267f7e241185251265288c3cc'),
            ('student_submit.rec_links(text,uuid,uuid,text)', 'f449fcb817ba321671147fb3723c9e8a'),
            ('student_submit.rec_feedback(text,uuid,uuid,text)', '23b03d372f99635ffa8709ed84857c82'),
            ('student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)', 'b9676023ebe75f158f1d25f574832eb5'),
            ('student_submit.rec_part_where(text,uuid,uuid,text)', '2bae442049cee023c04ecf2488c76a03'),
            ('student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)', '55aa09f36263d817b30e788dd9c1e434'),
            ('student_submit.rec_part_update(text,uuid,uuid,jsonb,text)', '88bdcc57d826f07e97003a5f88b4d2cd'),
            ('student_submit.rec_part_move(text,uuid,uuid,uuid,text)', '313b8f204d41e59dfd75ddc8a89dc186'),
            ('student_submit.rec_part_delete(text,uuid,uuid,text)', '6fa74ef5bc522bc9cddca6957342fff1'),
            ('student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', '3178834843aaf3f31aff54b7fcc72961'),
            ('student_submit.rec_unsend(text,uuid,uuid,text)', '3fe305e99f507c88296b11fb36cac680'),
            ('student_submit.rec_link(text,uuid,uuid,text,uuid,text)', 'db9eb9e47a25e0fd5b0d635eabbf6ceb'),
            ('public._rec_comment_list(jsonb)', 'adc529724bd9efc06abd45cef7da891b'),
            ('public.list_course_recordings(uuid)', 'b2bbd547823379abf464a015060164f9'),
            ('public.save_recording_comments(uuid,jsonb,integer,uuid)', 'df44b23fc359d38aa49435115978a1eb'),
            ('public.save_recording_transcript(uuid,jsonb,uuid)', '3ad8304f4cbc044ee1883a83fe6e2ebe'),
            ('public.set_assessment_recording(uuid,jsonb,uuid)', 'b23a740d333e918996ea493ce46080e8'),
            ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
            ('public._work_hold()', 'e0479f5f0ab703fd3cd77f677ec34eb2'),
            ('public._work_class_max_bytes()', '3c5df6fb4a11ae55005ec87362fdf95e'),
            ('public._work_class_max_pages()', 'b8ccccd702ef8a8260bd7cf54bc9982a'),
            ('public._work_max_bytes()', '1384cb1ea953d11cea982d60d87e5421'),
            ('public._photo_log(uuid,text,integer,jsonb)', '53859922b32f0e4f2da95052edc130e2'),
            ('student_submit._send_session(text,uuid)', 'c39242f54850eeeada19945ac8123644'),
            ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
            ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
            ('student_submit._work_window(uuid)', '904f6388c7f2b65bfb9f093f343100e4'),
            ('student_submit._group_members(uuid,uuid)', 'b38b1af6f2dc142c94ce1cca454fd0fb'),
            ('student_submit._grading_started(uuid,uuid)', '059a3ce924808dc33421cee5912b0066'),
            ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
            ('student_submit._write_limit(uuid,text,integer)', 'c2edfa96402a2eb7a839db3c106e11a9'),
            ('public._fv_timezone(text)', '028dfb6cb7ab9cf43e29b0267a65d8d6'),
            ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
            ('student_submit._returned_grade(uuid,uuid)', '21706ae9eec783107d9da24e52e1855a'),
            ('public._revision_state(uuid)', '894bb53b0ad066e21f36c3a8038d5c6c'),
            ('public._revision_settle(uuid,uuid,boolean)', '5abc02afbaa29294cdb317838657b37c'),
            ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
            ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
            ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626')
            -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'a visitor (anon) can call none of the new functions',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where ((n.nspname = 'student_submit' and (p.proname = 'rec' or left(p.proname, 4) in ('rec_', '_rec')))
                           or (n.nspname = 'public' and p.proname in ('list_course_recordings', 'save_recording_comments',
                                                                       'save_recording_transcript', 'set_assessment_recording')))
                      and has_function_privilege('anon', p.oid, 'execute'))
union all
select 'a signed-in teacher can call no student_submit recording function',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'student_submit' and (p.proname = 'rec' or left(p.proname, 4) in ('rec_', '_rec'))
                      and has_function_privilege('authenticated', p.oid, 'execute'))
union all
select 'the edge function can call the thirteen routes',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'student_submit' and (p.proname = 'rec' or left(p.proname, 4) = 'rec_')
           and has_function_privilege('service_role', p.oid, 'execute')) = 13
union all
select 'the five tables: row security on, no API role can read them',
       (select count(*) from unnest(array['public.recording_part', 'public.submission_recording', 'public.recording_comments',
                                          'public.recording_transcript', 'public.submission_link']) t
         where (select relrowsecurity from pg_class where oid = to_regclass(t))
           and not has_table_privilege('authenticated', t, 'select') and not has_table_privilege('anon', t, 'select')) = 5
union all
select 'the bucket: private, 100 MB, eleven audio types',
       exists (select 1 from storage.buckets where id = 'student-audio' and not public and file_size_limit = 104857600
                                               and cardinality(allowed_mime_types) = 11)
union all
select 'the bucket''s three policies',
       (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
         and policyname in ('fv_student_audio_teachers_only', 'fv_student_audio_fence', 'fv_student_audio_read')) = 3
union all
select 'write_log takes recording', exists (select 1 from pg_constraint where conrelid = 'student_submit.write_log'::regclass
                                             and conname = 'write_log_kind_check' and pg_get_constraintdef(oid) like '%''recording''%')
union all
select 'every piece has the six settings off',
       not exists (select 1 from public.assessment where takes_recording or takes_link or recording_minutes is not null
                     or recording_minutes_per <> 'all' or self_groups <> 'no' or self_group_max is not null);
