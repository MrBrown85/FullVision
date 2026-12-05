-- Read-only pre-check, before the apply for migrations/2026120502_score_out_of.sql (2026-12-05).
-- SELECTs only. It returns the rows that differ from what the file was written and tested against, and the count
-- rows (what the file meets; it changes none of them). Only count rows means ready. Run it with public on the
-- search path, as Supabase's SQL tools do.
with want(sig, md5) as (values
    -- What the file calls, patches or relies on, as live has them (md5 of pg_get_functiondef).
    -- FINGERPRINTS-BEGIN precheck
    ('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', '3a878c46479fef1f84c18ffc0802e0cf'),
    ('public._score_audit_diff(uuid,numeric,numeric,text,text)', '2f5d1bb44e726f189f029c3e955a84ea'),
    ('public.get_assessment_detail(uuid)', '55d1f49f14d78a713eebadfd20417afa'),
    ('public.get_class_bundle(uuid,bigint)', 'a9019163176142907924904d9d6f6f93'),
    ('public.get_gradebook(uuid)', '0ca28a1e62ef28fd30e9312e61346041'),
    ('public.import_json_restore(jsonb,uuid)', 'f1f5a633681fc08bf509c9ed4bc7472a'),
    ('public.upsert_score(uuid,uuid,numeric,smallint)', '4422dd90a27fea0e5f50ec2425d07bf3')
    -- FINGERPRINTS-END
),
checks(check_name, value) as (
    select 'fingerprint ' || w.sig, coalesce(md5(pg_get_functiondef(to_regprocedure(w.sig))), 'absent')
      from want w
     where md5(pg_get_functiondef(to_regprocedure(w.sig))) is distinct from w.md5
    union all
    select 'upsert_score is not one function', (select count(*) from pg_proc where proname = 'upsert_score')::text
     where (select count(*) from pg_proc where proname = 'upsert_score') <> 1
    union all
    select 'public.score columns', coalesce(s, 'absent')
      from (select string_agg(attname || ' ' || format_type(atttypid, atttypmod) || case when attnotnull then ' not null' else '' end, ', ' order by attnum) as s
              from pg_attribute where attrelid = to_regclass('public.score') and attnum > 0 and not attisdropped) t
     where s is distinct from 'id uuid not null, enrollment_id uuid not null, assessment_id uuid not null, value numeric, status text, comment text, scored_at timestamp with time zone not null, updated_at timestamp with time zone not null, modifier smallint not null, report_note text, course_id uuid'
    union all
    select 'the check score_out_of_range is already there', 'yes'
     where exists (select 1 from pg_constraint where conrelid = 'public.score'::regclass and conname = 'score_out_of_range')
    union all
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'the role running this does not own score and the functions the file patches', current_user::text
     where (select relowner from pg_class where oid = 'public.score'::regclass) is distinct from (select oid from pg_roles where rolname = current_user)
        or exists (select 1 from pg_proc p
                    where p.oid in (to_regprocedure('public.get_class_bundle(uuid,bigint)'), to_regprocedure('public.get_gradebook(uuid)'),
                                    to_regprocedure('public.import_json_restore(jsonb,uuid)'),
                                    to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint)'))
                      and p.proowner is distinct from (select oid from pg_roles where rolname = current_user))
    union all
    -- What the file meets. It changes none of these rows.
    select 'count: scores (each gets out_of null, the piece''s total)', (select count(*) from public.score)::text
    union all
    select 'count: scores on points pieces', (select count(*) from public.score s join public.assessment a on a.id = s.assessment_id
                                               where a.score_mode = 'points')::text
)
select * from checks order by check_name collate "C", value collate "C";
