-- Read-only pre-check, before the apply of migrations/2026121005_mark_audit.sql (2026-12-10).
-- SELECTs only. Each row is a check (result ok or NOT OK) or a count (result count). Ready means no row NOT OK. Run
-- it with public on the search path, as Supabase's SQL tools do. The counts say how many marks there are, how many
-- history rows one restore of the biggest class could add (one per mark with a level, one per tick), and how many
-- marks were saved in the last 30 days (about what a month adds: a mark saved twice adds two rows, a cleared one
-- leaves no updated_at behind).
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN pre
    ('public.fv_retention_cleanup()', 'a8da46d6664ba5956f4215ba3b2ada39'),
    ('fv_private.mark_audit_row()', 'absent'),
    ('fv_private.mark_audit_gone()', 'absent')
    -- FINGERPRINTS-END
    , ('public.fv_owns_score_cell(uuid,uuid)', 'af9e8c17c46771a9d5b8e1fd52c9e8d2')
    , ('fv_private.same_teacher()', '81cd77e2e122e6b12562a3ff412871f0')
    , ('fv_private.same_teacher_problem(jsonb,text[])', 'c79c97b49b7d5d31b1e9e72c9f4145a1')
    , ('fv_private.teacher_of(text,uuid)', 'a722b3c4140ec5c9b5439a3551ff3d4b')
), marks(course_id, kind, valued, touched) as (
    select course_id, 'rubric', value is not null, updated_at > now() - interval '30 days' from rubric_score
    union all
    select course_id, 'tag', value is not null, updated_at > now() - interval '30 days' from tag_score
    union all
    select course_id, 'check', true, created_at > now() - interval '30 days' from rubric_check_score
), checks(n, name, detail, result) as (
    select 1, 'server is PostgreSQL 17', current_setting('server_version'),
           case when current_setting('server_version_num')::int / 10000 = 17 then 'ok' else 'NOT OK' end
    union all
    select 2, 'function ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent'),
           case when coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent') = w.md5 then 'ok' else 'NOT OK' end
      from want w
    union all
    select 3, 'owner of ' || t, coalesce(c.relowner::regrole::text, 'absent') || case when c.relforcerowsecurity then ', forces row security' else '' end,
           case when c.relowner = (select oid from pg_roles where rolname = current_user) and not c.relforcerowsecurity then 'ok' else 'NOT OK' end
      from unnest(array['public.rubric_score', 'public.tag_score', 'public.rubric_check_score',
                        'public.enrollment', 'public.assessment', 'public.teacher']) t
      left join pg_class c on c.oid = to_regclass(t)
    union all
    select 4, 'no table public.mark_audit yet', coalesce(to_regclass('public.mark_audit')::text, 'none'),
           case when to_regclass('public.mark_audit') is null then 'ok' else 'NOT OK' end
    union all
    select 5, 'no trigger is named mark_audit or mark_audit_gone yet', coalesce(string_agg(tgrelid::regclass::text, ', '), 'none'),
           case when count(*) = 0 then 'ok' else 'NOT OK' end
      from pg_trigger where tgname in ('mark_audit', 'mark_audit_gone') and not tgisinternal
    union all
    select 6, 'marks with a level or a tick, ' || kind, count(*) filter (where valued)::text, 'count'
      from marks group by kind
    union all
    select 7, 'the most in one class (a restore of it into a new class adds as many history rows)', coalesce(max(n), 0)::text, 'count'
      from (select course_id, count(*) n from marks where valued group by 1) x
    union all
    select 8, 'classes with any', count(distinct course_id)::text, 'count' from marks where valued
    union all
    select 9, 'marks saved in the last 30 days, ' || kind, count(*) filter (where touched)::text, 'count'
      from marks group by kind
)
select name, detail, result from checks order by n, name;
