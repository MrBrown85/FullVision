-- Read-only, on gradebook-prod after ../2026121801_mark_newer_wins.sql. Expected: every row ok.
select v.fn,
       case when coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') = v.becomes then 'ok' else 'NOT AS TESTED' end as definition,
       case when (select string_agg(w, ', ' order by w collate "C")
                    from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                            from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = to_regprocedure(v.fn) and a.grantee <> p.proowner) x) is not distinct from v.may
            then 'ok' else 'GRANTS DIFFER' end as grants
  from (values
    ('fv_private.mark_held(uuid,uuid,text,timestamp with time zone)', '2220dfa67c563c29ba38084630a58614', 'authenticated, service_role'),
    ('fv_private.mark_stamp(uuid,uuid,text,timestamp with time zone)', 'ac260e58d3ce04707edafbad9cfd2e0a', 'authenticated, service_role'),
    ('fv_private.mark_freeze_score(uuid,uuid,timestamp with time zone)', 'b010f583a279d120027cd08fda77e9be', 'authenticated, service_role'),
    ('fv_private.mark_rule_since()', '351ddcda6cebafeafc0bed3d359629fe', 'authenticated, service_role'),
    ('fv_private.mark_clear_all(uuid[],uuid[],timestamp with time zone)', '8346174c78c1873c7fb4fa7a365df052', 'authenticated, service_role'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric,bigint)', 'cc11636e91476d4a717d09074f5ab17a', 'authenticated, service_role'),
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text,bigint)', 'b5a546ebf6f22106fa02ccaaa45e3d48', 'authenticated, service_role'),
    ('public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text,bigint)', '9c43fba8c0e60c07b6ed4279e7d7793b', 'authenticated, service_role'),
    ('public.clear_score(uuid,uuid,bigint)', '7958d48626719fa774658703fdf2c29c', 'authenticated, service_role'),
    ('public.set_score_status(uuid,uuid,text,bigint)', '70ecdf18ac146752cb307dbf50e835d0', 'authenticated, service_role'),
    ('public.save_score_comment(uuid,uuid,text,bigint)', 'b9359354eeb617c70f1b36cfbaee1ca0', 'authenticated, service_role'),
    ('public.set_rubric_check(uuid,uuid,uuid,boolean,bigint)', '57b63bb0955149c71228428f59dc4646', 'authenticated, service_role'),
    ('public.clear_row_scores(uuid,uuid,bigint)', '9580d353fcc2d2d66db56c30c2339b19', 'authenticated, service_role'),
    ('public.clear_column_scores(uuid,bigint)', '20966bdaeb78ba67f17f96d2169d7fde', 'authenticated, service_role')
  ) as v(fn, becomes, may)
union all
select 'old signatures gone', case when to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint,numeric)') is null
                                    and to_regprocedure('public.clear_score(uuid,uuid)') is null
                                    and to_regprocedure('public.clear_row_scores(uuid,uuid)') is null then 'ok' else 'STILL THERE' end, 'ok'
union all
select 'public.mark_change', case when (select relrowsecurity from pg_class where oid = to_regclass('public.mark_change')) then 'ok' else 'MISSING OR NO ROW SECURITY' end,
       case when (select string_agg(grantee || ' ' || privilege_type, ', ' order by grantee collate "C", privilege_type collate "C")
                    from information_schema.role_table_grants
                   where table_schema = 'public' and table_name = 'mark_change' and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role'))
                 = 'authenticated INSERT, authenticated SELECT, authenticated UPDATE' then 'ok' else 'GRANTS DIFFER' end
union all
select 'rule start (fv_newer_wins_marker marks)', case when fv_private.mark_rule_since() is not null then 'ok' else 'MISSING' end, 'ok';
