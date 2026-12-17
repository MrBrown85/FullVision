-- Before 2026121710 to 2026121716 (Recently Deleted). Read-only. Expected: no rows.
-- A row names a function that is not as the files were written against, or a thing they make that is already there.
with expected(fn, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('fv_private.bulletin_json(uuid)', 'a9ff292bcbce828af1020e58a5dae1c1'),
    ('fv_private.bulletin_patched(public.bulletin,jsonb,boolean)', '1bcc54d503ed3ce4853ba60bd4ec9e15'),
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
    ('fv_private.class_lock_first(uuid[])', 'ac10eb85706365f9223de9e38ca212ec'),
    ('fv_private.delete_lock_first(text,uuid)', '319a83830de75c85b97e525d1d5f8aba'),
    ('fv_private.mark_audit_gone()', 'e80eb0d226991013dfbc969b5a94c5b5'),
    ('fv_private.same_teacher()', '81cd77e2e122e6b12562a3ff412871f0'),
    ('fv_private.score_audit_row()', 'f52a6421688de78830673b53ff7eb69f'),
    ('fv_private.term_rating_lists(uuid,jsonb)', '912ad835f768c744fae7d1723b25435d'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._push_class_to_grade(uuid,uuid)', '0c1e0557ecddacc049ca279532205c8e'),
    ('public.clear_row_scores(uuid,uuid)', '6cca8cae1c6cd49d34b4878ff14641f6'),
    ('public.course_draft_count(uuid)', '0b3297d61eac0f02f18c3990f6593222'),
    ('public.delete_assessment(uuid)', '3cfeec6333de8b94e29461282bea4e49'),
    ('public.delete_category(uuid)', '69811a77eef7783f0278f16a69ae7388'),
    ('public.duplicate_assessment(uuid,uuid)', '3797369592647effba25aaedaa9f18d6'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.fv_owns_course(uuid)', 'e3afeca06043a6e907e6f4ae777c85da'),
    ('public.fv_owns_enrollment(uuid)', '728526648388367393162be706f7f9ea'),
    ('public.fv_retention_cleanup()', 'ec92c3bfdf6b9c3e4ea8ddd24769b609'),
    ('public.fv_status_counts(uuid,uuid)', '099ffee42b63f7a6ff8f9aca37402e79'),
    ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa'),
    ('public.get_class_bundle(uuid,bigint)', 'f1a9e13f5b152e62feeda5f5fb3d934b'),
    ('public.get_gradebook(uuid)', '7c685561e2564210b3737d241e16d754'),
    ('public.get_learning_map(uuid)', '151c16b70a6f7e70a87985463c62123d'),
    ('public.get_observations(uuid,jsonb,integer,integer)', '184fc8e045969e593ea641901bf2f0c3'),
    ('public.get_student_profile(uuid)', '32fdc89e09de01707c290d60ee3fed64'),
    ('public.get_submission_writing(uuid)', 'ee84838d33a1add2cc9e61877b63045d'),
    ('public.get_withdrawn_student_records(uuid)', 'f0fcd70ecf38d2fdfd8dae40c60cdabf'),
    ('public.list_assessment_copies(uuid)', '6fdf67f7a6fdfe01e42591ec71094ff1'),
    ('public.list_assessment_markup(uuid)', '5e64579a923a0f0c02791b6428e54d98'),
    ('public.list_course_dibels(uuid)', '0f6fd1686f081e0c9fee718237976b2e'),
    ('public.list_course_feedback(uuid)', '7fbe6b367a0c28fd4dd2b894f0dc7711'),
    ('public.list_course_grade_returns(uuid)', '83010b945bff592d14c4e6804c58eb5e'),
    ('public.list_course_recordings(uuid)', 'b2bbd547823379abf464a015060164f9'),
    ('public.list_course_resources(uuid)', 'aedc2494e8d6236cc287a0c1afc9b412'),
    ('public.list_course_student_profiles(uuid)', '382e0819ec46b04a2d431b7e00bcb609'),
    ('public.list_course_submissions(uuid)', 'd1c743247920e9d73b30e2a2e2834aba'),
    ('public.list_no_school_days(uuid)', 'f3457a0747b2896284dcede6ad0bbe44'),
    ('public.list_quiz(uuid)', '4b5a877bdade0126970b90acbfa613d7'),
    ('public.list_quiz_pictures(uuid)', '506b00d5f466cfdf2ce876fc010e9cb8'),
    ('public.list_quiz_tries(uuid)', 'cbd3dd99631ef1edce26b9b70dbfc51d'),
    ('public.list_quiz_written(uuid)', '13cfdf585e9a343d8a6e416481bdc195'),
    ('public.list_team_requests(uuid)', '982b1ce655866ec38a6199c439bbde1a'),
    ('public.save_categories(uuid,jsonb,bigint,uuid)', '852d50f3884509ac296ed385ccf6d0ff'),
    ('student_submit._listed(public.assessment,date)', 'ee5745a778e8ac1cb56f013d1c3e034e'),
    ('student_submit._session_class(text,uuid)', '1ae94981ff32f804d12079a24bd7b41a'),
    ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', '2046b1f068dec7c99c2f1e5a01b9431b'),
    ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e1b5762bc51a1ad2579320cdd5af4176'),
    ('student_submit.reply(text,uuid,uuid,jsonb,text)', '01e34733cb432bd27b9d463486c873ba'),
    ('student_submit.revision_finish(text,uuid,uuid,jsonb,text)', 'c318d2887499162bb1e8fe708f3ed923'),
    ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '8b4fd3d2811030d75d721c1bee3113f6'),
    ('student_submit.revision_unsend(text,uuid,uuid,text)', '2f462712bd33bba734fd4419652c8b9f'),
    ('student_submit.seen(text,uuid,uuid[],text)', '74a9d8ec7adf0d056ccb8294eea716de'),
    ('student_submit.teacher_original_link(uuid,uuid)', 'a714a04ebd64eef0459b4fab7a9acf8d')
    -- FINGERPRINTS-END
)
select fn, coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') as found, md5 as expected
  from expected where coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') <> md5
union all
select 'public.assessment.deleted_at', 'already there', 'absent'
 where exists (select 1 from pg_attribute where attrelid = 'public.assessment'::regclass and attname = 'deleted_at' and not attisdropped)
union all
select 'public.score_audit.enrollment_id', 'already there', 'absent'
 where exists (select 1 from pg_attribute where attrelid = 'public.score_audit'::regclass and attname = 'enrollment_id' and not attisdropped)
union all
-- Every history row has its score (the key cascades): the first file fills its three columns from it.
select 'score_audit rows without a score', count(*)::text, '0'
  from public.score_audit h where not exists (select 1 from public.score s where s.id = h.score_id) having count(*) > 0;
-- The counts the first file's header reports (read-only):
--   select count(*) as history_rows from public.score_audit;
