"""An IE saves without its deadline; approving it still needs one: migrations/2026121605_term_rating_ie_date_to_approve.sql
on a database rebuilt from the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check;
sections/2026-12-16-ie-date-to-approve.md).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 ie_date_to_approve.py fingerprints   write the md5 lists
    PGPORT=<port> PGDATABASE=<db> python3 ie_date_to_approve.py                                  every scenario below
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_C_DB=<db>         a second template in C, for the same md5s under both collations

PGDATABASE is only a template (live's structure): every scenario runs on its own copy, made and dropped here, with
teachers A and B seeded by tests/db/seed.sql. A template that already holds the file is taken back with the undo first.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  rule    What the released app sends (a comment, an approval, an IE with its date, back to Letter Grade) answers and
          writes the same with and without the file. With it: an IE with no date saves, on a new row and on an old one;
          approving it is refused (22023) and changes nothing; with the date picked it approves; choosing IE with no
          date on an approved comment is refused unless the same save takes the approval off; the table's own check
          refuses an approved IE with no date whatever writes it; approving and choosing IE with no date at the same
          moment never leaves an approved IE with no date.
  apply   The fingerprint check and the pre-check return no rows; each guard stops with the catalog unchanged; only
          the function and the check change; no existing row changes; a second run changes nothing; the post-check
          says ok on every row; plain ASCII, no backslash-u.
  undo    On a database without the file it changes nothing. With an IE with no date saved it puts the function back
          and keeps the looser check and every row; once that row has its date it puts the old check back and the
          catalog is as before the file; the file applies again after it.
"""
import json, os, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of, admin
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs
from newer_change_wins import md5, grants, tup, listed, put_list, without_final, refused, quiet, together, Raw, u4, A, SEED, MAY

FILE = '../2026121605_term_rating_ie_date_to_approve.sql'
UNDO = 'ie-date-to-approve-undo.sql'
PRE = 'ie-date-to-approve-live-precheck.sql'
POST = 'ie-date-to-approve-live-postcheck.sql'
FPS = 'ie-date-to-approve-live-fingerprints.sql'
FN = 'public.save_term_rating(uuid,integer,jsonb,uuid,bigint)'
RELIES = ['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'fv_private.term_rating_lists(uuid,jsonb)',
          'fv_private.change_time(bigint)', 'fv_private.newer_wins_since()']
NEW_CHECK = 'term_rating_ie_date_to_approve'; OLD_CHECK = 'term_rating_ie_needs_deadline'

def check_name(d):
    return d.one("select string_agg(conname, ',' order by conname) from pg_constraint where conrelid = 'public.term_rating'::regclass "
                 "and conname in ('%s', '%s')" % (OLD_CHECK, NEW_CHECK))
def applied(d): return check_name(d) == NEW_CHECK

SEEDED = {}
def seeded(template=None):
    """Once per template: a copy without the file, with teacher A seeded through the app's own functions."""
    key = template or ''
    if key in SEEDED: return SEEDED[key]
    d = Db('m10_seeded' + ('_' + template if template else ''), template); d.run('set search_path = public')
    if applied(d):
        r = d.statements(split(text_of(UNDO)))
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for f in ('helpers.sql', 'seed.sql'):
        for st in split(open(os.path.join(SEED, f)).read()): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.m10_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a")
    d.c.close()
    SEEDED[key] = d.name
    return d.name

class Copy(Db):
    def __init__(self, tag, with_file=False, template=None, bare=False):
        Db.__init__(self, 'm10_' + tag, template if bare else seeded(template))
        self.run('set search_path = public')
        if bare: return
        v = self.one('select a::text from rls_test.m10_ids'); self.a = json.loads(v) if isinstance(v, str) else v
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

def save(d, payload, term=2, key=None):
    k = '' if key is None else ', p_idempotency_key => cast(:k as uuid)'
    return d.T('save_term_rating(p_enrollment_id => cast(:e as uuid), p_term => cast(:t as integer), p_payload => cast(:p as jsonb)%s)' % k,
               e=d.a['enrollment'], t=term, p=json.dumps(payload), **({'k': key} if key else {}))
def row(d, term=2):
    r = d.all("select reporting_basis, ie_deadline::text, approved_at is not null, narrative_html from term_rating "
              "where enrollment_id = :e and term = :t", e=d.a['enrollment'], t=term)
    return tuple(r[0]) if r else None
IE = {'reporting_basis': 'ie', 'ie_deadline': None}

def scen_fingerprints():
    d = Copy('fp', template=os.environ.get('PGDATABASE'), bare=True)
    try:
        if applied(d):
            r = d.file(UNDO)
            if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: ' + r)
        before = md5(d, FN); relies = {s: md5(d, s) for s in RELIES}
        if 'absent' in [before] + list(relies.values()): sys.exit('the template lacks a function: rebuild it')
        path = os.path.join(HERE, FILE); text = open(path).read()
        text = put_list(text, 'relies', [tup(s, relies[s]) for s in RELIES])
        text = put_list(text, 'replaces', [tup(FN, before, '-')])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        d.run('set search_path = public')
        after = md5(d, FN)
        text = put_list(text, 'replaces', [tup(FN, before, after)])
        text = put_list(text, 'after', [tup(FN, after, MAY)])
        open(path, 'w').write(text)
        for fn, lists in ((FPS, {'live': [tup(FN, before)] + [tup(s, relies[s]) for s in RELIES]}), (POST, {'postcheck': [tup(FN, after, MAY)]}),
                          (UNDO, {'undo': [tup(FN, after, before)], 'undo-after': [tup(FN, before)]})):
            p = os.path.join(HERE, fn); t = open(p).read()
            for name, rows in lists.items(): t = put_list(t, name, rows)
            open(p, 'w').write(t)
        print('written: %s %s -> %s' % (FN, before, after))
    finally:
        d.close()

def scen_rule():
    # What the released app sends: the same answers and rows with and without the file.
    seen = []
    for with_file in (False, True):
        d = Copy('released_%d' % with_file, with_file=with_file); out = []
        for p in ({'narrative_html': 'A comment'}, {'approved': True}, {'reporting_basis': 'ie', 'ie_deadline': '2027-01-20'},
                  {'approved': True}, {'narrative_html': 'Changed'}, {'reporting_basis': 'grade', 'ie_deadline': None}):
            save(d, p, key=u4()); out.append(row(d))
        seen.append(out); d.close()
    ok("rule: the released app's saves answer and write the same with and without the file", seen[0] == seen[1], seen)
    d = Copy('before')
    e = refused(lambda: save(d, IE))
    ok('rule: before the file an IE with no date is refused (22023)', e is not None and e[0] == '22023', e); d.close()

    d = Copy('rule', with_file=True)
    save(d, IE)
    ok('rule: an IE with no date saves on a new row', row(d) == ('ie', None, False, None), row(d))
    save(d, {'narrative_html': 'Term 3'}, term=3); save(d, IE, term=3)
    ok('rule: and on a row that was there', row(d, 3) == ('ie', None, False, 'Term 3'), row(d, 3))
    e = refused(lambda: save(d, {'approved': True}))
    ok('rule: approving it is refused (22023, an IE needs a deadline) and changes nothing',
       e is not None and e[0] == '22023' and 'an IE needs a deadline' in e[1] and row(d) == ('ie', None, False, None), (e, row(d)))
    e = refused(lambda: save(d, {'narrative_html': 'Approved in one save', 'approved': True}))
    ok('rule: a comment and its approval in one save is refused whole', e is not None and e[0] == '22023' and row(d)[3] is None, (e, row(d)))
    save(d, {'reporting_basis': 'ie', 'ie_deadline': '2027-01-20'}); save(d, {'approved': True})
    ok('rule: with the date picked it approves', row(d) == ('ie', '2027-01-20', True, None), row(d))
    e = refused(lambda: save(d, {'ie_deadline': None}))
    ok('rule: taking the date off an approved IE is refused', e is not None and e[0] == '22023' and row(d)[1] == '2027-01-20', (e, row(d)))
    save(d, {'narrative_html': 'Term 4'}, term=4); save(d, {'approved': True}, term=4)
    e = refused(lambda: save(d, IE, term=4))
    ok('rule: choosing IE with no date on an approved comment is refused', e is not None and e[0] == '22023' and row(d, 4) == ('grade', None, True, 'Term 4'), (e, row(d, 4)))
    save(d, dict(IE, approved=False), term=4)
    ok('rule: unless the same save takes the approval off', row(d, 4) == ('ie', None, False, 'Term 4'), row(d, 4))
    e = refused(lambda: d.run("update term_rating set approved_at = now() where enrollment_id = :e and term = 4", e=d.a['enrollment']))
    ok("rule: the table's own check refuses an approved IE with no date, whatever writes it", e is not None and e[0] == '23514' and NEW_CHECK in e[1], e)
    # Approve and choose IE with no date at the same moment, from two sessions: one is refused, either way round.
    bad = 0; both = 0; runs = int(os.environ.get('FV_RACE_RUNS', '30'))
    call = ('save_term_rating(p_enrollment_id => cast(:e as uuid), p_term => 5, p_payload => cast(:p as jsonb))')
    for n in range(runs):
        d.run('delete from term_rating where enrollment_id = :e and term = 5', e=d.a['enrollment'])
        save(d, {'narrative_html': 'Run %d' % n}, term=5)
        x, y = Raw(d), Raw(d)
        errs = together(lambda: x.T(call, e=d.a['enrollment'], p=json.dumps({'approved': True})),
                        lambda: y.T(call, e=d.a['enrollment'], p=json.dumps(IE)))
        x.c.close(); y.c.close()
        r = row(d, 5)
        if r[0] == 'ie' and r[1] is None and r[2]: bad += 1
        if [s for s, _ in errs] != ['22023']: both += 1
    ok('rule: approving and choosing IE with no date at once, %d times: never an approved IE with no date' % runs, bad == 0, bad)
    ok('rule: and each time exactly one of the two is refused (22023), with no deadlock', both == 0, both)
    d.close()

def scen_apply():
    d = Copy('apply')
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    save(d, {'narrative_html': 'Before the file'}); save(d, {'reporting_basis': 'ie', 'ie_deadline': '2027-01-20'}, term=3)
    cat0 = catalog(d.c); cols0 = table_columns(d.c); rows0 = row_checksums(d.c, cols0)
    def stops(label, setup, undo_sql, precheck=True):
        d.run(setup)
        c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r)
        if precheck:
            r = d.file(PRE); ok('apply: the pre-check names %s' % label, r == 'ok' and len(d.rows) >= 1, (r, d.rows))
        d.run(undo_sql)
    for sig in [FN] + RELIES:
        defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=sig)
        changed = defn.replace('begin\n', 'begin\n    -- changed\n', 1) if 'begin\n' in defn else defn.replace('select ', 'select  ', 1)
        stops('%s changed' % sig, changed, defn, precheck=False)
    stops('a second save_term_rating', 'create function public.save_term_rating(uuid) returns int language sql as $$ select 1 $$',
          'drop function public.save_term_rating(uuid)')
    stops('a visitor (anon) allowed to run save_term_rating', 'grant execute on function %s to anon' % FN, 'revoke execute on function %s from anon' % FN)
    stops('the old check worded another way',
          "alter table term_rating drop constraint %s; alter table term_rating add constraint %s check (reporting_basis <> 'ie' or ie_deadline is not null or term > 6)" % (OLD_CHECK, OLD_CHECK),
          "alter table term_rating drop constraint %s; alter table term_rating add constraint %s check (reporting_basis <> 'ie' or ie_deadline is not null)" % (OLD_CHECK, OLD_CHECK))
    ok('apply: after the stops the catalog is as it was', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    grants0 = grants(d, FN); conf0 = d.all("select prosecdef, proconfig::text, proowner::regrole::text from pg_proc where oid = to_regprocedure(:s)", s=FN)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    cat1 = catalog(d.c)
    gone, came = quiet(differences(cat0, cat1))
    named = ('save_term_rating', OLD_CHECK, NEW_CHECK)
    ok('apply: only the function and the check change', gone and came and all(any(n in l for n in named) for l in gone + came),
       [l for l in gone + came if not any(n in l for n in named)][:6])
    ok('apply: the function keeps its grants, owner, SECURITY INVOKER and search path',
       grants(d, FN) == grants0 == MAY and d.all("select prosecdef, proconfig::text, proowner::regrole::text from pg_proc where oid = to_regprocedure(:s)", s=FN) == conf0, grants(d, FN))
    ok('apply: no existing row changes (every table, every column)', row_checksums(d.c, cols0) == rows0)
    hdr = {x[0]: x[1] for x in listed(text_of(FILE), 'after')}
    ok("apply: the function is the header's md5", md5(d, FN) == hdr[FN], md5(d, FN))
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == 6 and all(x[1] == 'ok' for x in post), post)
    r = d.file(PRE); ok('apply: after the file, the pre-check names the check already replaced', r == 'ok' and len(d.rows) == 1, d.rows)
    for f in (FILE, UNDO, PRE, POST, FPS):
        t = text_of(f); ok('apply: %s is plain ASCII, no backslash-u, under 64 KB' % f, all(ord(ch) < 128 for ch in t) and '\\u' not in t and len(t) < 64000)
    c_db = os.environ.get('FV_C_DB')
    if c_db:
        c = Copy('c', with_file=True, template=c_db)
        ok('apply: under C the function has the same md5 and the post-check the same rows',
           md5(c, FN) == md5(d, FN) and c.file(POST) == 'ok' and c.rows == post, (md5(c, FN), c.rows)); c.close()
    d.close()

def scen_undo():
    d = Copy('undo')
    cat0 = catalog(d.c); cols0 = table_columns(d.c); before = md5(d, FN)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    save(d, IE); kept = row_checksums(d.c, cols0)
    r = d.file(UNDO); said = d.rows
    ok('undo: with an IE with no date saved it runs', r == 'ok', r)
    ok("undo: the function is back at 2026121601's md5, run by a teacher and the service role", md5(d, FN) == before and grants(d, FN) == MAY, md5(d, FN))
    ok('undo: the looser check stays, and its last line says so with the count', check_name(d) == NEW_CHECK and said and 'looser check stays: 1 rows' in said[0][0], said)
    ok('undo: every row is kept, the IE with no date too', row_checksums(d.c, cols0) == kept and row(d) == ('ie', None, False, None))
    e = refused(lambda: save(d, IE, term=3))
    ok('undo: a new IE with no date is refused again (22023)', e is not None and e[0] == '22023', e)
    save(d, {'reporting_basis': 'ie', 'ie_deadline': '2027-01-20'})
    r = d.file(UNDO); said = d.rows
    ok('undo: run again once the row has its date, the old check is back and the catalog is as before the file',
       r == 'ok' and check_name(d) == OLD_CHECK and 'removal is complete' in said[0][0] and quiet(differences(cat0, catalog(d.c))) == ([], []),
       (r, said, quiet(differences(cat0, catalog(d.c)))))
    c2 = catalog(d.c)
    r = d.file(UNDO); ok('undo: a further run changes nothing', r == 'ok' and catalog(d.c) == c2, r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    r = d.file(POST); ok('undo: and its post-check is ok', r == 'ok' and all(x[1] == 'ok' for x in d.rows), d.rows)
    d.close()

SCENARIOS = {'rule': scen_rule, 'apply': scen_apply, 'undo': scen_undo}
if __name__ == '__main__':
    args = sys.argv[1:]
    try:
        if args == ['fingerprints']:
            scen_fingerprints(); sys.exit(0)
        for name in (args or SCENARIOS):
            SCENARIOS[name]()
    finally:
        for name in SEEDED.values():
            admin('drop database if exists "%s" with (force)' % name)
    finish()
