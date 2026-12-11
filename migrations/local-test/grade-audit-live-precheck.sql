-- Read-only pre-check, before the apply of migrations/2026121004_grade_audit_by_trigger.sql (2026-12-10).
-- SELECTs only. Each row is a check (result ok or NOT OK) or a count (result count). Ready means no row NOT OK. Run
-- it with public on the search path, as Supabase's SQL tools do. The counts say how many audit rows there are now,
-- and how many one restore of the biggest class could add (one per score with a value or a status, up to eleven per
-- term rating).
with want(sig, md5) as (values
    -- FINGERPRINTS-BEGIN pre
    ('public.clear_column_scores(uuid)', '2eef90e77ca6c84c36832bdd18bb53e5'),
    ('public.clear_row_scores(uuid,uuid)', '326e27cf74efda1aba93850f4b64baed'),
    ('public.clear_score(uuid,uuid)', 'd8feb239565496f518c02803df0097a8'),
    ('public.set_score_status(uuid,uuid,text)', '785597b37ce5d5fdb9b9c19f97c89fca'),
    ('public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'a2e5ab43d2362db70a03794c1e167557'),
    ('public.save_term_attendance(uuid,integer,integer,integer)', '0318d2cd0759862f20a15ea04531e127'),
    ('public.save_term_rating(uuid,integer,jsonb)', 'f76b9e4dd25e39241b1cd08a9a4eb3da'),
    ('public._score_audit_diff(uuid,numeric,numeric,text,text)', '2f5d1bb44e726f189f029c3e955a84ea'),
    ('public._term_rating_audit_field(uuid,text,text,text)', '23b66de03546627aa5583ca093946147')
    -- FINGERPRINTS-END
    , ('public.fv_owns_term_rating(uuid)', '000876617e013acb95c56932b42d1f02')
    , ('fv_private.same_teacher()', '81cd77e2e122e6b12562a3ff412871f0')
    , ('fv_private.same_teacher_problem(jsonb,text[])', 'c79c97b49b7d5d31b1e9e72c9f4145a1')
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
      from unnest(array['public.score', 'public.term_rating', 'public.score_audit', 'public.term_rating_audit',
                        'public.term_rating_dimension', 'public.term_rating_strength', 'public.term_rating_growth_area',
                        'public.term_rating_assessment', 'public.term_rating_observation']) t
      left join pg_class c on c.oid = to_regclass(t)
    union all
    select 4, 'no trigger is named grade_audit yet', coalesce(string_agg(tgrelid::regclass::text, ', '), 'none'),
           case when count(*) = 0 then 'ok' else 'NOT OK' end
      from pg_trigger where tgname = 'grade_audit' and not tgisinternal
    union all
    select 5, 'score_audit rows', count(*)::text, 'count' from score_audit
    union all
    select 6, 'term_rating_audit rows', count(*)::text, 'count' from term_rating_audit
    union all
    select 7, 'scores with a value or a status, all classes', count(*)::text, 'count' from score where value is not null or status is not null
    union all
    select 8, 'the most in one class (a restore of it could add as many score_audit rows)', coalesce(max(n), 0)::text, 'count'
      from (select course_id, count(*) n from score where value is not null or status is not null group by 1) x
    union all
    select 9, 'term ratings in the class with the most (a restore could add up to 11 rows each)', coalesce(max(n), 0)::text, 'count'
      from (select e.course_id, count(*) n from term_rating tr join enrollment e on e.id = tr.enrollment_id group by 1) x
)
select name, detail, result from checks order by n, name;
