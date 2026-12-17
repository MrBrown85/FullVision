-- 2026121720_app_too_old.sql: a function can refuse a copy of the app that is too old for it (2026-12-16). Not applied.
-- Plan: docs/plans/old-app-version-check-plan.md. How a later migration uses it: docs/migrations.md, "When the old
-- shape can't be kept".
--
-- THIS FILE REWRITES NO ROW, CHANGES NO GRADE AND REFUSES NOTHING. It adds two functions that nothing calls yet.
--
-- == What broke, and why this file ==
-- A tab left open across a migration runs the old app. Nothing told the database how old, so a save from it could land
-- in the old shape; and when a migration dropped the signature it used, PostgREST answered 404 (PGRST202) before any
-- SQL ran, which the app's outbox takes as final: the save was tried once more on the next load and then dropped.
--
-- == What it adds ==
--   public.fv_app_too_old(p_needs integer): always refuses. The body of the stub kept under an old signature.
--   public.fv_require_app(p_needs integer): refuses a call from an app whose number is below p_needs. The first
--     statement of a function whose meaning or answer changed.
-- The app sends its number in the header x-fv-app-level (shared/app-level.js), beside x-fv-client.
--
-- The refusal is SQLSTATE PT503, which PostgREST sends as HTTP 503 (as PT409 is a 409: 2026121607), with the number in
-- details and fv_app_old in hint. 503, because every released app keeps a save answered 5xx and sends it again.
-- "network" in the message, because two of its paths pass on the message without the status. Never "not found", "401"
-- or "expired" there: the outbox reads those as a row that is gone or a session that ended.
--
-- == It fails safe ==
-- A header that is missing, not JSON, not a plain whole number or too long is number 0: that call gets the refusal
-- above, and never another error. A call with no request headers at all did not come through PostgREST (an edge
-- function's own login, a pg_cron job, another function they call) and is let through: it is not a copy of the app. A
-- p_needs that is null or not above 0 asks for nothing.
--
-- == What it does to existing rows ==
-- Nothing. It reads no table and writes none.
--
-- == The checks it makes first ==
-- It stops with nothing changed if either function is already there with a body other than this file's (md5 of
-- pg_get_functiondef: fv_app_too_old b794599fa4d331dcea88dc20284b4102, fv_require_app 42adb0cf486fa06a4611e634e5e2909b),
-- so a second run changes nothing and a different function of the same name is never replaced.
--
-- == What applying it accepts ==
-- A signed-in teacher can call the two functions by name. They read no table; one always fails, the other fails or
-- answers nothing.
--
-- == What it does not depend on ==
-- Collation, locale, time zone, version, search path (each function's is empty, and names are written whole). The
-- applying role: the functions are security invoker and their grants are written out. No non-ASCII character, no
-- backslash.
--
-- == How to apply ==
-- Tested on a throwaway PostgreSQL 17, ICU en-US, rebuilt from the baseline
-- (local-test/sections/2026-12-16-app-too-old.md). Before or after the release that carries the app's side; safe to
-- run twice. Undo: local-test/app-too-old-undo.sql, which stops if any function still uses them.

begin;
set local lock_timeout = '5s';

do $guard$
declare
    _f record;
begin
    for _f in select * from (values ('public.fv_app_too_old(integer)', 'b794599fa4d331dcea88dc20284b4102'),
                                    ('public.fv_require_app(integer)', '42adb0cf486fa06a4611e634e5e2909b')) v(sig, md5)
    loop
        if to_regprocedure(_f.sig) is not null
           and md5(pg_get_functiondef(to_regprocedure(_f.sig))) <> _f.md5 then
            raise exception 'app_too_old: % is there with another body; nothing changed', _f.sig;
        end if;
    end loop;
end
$guard$;

create or replace function public.fv_app_too_old(p_needs integer)
 returns void
 language plpgsql
 set search_path to ''
as $function$
begin
    raise exception using
        errcode = 'PT503',
        message = 'FullVision was updated. Reload the page to keep saving. (network: this copy of the app is too old)',
        detail = coalesce(p_needs, 0)::text,
        hint = 'fv_app_old';
end;
$function$;

create or replace function public.fv_require_app(p_needs integer)
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare
    _headers text := nullif(current_setting('request.headers', true), '');
    _sent text;
    _level integer := 0;
begin
    if _headers is null or coalesce(p_needs, 0) <= 0 then
        return;
    end if;
    begin
        _sent := _headers::json ->> 'x-fv-app-level';
    exception when others then
        _sent := null;
    end;
    if _sent ~ '^[0-9]{1,6}$' then
        _level := _sent::integer;
    end if;
    if _level < p_needs then
        perform public.fv_app_too_old(p_needs);
    end if;
end;
$function$;

revoke all on function public.fv_app_too_old(integer) from public, anon;
revoke all on function public.fv_require_app(integer) from public, anon;
grant execute on function public.fv_app_too_old(integer) to authenticated, service_role;
grant execute on function public.fv_require_app(integer) to authenticated, service_role;

commit;
