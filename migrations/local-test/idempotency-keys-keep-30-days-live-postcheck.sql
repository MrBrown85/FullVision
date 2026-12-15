-- Read-only post-check, after the apply for migrations/2026121502_idempotency_keys_keep_30_days.sql (2026-12-15).
-- One row a check; every row should say ok.
with job as (
    select j.jobid, j.command, j.schedule, j.username, j.active from cron.job j where j.jobname = 'fv_idempotency_cleanup'
)
select 'one job named fv_idempotency_cleanup' as check_name,
       case when (select count(*) from job) = 1 then 'ok' else 'NOT OK: ' || (select count(*) from job) end as result
union all
select 'it keeps keys 30 days',
       case when (select command from job) = $c$delete from public.fv_idempotency where created_at < now() - interval '30 days'$c$
            then 'ok' else 'NOT OK: ' || coalesce((select command from job), 'no job') end
union all
select 'it runs every 15 minutes',
       case when (select schedule from job) = '*/15 * * * *' then 'ok' else 'NOT OK: ' || coalesce((select schedule from job), 'no job') end
union all
select 'it is active',
       case when (select active from job) then 'ok' else 'NOT OK' end
union all
select 'no key older than 30 days and 20 minutes (the job has run)',
       case when not exists (select 1 from public.fv_idempotency where created_at < now() - interval '30 days 20 minutes')
            then 'ok' else 'NOT OK (wait 15 minutes for the next run, then look again)' end;
