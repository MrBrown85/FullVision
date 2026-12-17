-- After 2026121701 and 2026121702 (take back a return). Read-only. Expected: every row ok.
with expected(fn, becomes, old_sig, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public._grade_return_one(uuid,uuid,timestamptz,timestamptz)', '431905756138981487ed741b49890d27', 'public._grade_return_one(uuid,uuid,timestamptz)', 'service_role'),
    ('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', '61c21e3518f7a3be51cc6cbf2a4c9dd1', '', 'service_role'),
    ('public._grade_return_release()', '59cba835055f14ece275ebe4b87345bc', '', 'service_role'),
    ('public.return_grades(uuid,uuid[],uuid,bigint)', '6fee20fdb710a8d8b1c53d558bc6545f', 'public.return_grades(uuid,uuid[],uuid)', 'authenticated, service_role'),
    ('public.return_work(uuid,uuid[],uuid,bigint)', '0f874c5f66faec41135b9f7d76f0bfc9', 'public.return_work(uuid,uuid[],uuid)', 'authenticated, service_role'),
    ('public.return_for_revision(uuid,uuid,jsonb,uuid,bigint)', '4798e93d381526091adfb68456f54102', 'public.return_for_revision(uuid,uuid,jsonb,uuid)', 'authenticated, service_role'),
    ('public.list_course_grade_returns(uuid)', '83010b945bff592d14c4e6804c58eb5e', '', 'authenticated, service_role'),
    ('public.course_draft_count(uuid)', '0b3297d61eac0f02f18c3990f6593222', '', 'authenticated, service_role'),
    ('public.fv_retention_cleanup()', 'ec92c3bfdf6b9c3e4ea8ddd24769b609', '', 'service_role'),
    ('public.take_back_return(uuid,uuid[],uuid,bigint)', 'bd02204919b6ee01d1d4e90bb9e433da', '', 'authenticated, service_role'),
    ('fv_private.grade_return_take_back_gone()', '58cf2251a44cd0dd74c8d3f4ecbde128', '', ''),
    ('student_submit.markup(text,uuid,uuid,text)', '1f69bf8267b08267fa11b45afdca173f', '', 'service_role'),
    ('student_submit.writing(text,uuid,uuid,text)', 'b5b6fcfabea4d3b278b4e04e32269ed7', '', 'service_role'),
    ('student_submit.reply(text,uuid,uuid,jsonb,text)', '01e34733cb432bd27b9d463486c873ba', '', 'service_role'),
    ('student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', '8b4fd3d2811030d75d721c1bee3113f6', '', 'service_role'),
    ('student_submit.feedback(text,uuid,text)', 'ff46772bb32a57893dd6c772674862de', '', 'service_role')
    -- FINGERPRINTS-END
)
select fn as what,
       case when md5(pg_get_functiondef(to_regprocedure(fn))) is distinct from becomes then 'CHANGED'
            when old_sig <> '' and to_regprocedure(old_sig) is not null then 'OLD FORM STILL THERE'
            when has_function_privilege('anon', to_regprocedure(fn), 'execute') then 'A VISITOR MAY RUN IT'
            when may like 'authenticated%' and not has_function_privilege('authenticated', to_regprocedure(fn), 'execute') then 'A TEACHER MAY NOT RUN IT'
            else 'ok' end as result
  from expected
union all
select 'student_submit routes run by fv_student_submit',
       case when not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then 'ok'
            when (select bool_and(has_function_privilege('fv_student_submit', p.oid, 'execute')) from pg_proc p
                   where p.pronamespace = 'student_submit'::regnamespace and p.proname in ('markup', 'writing', 'reply', 'revision_start', 'feedback')) then 'ok'
            else 'A GRANT IS MISSING' end
union all
select 'grade_return columns', case when count(*) = 2 then 'ok' else 'MISSING' end from pg_attribute
 where attrelid = 'public.grade_return'::regclass and attname in ('return_changed_at', 'taken_back_at') and not attisdropped
union all
select 'grade_return_take_back: row security on, one read policy, select only',
       case when (select relrowsecurity from pg_class where oid = 'public.grade_return_take_back'::regclass)
             and (select count(*) from pg_policy where polrelid = 'public.grade_return_take_back'::regclass) = 1
             and not has_table_privilege('anon', 'public.grade_return_take_back', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.grade_return_take_back', 'insert, update, delete') then 'ok' else 'CHECK IT' end;
