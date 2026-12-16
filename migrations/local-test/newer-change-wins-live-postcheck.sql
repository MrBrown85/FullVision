-- Read-only post-check, after the apply for migrations/2026121601_newer_change_wins.sql (2026-12-16).
-- SELECTs only; the one table row it reads is the marker's time. Every row says ok. Run it with public on the search
-- path, as Supabase's SQL tools do.
with want(fn, after_md5, old_sig, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
    ('public.upsert_goal(uuid,uuid,text,uuid,bigint)', '8c759b287f497a5f2f9e9f8a5d0902a3', 'public.upsert_goal(uuid,uuid,text,uuid)', 'authenticated, service_role'),
    ('public.upsert_reflection(uuid,uuid,text,integer,uuid,bigint)', '8502251a9dbc9e481890e663d4829497', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'authenticated, service_role'),
    ('public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid,bigint)', '2a528561e865d005792e34ed494a901f', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'authenticated, service_role'),
    ('public.save_report_config(uuid,jsonb,text,uuid,bigint)', '27c2ef059301c165bdc9b76d9ee54978', 'public.save_report_config(uuid,jsonb,text,uuid)', 'authenticated, service_role'),
    ('public.save_term_rating(uuid,integer,jsonb,uuid,bigint)', '6103f82f40c57356834190978a27368d', 'public.save_term_rating(uuid,integer,jsonb,uuid)', 'authenticated, service_role'),
    ('public.save_term_attendance(uuid,integer,integer,integer,uuid,bigint)', 'b3f92db876159c22ebeb7675e37e1e58', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)', 'authenticated, service_role'),
    ('public.list_course_core_self_assessments(uuid)', 'eec32b902886d9d4dee7bc2c9d24c9f5', '', 'authenticated, service_role'),
    ('public.list_course_goal_dates(uuid)', 'af59edd9aa8a4cba7d8f577e4060fe32', '', 'authenticated, service_role'),
    ('fv_private.change_time(bigint)', 'a14aab459d4d7b19ee6eb5b4ba0d8db2', '', 'authenticated, service_role'),
    ('fv_private.newer_wins_since()', '09ecb1d0ec3c788bf2003344ba626e87', '', 'authenticated, service_role'),
    ('fv_private.core_self_changed_at()', '1c8d9f21695d93e5d62e93b917597da8', '', '')
    -- FINGERPRINTS-END
)
select 'fingerprint ' || fn as check,
       case when md5(pg_get_functiondef(to_regprocedure(fn))) = after_md5 then 'ok'
            else 'NOT AS EXPECTED: ' || coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') end as value
  from want
union all
select 'the old signature is gone: ' || old_sig,
       case when to_regprocedure(old_sig) is null then 'ok' else 'NOT AS EXPECTED' end
  from want where old_sig <> ''
union all
select 'who may run ' || fn || ': ' || case when may = '' then 'its owner only' else may end,
       case when coalesce((select string_agg(x.w, ', ' order by x.w collate "C")
                    from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                            from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = to_regprocedure(want.fn) and a.grantee <> p.proowner) x), '') = may
            then 'ok' else 'NOT AS EXPECTED' end
  from want
union all
select 'the five columns are there',
       case when (select count(*) from pg_attribute a join pg_class c on c.oid = a.attrelid
                   where c.relnamespace = 'public'::regnamespace and not a.attisdropped
                     and ((c.relname in ('goal', 'reflection', 'core_self_assessment', 'report_config') and a.attname = 'changed_at')
                          or (c.relname = 'term_rating' and a.attname = 'field_changed'))) = 5 then 'ok' else 'NOT AS EXPECTED' end
union all
select 'the two triggers on core_self_assessment are there',
       case when (select count(*) from pg_trigger where tgrelid = 'public.core_self_assessment'::regclass and not tgisinternal
                     and tgname in ('core_self_assessment_changed_at', 'course_sync_cursor_core_self_assessment_student_records')) = 2
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'the marker holds one time, not in the future',
       case when (select count(*) from public.fv_newer_wins_marker where name = 'term_rating' and applied_at <= now()) = 1
            then 'ok' else 'NOT AS EXPECTED' end
union all
select 'no client role holds a grant on the marker table',
       case when not exists (select 1 from information_schema.role_table_grants
                              where table_schema = 'public' and table_name = 'fv_newer_wins_marker'
                                and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role'))
             and (select relrowsecurity from pg_class where oid = 'public.fv_newer_wins_marker'::regclass)
            then 'ok' else 'NOT AS EXPECTED' end;
