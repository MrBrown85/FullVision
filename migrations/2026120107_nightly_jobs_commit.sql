-- 2026120107_nightly_jobs_commit.sql: the two nightly jobs run again.
-- NOT APPLIED. Apply only on Colin's OK; it goes before 2026120108_recording_takes.sql.
--
-- == What broke ==
-- 2026112701_support_report_limit.sql gave public.photo_lifecycle_nightly() and public.grade_return_repair_nightly() a
-- fixed search path (ALTER PROCEDURE ... SET search_path), for Supabase's security advisor (lint 0011). PostgreSQL
-- does not let a routine with a SET clause run COMMIT or ROLLBACK, and both procedures COMMIT after each class so one
-- class's failure never undoes the rest. Since Nov 27 2026 pg_cron's fv_photo_lifecycle_daily and
-- fv_grade_return_repair_daily have failed every night at their first COMMIT ("invalid transaction termination");
-- the last good runs were Nov 26. So since then: no expired send, upload or recording part dropped, no class's photos
-- taken by Keep Photos Until's 365-day rule, no stray file queued, no missing file logged, and no returned grade
-- repaired by the nightly sweep. The 10-minute removal worker (fv_photo_removal) kept running.
--
-- == What it changes ==
-- Both procedures lose the SET clause again (ALTER PROCEDURE ... RESET search_path). Their bodies are not touched:
-- each is byte for byte what live has, but for the one SET line pg_get_functiondef prints.
-- Why that is safe without a fixed path: every table, view and function either body names is schema-qualified
-- (public., storage., fv_private.); the rest are built-ins (now, set_config, count, jsonb_build_object, the
-- comparison, arithmetic and cast operators on built-in types), and pg_catalog is always searched first when a path
-- does not name it, so nothing on a path can stand in for them; no one but the database owner can create objects in
-- public (the security rule tests prove it); and every function they call is security definer or pins its own path
-- (public, pg_temp). The tests run both with a hostile search_path and a temporary table of the same name, and both
-- touch only the real tables. Setting the path inside the body was the other way (set_config with is_local false,
-- since a local setting ends at each COMMIT); it was not chosen because it would change the caller's session for
-- good and would only repeat what the qualified names already guarantee.
-- The advisor's lint 0011 will list the two procedures again. That is expected: a procedure that commits per class
-- cannot carry the clause.
--
-- == What it does to existing rows ==
-- Nothing, itself. But the first nightly run after it catches up on everything since Nov 27: see the pull request
-- and local-test/nightly-jobs-live-preflight.sql for what that run will delete.
--
-- == How to apply ==
--   0. local-test/nightly-jobs-live-fingerprints.sql, read-only. Expected: no rows.
--   1. local-test/nightly-jobs-live-preflight.sql, read-only: what the first run will do.
--   2. This whole file as one migration named nightly_jobs_commit.
--   3. local-test/nightly-jobs-live-postcheck.sql. Every row ok.
-- Undo: local-test/nightly-jobs-undo.sql (puts the SET clause back, and with it the failure).
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f   record;
    _md5 text;
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    -- Each procedure: as live has it, or as this file leaves it (a second run).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('public.photo_lifecycle_nightly()', '9d10506d4bfe6b73f412f59b497a6ee1', '76aa51008badb967db9eec0ae138d570'),
            ('public.grade_return_repair_nightly()', '6ebe0d37da619948d6a069fd5fbb1175', '42936da9b8bbf1d25eca30d1267cd099')
            -- FINGERPRINTS-END
        ) as v(fn, before, becomes)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before and _md5 <> _f.becomes then
            raise exception '% is not the definition this migration was written against (found %, expected %). Nothing was changed.', _f.fn, _md5, _f.before;
        end if;
    end loop;
    -- No other procedure in the app's schemas carries a SET clause (that and transaction control cannot go together).
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where p.prokind = 'p' and p.proconfig is not null
                  and n.nspname in ('public', 'student_submit', 'fv_private')
                  and p.oid not in (to_regprocedure('public.photo_lifecycle_nightly()'), to_regprocedure('public.grade_return_repair_nightly()'))) then
        raise exception 'another procedure with a SET clause is there; this file fixes only the two nightly jobs. Nothing was changed.';
    end if;
end
$guard$;

alter procedure public.photo_lifecycle_nightly() reset search_path;
alter procedure public.grade_return_repair_nightly() reset search_path;

do $lastcheck$
declare
    _f record;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN check
            ('public.photo_lifecycle_nightly()', '76aa51008badb967db9eec0ae138d570'),
            ('public.grade_return_repair_nightly()', '42936da9b8bbf1d25eca30d1267cd099')
            -- FINGERPRINTS-END
        ) as v(fn, becomes)
    loop
        if coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent') <> _f.becomes then
            raise exception '% did not come out as written. Nothing was changed.', _f.fn;
        end if;
    end loop;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where p.prokind = 'p' and p.proconfig is not null and n.nspname in ('public', 'student_submit', 'fv_private')) then
        raise exception 'a procedure still carries a SET clause. Nothing was changed.';
    end if;
end
$lastcheck$;

commit;
