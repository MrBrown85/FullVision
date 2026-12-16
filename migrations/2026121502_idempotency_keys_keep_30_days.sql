-- 2026121502_idempotency_keys_keep_30_days.sql: a save's idempotency key is kept 30 days, not 24 hours (2026-12-15).
-- Applied Dec 15, 2026. Migration M1b of docs/plans/device-only-to-server-plan.md (slice 2, "Idempotency keys"), from the
-- independent review of M1 (2026121501_idempotency_keys_seven.sql). Independent of M1: either can go first.
--
-- THIS FILE CHANGES NO TABLE, FUNCTION OR GRANT. It changes one word in one pg_cron job's command.
--
-- == What broke, and why this file ==
-- A keyed save remembers its answer in fv_idempotency, so the same save sent again is not written again. The
-- pg_cron job fv_idempotency_cleanup (20260423_write_path_idempotency.sql, section 3) deletes every remembered
-- answer older than 24 hours, every 15 minutes. A save that reached the server, whose answer was lost (the lid
-- closed, the connection dropped), waits in the outbox until the device is back online. If that is more than a day
-- later (a weekend, a teacher offline for days, which the plan requires: "it works offline first"), its key is gone,
-- the save is written a second time, and when another device saved the same row in between, the older words go back
-- over the newer ones. The outbox (shared/offline-queue.js) keeps an entry "for as long as it takes": it drops no
-- entry by age (the only timed drop, HOLD_STALE_MS, is of entries a crashed tab held, which are never sent). So no
-- retention matches it exactly; 30 days covers a closed lid over any weekend, a week's illness and a two-week break.
-- The window that matters starts when the save reaches the server, not when it was made: a save made offline and sent
-- a month later is protected for 30 days from that send.
--
-- == What it changes ==
-- The job's command, from
--   delete from public.fv_idempotency where created_at < now() - interval '24 hours'
-- to
--   delete from public.fv_idempotency where created_at < now() - interval '30 days'
-- through cron.schedule with the job's own name, which pg_cron (1.3 and later) treats as a change to that job: the
-- same job id, the same schedule (every 15 minutes), the same owner. It applies to every keyed function at once: the
-- table is one for all of them. Nothing else changes: no function reads the age of a key (fv_idem_check finds a
-- key whatever its age), and fv_idempotency_created_at_idx already serves the delete.
--
-- == What it does to existing rows ==
-- None is changed. The first run after the apply deletes nothing it would not have deleted, and keeps every row
-- younger than 30 days; from then on the table holds 30 days of keys, not one. Its size then: rows per day x 30, and
-- bytes about (total bytes now / rows now) x rows per day x 30. The pre-check
-- (local-test/idempotency-keys-keep-30-days-live-precheck.sql) reports the rows of the last day, the rows and bytes
-- now, and that estimate, read from live; it cannot be known here.
--
-- == What applying it accepts ==
-- A remembered answer stays 30 days. Most are an id; some hold more (the list of a criterion's comments, a quiz
-- mark's answer, the codes on a class's scan labels, a roster import's counts), readable only by the teacher who sent
-- the key (policy fv_idempotency_self) and deleted with the teacher (on delete cascade). A row a teacher later
-- deletes can stay in a remembered answer up to 30 days, not one. A key sent again after 30 days is written again,
-- as one after 24 hours is today.
--
-- == The checks it makes first ==
-- It stops with nothing changed unless: the server is PostgreSQL 17; pg_cron is there (cron.job, cron.schedule);
-- there is exactly one job named fv_idempotency_cleanup; its command is the 24-hour one (or, on a second run, this
-- file's) and its schedule every 15 minutes; where pg_cron records a job's owner, the role running this file owns it
-- (cron.schedule under another role would make a second job, not change this one); fv_idempotency has created_at.
-- Its last step checks there is still one job of the name, with this file's command, the same schedule and job id.
--
-- == What it does not depend on ==
-- Collation, locale, time zone (now() and an interval of days), the search path (every name is qualified). No
-- non-ASCII character, no backslash.
--
-- == Locks ==
-- A row lock on the job's row in cron.job. None on any app table. A 5 s lock timeout all the same.
--
-- == How to apply ==
-- Only on the owner's OK (CLAUDE.md rule 1). Tested on a throwaway PostgreSQL 17
-- (local-test/sections/2026-12-15-idempotency-keys-keep-30-days.md).
--   0. local-test/idempotency-keys-keep-30-days-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/idempotency-keys-keep-30-days-live-precheck.sql, read-only, as the role that will apply this file.
--      Expected: one row, "size" (no "problem" rows).
--   2. This whole file as one migration named idempotency_keys_keep_30_days.
--   3. local-test/idempotency-keys-keep-30-days-live-postcheck.sql. Every row ok.
-- Undo: local-test/idempotency-keys-keep-30-days-undo.sql puts the 24-hour command back; the next run of the job
-- then deletes every key older than a day. Nothing else to undo.
--
-- One transaction: all or nothing. Safe to run twice.
begin;

set local lock_timeout = '5s';

-- == 1. The checks, before anything changes ==
do $guard$
declare
    _n        int;
    _jobid    bigint;
    _command  text;
    _schedule text;
    _owner    text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    if to_regclass('cron.job') is null or to_regprocedure('cron.schedule(text,text,text)') is null then
        raise exception 'pg_cron is not installed (cron.job, cron.schedule). Nothing was changed.';
    end if;
    if not exists (select 1 from pg_attribute
                    where attrelid = 'public.fv_idempotency'::regclass and attname = 'created_at' and not attisdropped) then
        raise exception 'public.fv_idempotency has no created_at. Nothing was changed.';
    end if;
    -- cron.job is named only inside execute, so this is planned only where pg_cron is.
    execute 'select count(*) from cron.job where jobname = ''fv_idempotency_cleanup''' into _n;
    if _n <> 1 then
        raise exception 'there are % pg_cron jobs named fv_idempotency_cleanup, not one. Nothing was changed.', _n;
    end if;
    execute 'select jobid, command, schedule from cron.job where jobname = ''fv_idempotency_cleanup'''
       into _jobid, _command, _schedule;
    if _command not in ($c$delete from public.fv_idempotency where created_at < now() - interval '24 hours'$c$,
                        $c$delete from public.fv_idempotency where created_at < now() - interval '30 days'$c$) then
        raise exception 'fv_idempotency_cleanup runs something else (%). Nothing was changed.', _command;
    end if;
    if _schedule <> '*/15 * * * *' then
        raise exception 'fv_idempotency_cleanup runs at %, not every 15 minutes. Nothing was changed.', _schedule;
    end if;
    -- pg_cron records who owns a job (username); cron.schedule changes only a job of the role that calls it.
    if exists (select 1 from pg_attribute where attrelid = 'cron.job'::regclass and attname = 'username' and not attisdropped) then
        execute 'select username from cron.job where jobid = $1' into _owner using _jobid;
        if _owner is distinct from current_user::text then
            raise exception 'fv_idempotency_cleanup belongs to %; run this as that role (this is %). Nothing was changed.', _owner, current_user;
        end if;
    end if;
    -- For the last check: the job keeps its id (a change to it, not a new job).
    perform set_config('fv_m1b.jobid', _jobid::text, true);
end
$guard$;

-- == 2. The change: the same job, keys kept 30 days ==
do $change$
begin
    perform cron.schedule('fv_idempotency_cleanup', '*/15 * * * *',
        $cron$delete from public.fv_idempotency where created_at < now() - interval '30 days'$cron$);
end
$change$;

-- == 3. The last check: one job of the name, this file's command, its schedule, and pg_cron's id kept ==
do $final$
declare
    _n        int;
    _jobid    bigint;
    _command  text;
    _schedule text;
    _active   boolean := true;
begin
    execute 'select count(*) from cron.job where jobname = ''fv_idempotency_cleanup''' into _n;
    execute 'select jobid, command, schedule from cron.job where jobname = ''fv_idempotency_cleanup'''
       into _jobid, _command, _schedule;
    if exists (select 1 from pg_attribute where attrelid = 'cron.job'::regclass and attname = 'active' and not attisdropped) then
        execute 'select active from cron.job where jobname = ''fv_idempotency_cleanup''' into _active;
    end if;
    if _n <> 1
       or _jobid::text is distinct from current_setting('fv_m1b.jobid')
       or _command is distinct from $c$delete from public.fv_idempotency where created_at < now() - interval '30 days'$c$
       or _schedule is distinct from '*/15 * * * *'
       or _active is distinct from true then
        raise exception 'Not as tested: % job(s) named fv_idempotency_cleanup, id % (was %), command %, schedule %, active %. Nothing was changed.',
            _n, _jobid, current_setting('fv_m1b.jobid'), _command, _schedule, _active;
    end if;
end
$final$;

commit;
