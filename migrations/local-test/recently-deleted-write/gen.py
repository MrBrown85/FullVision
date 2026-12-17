"""FV_TEMPLATE_URL=<url> python3 gen.py

Writes migrations/2026121710..15 from the template database's function text (the repo's rebuild, with Take Back).
Each function is live's text with checked edits. The md5 lists are filled later by recently_deleted.py fingerprints."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from fns import load, Fn
WT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
D = load(os.environ['FV_TEMPLATE_URL'])   # a rebuild of the repo before the seven files: postgresql://postgres@127.0.0.1:<port>/<db>
F = lambda n: Fn(D, n)
BOTH, SVC, EDGE = 'authenticated, service_role', 'service_role', 'service_role'
HIDDEN = 'deleted_at is not null'

GUARD = '''do $guard$
declare
    _f    record;
    _md5  text;
    _me   oid := (select oid from pg_roles where rolname = current_user);
begin
    if current_setting('server_version_num')::int / 10000 <> 17 then
        raise exception 'This file was tested on PostgreSQL 17 only (this is %%). Nothing was changed.', current_setting('server_version');
    end if;
    -- Relied on, as live has them (or as the file before this one leaves them).
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN relies
            ('-', '-')
            -- FINGERPRINTS-END
        ) as v(fn, md5)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.md5 then
            raise exception '%% is not the definition this migration was tested against (found %%, expected %%). Nothing was changed.', _f.fn, _md5, _f.md5;
        end if;
    end loop;
    -- Each one this file replaces: live's (first run) or this file's (a second run), owned by the role running this.
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN replaces
            ('-', '-', '-', '-')
            -- FINGERPRINTS-END
        ) as v(before_sig, before_md5, after_sig, after_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.before_sig))) is distinct from _f.before_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.after_sig))) is distinct from _f.after_md5 then
            raise exception '%% is not the definition this migration was written against (found %%, expected %%). Nothing was changed.',
                _f.before_sig, coalesce(md5(pg_get_functiondef(to_regprocedure(_f.before_sig))), 'absent'), _f.before_md5;
        end if;
        if _f.before_sig <> _f.after_sig and to_regprocedure(_f.before_sig) is not null and to_regprocedure(_f.after_sig) is not null then
            raise exception 'both %% and %% are there. Nothing was changed.', _f.before_sig, _f.after_sig;
        end if;
        if exists (select 1 from pg_proc where oid in (to_regprocedure(_f.before_sig), to_regprocedure(_f.after_sig)) and proowner <> _me) then
            raise exception 'Run this as the owner of %% (%% is not). Nothing was changed.', _f.before_sig, current_user;
        end if;
    end loop;
%(extra)send
$guard$;
'''
FINAL = '''do $final$
declare
    _f    record;
    _md5  text;
    _got  text;
    _bad  text[] := '{}';
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN after
            ('-', '-', '-', '-')
            -- FINGERPRINTS-END
        ) as v(fn, becomes, old_sig, may)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_f.fn))), 'absent');
        if _md5 <> _f.becomes then
            _bad := _bad || format('%%s has md5 %%s, not %%s', _f.fn, _md5, _f.becomes);
        end if;
        if _f.old_sig <> '' and to_regprocedure(_f.old_sig) is not null then
            _bad := _bad || format('%%s is still there', _f.old_sig);
        end if;
        select string_agg(w, ', ' order by w collate "C") into _got
          from (select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                  from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                 where p.oid = to_regprocedure(_f.fn) and a.grantee <> p.proowner
                   -- the edge function's login has its grants on live, and CREATE OR REPLACE keeps them
                   and a.grantee is distinct from to_regrole('fv_student_submit')) x;
        if coalesce(_got, '') is distinct from _f.may then
            _bad := _bad || format('grant: %%s may be run by %%s, not %%s', _f.fn, coalesce(_got, 'its owner only'), _f.may);
        end if;
    end loop;
%(extra)s    if cardinality(_bad) > 0 then
        raise exception 'Not as tested (%% found): %%. Nothing was changed.', cardinality(_bad), array_to_string(_bad, '; ');
    end if;
end
$final$;
'''

def write(name, header, body, guard_extra='', final_extra='', notify=False):
    t = header.strip('\n') + '\n\nbegin;\n\nset local lock_timeout = \'5s\';\nset local search_path = public, pg_temp;\n\n'
    t += '-- == 1. The checks, before anything changes ==\n' + GUARD % {'extra': guard_extra}
    t += '\n' + body.strip('\n') + '\n\n-- == The last check: everything as written ==\n' + FINAL % {'extra': final_extra}
    if notify: t += "\n-- PostgREST reads the new arguments at once, not at its next schema reload.\nnotify pgrst, 'reload schema';\n"
    t += '\ncommit;\n'
    bad = [c for c in t if ord(c) > 127]
    if bad: raise SystemExit('%s: non-ASCII %r' % (name, bad[:5]))
    open(os.path.join(WT, 'migrations', name), 'w').write(t)
    print('wrote', name, len(t.encode()), 'bytes')

def cols_check(table, cols, what):
    return ("    if (select count(*) from pg_attribute where attrelid = 'public.%s'::regclass and not attisdropped\n"
            "           and attname in (%s)) <> %d then\n        _bad := _bad || '%s'::text;\n    end if;\n"
            % (table, ', '.join("'%s'" % c for c in cols), len(cols), what))

exec(open(os.path.join(os.path.dirname(__file__), 'm10.py')).read())
exec(open(os.path.join(os.path.dirname(__file__), 'm11.py')).read())
exec(open(os.path.join(os.path.dirname(__file__), 'm12.py')).read())
exec(open(os.path.join(os.path.dirname(__file__), 'm13.py')).read())
exec(open(os.path.join(os.path.dirname(__file__), 'm14.py')).read())
exec(open(os.path.join(os.path.dirname(__file__), 'm15.py')).read())
