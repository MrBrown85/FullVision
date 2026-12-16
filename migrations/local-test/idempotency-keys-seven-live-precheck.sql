-- Read-only pre-check, before the apply for migrations/2026121501_idempotency_keys_seven.sql (2026-12-15).
-- SELECTs only, catalog only: no row of any table is read. It returns the rows that differ from what the file was
-- written and tested against: no rows means ready. (The fingerprints are idempotency-keys-seven-live-fingerprints.sql.)
-- Run it as the role that will apply the file, with public on the search path, as Supabase's SQL tools do.
with seven(name, old_sig, new_sig) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('save_term_rating', 'public.save_term_rating(uuid,integer,jsonb)', 'public.save_term_rating(uuid,integer,jsonb,uuid)'),
    ('save_report_config', 'public.save_report_config(uuid,jsonb,text)', 'public.save_report_config(uuid,jsonb,text,uuid)'),
    ('update_course', 'public.update_course(uuid,jsonb)', 'public.update_course(uuid,jsonb,uuid)'),
    ('upsert_goal', 'public.upsert_goal(uuid,uuid,text)', 'public.upsert_goal(uuid,uuid,text,uuid)'),
    ('upsert_core_self_assessment', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text)', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)'),
    ('upsert_reflection', 'public.upsert_reflection(uuid,uuid,text,integer)', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)'),
    ('save_term_attendance', 'public.save_term_attendance(uuid,integer,integer,integer)', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'not one function in public: ' || s.name, (select count(*) from pg_proc where proname = s.name and pronamespace = 'public'::regnamespace)::text
      from seven s
     where (select count(*) from pg_proc where proname = s.name and pronamespace = 'public'::regnamespace) <> 1
    union all
    select 'the keyed function is already there: ' || s.new_sig, 'yes'
      from seven s
     where to_regprocedure(s.new_sig) is not null
    union all
    select 'the role running this does not own ' || s.name, current_user::text
      from seven s
     where (select proowner from pg_proc where oid = to_regprocedure(s.old_sig)) is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'a comment on ' || s.old_sig || ' (dropping it would lose it)', 'yes'
      from seven s
     where obj_description(to_regprocedure(s.old_sig), 'pg_proc') is not null
    union all
    select 'who may run ' || s.old_sig || ' (expected authenticated, service_role)', coalesce(g, 'its owner only')
      from seven s,
           lateral (select string_agg(w, ', ' order by w collate "C") as g
                      from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                              from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                             where p.oid = to_regprocedure(s.old_sig) and a.grantee <> p.proowner) x) t
     where g is distinct from 'authenticated, service_role'
)
select * from checks order by check_name collate "C", value collate "C";
