-- Rehearsal of 2026121720_app_too_old.sql on a throwaway PostgreSQL 17 rebuilt from the baseline, with the migration
-- applied. Never against gradebook-prod. It makes a test function and a stub as a later migration would, calls them
-- as the signed-in role with the headers PostgREST sets, and rolls everything back. It stops at the first answer
-- that is not the one expected, and ends with the number of checks.
--   psql -v ON_ERROR_STOP=1 "$DATABASE_URL" -f migrations/local-test/app-too-old.sql
\set QUIET on
begin;
create table public._old_saves (v integer);
grant insert, select on public._old_saves to authenticated;
create policy p on public._old_saves to authenticated using (true) with check (true); -- ensure_rls turned it on

-- A function whose meaning changed: the check is its first statement.
create function public._old_meaning(p_v integer) returns integer language plpgsql set search_path to '' as $f$
begin
    perform public.fv_require_app(3);
    insert into public._old_saves values (p_v);
    return p_v;
end $f$;
-- A read whose shape changed, and a stub kept under a signature that is gone.
create function public._old_read() returns integer language plpgsql stable set search_path to '' as $f$
begin
    perform public.fv_require_app(3);
    return 1;
end $f$;
create function public._old_gone(p_old integer) returns void language plpgsql set search_path to '' as $f$
begin
    perform public.fv_app_too_old(3);
end $f$;
grant execute on function public._old_meaning(integer), public._old_read(), public._old_gone(integer) to authenticated;

create temp table _seen (n integer);
grant insert, select on _seen to authenticated;

-- Calls `_call` with `_headers` as PostgREST would set them (null: not set at all) and holds the answer to `_want`:
-- 'ok', or 'refused' (PT503, the number asked for, the hint, and words the released app keeps a save on).
create function pg_temp.hold(_what text, _headers text, _call text, _want text) returns void language plpgsql as $f$
declare _state text; _msg text; _detail text; _hint text; _got text := 'ok';
begin
    perform set_config('request.headers', coalesce(_headers, ''), true);
    begin
        execute _call;
    exception when others then
        get stacked diagnostics _state = returned_sqlstate, _msg = message_text, _detail = pg_exception_detail, _hint = pg_exception_hint;
        _got := case when _state = 'PT503' and _detail = '3' and _hint = 'fv_app_old' and _msg ~* 'network'
                      and _msg !~* 'not found|401|expired|could not find' then 'refused'
                     else _state || ' ' || _msg end;
    end;
    if _got <> _want then raise exception '%: wanted %, got %', _what, _want, _got; end if;
    insert into _seen values (1);
end $f$;

set local role authenticated;
do $t$
declare _save text := 'select public._old_meaning(7)'; _f text;
begin
    foreach _f in array array[_save, 'select public._old_read()'] loop
        perform pg_temp.hold('no x-fv-app-level: ' || _f, '{"x-fv-client": "tab-1"}', _f, 'refused');
        perform pg_temp.hold('empty', '{"x-fv-app-level": ""}', _f, 'refused');
        perform pg_temp.hold('null', '{"x-fv-app-level": null}', _f, 'refused');
        perform pg_temp.hold('words', '{"x-fv-app-level": "new"}', _f, 'refused');
        perform pg_temp.hold('negative', '{"x-fv-app-level": "-4"}', _f, 'refused');
        perform pg_temp.hold('a fraction', '{"x-fv-app-level": "4.5"}', _f, 'refused');
        perform pg_temp.hold('too long', '{"x-fv-app-level": "99999999999999999999"}', _f, 'refused');
        perform pg_temp.hold('two of them', '{"x-fv-app-level": "4, 4"}', _f, 'refused');
        perform pg_temp.hold('a line under it', '{"x-fv-app-level": "4\n"}', _f, 'refused');
        perform pg_temp.hold('not JSON', 'x-fv-app-level: 4', _f, 'refused');
        perform pg_temp.hold('JSON, not an object', '[4]', _f, 'refused');
        perform pg_temp.hold('a number, not an object', '4', _f, 'refused');
        perform pg_temp.hold('one below', '{"x-fv-app-level": "2"}', _f, 'refused');
        perform pg_temp.hold('the number', '{"x-fv-app-level": "3"}', _f, 'ok');
        perform pg_temp.hold('above', '{"x-fv-app-level": "12"}', _f, 'ok');
        perform pg_temp.hold('no headers: not an app', null, _f, 'ok');
    end loop;
    -- The stub refuses everyone, the newest app too.
    perform pg_temp.hold('stub, old', '{}', 'select public._old_gone(1)', 'refused');
    perform pg_temp.hold('stub, new', '{"x-fv-app-level": "12"}', 'select public._old_gone(1)', 'refused');
    perform pg_temp.hold('stub, no headers', null, 'select public._old_gone(1)', 'refused');
    -- A number that asks for nothing refuses nobody.
    perform pg_temp.hold('null number', '{}', 'select public.fv_require_app(null)', 'ok');
    perform pg_temp.hold('0', '{}', 'select public.fv_require_app(0)', 'ok');
    -- A refused save wrote nothing; the three let through wrote once each.
    if (select count(*) from public._old_saves) <> 3 then raise exception 'saves: % rows', (select count(*) from public._old_saves); end if;
end $t$;

-- A read PostgREST runs in a read-only transaction is refused the same way.
reset role;
savepoint s;
set transaction read only;
set local request.headers = '{}';
do $t$ begin perform public._old_read(); raise exception 'the read was not refused'; exception when sqlstate 'PT503' then null; end $t$;
rollback to savepoint s;

-- Who may call them.
do $t$
declare _f text;
begin
    foreach _f in array array['public.fv_require_app(integer)', 'public.fv_app_too_old(integer)'] loop
        if has_function_privilege('anon', _f, 'execute') or not has_function_privilege('authenticated', _f, 'execute')
           or (select p.prosecdef or p.proacl::text ~ '[{,]=' from pg_proc p where p.oid = _f::regprocedure) then
            raise exception 'grants: %', _f;
        end if;
    end loop;
end $t$;
select count(*) || ' calls answered as expected' from _seen;
rollback;
