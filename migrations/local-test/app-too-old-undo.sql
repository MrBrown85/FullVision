-- Undo of 2026121720_app_too_old.sql: takes the two functions away. It stops, with nothing changed, while any other
-- function still names them: dropping them would make that function fail every call. Safe to run twice.
begin;
set local lock_timeout = '5s';
do $guard$
declare
    _users text := (select string_agg(p.oid::regprocedure::text, ', ')
                      from pg_catalog.pg_proc p
                     where p.prosrc ~ 'fv_(require_app|app_too_old)'
                       and p.proname not in ('fv_require_app', 'fv_app_too_old'));
begin
    if _users is not null then
        raise exception 'app_too_old undo: still used by %; nothing changed', _users;
    end if;
end
$guard$;
drop function if exists public.fv_require_app(integer);
drop function if exists public.fv_app_too_old(integer);
commit;
