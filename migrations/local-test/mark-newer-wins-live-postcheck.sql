-- Read-only, on gradebook-prod after ../2026121801_mark_newer_wins.sql. Expected: every row ok.
select v.fn,
       case when coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') = v.becomes then 'ok' else 'NOT AS TESTED' end as definition,
       case when (select string_agg(w, ', ' order by w collate "C")
                    from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                            from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = to_regprocedure(v.fn) and a.grantee <> p.proowner) x) is not distinct from v.may
            then 'ok' else 'GRANTS DIFFER' end as grants
  from (values
    ('fv_private.mark_held(uuid,uuid,text,timestamp with time zone)', '4f0da2bcf8b4508400cbde24e5465df4', 'authenticated, service_role'),
    ('fv_private.mark_stamp(uuid,uuid,text,timestamp with time zone)', 'ac260e58d3ce04707edafbad9cfd2e0a', 'authenticated, service_role'),
    ('fv_private.mark_freeze_score(uuid,uuid,timestamp with time zone)', '168631fb5cf0ad3a2a210cdc9a6dfb9f', 'authenticated, service_role'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric,bigint)', 'ba061ca501944c814dff75b1089f15ab', 'authenticated, service_role'),
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text,bigint)', '6aba283919be65472323752efe587b5b', 'authenticated, service_role'),
    ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text,bigint)', '3c275652682d43e8e7e8506e6703836c', 'authenticated, service_role'),
    ('public.clear_score(uuid,uuid,bigint)', '77bd27b3abbc218fa42bc158d6775520', 'authenticated, service_role'),
    ('public.set_score_status(uuid,uuid,text,bigint)', 'e4c689b43c0509904b2621f3e9a19fd8', 'authenticated, service_role'),
    ('public.save_score_comment(uuid,uuid,text,bigint)', 'c87f1004f1c6dbee0213bceeb3ddf464', 'authenticated, service_role'),
    ('public.set_rubric_check(uuid,uuid,uuid,boolean,bigint)', 'ffdf9d520d8232650f7f2a5b3e1a6fc1', 'authenticated, service_role'),
    ('public.clear_row_scores(uuid,uuid)', '947873bd2469f050731ee39387e73b69', 'authenticated, service_role'),
    ('public.clear_column_scores(uuid)', '350c1915b85f4dd9c167c6d797f54836', 'authenticated, service_role')
  ) as v(fn, becomes, may)
union all
select 'old signatures gone', case when to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint,numeric)') is null
                                    and to_regprocedure('public.clear_score(uuid,uuid)') is null then 'ok' else 'STILL THERE' end, 'ok'
union all
select 'public.mark_change', case when (select relrowsecurity from pg_class where oid = to_regclass('public.mark_change')) then 'ok' else 'MISSING OR NO ROW SECURITY' end,
       case when (select string_agg(grantee || ' ' || privilege_type, ', ' order by grantee collate "C", privilege_type collate "C")
                    from information_schema.role_table_grants
                   where table_schema = 'public' and table_name = 'mark_change' and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role'))
                 = 'authenticated INSERT, authenticated SELECT, authenticated UPDATE' then 'ok' else 'GRANTS DIFFER' end;
