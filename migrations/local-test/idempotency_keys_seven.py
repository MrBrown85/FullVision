"""Seven save functions take an idempotency key: migrations/2026121501_idempotency_keys_seven.sql on a database rebuilt
from the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check; sections/2026-12-15-idempotency-keys-seven.md).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 idempotency_keys_seven.py fingerprints   write the md5 lists
    PGPORT=<port> PGDATABASE=<db> python3 idempotency_keys_seven.py                                  every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 idempotency_keys_seven.py keyed owners                     or some
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

PGDATABASE is only a template (live's structure, before the file): every scenario runs on its own copy, made and
dropped here, with teachers A and B seeded by tests/db/seed.sql through the app's own functions. Never against
gradebook-prod: a throwaway PostgreSQL 17 only.

  released  What the app in teachers' browsers sends today (each of the seven with its named arguments and no key,
            as PostgREST calls it, and the seed's own positional calls) answers and writes the same rows with and
            without the file. Each call twice with no key writes twice, as today.
  keyed     For each of the seven: a call with a key writes; another device's save with no key (and one with another
            key) then changes the row; the first call sent again with its key answers as the first time and writes
            nothing: the row keeps the other device's words, no row's updated_at moves, fv_idempotency gains no row.
            A self-assessment's removal (nothing left to keep) answers null with its key and again null. A key sent
            again inside one transaction answers from the first.
  owners    Teacher B, on teacher A's student or class, with a key and without: each refused as before (or, for a
            removal, finds nothing), A's rows unchanged, no fv_idempotency row of B's left. B sending A's key on A's
            rows is refused, never answered from A's call; B sending A's key on B's own rows writes B's. A visitor
            (anon) and PUBLIC may run none; a signed-out teacher is refused (PT401); the service role may run each.
  race      docs/migrations.md item 8, for each of the seven: the same key sent by two sessions at once, the first
            holding its transaction: the second waits, then answers from the first and writes nothing; if the first
            rolls back, the second writes its own. Two keys on one row at once: both write, the later last, no
            deadlock (the key's lock is taken before any row's, and a call with no key takes none).
  apply     The fingerprint check and the pre-check return no rows; each guard stops with the catalog unchanged (each
            of the seven changed, a second function of a name, the keyed function made by something else, a helper
            changed, neither signature there, a visitor or PUBLIC allowed, the service role not, a comment that the
            drop would lose), and the pre-check names each of the last four; only the seven change; grants as before, by signature; no row changes; the header's md5s; a
            second run changes nothing; the post-check every row ok; plain ASCII, no backslash-u; small enough to send.
  undo      On a database without the file it changes nothing; after the file (and keyed calls) it puts all seven back
            at live's md5s and grants, keeps every row; a second run changes nothing; the file applies again.
  collations On ICU en-US and on C: pre-check, apply, second run, post-check, a keyed call twice, undo, apply again; the
            same md5s and post-check rows under both.
"""
import json, os, re, sys, threading, time, uuid
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs

FILE = '../2026121501_idempotency_keys_seven.sql'
UNDO = 'idempotency-keys-seven-undo.sql'
PRE = 'idempotency-keys-seven-live-precheck.sql'
POST = 'idempotency-keys-seven-live-postcheck.sql'
FPS = 'idempotency-keys-seven-live-fingerprints.sql'
A = '00000000-0000-4000-8000-00000000000a'; B = '00000000-0000-4000-8000-00000000000b'
SEED = os.path.join(HERE, '..', '..', 'tests', 'db')
SEVEN = [('save_term_rating', 'uuid,integer,jsonb'), ('save_report_config', 'uuid,jsonb,text'), ('update_course', 'uuid,jsonb'),
         ('upsert_goal', 'uuid,uuid,text'), ('upsert_core_self_assessment', 'uuid,text,text,integer,text,text'),
         ('upsert_reflection', 'uuid,uuid,text,integer'), ('save_term_attendance', 'uuid,integer,integer,integer')]
OLD = ['public.%s(%s)' % s for s in SEVEN]
NEW = ['public.%s(%s,uuid)' % s for s in SEVEN]
HELPERS = ['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)']

def md5(d, sig): return d.one("select coalesce(md5(pg_get_functiondef(to_regprocedure(:s))), 'absent')", s=sig)
def applied(d): return md5(d, NEW[0]) != 'absent'
def u4(): return str(uuid.uuid4())
def q(s): return "'" + s.replace("'", "''") + "'"
def tup(*v): return '(' + ', '.join(q(x) for x in v) + ')'
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def put_list(text, name, rows, indent=None):
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN %s\n)(.*?)([ \t]*-- FINGERPRINTS-END)' % re.escape(name), re.S)
    m = pat.search(text)
    if not m: sys.exit('no list %s' % name)
    ind = re.match(r'[ \t]*', m.group(3)).group(0)
    return text[:m.start(2)] + ',\n'.join(ind + r for r in rows) + '\n' + text[m.start(3):]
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
    return d.all("select case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end, a.privilege_type "
                 "from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a "
                 "where p.oid = to_regprocedure(:s) and a.grantee <> p.proowner order by 1, 2", s=sig)

# == The md5 lists the files carry ==
def scen_fingerprints():
    d = Copy('fp', template_only=True)
    try:
        if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
        before = {s: md5(d, s) for s in OLD}; helpers = {s: md5(d, s) for s in HELPERS}
        if 'absent' in list(before.values()) + list(helpers.values()): sys.exit('the template lacks a function: rebuild it')
        path = os.path.join(HERE, FILE); text = open(path).read()
        text = put_list(text, 'relies', [tup(s, helpers[s]) for s in HELPERS])
        text = put_list(text, 'replaces', [tup(n, o, before[o], w, '-') for (n, _), o, w in zip(SEVEN, OLD, NEW)])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in NEW}
        text = put_list(text, 'replaces', [tup(n, o, before[o], w, after[w]) for (n, _), o, w in zip(SEVEN, OLD, NEW)])
        text = put_list(text, 'after', [tup(w, after[w]) for w in NEW])
        open(path, 'w').write(text)
        for fn, name, rows in ((FPS, 'live', [tup(s, before[s]) for s in OLD] + [tup(s, helpers[s]) for s in HELPERS]),
                               (PRE, 'precheck', [tup(n, o, w) for (n, _), o, w in zip(SEVEN, OLD, NEW)]),
                               (POST, 'postcheck', [tup(n, o, w, after[w]) for (n, _), o, w in zip(SEVEN, OLD, NEW)])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, rows))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', [tup(n, o, before[o], w, after[w]) for (n, _), o, w in zip(SEVEN, OLD, NEW)])
        t = put_list(t, 'undo-live', [tup(o, before[o], w) for o, w in zip(OLD, NEW)])
        open(p, 'w').write(t)
        print('written:\n' + '\n'.join('%s %s -> %s' % (o, before[o], after[w]) for o, w in zip(OLD, NEW)))
    finally:
        d.close()

# == The world ==
SEEDED = {}
def seeded(template=None):
    """Once per template: a copy taken back to before the file (its undo, when the template carries it), with teachers
    A and B seeded through the app's own functions. Every scenario copies this one, so ids match between copies."""
    key = template or ''
    if key in SEEDED: return SEEDED[key]
    d = Db('ik7_seeded' + ('_' + template if template else ''), template); d.run('set search_path = public')
    if applied(d):
        r = d.statements(split(text_of(UNDO)))
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for f in ('helpers.sql', 'seed.sql'):
        for st in split(open(os.path.join(SEED, f)).read()): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.ik7_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a, "
          f"rls_test.seed('{B}', 'bravo@example.test', 'Bravo') b")
    d.c.close()
    SEEDED[key] = d.name
    return d.name

class Copy(Db):
    """A copy of the seeded database; self.a and self.b are the ids rls_test.seed answered for A and B."""
    def __init__(self, tag, with_file=False, template=None, template_only=False):
        Db.__init__(self, 'ik7_' + tag, template if template_only else seeded(template))
        self.run('set search_path = public')
        if template_only:
            if applied(self):
                r = self.file(UNDO)
                if r != 'ok': sys.exit('could not take the template back to before the file: ' + r)
            return
        self.a, self.b = (json.loads(v) if isinstance(v, str) else v for v in self.all('select a::text, b::text from rls_test.ik7_ids')[0])
        if qs.NONSUPER:
            flags = qs.as_live_postgres(self)
            ok('(setup %s) every later statement is a role that is not a superuser, as live\'s postgres' % tag, flags == 'falsetruetrue', flags)
        if with_file:
            r = self.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    def file(self, rel):
        r = self.statements(split(text_of(rel)))
        self.run('set search_path = public')
        return r
    def T(self, sql, uid=A, **kw): return self.teacher(sql, uid, **kw)
    def idem(self, uid=A): return self.one('select count(*) from fv_idempotency where teacher_id = :u', u=uid)

# The seven, as the app calls them through PostgREST: named arguments. `ids` is a seed answer (A's or B's); `v` the
# words or number a save writes; `key` None sends no key, as the released app does.
def call(d, name, ids, v, key=None, uid=A, level=3):
    e, c, sec = ids['enrollment'], ids['course'], ids['section']
    k = '' if key is None else ', p_idempotency_key => cast(:k as uuid)'
    kw = {'k': key} if key is not None else {}
    if name == 'save_term_rating':
        return d.T('save_term_rating(p_enrollment_id => cast(:e as uuid), p_term => 2, p_payload => cast(:p as jsonb)%s)' % k,
                   uid, e=e, p=json.dumps({'narrative_html': v, 'work_habits_rating': 3}), **kw)
    if name == 'save_report_config':
        return d.T('save_report_config(p_course_id => cast(:c as uuid), p_blocks_config => cast(:b as jsonb), p_preset => null%s)' % k,
                   uid, c=c, b=json.dumps({'note': v}), **kw)
    if name == 'update_course':
        return d.T('update_course(p_course_id => cast(:c as uuid), p_patch => cast(:p as jsonb)%s)' % k,
                   uid, c=c, p=json.dumps({'description': v}), **kw)
    if name == 'upsert_goal':
        return d.T('upsert_goal(p_enrollment_id => cast(:e as uuid), p_section_id => cast(:s as uuid), p_body => :v%s)' % k,
                   uid, e=e, s=sec, v=v, **kw)
    if name == 'upsert_core_self_assessment':
        return d.T("upsert_core_self_assessment(p_enrollment_id => cast(:e as uuid), p_core_id => 'CT', p_term_key => 'T2', "
                   "p_level => cast(:l as integer), p_body => :v, p_goal => null%s)" % k, uid, e=e, l=level, v=v, **kw)
    if name == 'upsert_reflection':
        return d.T('upsert_reflection(p_enrollment_id => cast(:e as uuid), p_section_id => cast(:s as uuid), p_body => :v, '
                   'p_confidence => 4%s)' % k, uid, e=e, s=sec, v=v, **kw)
    if name == 'save_term_attendance':
        return d.T('save_term_attendance(p_enrollment_id => cast(:e as uuid), p_term => 2, p_absences => cast(:v as integer), '
                   'p_lates => 1%s)' % k, uid, e=e, v=len(v), **kw)
    raise KeyError(name)

def row(d, name, ids):
    """What the save wrote, and when (updated_at), read as the owner."""
    e, c, sec = ids['enrollment'], ids['course'], ids['section']
    sql = {
        'save_term_rating': ('select narrative_html, updated_at::text from term_rating where enrollment_id = :e and term = 2', {'e': e}),
        'save_report_config': ("select blocks_config->>'note', updated_at::text from report_config where course_id = :c", {'c': c}),
        'update_course': ('select description, updated_at::text from course where id = :c', {'c': c}),
        'upsert_goal': ('select body, updated_at::text from goal where enrollment_id = :e and section_id = :s', {'e': e, 's': sec}),
        'upsert_core_self_assessment': ("select body, updated_at::text from core_self_assessment where enrollment_id = :e "
                                        "and core_id = 'CT' and term_key = 'T2'", {'e': e}),
        'upsert_reflection': ('select body, updated_at::text from reflection where enrollment_id = :e and section_id = :s', {'e': e, 's': sec}),
        'save_term_attendance': ('select absences::text, updated_at::text from term_rating where enrollment_id = :e and term = 2', {'e': e}),
    }[name]
    r = d.all(sql[0], **sql[1])
    return tuple(r[0]) if r else None
def words(d, name, ids, v):
    """The value row() reads back for the words v."""
    return str(len(v)) if name == 'save_term_attendance' else v
def shape(ans):
    """An answer, with ids made comparable between copies: an id the seed made stays, a new one reads 'a new id'."""
    return 'null' if ans is None else 'an id' if re.fullmatch(r'[0-9a-f-]{36}', str(ans)) else str(ans)

# == released ==
def scen_released():
    """What the app in teachers' browsers sends today, on a copy without the file and on one with it."""
    seen = {}
    for tag, with_file in (('rel_before', False), ('rel_after', True)):
        d = Copy(tag, with_file=with_file)
        answers = []
        for name, _ in SEVEN:
            a1 = call(d, name, d.a, 'Alpha first ' + name)
            a2 = call(d, name, d.a, 'Alpha second ' + name)
            answers.append((name, shape(a1), shape(a2), row(d, name, d.a)[0]))
        e = refused(lambda: d.T("upsert_core_self_assessment(cast(:e as uuid), 'CT', 'T2', null, null, null)", e=d.a['enrollment']))
        answers.append(('core removal, positional', e, row(d, 'upsert_core_self_assessment', d.a)))
        ok('released (%s): each call twice with no key writes the second words' % tag,
           all(x[3] == words(d, x[0], d.a, 'Alpha second ' + x[0]) for x in answers[:7]), answers)
        seen[tag] = (answers, d.idem())
        d.close()
    ok('released: the same answers and rows with and without the file', seen['rel_before'][0] == seen['rel_after'][0], seen)
    ok('released: no key, no fv_idempotency row added', seen['rel_before'][1] == seen['rel_after'][1], seen)

# == keyed ==
def scen_keyed():
    d = Copy('keyed', with_file=True)
    for name, _ in SEVEN:
        k = u4()
        n0 = d.idem()
        a1 = call(d, name, d.a, 'First device ' + name, key=k)
        r1 = row(d, name, d.a)
        ok('keyed %s: a call with a key writes' % name, r1 and r1[0] == words(d, name, d.a, 'First device ' + name), r1)
        ok('keyed %s: and keeps one fv_idempotency row' % name, d.idem() == n0 + 1, d.idem() - n0)
        call(d, name, d.a, 'Second device, no key ' + name)
        call(d, name, d.a, 'Second device, own key ' + name + '!', key=u4())
        r2 = row(d, name, d.a)
        n1 = d.idem()
        a3 = call(d, name, d.a, 'First device ' + name, key=k)
        ok('keyed %s: sent again with its key, the same answer' % name, a3 == a1, (a1, a3))
        ok('keyed %s: and nothing written (the later save stays, updated_at unmoved)' % name, row(d, name, d.a) == r2, (r2, row(d, name, d.a)))
        ok('keyed %s: and no fv_idempotency row added' % name, d.idem() == n1)
        a4 = call(d, name, d.a, 'Different words, same key ' + name, key=k)
        ok('keyed %s: a key answers from its first call whatever else is sent with it' % name, a4 == a1 and row(d, name, d.a) == r2)
    # A self-assessment's removal: answers null, and again null.
    k = u4()
    call(d, 'upsert_core_self_assessment', d.a, 'To be removed')
    a1 = call(d, 'upsert_core_self_assessment', d.a, None, key=k, level=None)
    ok('keyed core removal: answers null and removes the row', a1 is None and row(d, 'upsert_core_self_assessment', d.a) is None, a1)
    call(d, 'upsert_core_self_assessment', d.a, 'Written again later')
    a2 = call(d, 'upsert_core_self_assessment', d.a, None, key=k, level=None)
    ok('keyed core removal: sent again, null, and the later row stays', a2 is None
       and row(d, 'upsert_core_self_assessment', d.a)[0] == 'Written again later', (a2, row(d, 'upsert_core_self_assessment', d.a)))
    # Inside one transaction.
    d.begin()
    k = u4()
    a1 = call(d, 'upsert_goal', d.a, 'In one transaction', key=k)
    call(d, 'upsert_goal', d.a, 'Then changed')
    a2 = call(d, 'upsert_goal', d.a, 'In one transaction', key=k)
    ok('keyed: a key sent twice in one transaction answers from the first', a1 == a2 and row(d, 'upsert_goal', d.a)[0] == 'Then changed')
    d.rollback()
    d.close()

# == owners ==
def scen_owners():
    d = Copy('owners', with_file=True)
    before = {name: row(d, name, d.a) for name, _ in SEVEN}
    nb = d.idem(B)
    for name, _ in SEVEN:
        for key in (None, u4()):
            e = refused(lambda: call(d, name, d.a, 'Bravo writes ' + name, key=key, uid=B))
            label = 'with a key' if key else 'without a key'
            ok('owners %s: B on A\'s rows %s is refused' % (name, label), e is not None and e[0] in ('42501', 'P0002'), e)
    ok("owners: A's rows are unchanged", {name: row(d, name, d.a) for name, _ in SEVEN} == before, before)
    ok("owners: no fv_idempotency row of B's is left by a refused call", d.idem(B) == nb, d.idem(B) - nb)
    # A removal on another teacher's self-assessment finds nothing (row security hides it), as before.
    call(d, 'upsert_core_self_assessment', d.a, 'Alpha keeps this')
    r0 = row(d, 'upsert_core_self_assessment', d.a)
    a = call(d, 'upsert_core_self_assessment', d.a, None, key=u4(), uid=B, level=None)
    ok("owners: B's removal of A's self-assessment answers null and removes nothing", a is None and row(d, 'upsert_core_self_assessment', d.a) == r0, a)
    # A's key, sent by B.
    for name, _ in SEVEN:
        k = u4()
        a1 = call(d, name, d.a, 'Alpha keyed ' + name, key=k)
        ra = row(d, name, d.a)
        e = refused(lambda: call(d, name, d.a, 'Bravo with Alpha\'s key ' + name, key=k, uid=B))
        ok("owners %s: B sending A's key on A's rows is refused, not answered from A's call" % name, e is not None and row(d, name, d.a) == ra, e)
        a2 = call(d, name, d.b, 'Bravo own ' + name, key=k, uid=B)
        rb = row(d, name, d.b)
        ok("owners %s: B sending A's key on B's own rows writes B's" % name, rb and rb[0] == words(d, name, d.b, 'Bravo own ' + name)
           and (a2 in (None, '') or a2 != a1), (a1, a2, rb))
    # Who may run them.
    for sig in NEW:
        ok('owners: %s: anon may not run it, PUBLIC may not, authenticated and service_role may' % sig,
           not d.one("select has_function_privilege('anon', :s, 'execute')", s=sig)
           and d.one("select has_function_privilege('authenticated', :s, 'execute')", s=sig)
           and d.one("select has_function_privilege('service_role', :s, 'execute')", s=sig)
           and not any(g[0] == 'PUBLIC' for g in grants(d, sig)), grants(d, sig))
    e = refused(lambda: d.role('anon', "select upsert_goal(cast(:e as uuid), cast(:s as uuid), 'x', cast(:k as uuid))",
                               e=d.a['enrollment'], s=d.a['section'], k=u4()))
    ok('owners: a visitor (anon) calling one is refused (42501)', e is not None and e[0] == '42501', e)
    e = refused(lambda: d.role('authenticated', "select upsert_goal(cast(:e as uuid), cast(:s as uuid), 'x', cast(:k as uuid))",
                               e=d.a['enrollment'], s=d.a['section'], k=u4()))
    ok('owners: signed out, refused (PT401)', e is not None and e[0] == 'PT401', e)
    d.close()

# == apply ==
def scen_apply():
    d = Copy('apply')
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    cat0 = catalog(d.c); rows0 = row_checksums(d.c, table_columns(d.c))
    grants0 = {o: grants(d, o) for o in OLD}
    def stops(label, setup, undo_sql, precheck=False):
        d.run(setup)
        c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r)
        if precheck:
            r = d.file(PRE); ok('apply: the pre-check names %s' % label, r == 'ok' and len(d.rows) >= 1, (r, d.rows))
        d.run(undo_sql)
    for sig in OLD + HELPERS:
        defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=sig)
        changed = defn.replace('begin\n', 'begin\n    -- changed\n', 1)
        stops('%s changed' % sig, changed, defn)
    stops('a second upsert_goal', 'create function public.upsert_goal(uuid) returns int language sql as $$ select 1 $$',
          'drop function public.upsert_goal(uuid)')
    stops("a keyed update_course beside live's", 'create function public.update_course(uuid, jsonb, uuid) returns void language sql as $$ select $$',
          'drop function public.update_course(uuid, jsonb, uuid)')
    live_uc = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=OLD[2])
    stops("a keyed update_course in place of live's, made by something else",
          'drop function public.update_course(uuid, jsonb); '
          'create function public.update_course(p_course_id uuid, p_patch jsonb, p_idempotency_key uuid default null) returns void '
          'language sql as $$ select $$',
          'drop function public.update_course(uuid, jsonb, uuid); ' + live_uc + '; '
          'revoke all on function public.update_course(uuid, jsonb) from public, anon, authenticated, service_role; '
          'grant execute on function public.update_course(uuid, jsonb) to authenticated, service_role')
    live_goal = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=OLD[3])
    stops('neither upsert_goal there, another of its name instead',
          'drop function public.upsert_goal(uuid, uuid, text); '
          'create function public.upsert_goal(uuid, uuid) returns uuid language sql as $$ select null::uuid $$',
          'drop function public.upsert_goal(uuid, uuid); ' + live_goal + '; '
          'revoke all on function public.upsert_goal(uuid, uuid, text) from public, anon, authenticated, service_role; '
          'grant execute on function public.upsert_goal(uuid, uuid, text) to authenticated, service_role', precheck=True)
    stops('a visitor (anon) allowed to run update_course', 'grant execute on function public.update_course(uuid, jsonb) to anon',
          'revoke execute on function public.update_course(uuid, jsonb) from anon', precheck=True)
    stops('PUBLIC allowed to run save_term_rating', 'grant execute on function public.save_term_rating(uuid, integer, jsonb) to public',
          'revoke execute on function public.save_term_rating(uuid, integer, jsonb) from public', precheck=True)
    stops('the service role not allowed to run upsert_reflection',
          'revoke execute on function public.upsert_reflection(uuid, uuid, text, integer) from service_role',
          'grant execute on function public.upsert_reflection(uuid, uuid, text, integer) to service_role', precheck=True)
    stops('a comment on save_report_config', "comment on function public.save_report_config(uuid, jsonb, text) is 'kept'",
          'comment on function public.save_report_config(uuid, jsonb, text) is null', precheck=True)
    ok('apply: after the stops the catalog is as it was', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    cat1 = catalog(d.c)
    gone, came = quiet(differences(cat0, cat1))
    names = tuple('public.%s(' % n for n, _ in SEVEN)
    ok('apply: only the seven change', gone and came and all(any(n in l for n in names) for l in gone + came),
       [l for l in gone + came if not any(n in l for n in names)] or (gone, came))
    ok('apply: each old one is gone and the keyed one is there',
       all(md5(d, o) == 'absent' and md5(d, w) != 'absent' for o, w in zip(OLD, NEW)))
    ok('apply: each keyed one is run by whom the old one was', all(grants(d, w) == grants0[o] for o, w in zip(OLD, NEW)),
       {w: grants(d, w) for w in NEW})
    ok('apply: each keeps SECURITY INVOKER and search_path public, as before',
       all(d.all("select prosecdef, proconfig::text from pg_proc where oid = to_regprocedure(:s)", s=w)[0] == [False, '{search_path=public}'] for w in NEW))
    ok('apply: no existing row changes (every table)', row_checksums(d.c, table_columns(d.c)) == rows0)
    hdr = dict(listed(text_of(FILE), 'after'))
    ok("apply: the seven are the header's md5s", all(md5(d, w) == hdr[w] for w in NEW), {w: md5(d, w) for w in NEW})
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == 21 and all(x[1] == 'ok' for x in post), post)
    raw = text_of(FILE)
    ok('apply: plain ASCII, no backslash-u', all(ord(ch) < 128 for ch in raw) and '\\u' not in raw)
    ok('apply: small enough to send whole (under 64 KB)', len(raw.encode()) < 64000, len(raw.encode()))
    for f in (UNDO, PRE, POST, FPS):
        t_ = text_of(f); ok('apply: %s is plain ASCII, no backslash-u' % f, all(ord(ch) < 128 for ch in t_) and '\\u' not in t_)
    d.close()

# == undo ==
def scen_undo():
    d = Copy('undo')
    cat0 = catalog(d.c)
    grants0 = {o: grants(d, o) for o in OLD}
    before = {o: md5(d, o) for o in OLD}
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    for name, _ in SEVEN: call(d, name, d.a, 'Keyed before the undo ' + name, key=u4())
    cols = table_columns(d.c); kept = row_checksums(d.c, cols)
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok("undo: puts all seven back at live's md5s", all(md5(d, o) == before[o] for o in OLD), {o: md5(d, o) for o in OLD})
    ok('undo: and the keyed ones are gone', all(md5(d, w) == 'absent' for w in NEW))
    ok("undo: with live's grants", {o: grants(d, o) for o in OLD} == grants0)
    ok('undo: every row kept', row_checksums(d.c, cols) == kept)
    ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    for name, _ in SEVEN: call(d, name, d.a, 'After the undo ' + name)
    ok('undo: the released app\'s calls work after it', all(row(d, n, d.a)[0] == words(d, n, d.a, 'After the undo ' + n) for n, _ in SEVEN))
    e = refused(lambda: call(d, 'upsert_goal', d.a, 'keyed', key=u4()))
    ok('undo: and a keyed call is refused as a missing function (42883)', e is not None and e[0] == '42883', e)
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and quiet(differences(cat0, catalog(d.c))) == ([], []), r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    d.close()

# == collations ==
def scen_collations():
    seen = {}
    want = {'icu': ['i', 'en-US', 'en_US.UTF-8', 'en_US.UTF-8'], 'c': ['c', None, 'C', 'C']}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('collations: FV_ICU_DB and FV_C_DB name the two templates', False); return
        d = Copy('col_' + tag, template=db)
        loc = d.all('select datlocprovider::text, datlocale, datcollate, datctype from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, want[tag]), loc == want[tag], loc)
        r = d.file(PRE); ok('collations %s: the pre-check returns no rows' % tag, r == 'ok' and d.rows == [], d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        fp = {s: md5(d, s) for s in NEW}
        k = u4(); a1 = call(d, 'upsert_goal', d.a, 'Collation goal', key=k); call(d, 'upsert_goal', d.a, 'Later')
        a2 = call(d, 'upsert_goal', d.a, 'Collation goal', key=k)
        ok('collations %s: a keyed call sent twice writes once' % tag, a1 == a2 and row(d, 'upsert_goal', d.a)[0] == 'Later')
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and not applied(d), r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok' and applied(d), r)
        seen[tag] = (fp, post)
        d.close()
    ok('collations: the fingerprints are the same under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

# == race ==
class Raw:
    """A second session, signed in as a teacher, holding its own transaction."""
    def __init__(self, d, uid=A):
        self.c = d.other()
        self.c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid)
        self.c.run('set role authenticated')
    def T(self, sql, uid=A, **kw):
        r = self.c.run('select ' + sql, **kw); return None if not r else (str(r[0][0]) if r[0][0] is not None else None)
def scen_race():
    """docs/migrations.md item 8. fv_idem_check takes a lock for the teacher and the key before anything else, as every
    keyed function does, so a second call with the same key waits for the first and then answers from it."""
    d = Copy('race', with_file=True)
    for name, _ in SEVEN:
        for end in ('commit', 'rollback'):
            k = u4()
            s1, s2 = Raw(d), Raw(d)
            s1.c.run('begin')
            a1 = call(s1, name, d.a, 'Session one ' + name, key=k)
            got = {}
            def second():
                try: got['a'] = call(s2, name, d.a, 'Session two, same key ' + name + '!', key=k)
                except Exception as e: got['e'] = message(e)
            t = threading.Thread(target=second); t.start()
            time.sleep(0.3)
            waited = t.is_alive()
            s1.c.run(end)
            t.join(10)
            r = row(d, name, d.a)
            if end == 'commit':
                ok('race %s: the same key at once: the second waits, then answers from the first and writes nothing' % name,
                   waited and 'e' not in got and got.get('a') == a1 and r[0] == words(d, name, d.a, 'Session one ' + name), (waited, got, a1, r))
            else:
                ok('race %s: the first rolled back: the second, same key, then writes its own' % name,
                   waited and 'e' not in got and r[0] == words(d, name, d.a, 'Session two, same key ' + name + '!'), (waited, got, r))
            s1.c.close(); s2.c.close()
        # Two keys on one row at once: the later waits for the row, as today, and no deadlock.
        s1, s2 = Raw(d), Raw(d)
        s1.c.run('begin'); call(s1, name, d.a, 'Key one ' + name, key=u4())
        got = {}
        def other():
            try: got['a'] = call(s2, name, d.a, 'Key two ' + name + '!', key=u4())
            except Exception as e: got['e'] = message(e)
        t = threading.Thread(target=other); t.start(); time.sleep(0.3); s1.c.run('commit'); t.join(10)
        ok('race %s: two keys on one row at once: both write, the later last, no deadlock' % name,
           'e' not in got and row(d, name, d.a)[0] == words(d, name, d.a, 'Key two ' + name + '!'), got)
        s1.c.close(); s2.c.close()
    d.close()

SCENARIOS = {'released': scen_released, 'keyed': scen_keyed, 'owners': scen_owners, 'race': scen_race, 'apply': scen_apply,
             'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    try:
        if args == ['fingerprints']:
            scen_fingerprints(); sys.exit(0)
        for name in (args or SCENARIOS):
            SCENARIOS[name]()
    finally:
        for name in SEEDED.values():
            from card_codes_common import admin
            admin('drop database if exists "%s" with (force)' % name)
    finish()
