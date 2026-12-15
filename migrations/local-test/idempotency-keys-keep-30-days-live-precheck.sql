-- Read-only pre-check, before the apply for migrations/2026121502_idempotency_keys_keep_30_days.sql (2026-12-15).
-- SELECTs only: the catalog, pg_cron's job table, and fv_idempotency's row counts and size (no key or answer is
-- read). Run it as the role that will apply the file. Expected: one row, kind "size", and no row of kind "problem".
-- The "size" row is what the table holds now and about what it will hold once keys are kept 30 days: rows of the
-- last day x 30, and bytes in proportion to the rows now.
with job as (
    select j.jobid, j.command, j.schedule, j.username, j.active from cron.job j where j.jobname = 'fv_idempotency_cleanup'
),
problems(check_name, value) as (
    select 'PostgreSQL major version', current_setting('server_version_num')
     where current_setting('server_version_num')::int / 10000 <> 17
    union all
    select 'jobs named fv_idempotency_cleanup (expected 1)', count(*)::text from job having count(*) <> 1
    union all
    select 'its command (expected the 24-hour delete)', command from job
     where command is distinct from $c$delete from public.fv_idempotency where created_at < now() - interval '24 hours'$c$
       and command is distinct from $c$delete from public.fv_idempotency where created_at < now() - interval '30 days'$c$
    union all
    select 'its schedule (expected every 15 minutes)', schedule from job where schedule is distinct from '*/15 * * * *'
    union all
    select 'it belongs to another role than the one running this', username from job where username is distinct from current_user::text
    union all
    select 'it is not active', active::text from job where active is distinct from true
    union all
    select 'cron.schedule(text,text,text) is missing', 'absent' where to_regprocedure('cron.schedule(text,text,text)') is null
),
size as (
    select count(*) as rows_now,
           count(*) filter (where created_at > now() - interval '1 day') as rows_last_day,
           min(created_at) as oldest,
           pg_total_relation_size('public.fv_idempotency') as bytes_now
      from public.fv_idempotency
)
select 'problem' as kind, check_name, value from problems
union all
select 'size', 'fv_idempotency now, and about what 30 days hold',
       format('rows now %s (oldest %s); rows in the last day %s; %s now; at 30 days about %s rows and %s',
              rows_now, coalesce(oldest::text, 'none'), rows_last_day, pg_size_pretty(bytes_now),
              rows_last_day * 30,
              pg_size_pretty(case when rows_now > 0 then (bytes_now::numeric / rows_now * rows_last_day * 30)::bigint else 0 end))
  from size
order by 1, 2;
