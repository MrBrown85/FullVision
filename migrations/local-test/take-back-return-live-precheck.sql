-- Before 2026121701 and 2026121702 (take back a return). Read-only. Expected: no rows.
-- A row names a function that is not as the files were written against, or a thing they make that is already there.
with expected(fn, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2'),
    ('fv_private.class_settings_newer_since()', 'e6c9ec8e8b636db88ed9dbbdf8953724'),
    ('public._grade_copy(uuid,uuid)', 'bdb136d271ad936d633d7029fae91642'),
    ('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '89899f9dbc1569f7f1cc4216e252eb32'),
    ('public._grade_return_holds(uuid)', '51d6525109333424405e826bbc303b90'),
    ('public._grade_return_lock(uuid)', '530dca441198b1546a4ec4967cd83b9f'),
    ('public._grade_return_lock_first(uuid)', '4d85813e08aaeb108cda95d85f3d66e4'),
    ('public._grade_return_one(uuid,uuid,timestamptz)', '99e3165d005b5b2020ec40dcf307c689'),
    ('public._grade_return_release()', '81222b025ca3625612b1bcd3ff9e2431'),
    ('public._markup_give(uuid,uuid)', '68ed4bdfa5ca39324217788ff02169a4'),
    ('public._revision_settle(uuid,uuid,boolean)', '5abc02afbaa29294cdb317838657b37c'),
    ('public._touch_course_sync_cursor(uuid,text)', 'b0b9eb6dbbe09e9edc5640cde262248d'),
    ('public.course_draft_count(uuid)', '65c23f8cbce58587ebd640c7f40e1e89'),
    ('public.fv_idem_check(uuid,text)', '1c7b546434bee4b774557e0e6b16024f'),
    ('public.fv_idem_store(uuid,text,jsonb)', '6d0b48c458d273a332db39e1a4b68626'),
    ('public.fv_owns_assessment(uuid)', '9f4c680c35f9f3ac32e8290824707673'),
    ('public.fv_retention_cleanup()', '3c196d813950a92e1838e4de40f87887'),
    ('public.list_course_grade_returns(uuid)', '0779f1e345fb278fd8702592163784c1'),
    ('public.return_for_revision(uuid,uuid,jsonb,uuid)', '796642fa70d36b2ab3fbbae09c05adb2'),
    ('public.return_grades(uuid,uuid[],uuid)', '7f38e838fd64a648e230ab232c5cce28'),
    ('public.return_work(uuid,uuid[],uuid)', '13f1d5ec77567d5909c49c493ad77b64'),
    ('public.update_course(uuid,jsonb,uuid,bigint)', '51d286d05947530912dc21422b034fff'),
    ('student_submit.feedback(text,uuid,text)', '73b78adc4b6661bc99ca0eaebf2e81bb'),
    ('student_submit.markup(text,uuid,uuid,text)', '2296aefc4e38f67aad5722a2637c2fb4'),
    ('student_submit.reply(text,uuid,uuid,jsonb,text)', 'c62efad49630d212de8357e64a23088f'),
    ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '9b0557f8af6e5475bf5d1e3abb110b7c'),
    ('student_submit.writing(text,uuid,uuid,text)', 'ded44bf06f5ca15e344c07cfa1a316a1')
    -- FINGERPRINTS-END
)
select fn as what, coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') as found, md5 as expected
  from expected
 where md5(pg_get_functiondef(to_regprocedure(fn))) is distinct from md5
union all
select 'column grade_return.' || attname, 'there', 'absent' from pg_attribute
 where attrelid = 'public.grade_return'::regclass and attname in ('return_changed_at', 'taken_back_at') and not attisdropped
union all
select 'table grade_return_take_back', 'there', 'absent' where to_regclass('public.grade_return_take_back') is not null
union all
select 'server_version_num', current_setting('server_version_num'), '17xxxx' where current_setting('server_version_num')::int / 10000 <> 17;
