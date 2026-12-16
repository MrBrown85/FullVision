-- Read-only pre-check, before the apply for migrations/2026121601_newer_change_wins.sql (2026-12-16).
-- SELECTs only, catalog only: no row of any table is read. It returns the rows that differ from what the file was
-- written and tested against: no rows means ready. (The fingerprints are newer-change-wins-live-fingerprints.sql; the
-- row counts are newer-change-wins-live-counts.sql.)
-- Run it as the role that will apply the file, with public on the search path, as Supabase's SQL tools do.
with six(name, old_sig, new_sig) as (values
    -- FINGERPRINTS-BEGIN precheck
    ('upsert_goal', 'public.upsert_goal(uuid,uuid,text,uuid)', 'public.upsert_goal(uuid,uuid,text,uuid,bigint)'),
    ('upsert_reflection', 'public.upsert_reflection(uuid,uuid,text,integer,uuid)', 'public.upsert_reflection(uuid,uuid,text,integer,uuid,bigint)'),
    ('upsert_core_self_assessment', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid)', 'public.upsert_core_self_assessment(uuid,text,text,integer,text,text,uuid,bigint)'),
    ('save_report_config', 'public.save_report_config(uuid,jsonb,text,uuid)', 'public.save_report_config(uuid,jsonb,text,uuid,bigint)'),
    ('save_term_rating', 'public.save_term_rating(uuid,integer,jsonb,uuid)', 'public.save_term_rating(uuid,integer,jsonb,uuid,bigint)'),
    ('save_term_attendance', 'public.save_term_attendance(uuid,integer,integer,integer,uuid)', 'public.save_term_attendance(uuid,integer,integer,integer,uuid,bigint)')
    -- FINGERPRINTS-END
),
tables(name) as (values ('goal'), ('reflection'), ('core_self_assessment'), ('report_config'), ('term_rating')),
checks(check_name, value) as (
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'not one function in public: ' || s.name, (select count(*) from pg_proc where proname = s.name and pronamespace = 'public'::regnamespace)::text
      from six s
     where (select count(*) from pg_proc where proname = s.name and pronamespace = 'public'::regnamespace) <> 1
    union all
    select 'the function with p_made_ms_ago is already there: ' || s.new_sig, 'yes'
      from six s
     where to_regprocedure(s.new_sig) is not null
    union all
    select 'the role running this does not own ' || s.name, current_user::text
      from six s
     where (select proowner from pg_proc where oid = to_regprocedure(s.old_sig)) is distinct from (select oid from pg_roles where rolname = current_user)
    union all
    select 'a comment on ' || s.old_sig || ' (dropping it would lose it)', 'yes'
      from six s
     where obj_description(to_regprocedure(s.old_sig), 'pg_proc') is not null
    union all
    select 'who may run ' || s.old_sig || ' (expected authenticated, service_role)', coalesce(g, 'its owner only')
      from six s,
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
    select 'already there: column ' || c.relname || '.' || a.attname, 'yes'
      from pg_attribute a join pg_class c on c.oid = a.attrelid
     where c.relnamespace = 'public'::regnamespace and not a.attisdropped
       and ((c.relname in ('goal', 'reflection', 'core_self_assessment', 'report_config') and a.attname = 'changed_at')
            or (c.relname = 'term_rating' and a.attname = 'field_changed'))
    union all
    select 'already there: ' || x, 'yes'
      from (values ('public.fv_newer_wins_marker')) v(x) where to_regclass(x) is not null
    union all
    select 'already there: ' || x, 'yes'
      from (values ('fv_private.change_time(bigint)'), ('fv_private.newer_wins_since()'), ('fv_private.core_self_changed_at()')) v(x)
     where to_regprocedure(x) is not null
    union all
    select 'already there: trigger ' || tgname || ' on core_self_assessment', 'yes'
      from pg_trigger
     where tgrelid = 'public.core_self_assessment'::regclass and not tgisinternal
       and tgname in ('core_self_assessment_changed_at', 'course_sync_cursor_core_self_assessment_student_records')
)
select * from checks order by check_name collate "C", value collate "C";
