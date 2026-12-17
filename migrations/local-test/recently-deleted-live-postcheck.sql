-- After 2026121710 to 2026121716 (Recently Deleted). Read-only. Expected: every row ok.
with expected(fn, becomes, old_sig, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('fv_private.score_audit_row()', '0c033a3f6572c5b71b4352e777de0240', '', ''),
    ('fv_private.score_audit_gone()', '3173dcd8c9e0caba1eb502ece60a4354', '', ''),
    ('student_submit._listed(public.assessment,date)', '2ac03ef178fe39c1189a993d2d33915f', '', ''),
    ('student_submit.quiz_fix(text,uuid,uuid,jsonb,text)', 'b7e41e3c8b46c288d64b8a3979784c98', '', 'service_role'),
    ('student_submit.rec_take_list(text,uuid,uuid,text,text)', 'e9dfa6b3236e9978e69f76435933aeaf', '', 'service_role'),
    ('student_submit.reply(text,uuid,uuid,jsonb,text)', '2909b9b27ad2381a1092bdcbdfc5fae7', '', 'service_role'),
    ('student_submit.revision_finish(text,uuid,uuid,jsonb,text)', 'c2f2247d16c5d30b96a8cfe574095ac8', '', 'service_role'),
    ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'abba039008d9216bf0aab43e519cf634', '', 'service_role'),
    ('student_submit.revision_unsend(text,uuid,uuid,text)', '60974cac0ae4822f7218afa80e84415a', '', 'service_role'),
    ('student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2', '', 'service_role'),
    ('student_submit.teacher_original_link(uuid,uuid)', 'cd1e078dfade23e9c2f8459527e80429', '', 'service_role'),
    ('public.get_class_bundle(uuid,bigint)', '00096dab93525bcd824f326900355f92', '', 'authenticated, service_role'),
    ('public.get_gradebook(uuid)', '88d3cdf982d1dcb3af45d8f74bdb3e32', '', 'authenticated, service_role'),
    ('public.get_assessment_detail(uuid)', 'c5c028282091a85a98a8008adb062816', '', 'authenticated, service_role'),
    ('public.get_learning_map(uuid)', '7b493867abad66b872aa2c3359b3fcb0', '', 'authenticated, service_role'),
    ('public.get_observations(uuid,jsonb,integer,integer)', 'd22103887511ce704ee2909610f5482b', '', 'authenticated, service_role'),
    ('public.get_student_profile(uuid)', '8fe8fb394beb06dd4db28c31882c9b25', '', 'authenticated, service_role'),
    ('public.get_withdrawn_student_records(uuid)', '600dae121a76247d0cd3f4b5998677f2', '', 'authenticated, service_role'),
    ('public.list_course_student_profiles(uuid)', '6a1b6ce01283970193de7d4190f89b6a', '', 'authenticated, service_role'),
    ('fv_private.bulletin_json(uuid)', 'f492a76455683d0effbca538cf10e21e', '', ''),
    ('public._push_class_to_grade(uuid,uuid)', '175c0a42c5db58d10c661d2eae7e5f91', '', ''),
    ('public.course_draft_count(uuid)', '329514fd3eb7030a0aa8d53a37f93fa7', '', 'authenticated, service_role'),
    ('public.fv_status_counts(uuid,uuid)', 'a566b1a388fabc857364f3a1b49bab64', '', 'authenticated, service_role'),
    ('public.get_submission_writing(uuid)', '3ea4d44444440dee630e56ec49af459e', '', 'authenticated, service_role'),
    ('public.list_assessment_copies(uuid)', '7272f5352cbf673364452b6c6e080d61', '', 'authenticated, service_role'),
    ('public.list_assessment_markup(uuid)', '95253251dfffb9ed8c0db905564bcef7', '', 'authenticated, service_role'),
    ('public.list_course_dibels(uuid)', 'f2bb69be8ce369b86ce6de515b0c986f', '', 'authenticated, service_role'),
    ('public.list_course_feedback(uuid)', '1473dad7710c52d3b978fbd32a4ae6d5', '', 'authenticated, service_role'),
    ('public.list_course_grade_returns(uuid)', '75c6829731aaadc5501bd8493da73ada', '', 'authenticated, service_role'),
    ('public.list_course_recordings(uuid)', '916b5d2793f2211eb261a2b6bf8370dc', '', 'authenticated, service_role'),
    ('public.list_course_resources(uuid)', '193ba912bd39f1cd130cd91f0bc643a9', '', 'authenticated'),
    ('public.list_course_submissions(uuid)', '53a3b7986ab4ce8f139db07f0fa79ef6', '', 'authenticated, service_role'),
    ('public.list_no_school_days(uuid)', '4f29b8d2cf7b1bcba3f714f1c53bc239', '', 'authenticated, service_role'),
    ('public.list_quiz(uuid)', 'ea28e7fdf53f360eb2e7ca23ded1156d', '', 'authenticated'),
    ('public.list_quiz_pictures(uuid)', '36893ed9bbda6558d029d2cd3125265a', '', 'authenticated'),
    ('public.list_quiz_tries(uuid)', 'edc61804daa56fac476a9af281533687', '', 'authenticated'),
    ('public.list_quiz_written(uuid)', 'a2ef12edd415cefbeb5d0dabc7fc1f93', '', 'authenticated, service_role'),
    ('public.list_team_requests(uuid)', 'c95d90fbbe06c18c1a6a955cf301e147', '', 'authenticated, service_role'),
    ('fv_private.bulletin_patched(public.bulletin,jsonb,boolean)', '1232dab3eabb085f33bfdf5c078e9d41', '', ''),
    ('fv_private.term_rating_lists(uuid,jsonb)', 'ac1a8d296308318392e675e9d4eca750', '', 'authenticated'),
    ('public.clear_row_scores(uuid,uuid)', '3d6b515718937edebaa81b2a4c368e52', '', 'authenticated, service_role'),
    ('public.delete_category(uuid)', '13a9ab2f0ab4be9e9ea115df876ef202', '', 'authenticated, service_role'),
    ('public.duplicate_assessment(uuid,uuid)', 'c5ee954f4f052bfa3dbf7f7877629705', '', 'authenticated, service_role'),
    ('public.save_categories(uuid,jsonb,bigint,uuid)', 'f40c71f1327b3ff4d27918190adb9110', '', 'authenticated, service_role'),
    ('public.fv_retention_cleanup()', '3f0e09cda9188a90b83293ad1069e331', '', 'service_role'),
    ('public.delete_assessment(uuid,uuid,bigint)', '058c245f2d4b48a1904ef033da39c8ce', 'public.delete_assessment(uuid)', 'authenticated, service_role'),
    ('public.restore_assessment(uuid,uuid,bigint)', 'b45c391e556cd59b16f62dfb5253a6e5', '', 'authenticated, service_role'),
    ('public.delete_assessment_forever(uuid,timestamp with time zone,uuid)', '0f991a9aab4c92ff047ab585bc5a9ba9', '', 'authenticated, service_role'),
    ('public.list_deleted_assessments(uuid)', '21c28bd5984f3b2e16ae1ca417cfb80f', '', 'authenticated, service_role')
    -- FINGERPRINTS-END
)
select fn, case when coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') <> becomes then 'NOT AS TESTED'
                when old_sig <> '' and to_regprocedure(old_sig) is not null then 'THE OLD ONE IS STILL THERE'
                when coalesce((select string_agg(w, ', ' order by w collate "C") from (
                        select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                          from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                         where p.oid = to_regprocedure(fn) and a.grantee <> p.proowner
                           and a.grantee is distinct from to_regrole('fv_student_submit')) x), '') <> may then 'GRANTS DIFFER'
                else 'ok' end
  from expected
union all
select 'student_submit routes run by fv_student_submit',
       case when not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then 'ok'
            when (select bool_and(has_function_privilege('fv_student_submit', p.oid, 'execute')) from pg_proc p
                   where p.pronamespace = 'student_submit'::regnamespace
                     and p.proname in ('quiz_fix', 'reply', 'revision_start', 'revision_finish', 'revision_unsend', 'seen', 'rec_take_list')) then 'ok'
            else 'A GRANT IS MISSING' end
union all
select 'assessment and score_audit columns', case when count(*) = 5 then 'ok' else 'MISSING' end from pg_attribute
 where not attisdropped and ((attrelid = 'public.assessment'::regclass and attname in ('deleted_at', 'deleted_changed_at'))
    or (attrelid = 'public.score_audit'::regclass and attname in ('enrollment_id', 'assessment_id', 'course_id')))
union all
select 'score_audit: no key to score, its teacher reads it', case when not exists (select 1 from pg_constraint where conname = 'score_audit_score_id_fkey')
             and (select count(*) from pg_policy where polrelid = 'public.score_audit'::regclass) = 1 then 'ok' else 'CHECK IT' end
union all
select 'pieces in Recently Deleted (information)', count(*)::text from public.assessment where deleted_at is not null;
