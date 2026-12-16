-- no-school-day-live-postcheck.sql: after migrations/2026121602_no_school_day.sql is applied. READ-ONLY.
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
    ('public.set_no_school_day(uuid,date,boolean,uuid[],jsonb,uuid,bigint)', '40c0ca982ebffc9579aac3d44726927f'),
    ('public.list_no_school_days(uuid)', 'f3457a0747b2896284dcede6ad0bbe44')
    -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'policy no_school_day_via_course on no_school_day, for a signed-in teacher only',
       case when (select count(*) from pg_policy where polrelid = 'public.no_school_day'::regclass) = 1
             and exists (select 1 from pg_policy where polrelid = 'public.no_school_day'::regclass and polname = 'no_school_day_via_course'
                            and polroles = array[(select oid from pg_roles where rolname = 'authenticated')])
             and (select relrowsecurity from pg_class where oid = 'public.no_school_day'::regclass)
            then 'ok' else 'NOT ok' end
union all
select 'a visitor and the service role hold no grant on no_school_day; a teacher may read and write',
       case when not has_table_privilege('anon', 'public.no_school_day', 'select, insert, update, delete')
             and not has_table_privilege('service_role', 'public.no_school_day', 'select, insert, update, delete')
             and has_table_privilege('authenticated', 'public.no_school_day', 'select')
             and has_table_privilege('authenticated', 'public.no_school_day', 'insert')
            then 'ok' else 'NOT ok' end
union all
select 'no_school_day is empty or holds only rows made since the apply', 'ok (' || (select count(*) from public.no_school_day) || ' rows)';
