-- Undo of ../2026121502_idempotency_keys_keep_30_days.sql (2026-12-15).
-- Puts the job fv_idempotency_cleanup back to its 24-hour command (20260423_write_path_idempotency.sql, section 3):
-- the same job, schedule and owner. The job's next run (within 15 minutes) then deletes every key older than a day;
-- nothing else is deleted or changed. Safe to run twice, and on a database where the file was never applied.
begin;

set local lock_timeout = '5s';

do $guard$
declare
    _n        int;
    _jobid    bigint;
    _command  text;
    _owner    text;
begin
    if to_regclass('cron.job') is null or to_regprocedure('cron.schedule(text,text,text)') is null then
        raise exception 'pg_cron is not installed (cron.job, cron.schedule). Nothing was changed.';
    end if;
    execute 'select count(*) from cron.job where jobname = ''fv_idempotency_cleanup''' into _n;
    if _n <> 1 then
        raise exception 'there are % pg_cron jobs named fv_idempotency_cleanup, not one. Nothing was changed.', _n;
    end if;
    execute 'select jobid, command from cron.job where jobname = ''fv_idempotency_cleanup''' into _jobid, _command;
    if _command not in ($c$delete from public.fv_idempotency where created_at < now() - interval '24 hours'$c$,
                        $c$delete from public.fv_idempotency where created_at < now() - interval '30 days'$c$) then
        raise exception 'fv_idempotency_cleanup runs something else (%). Nothing was changed.', _command;
    end if;
    if exists (select 1 from pg_attribute where attrelid = 'cron.job'::regclass and attname = 'username' and not attisdropped) then
        execute 'select username from cron.job where jobid = $1' into _owner using _jobid;
        if _owner is distinct from current_user::text then
            raise exception 'fv_idempotency_cleanup belongs to %; run this as that role (this is %). Nothing was changed.', _owner, current_user;
        end if;
    end if;
    perform set_config('fv_m1b.jobid', _jobid::text, true);
end
$guard$;

do $change$
begin
    perform cron.schedule('fv_idempotency_cleanup', '*/15 * * * *',
        $cron$delete from public.fv_idempotency where created_at < now() - interval '24 hours'$cron$);
end
$change$;

do $final$
declare
    _n       int;
    _jobid   bigint;
    _command text;
begin
    execute 'select count(*) from cron.job where jobname = ''fv_idempotency_cleanup''' into _n;
    execute 'select jobid, command from cron.job where jobname = ''fv_idempotency_cleanup''' into _jobid, _command;
    if _n <> 1 or _jobid::text is distinct from current_setting('fv_m1b.jobid')
       or _command is distinct from $c$delete from public.fv_idempotency where created_at < now() - interval '24 hours'$c$ then
        raise exception 'Not as written: % job(s), id %, command %. Nothing was changed.', _n, _jobid, _command;
    end if;
end
$final$;

commit;
