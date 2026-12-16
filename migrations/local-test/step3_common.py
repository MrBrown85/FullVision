"""What categories_version.py and class_settings_newer_wins.py share (step 3 of the move of device-only teacher work to
the server). Not a test itself.

PGDATABASE is only a template: a database rebuilt from the repo and proved equal to the baseline
(scripts/db-rebuild.mjs --check). If the template already holds the file under test, it is taken back with the file's
undo first. Every scenario runs on its own copy, made and dropped here, with teachers A and B seeded by
tests/db/seed.sql through the app's own functions. FV_NONSUPER=<role> runs every scenario as a role that is not a
superuser, as live's postgres. Never against gradebook-prod.
"""
import json, os, re, sys, threading, uuid
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of, admin
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs

A = '00000000-0000-4000-8000-00000000000a'; B = '00000000-0000-4000-8000-00000000000b'
SEED = os.path.join(HERE, '..', '..', 'tests', 'db')
MAY = 'authenticated, service_role'
HOUR = 3600 * 1000

def md5(d, sig): return d.one("select coalesce(md5(pg_get_functiondef(to_regprocedure(:s))), 'absent')", s=sig)
def u4(): return str(uuid.uuid4())
def q(s): return "'" + s.replace("'", "''") + "'"
def tup(*v): return '(' + ', '.join(q(x) for x in v) + ')'
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def put_block(text, begin, end, body):
    pat = re.compile(r'(-- %s\n)(.*?)([ \t]*-- %s)' % (re.escape(begin), re.escape(end)), re.S)
    m = pat.search(text)
    if not m: sys.exit('no block %s' % begin)
    return text[:m.start(2)] + body + text[m.start(3):]
def put_list(text, name, rows):
    m = re.search(r'-- FINGERPRINTS-BEGIN %s\n.*?([ \t]*)-- FINGERPRINTS-END' % re.escape(name), text, re.S)
    if not m: sys.exit('no list %s' % name)
    return put_block(text, 'FINGERPRINTS-BEGIN ' + name, 'FINGERPRINTS-END', ',\n'.join(m.group(1) + r for r in rows) + '\n')
def without_final(text):
    a = text.index('do $final$'); b = text.index('$final$;', a + 12) + len('$final$;')
    return text[:a] + text[b:]
def refused(fn):
    try:
        fn(); return None
    except Exception as e:
        return (sqlstate(e), message(e))
def quiet(diff):
    gone, came = ([l for l in side if not l.startswith(('depends', 'dropped columns'))] for side in diff)
    return [l for l in gone if l not in came], [l for l in came if l not in gone]
def grants(d, sig):
    return ', '.join(r[0] for r in d.all(
        "select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end "
        "from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a "
        "where p.oid = to_regprocedure(:s) and a.grantee <> p.proowner order by 1", s=sig))

class Spec:
    """One file under test. old/new: the signatures it replaces and their new forms; relies: functions it calls or
    relies on; extra: functions it makes ((signature, who may run it)); tested: functions the scenarios call."""
    def __init__(self, prefix, file, names, old, new, relies, extra, tested=()):
        self.prefix, self.file, self.names, self.old, self.new = prefix, file, names, old, new
        self.relies, self.extra, self.tested = relies, extra, list(tested)
        for k in ('stop', 'undo'): setattr(self, k, '%s-%s.sql' % (prefix, k))
        for k in ('precheck', 'postcheck', 'counts'): setattr(self, k, '%s-live-%s.sql' % (prefix, k))
    def applied(self, d): return md5(d, self.new[0]) != 'absent'

    def write_fingerprints(self):
        """Writes the md5 lists into the file and its check files, and the old functions' text into stop and undo."""
        d = Copy(self, 'fp', template_only=True)
        try:
            before = {s: md5(d, s) for s in self.old}; relies = {s: md5(d, s) for s in self.relies + self.tested}
            if 'absent' in list(before.values()) + list(relies.values()): sys.exit('the template lacks a function: rebuild it')
            defs = ''
            for o, w in zip(self.old, self.new):
                args = o[o.index('('):]
                defs += 'drop function if exists %s;\n%s;\n' % (w.replace(',', ', '), d.one('select pg_get_functiondef(to_regprocedure(:s))', s=o).rstrip('\n'))
                defs += 'revoke all on function %s from public, anon, authenticated, service_role;\n' % o.replace(',', ', ')
                defs += 'grant execute on function %s to authenticated, service_role;\n\n' % o.replace(',', ', ')
            path = os.path.join(HERE, self.file); text = open(path).read()
            two = lambda after: [tup(n, o, before[o], w, after.get(w, '-')) for n, o, w in zip(self.names, self.old, self.new)]
            text = put_list(text, 'relies', [tup(s, relies[s]) for s in self.relies])
            text = put_list(text, 'replaces', two({}))
            r = d.statements(split(without_final(text)))
            if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
            after = {s: md5(d, s) for s in self.new + [e[0] for e in self.extra]}
            rows = [tup(w, after[w], o, MAY) for o, w in zip(self.old, self.new)] + [tup(s, after[s], '', may) for s, may in self.extra]
            text = put_list(text, 'replaces', two(after)); text = put_list(text, 'after', rows)
            open(path, 'w').write(text)
            for fn, name, new in ((self.fingerprints_file, 'live', [tup(s, before[s]) for s in self.old] + [tup(s, relies[s]) for s in self.relies + self.tested]),
                                  (self.precheck, 'precheck', [tup(n, o, w) for n, o, w in zip(self.names, self.old, self.new)]),
                                  (self.postcheck, 'postcheck', rows)):
                p = os.path.join(HERE, fn); t = put_list(open(p).read(), name, new); open(p, 'w').write(t)
            for fn in (self.stop, self.undo):
                p = os.path.join(HERE, fn); t = put_list(open(p).read(), 'undo', two(after))
                t = put_block(t, 'OLD-FUNCTIONS-BEGIN', 'OLD-FUNCTIONS-END', defs)
                t = put_list(t, 'undo-after', [tup(o, before[o], w) for o, w in zip(self.old, self.new)]); open(p, 'w').write(t)
            print('written:\n' + '\n'.join('%s %s -> %s' % (o, before[o], after[w]) for o, w in zip(self.old, self.new)))
        finally:
            d.close()
    fingerprints_file = property(lambda self: '%s-live-fingerprints.sql' % self.prefix)

    def check_apply(self, d, named, columns_empty, guard_stops, adds_rows_to=()):
        """The file's own checks, on a copy without it: the pre-checks, a guard stop, only the named things change, no
        existing row changes, a second run, the post-check."""
        r = d.file(self.fingerprints_file); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
        r = d.file(self.precheck); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
        r = d.file(self.counts); ok('apply: the counts query runs', r == 'ok' and len(d.rows) >= 2, (r, d.rows))
        for label, setup, back in guard_stops:
            d.run(setup); c1 = catalog(d.c); r = d.file(self.file)
            ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r)
            d.run(back)
        cat0 = catalog(d.c); cols0 = table_columns(d.c); rows0 = row_checksums(d.c, cols0)
        r = d.file(self.file); ok('apply: the file applies', r == 'ok', r)
        cat1 = catalog(d.c); gone, came = quiet(differences(cat0, cat1))
        ok('apply: only what the file names changes', gone and came and all(any(n in l for n in named) for l in gone + came),
           [l for l in gone + came if not any(n in l for n in named)][:6])
        ok('apply: each old one is gone, the new one is there and run by a teacher and the service role',
           all(md5(d, o) == 'absent' and grants(d, w) == MAY for o, w in zip(self.old, self.new)))
        rows1 = row_checksums(d.c, cols0)
        ok('apply: no existing row changes (every table, every column it had)', all(rows1[t] == rows0[t] for t in rows0 if t not in adds_rows_to),
           [t for t in rows0 if rows1[t] != rows0[t]])
        ok('apply: a table it adds a row to gains one at most (none when the seed already made it)', all(rows1[t][0] - rows0[t][0] in (0, 1) for t in adds_rows_to))
        ok('apply: every existing row has the new columns empty', d.one(columns_empty) == 0)
        r = d.file(self.file); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
        r = d.file(self.postcheck); post = d.rows
        ok('apply: the post-check says ok on every row', r == 'ok' and len(post) >= 5 and all(x[1] == 'ok' for x in post), post)
        for f in (self.file, self.stop, self.undo, self.precheck, self.postcheck, self.fingerprints_file, self.counts):
            t = text_of(f); ok('apply: %s is plain ASCII, no backslash-u, under 64 KB' % f,
                               all(ord(ch) < 128 for ch in t) and '\\u' not in t and len(t.encode()) < 64000)

    def check_undo(self, use_new, use_old):
        """The fast stop and the full removal: each a no-op without the file, each puts the old functions back, each
        safe twice, and the file applies again after. use_new(d) writes through the new functions first; use_old(d)
        proves the released app's calls after."""
        for which, rel in (('stop', self.stop), ('undo', self.undo)):
            d = Copy(self, 'undo_' + which)
            cat0 = catalog(d.c); before = {o: md5(d, o) for o in self.old}
            r = d.file(rel); ok('%s: on a database without the file it changes nothing' % which, r == 'ok' and catalog(d.c) == cat0, r)
            r = d.file(self.file); ok('%s: the file applies' % which, r == 'ok', r)
            use_new(d); cols = table_columns(d.c)
            r = d.file(rel); ok('%s: runs' % which, r == 'ok', r)
            ok('%s: the old functions are back at their md5s, run by a teacher and the service role, the new ones gone' % which,
               all(md5(d, o) == before[o] and grants(d, o) == MAY for o in self.old) and all(md5(d, w) == 'absent' for w in self.new))
            if which == 'undo':
                ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
            use_old(d, which)
            c2 = catalog(d.c)
            r = d.file(rel); ok('%s: a second run changes nothing' % which, r == 'ok' and catalog(d.c) == c2, r)
            r = d.file(self.file); ok('%s: the file applies again after it' % which, r == 'ok' and self.applied(d), r)
            r = d.file(self.postcheck); ok('%s: and its post-check is ok' % which, r == 'ok' and all(x[1] == 'ok' for x in d.rows), d.rows)
            d.close()

SEEDED = {}
def seeded(spec):
    """Once: a copy without the file, with teachers A and B seeded through the app's own functions."""
    if spec.prefix in SEEDED: return SEEDED[spec.prefix]
    d = Db(spec.prefix.replace('-', '_') + '_seeded'); d.run('set search_path = public')
    if spec.applied(d):
        r = d.statements(split(text_of(spec.undo)))
        if r != 'ok' or spec.applied(d): sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for f in ('helpers.sql', 'seed.sql'):
        for st in split(open(os.path.join(SEED, f)).read()): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.s3_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a, "
          f"rls_test.seed('{B}', 'bravo@example.test', 'Bravo') b")
    d.c.close()
    SEEDED[spec.prefix] = d.name
    return d.name
def drop_seeded():
    for name in SEEDED.values(): admin('drop database if exists "%s" with (force)' % name)

class Copy(Db):
    """A copy of the seeded database; self.a and self.b are the ids rls_test.seed answered for A and B."""
    def __init__(self, spec, tag, with_file=False, template_only=False):
        Db.__init__(self, spec.prefix.replace('-', '_') + '_' + tag, None if template_only else seeded(spec))
        self.run('set search_path = public')
        if template_only:
            if spec.applied(self) and self.file(spec.undo) != 'ok': sys.exit('could not take the template back to before the file')
            return
        self.a, self.b = (json.loads(v) if isinstance(v, str) else v for v in self.all('select a::text, b::text from rls_test.s3_ids')[0])
        if qs.NONSUPER:
            flags = qs.as_live_postgres(self)
            ok('(setup %s) every later statement is a role that is not a superuser, as live\'s postgres' % tag, flags == 'falsetruetrue', flags)
        if with_file:
            r = self.file(spec.file); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    def file(self, rel):
        r = self.statements(split(text_of(rel)))
        self.run('set search_path = public')
        return r
    def T(self, sql, uid=A, **kw): return self.teacher(sql, uid, **kw)
    def idem(self, uid=A): return self.one('select count(*) from fv_idempotency where teacher_id = :u', u=uid)
    def version(self, ids): return self.one('select version from course_sync_cursor where course_id = :c', c=ids['course'])
    def quietly(self, table, sql, **kw):
        """One statement as the owner with the table's own triggers off."""
        self.run('alter table %s disable trigger user' % table)
        try: self.run(sql, **kw)
        finally: self.run('alter table %s enable trigger user' % table)

class Raw:
    """A second session, signed in as a teacher, holding its own transaction."""
    def __init__(self, d, uid=A):
        self.c = d.other()
        self.c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid)
        self.c.run('set role authenticated')
    def T(self, sql, **kw):
        r = self.c.run('select ' + sql, **kw); return None if not r else (str(r[0][0]) if r[0][0] is not None else None)
def together(*fns):
    """Run each in its own thread, started together: each one's error (sqlstate, message) or None, in order."""
    out = [None] * len(fns); gate = threading.Barrier(len(fns))
    def go(i, f):
        try: gate.wait(5); f()
        except Exception as e: out[i] = (sqlstate(e), message(e))
    ts = [threading.Thread(target=go, args=(i, f)) for i, f in enumerate(fns)]
    for t in ts: t.start()
    for t in ts: t.join(30)
    return out
def main(scenarios, spec):
    args = sys.argv[1:]
    try:
        if args == ['fingerprints']:
            spec.write_fingerprints(); sys.exit(0)
        for name in (args or scenarios): scenarios[name]()
    finally:
        drop_seeded()
    finish()
