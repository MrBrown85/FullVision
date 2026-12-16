-- Read-only pre-check, before the apply for migrations/2026121608_class_settings_newer_wins.sql (2026-12-16).
-- SELECTs only, catalog only: no row of any table is read. It returns the rows that differ from what the file was
-- written and tested against: no rows means ready. Run it as the role that will apply the file, with public on the
-- search path, as Supabase's SQL tools do.
with fns(name, old_sig, new_sig) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('update_course', 'public.update_course(uuid,jsonb,uuid)', 'public.update_course(uuid,jsonb,uuid,bigint)')
    -- FINGERPRINTS-END
),
tables(name) as (values ('course'), ('fv_newer_wins_marker')),
checks(check_name, value) as (
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'not one function in public: ' || s.name, (select count(*) from pg_proc where proname = s.name and pronamespace = 'public'::regnamespace)::text
      from fns s
     where (select count(*) from pg_proc where proname = s.name and pronamespace = 'public'::regnamespace) <> 1
    union all
    select 'the new function is already there: ' || s.new_sig, 'yes'
      from fns s
     where to_regprocedure(s.new_sig) is not null
    union all
    select 'the role running this does not own ' || s.name, current_user::text
      from fns s
     where (select proowner from pg_proc where oid = to_regprocedure(s.old_sig)) is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'a comment on ' || s.old_sig || ' (dropping it would lose it)', 'yes'
      from fns s
     where obj_description(to_regprocedure(s.old_sig), 'pg_proc') is not null
    union all
    select 'who may run ' || s.old_sig || ' (expected authenticated, service_role)', coalesce(g, 'its owner only')
      from fns s,
           lateral (select string_agg(w, ', ' order by w collate "C") as g
                      from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                              from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                             where p.oid = to_regprocedure(s.old_sig) and a.grantee <> p.proowner) x) t
     where g is distinct from 'authenticated, service_role'
    union all
    select 'the role running this does not own the table ' || t.name, current_user::text
      from tables t
     where (select relowner from pg_class where oid = to_regclass('public.' || t.name)) is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'already there: column course.setting_changed', 'yes'
      from pg_attribute a
     where a.attrelid = 'public.course'::regclass and not a.attisdropped and a.attname = 'setting_changed'
    union all
    select 'already there: fv_private.class_settings_newer_since()', 'yes'
     where to_regprocedure('fv_private.class_settings_newer_since()') is not null
    union all
    select '2026121601 is not there: no ' || x, 'missing'
      from (values ('fv_private.change_time(bigint)')) v(x) where to_regprocedure(x) is null
    union all
    select '2026121601 is not there: no public.fv_newer_wins_marker', 'missing'
     where to_regclass('public.fv_newer_wins_marker') is null
)
select * from checks order by check_name collate "C", value collate "C";
