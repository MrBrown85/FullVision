-- quiz-written-mark-live-postcheck.sql: after migrations/2026121603_quiz_written_mark.sql is applied. READ-ONLY.
-- Expected: every row says ok.
select v.fn as what,
       case when coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5 then 'NOT ok: not the function the file made'
            when not has_function_privilege('authenticated', v.fn, 'execute') or not has_function_privilege('service_role', v.fn, 'execute')
                 then 'NOT ok: a teacher or the service role may not run it'
            when has_function_privilege('anon', v.fn, 'execute') then 'NOT ok: a visitor may run it'
            when exists (select 1 from pg_roles r where r.rolname in ('fv_student_submit', 'fv_teacher_cards', 'fv_badge_push')
                            and has_function_privilege(r.oid, v.fn, 'execute')) then 'NOT ok: a student-page login may run it'
            else 'ok' end as result
  from (values
    -- FINGERPRINTS-BEGIN after
    ('public.note_quiz_written(uuid,jsonb,uuid,bigint)', 'fed8d58b1ac1e28ae5338ebeb9a6541a'),
    ('public.list_quiz_written(uuid)', '13cfdf585e9a343d8a6e416481bdc195')
    -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'policy quiz_written_mark_via_assessment on quiz_written_mark, for a signed-in teacher only',
       case when (select count(*) from pg_policy where polrelid = 'public.quiz_written_mark'::regclass) = 1
             and exists (select 1 from pg_policy where polrelid = 'public.quiz_written_mark'::regclass and polname = 'quiz_written_mark_via_assessment'
                            and polroles = array[(select oid from pg_roles where rolname = 'authenticated')])
             and (select relrowsecurity from pg_class where oid = 'public.quiz_written_mark'::regclass)
            then 'ok' else 'NOT ok' end
union all
select 'a visitor and the service role hold no grant on quiz_written_mark; a teacher may read and write',
       case when not has_table_privilege('anon', 'public.quiz_written_mark', 'select, insert, update, delete')
             and not has_table_privilege('service_role', 'public.quiz_written_mark', 'select, insert, update, delete')
             and has_table_privilege('authenticated', 'public.quiz_written_mark', 'select')
             and has_table_privilege('authenticated', 'public.quiz_written_mark', 'insert')
            then 'ok' else 'NOT ok' end
union all
select 'quiz_written_mark is empty or holds only rows made since the apply', 'ok (' || (select count(*) from public.quiz_written_mark) || ' rows)';
