-- The fast stop for ../2026121604_class_settings_newer_wins.sql (2026-12-16). Not applied anywhere but a throwaway database.
--
-- Puts update_course back word for word as 2026121501 left it (with its idempotency key, without p_made_ms_ago),
-- with its grants: a teacher (authenticated) and the service role, never a visitor or PUBLIC. From then on class
-- settings settle by arrival again. It touches nothing else and deletes nothing: course.setting_changed, the helper
-- function and the marker's row stay (the old function ignores them). ../2026121604_class_settings_newer_wins.sql applies again after it.
--
-- What it does to the app: the released app that sends no age works as before. The app that sends p_made_ms_ago is
-- answered "no such function" once per page load and sends the same save again without it (shared/change-age.js), so
-- no save is lost and none waits on the failed list.
--
-- It stops with nothing changed unless: the server is PostgreSQL 17; update_course is that file's function (or the
-- one from before) and the only one of its name in public; the running role owns it. On a database without the file
-- it changes nothing.
begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $guard$
declare
    _f    record;
    _old  text;
    _new  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This was tested on PostgreSQL 17 only (this is %). Nothing was changed.', current_setting('server_version');
    end if;
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
            ('-', '-', '-', '-', '-')
            -- FINGERPRINTS-END
        ) as v(name, old_sig, before, new_sig, file)
    loop
        _old := md5(pg_get_functiondef(to_regprocedure(_f.old_sig)));
        _new := md5(pg_get_functiondef(to_regprocedure(_f.new_sig)));
        if (select count(*) from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) <> 1 then
            raise exception '% is not one function in public. Nothing was changed.', _f.name;
        end if;
        if _new is not null and _new <> _f.file then
            raise exception '% is not as 2026121604_class_settings_newer_wins.sql left it (found %, expected %): something changed it since. Nothing was changed.', _f.new_sig, _new, _f.file;
        end if;
        if _old is not null and _old <> _f.before then
            raise exception '% is not the function from before 2026121604_class_settings_newer_wins.sql (found %). Nothing was changed.', _f.old_sig, _old;
        end if;
        if (select proowner from pg_proc where proname = _f.name and pronamespace = 'public'::regnamespace) is distinct from _me then
            raise exception 'Run this as the owner of % (% is not). Nothing was changed.', _f.name, current_user;
        end if;
    end loop;
end
$guard$;

-- The functions as they were, word for word (written here by the test script from the database before the file).
-- OLD-FUNCTIONS-BEGIN
-- OLD-FUNCTIONS-END

do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo-after
            ('-', '-', '-')
            -- FINGERPRINTS-END
        ) as v(fn, before, new_sig)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.before then
            _bad := _bad || format('%s has md5 %s, not %s', _f.fn, _md5, _f.before);
        end if;
        if to_regprocedure(_f.new_sig) is not null then
            _bad := _bad || format('%s is still there', _f.new_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner) x;
        if _got is distinct from 'authenticated, service_role' then
            _bad := _bad || format('grant: %s may be run by %s, not authenticated, service_role', _f.fn, coalesce(_got, 'its owner only'));
        end if;
    end loop;
    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (% found): %. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;

notify pgrst, 'reload schema';

commit;
