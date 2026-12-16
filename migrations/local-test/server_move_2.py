"""Step 2 of the server move: the three new tables, each proved on a database rebuilt from the repo
(scripts/db-rebuild.mjs --check) that holds 2026121601 (M9) and not the file under test.

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 server_move_2.py <file> fingerprints   write the md5 lists
    PGPORT=<port> PGDATABASE=<db> python3 server_move_2.py <file>                                  every scenario
    PGPORT=<port> PGDATABASE=<db> python3 server_move_2.py <file> rule race                        or some
    <file>               no_school_day (2026121602, M12), quiz_written_mark (2026121603, M13) or
                         bank_offer_and_review (2026121604, M14)
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_C_DB              a second template, made in C, for scenario collations (PGDATABASE is ICU en-US, as live)
    FV_RACE_RUNS=<n>     how many times each pair of scenario race runs (default 40)

PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here, with teachers A and B
seeded by tests/db/seed.sql through the app's own functions. A template that already holds the file under test is
taken back with the file's undo first. Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  rule        The file's own rules, below at each rule_*: the owner can, another teacher cannot, a visitor cannot run
              it; the same key twice writes once; an older change is dropped and a newer applies; an emptied row
              stays emptied against an older change; deleting the class (the student, the quiz) removes the rows.
  race        docs/migrations.md item 8: two writers meet, FV_RACE_RUNS times each. Below at each race_*.
  apply       The pre-check returns no rows; a guard stops with the catalog unchanged; only what the file names is
              made; grants (a teacher and the service role run the functions; a visitor and the student page's logins
              hold nothing); no existing row changes; a second run changes nothing; the post-check says ok on every
              row; plain ASCII, no backslash; small enough to send.
  undo        The undo leaves the catalog as before the file; again, and on a database without the file, it changes
              nothing; the file applies again after it.
  collations  On ICU en-US and on C: the same md5s and post-check rows.
"""
import json, os, re, sys, threading, time, uuid
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of, admin
from catalog import catalog, differences, row_checksums
import quizzes_student as qs

A = '00000000-0000-4000-8000-00000000000a'; B = '00000000-0000-4000-8000-00000000000b'
SEED = os.path.join(HERE, '..', '..', 'tests', 'db')
HOUR = 3600 * 1000
CAP = 180 * 24 * HOUR  # the oldest age the clock counts: what a device's first send goes with
MAY = 'authenticated, service_role'
COMMON = ['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'fv_private.change_time(bigint)']
FILES = {
    'no_school_day': dict(
        file='../2026121602_no_school_day.sql', stem='no-school-day', tables=['no_school_day'],
        fns=['public.set_no_school_day(uuid,date,boolean,uuid[],jsonb,uuid,bigint)', 'public.list_no_school_days(uuid)'],
        relies=COMMON[:2] + ['public.fv_owns_course(uuid)', 'public._touch_course_sync_cursor_from_trigger()'] + COMMON[2:]),
    'quiz_written_mark': dict(
        file='../2026121603_quiz_written_mark.sql', stem='quiz-written-mark', tables=['quiz_written_mark'],
        fns=['public.note_quiz_written(uuid,jsonb,uuid,bigint)', 'public.list_quiz_written(uuid)'],
        relies=COMMON[:2] + ['public.fv_owns_assessment(uuid)'] + COMMON[2:]),
    'bank_offer_and_review': dict(
        file='../2026121604_bank_offer_and_review.sql', stem='bank-offer-and-review', tables=['bank_offer', 'bank_review'],
        fns=['public.set_bank_offer(uuid,text,text,jsonb,uuid,bigint)', 'public.set_bank_answer(uuid,text,integer,text,uuid,bigint)',
             'public.set_bank_review_status(uuid,text,text,uuid,bigint)', 'public.list_bank_review(uuid,text)'],
        relies=COMMON[:2] + ['public.fv_owns_course(uuid)', 'public.fv_owns_enrollment(uuid)'] + COMMON[2:]),
}
# A line of tests/db/seed.sql that calls one of these files' functions carries the file's name in a comment.
SEED_WORD = {k: 'server-move-2:' + k for k in FILES}

def md5(d, sig): return d.one("select coalesce(md5(pg_get_functiondef(to_regprocedure(:s))), 'absent')", s=sig)
def has(d, m): return md5(d, m['fns'][0]) != 'absent'
def u4(): return str(uuid.uuid4())
def q(s): return "'" + s.replace("'", "''") + "'"
def J(v): return json.dumps(v)
def put_list(text, name, rows):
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
        return sqlstate(e)
def quiet(diff):
    gone, came = ([l for l in side if not l.startswith(('depends', 'dropped columns', 'internal triggers'))] for side in diff)
    return [l for l in gone if l not in came], [l for l in came if l not in gone]
def together(*fns):
    """Runs each in its own thread, started together; the errors, as text."""
    errs = []; go = threading.Barrier(len(fns))
    def one(fn):
        try:
            go.wait(5); fn()
        except Exception as e: errs.append(message(e))
    ts = [threading.Thread(target=one, args=(fn,)) for fn in fns]
    for t in ts: t.start()
    for t in ts: t.join(30)
    return errs

SEEDED = {}
def seeded(m, template=None):
    """Once per template: a copy without the file under test, with teachers A and B seeded."""
    if template in SEEDED: return SEEDED[template]
    d = Db('s2seed' + ('_c' if template else ''), template); d.run('set search_path = public')
    if has(d, m):
        r = d.statements(split(text_of(m['stem'] + '-undo.sql')))
        if r != 'ok' or has(d, m): sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    absent = [SEED_WORD[k] for k, f in FILES.items() if not has(d, f)]
    for f in ('helpers.sql', 'seed.sql'):
        text = open(os.path.join(SEED, f)).read()
        text = '\n'.join(l for l in text.splitlines() if not any(w in l for w in absent)) + '\n'
        for st in split(text): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.s2_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a, "
          f"rls_test.seed('{B}', 'bravo@example.test', 'Bravo') b")
    d.c.close()
    SEEDED[template] = d.name
    return d.name

class Copy(Db):
    """A copy of the seeded database; self.a and self.b are the ids rls_test.seed answered for A and B."""
    def __init__(self, m, tag, with_file=True, template=None, bare=False):
        Db.__init__(self, 's2_' + tag, template if bare else seeded(m, template))
        self.m = m; self.run('set search_path = public')
        if bare: return
        self.a, self.b = (json.loads(v) if isinstance(v, str) else v for v in self.all('select a::text, b::text from rls_test.s2_ids')[0])
        if qs.NONSUPER:
            flags = qs.as_live_postgres(self)
            ok("(setup %s) every later statement is a role that is not a superuser, as live's postgres" % tag, flags == 'falsetruetrue', flags)
        if with_file:
            r = self.file(m['file']); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    def file(self, rel):
        r = self.statements(split(text_of(rel))); self.run('set search_path = public'); return r
    def T(self, sql, uid=A, **kw): return self.teacher(sql, uid, **kw)
    def idem(self, uid=A): return self.one('select count(*) from fv_idempotency where teacher_id = :u', u=uid)
    def version(self): return self.one('select version from course_sync_cursor where course_id = :c', c=self.a['course'])
    def session(self):
        s = Copy.__new__(Copy); s.c = self.other(); s.in_tx = False; s.rows = []; s.a, s.b = self.a, self.b
        s.c.run('set search_path = public'); return s
def keyed(key, ago): return ((', p_idempotency_key => cast(%s as uuid)' % q(key)) if key else '') + ('' if ago is None else ', p_made_ms_ago => %d' % ago)
def common_rules(d, name, good, bad_owner):
    """What every write function here shares. `good(uid, key, ago)` is a call that writes for A's own ids as `uid`."""
    r = refused(lambda: bad_owner())
    ok('rule: %s refuses another teacher (42501)' % name, r == '42501', r)
    r = refused(lambda: d.role('anon', 'select ' + good(None, None)))
    ok('rule: a visitor may not run %s (42501)' % name, r == '42501', r)
    r = refused(lambda: d.T(good(None, None), uid=None))
    ok('rule: %s with no one signed in is refused (PT401)' % name, r == 'PT401', r)
    k = u4(); n = d.idem(); d.T(good(k, 0)); d.T(good(k, 0))
    ok('rule: %s with the same key twice is stored once' % name, d.idem() == n + 1, (n, d.idem()))
    for login in ('fv_student_submit', 'fv_teacher_cards'):
        if d.one('select exists (select 1 from pg_roles where rolname = :r)', r=login):
            got = [f for f in d.m['fns'] if d.one('select has_function_privilege(:r, :f, :p)', r=login, f=f, p='execute')]
            ok('rule: %s may run none of the file\'s functions' % login, got == [], got)

# == M12: No School days ==
def nsd(d, day, off, ids, key=None, ago=None, uid=A, course=None, moves=None):
    moves = moves if moves is not None else [{'aid': 'local', 'from': {'d': 1}, 'to': {'d': 2}, 'n': i} for i, _ in enumerate(ids)]
    return d.T("set_no_school_day(p_course_id => cast(:c as uuid), p_day => cast(:d as date), p_is_off => cast(:o as boolean), "
               "p_assessment_ids => cast(:i as uuid[]), p_moves => cast(:m as jsonb)%s)" % keyed(key, ago),
               uid, c=course or d.a['course'], d=day, o=off, i='{' + ','.join(ids) + '}', m=J(moves))
def nsd_list(d, uid=A, course=None): return d.T('list_no_school_days(cast(:c as uuid))', uid, c=course or d.a['course'])
def nsd_row(d, day):
    r = d.all("select is_off, moves, changed_at from no_school_day where course_id = :c and day = cast(:d as date)", c=d.a['course'], d=day)
    return r[0] if r else None
def rule_no_school_day(d):
    a1, a2, theirs, gone = d.a['assessment'], d.a['assessment_prof'], d.b['assessment'], u4()
    v = d.version(); nsd(d, '2026-12-18', True, [a1, theirs, a2, gone], ago=0)
    got = nsd_list(d)
    ok('rule: the owner marks a day; a piece of another class and one that does not exist are left out, the rest saved in order, each with its id',
       list(got) == ['2026-12-18'] and [(x['aid'], x['n']) for x in got['2026-12-18']] == [(a1, 0), (a2, 2)], got)
    ok('rule: the class\'s version moved', d.version() > v, (v, d.version()))
    r = refused(lambda: nsd(d, '2026-12-21', True, [a1], moves=[]))
    ok('rule: lists of different lengths are refused (22023) and write nothing', r == '22023' and nsd_row(d, '2026-12-21') is None, r)
    r = refused(lambda: nsd(d, '2026-12-21', True, [a1], moves=['x']))
    ok('rule: a move that is not an object is refused (22023)', r == '22023', r)
    common_rules(d, 'set_no_school_day',
                 lambda key, ago: "set_no_school_day(cast('%s' as uuid), date '2026-12-22', true, '{}', '[]'%s)" % (d.a['course'], keyed(key, ago)),
                 lambda: nsd(d, '2026-12-18', False, [], uid=B))
    ok('rule: another teacher lists nothing of this class, and reads no row', nsd_list(d, B) == {} and
       d.role('authenticated', 'select count(*) from no_school_day', B)[0][0] == 0 and
       d.role('authenticated', 'select count(*) from no_school_day', A)[0][0] == 2)
    r = refused(lambda: d.role('anon', 'select count(*) from no_school_day'))
    ok('rule: a visitor reads nothing from the table (42501)', r == '42501', r)
    v = d.version(); nsd(d, '2026-12-18', False, [], ago=HOUR)
    ok('rule: School Is On, made an hour before the mark the row holds, changes nothing and moves no version',
       nsd_row(d, '2026-12-18')[0] is True and d.version() == v, nsd_row(d, '2026-12-18'))
    nsd(d, '2026-12-18', False, [], ago=0); row = nsd_row(d, '2026-12-18')
    ok('rule: a newer School Is On applies: the row is kept, emptied, and the list leaves it out',
       row[0] is False and row[1] == [] and '2026-12-18' not in nsd_list(d), row)
    nsd(d, '2026-12-18', True, [a1], ago=HOUR)
    ok('rule: an older mark arriving late does not bring the day back', nsd_row(d, '2026-12-18')[0] is False)
    k = u4(); nsd(d, '2026-12-23', True, [a1], key=k, ago=0); nsd(d, '2026-12-23', False, [], key=k, ago=0)
    ok('rule: the same key with other words writes nothing more', nsd_row(d, '2026-12-23')[0] is True)
    d.run("update no_school_day set changed_at = now() - interval '200 days' where day = date '2026-12-23'")
    nsd(d, '2026-12-23', False, [], ago=CAP); nsd(d, '2026-12-26', True, [a1], ago=CAP)
    ok('rule: a first send (the oldest age) changes no row, even one older than 180 days, and makes a day the server lacks',
       nsd_row(d, '2026-12-23')[0] is True and nsd_row(d, '2026-12-26')[0] is True)
    d.run('delete from assessment where id = :a', a=a2); nsd(d, '2026-12-24', True, [a2, a1], ago=0)
    ok('rule: a piece deleted since is left out and the rest of the day is saved', [x['aid'] for x in nsd_list(d)['2026-12-24']] == [a1])
    r = refused(lambda: nsd(d, '2026-12-25', True, [a1] * 501))
    ok('rule: more than 500 moves are refused (22023)', r == '22023', r)
    d.run('delete from course where id = :c', c=d.a['course'])
    ok('rule: deleting the class removes its days', d.one('select count(*) from no_school_day') == 0)
def race_no_school_day(d, runs):
    a1 = d.a['assessment']; s1, s2, s3 = d.session(), d.session(), d.session()
    s1.c.run('begin'); nsd(s1, '2027-01-04', True, [a1], ago=HOUR); got = {}
    def second():
        try: nsd(s2, '2027-01-04', False, [], ago=0)
        except Exception as e: got['e'] = message(e)
    t = threading.Thread(target=second); t.start(); time.sleep(0.3); waited = t.is_alive(); s1.c.run('commit'); t.join(10)
    ok('race: two changes to one new day, the first holding its transaction: the second waits, and the newer stands',
       waited and got == {} and nsd_row(d, '2027-01-04')[0] is False, (waited, got))
    errs = []; wrong = []
    for i in range(runs):
        day = '2027-02-%02d' % (1 + i % 28)
        if i >= 28: d.run("delete from no_school_day where day = cast(:d as date)", d=day)
        older_first = i % 2 == 0
        errs += together(lambda: nsd(s1, day, True, [a1], ago=HOUR if older_first else 0, key=u4()),
                         lambda: nsd(s2, day, False, [], ago=0 if older_first else HOUR, key=u4()),
                         lambda: s3.T("update_assessment(cast(:a as uuid), cast(:p as jsonb), null)", a=a1, p=J({'title': 'Run %d' % i})))
        if nsd_row(d, day)[0] is not (not older_first): wrong.append(i)
    ok('race: an older and a newer change to one day and a save of a piece of the class, at once, %d times: no error, the newer stands' % runs,
       errs == [] and wrong == [], (errs[:2], wrong[:5]))
    k = u4(); n = d.idem()
    errs = together(lambda: nsd(s1, '2027-03-01', True, [a1], key=k, ago=0), lambda: nsd(s2, '2027-03-01', True, [a1], key=k, ago=0))
    ok('race: the same key from two sessions at once: one write', errs == [] and d.idem() == n + 1, (errs, n, d.idem()))

# == M13: what Quiz Confirm wrote ==
def nqw(d, cells, key=None, ago=None, uid=A, aid=None):
    return d.T("note_quiz_written(p_assessment_id => cast(:a as uuid), p_cells => cast(:c as jsonb)%s)" % keyed(key, ago),
               uid, a=aid or d.a['assessment'], c=J(cells))
def cell(e, target, mark): return {'enrollment_id': e, 'target': target, 'mark': mark}
def qw_list(d, uid=A, aid=None): return d.T('list_quiz_written(cast(:a as uuid))', uid, a=aid or d.a['assessment'])
def rule_quiz_written_mark(d):
    e1, e2, theirs, tag = d.a['enrollment'], d.a['enrollment2'], d.b['enrollment'], d.a['tag']
    v = d.version()
    nqw(d, [cell(e1, 'points', {'score': 7, 'mod': 0}), cell(e2, tag, {'score': 3, 'mod': 1, 'sugg': 3}), cell(theirs, 'points', {'score': 9})], ago=0)
    got = qw_list(d)
    ok('rule: the owner notes cells; a student of another class is left out and the rest saved, keyed as the device keeps them',
       got == {e1 + '|points': {'score': 7, 'mod': 0}, e2 + '|' + tag: {'score': 3, 'mod': 1, 'sugg': 3}}, got)
    ok('rule: a note moves no class version', d.version() == v, (v, d.version()))
    for label, cells in (('not a list', {'a': 1}), ('a cell with no target', [{'enrollment_id': e1, 'mark': None}]),
                         ('a target of 65 characters', [cell(e1, 'x' * 65, None)]), ('a mark that is a number', [cell(e1, 'points', 4)]),
                         ('2001 cells', [cell(e1, 'points', None)] * 2001)):
        r = refused(lambda: nqw(d, cells)); ok('rule: %s is refused (22023)' % label, r == '22023', r)
    common_rules(d, 'note_quiz_written',
                 lambda key, ago: "note_quiz_written(cast('%s' as uuid), '[]'%s)" % (d.a['assessment'], keyed(key, ago)),
                 lambda: nqw(d, [cell(e1, 'points', {'score': 1})], uid=B))
    ok('rule: another teacher lists nothing of this quiz, and reads no row', qw_list(d, B) == {} and
       d.role('authenticated', 'select count(*) from quiz_written_mark', B)[0][0] == 0)
    r = refused(lambda: d.role('anon', 'select count(*) from quiz_written_mark'))
    ok('rule: a visitor reads nothing from the table (42501)', r == '42501', r)
    nqw(d, [cell(e1, 'points', {'score': 1})], ago=HOUR)
    ok('rule: a note made an hour before the one a cell holds changes nothing', qw_list(d)[e1 + '|points'] == {'score': 7, 'mod': 0})
    nqw(d, [cell(e1, 'points', {'score': 8, 'mod': 0}), cell(e1, 'points', {'score': 9, 'mod': 0})], ago=0)
    ok('rule: a newer note applies; a cell named twice in one note takes its last', qw_list(d)[e1 + '|points'] == {'score': 9, 'mod': 0})
    nqw(d, [cell(e1, 'points', None)], ago=0)
    kept = d.one("select count(*) from quiz_written_mark where enrollment_id = :e and target = 'points' and mark is null", e=e1)
    ok('rule: Undo empties the cell: the row is kept, and the list leaves it out', kept == 1 and e1 + '|points' not in qw_list(d))
    nqw(d, [cell(e1, 'points', {'score': 7})], ago=HOUR)
    ok('rule: an older note arriving late does not bring the cell back', e1 + '|points' not in qw_list(d))
    k = u4(); nqw(d, [cell(e2, 'points', {'score': 2})], key=k, ago=0); nqw(d, [cell(e2, 'points', {'score': 5})], key=k, ago=0)
    ok('rule: the same key with other words writes nothing more', qw_list(d)[e2 + '|points'] == {'score': 2})
    d.run("update quiz_written_mark set changed_at = now() - interval '200 days' where enrollment_id = :e", e=e2)
    nqw(d, [cell(e2, 'points', {'score': 6}), cell(e2, 'first', {'score': 4})], ago=CAP)
    ok('rule: a first send (the oldest age) changes no cell, even one older than 180 days, and makes a cell the server lacks',
       qw_list(d)[e2 + '|points'] == {'score': 2} and qw_list(d)[e2 + '|first'] == {'score': 4}, qw_list(d))
    d.run('delete from enrollment where id = :e', e=e2)
    ok('rule: removing the student removes their cells', d.one('select count(*) from quiz_written_mark where enrollment_id = :e', e=e2) == 0)
    d.run('delete from assessment where id = :a', a=d.a['assessment'])
    ok('rule: deleting the quiz removes its cells', d.one('select count(*) from quiz_written_mark') == 0)
def race_quiz_written_mark(d, runs):
    e1, e2 = d.a['enrollment'], d.a['enrollment2']; s1, s2 = d.session(), d.session()
    targets = ['t%02d' % i for i in range(20)]
    errs = []; wrong = []
    for i in range(runs):
        up = [cell(e, t, {'score': 1, 'run': i}) for e in (e1, e2) for t in targets]
        down = [cell(e, t, {'score': 2, 'run': i}) for e in (e2, e1) for t in reversed(targets)]
        older_first = i % 2 == 0
        errs += together(lambda: nqw(s1, up, key=u4(), ago=(runs - i) * HOUR + (HOUR if older_first else 0)),
                         lambda: nqw(s2, down, key=u4(), ago=(runs - i) * HOUR + (0 if older_first else HOUR)))
        got = qw_list(d); want = 2 if older_first else 1
        if len(got) != 40 or any(v != {'score': want, 'run': i} for v in got.values()): wrong.append(i)
    ok('race: two notes of the same 40 cells in opposite orders, at once, %d times: no deadlock, every cell holds the newer' % runs,
       errs == [] and wrong == [], (errs[:2], wrong[:5]))
    k = u4(); n = d.idem()
    errs = together(lambda: nqw(s1, [cell(e1, 'points', {'score': 1})], key=k, ago=0), lambda: nqw(s2, [cell(e1, 'points', {'score': 1})], key=k, ago=0))
    ok('race: the same key from two sessions at once: one write', errs == [] and d.idem() == n + 1, (errs, n, d.idem()))
    errs = together(lambda: nqw(s1, [cell(e2, t, {'score': 3}) for t in targets], ago=0), lambda: d.run('delete from enrollment where id = :e', e=e2))
    left = d.one('select count(*) from quiz_written_mark where enrollment_id = :e', e=e2)
    ok('race: a note against the removal of its student: no deadlock, and no cell is left without a student', left == 0 and not any('deadlock' in e for e in errs), (left, errs))

# == M14: Suggested for Your Bank ==
TERM = 'term-1'
def offer(d, items, name='Gabriel Wong', key=None, ago=None, uid=A, e=None, term=TERM):
    return d.T("set_bank_offer(p_enrollment_id => cast(:e as uuid), p_term_key => :t, p_student_name => :n, p_items => cast(:i as jsonb)%s)" % keyed(key, ago),
               uid, e=e or d.a['enrollment'], t=term, n=name, i=J(items))
def answer(d, item, what, key=None, ago=None, uid=A, e=None, term=TERM):
    return d.T("set_bank_answer(p_enrollment_id => cast(:e as uuid), p_term_key => :t, p_item => cast(:i as integer), p_answer => :a%s)" % keyed(key, ago),
               uid, e=e or d.a['enrollment'], t=term, i=item, a=what)
def status(d, what, key=None, ago=None, uid=A, term=TERM):
    return d.T("set_bank_review_status(p_course_id => cast(:c as uuid), p_term_key => :t, p_status => :s%s)" % keyed(key, ago), uid, c=d.a['course'], t=term, s=what)
def review(d, uid=A, term=TERM): return d.T('list_bank_review(cast(:c as uuid), :t)', uid, c=d.a['course'], t=term)
def rule_bank_offer_and_review(d):
    e1, e2 = d.a['enrollment'], d.a['enrollment2']
    ok('rule: a class with nothing noted lists the empty shape', review(d) == {'by': {}, 'decided': {}, 'status': None, 'done': False}, review(d))
    answer(d, 1, 'kept', ago=0); got = review(d)
    ok('rule: an answer before its offer makes the row; it is in "decided" and not in "by"', got['by'] == {} and got['decided'] == {e1 + ':1': 'kept'}, got)
    offer(d, [{'text': 'One.'}, {'text': 'Two.'}], ago=HOUR); got = review(d)
    ok('rule: the offer, made before the answer and arriving after, still lands, and the answer stays',
       got['by'] == {e1: {'name': 'Gabriel Wong', 'items': [{'text': 'One.'}, {'text': 'Two.'}]}} and got['decided'] == {e1 + ':1': 'kept'}, got)
    offer(d, [{'text': 'Older.'}], ago=2 * HOUR)
    ok('rule: an older approval\'s sentences change nothing', review(d)['by'][e1]['items'][0] == {'text': 'One.'})
    offer(d, [{'text': 'Newer.'}], name='Gabe Wong', ago=0)
    ok('rule: a newer approval\'s sentences and name apply', review(d)['by'][e1] == {'name': 'Gabe Wong', 'items': [{'text': 'Newer.'}]})
    answer(d, 0, 'skipped', ago=0); answer(d, 1, 'skipped', ago=HOUR); got = review(d)['decided']
    ok('rule: answers to two sentences both stand, and an older answer to one already answered changes nothing',
       got == {e1 + ':0': 'skipped', e1 + ':1': 'kept'}, got)
    answer(d, 1, 'skipped', ago=0)
    ok('rule: a newer answer to the same sentence wins', review(d)['decided'][e1 + ':1'] == 'skipped')
    offer(d, [], e=e2, name='Two', ago=0)
    ok('rule: a comment with no sentence to suggest is still noted', review(d)['by'][e2] == {'name': 'Two', 'items': []})
    ok('rule: another report of the class holds none of it', review(d, term='term-2') == {'by': {}, 'decided': {}, 'status': None, 'done': False})
    for label, fn in (('61 sentences', lambda: offer(d, [{}] * 61)), ('sentences that are not a list', lambda: offer(d, {'a': 1})),
                      ('a report id of 65 characters', lambda: offer(d, [], term='x' * 65)), ('no report id', lambda: answer(d, 0, 'kept', term='')),
                      ('item 60', lambda: answer(d, 60, 'kept')), ('an answer of maybe', lambda: answer(d, 0, 'maybe')),
                      ('a status of sometime', lambda: status(d, 'sometime'))):
        r = refused(fn); ok('rule: %s is refused (22023)' % label, r == '22023', r)
    c, e = d.a['course'], e1
    common_rules(d, 'set_bank_offer', lambda key, ago: "set_bank_offer(cast('%s' as uuid), 'term-9', 'x', '[]'%s)" % (e, keyed(key, ago)), lambda: offer(d, [], uid=B))
    common_rules(d, 'set_bank_answer', lambda key, ago: "set_bank_answer(cast('%s' as uuid), 'term-9', 0, 'kept'%s)" % (e, keyed(key, ago)), lambda: answer(d, 0, 'kept', uid=B))
    common_rules(d, 'set_bank_review_status', lambda key, ago: "set_bank_review_status(cast('%s' as uuid), 'term-9', 'later'%s)" % (c, keyed(key, ago)), lambda: status(d, 'done', uid=B))
    ok('rule: another teacher lists nothing of this class, and reads no row', review(d, B) == {'by': {}, 'decided': {}, 'status': None, 'done': False} and
       d.role('authenticated', 'select (select count(*) from bank_offer) + (select count(*) from bank_review)', B)[0][0] == 0)
    for t in ('bank_offer', 'bank_review'):
        r = refused(lambda: d.role('anon', 'select count(*) from ' + t)); ok('rule: a visitor reads nothing from %s (42501)' % t, r == '42501', r)
    status(d, 'later', ago=0); got = review(d)
    ok('rule: Later is kept', got['status'] == 'later' and got['done'] is False, got)
    status(d, 'done', ago=0); status(d, 'later', ago=HOUR); got = review(d)
    ok('rule: Done, then an older Later arriving late: Done stands', got['status'] == 'done' and got['done'] is True, got)
    status(d, 'later', ago=0); got = review(d)
    ok('rule: a newer Later after Done: the status is Later and Done stays done', got['status'] == 'later' and got['done'] is True, got)
    status(d, 'later', term='term-3', ago=0); status(d, 'done', term='term-3', ago=HOUR); got = review(d, term='term-3')
    ok('rule: an older Done arriving after a newer Later still sets done, and the status stays Later', got['status'] == 'later' and got['done'] is True, got)
    k = u4(); answer(d, 5, 'kept', key=k, ago=0); answer(d, 5, 'skipped', key=k, ago=0)
    ok('rule: the same key with other words writes nothing more', review(d)['decided'][e1 + ':5'] == 'kept')
    d.run("update bank_offer set items_changed_at = now() - interval '200 days' where enrollment_id = :e", e=e2)
    offer(d, [{'text': 'First send.'}], e=e2, name='Old', ago=CAP); answer(d, 2, 'kept', term='term-4', ago=0)
    offer(d, [{'text': 'First send.'}], term='term-4', ago=CAP); got = review(d, term='term-4')
    ok('rule: a first send (the oldest age) changes no sentences, even ones older than 180 days, and fills a row an answer made',
       review(d)['by'][e2] == {'name': 'Two', 'items': []} and got['by'][e1]['items'] == [{'text': 'First send.'}] and got['decided'] == {e1 + ':2': 'kept'}, got)
    d.run('delete from enrollment where id = :e', e=e2)
    ok('rule: removing the student removes their offer', d.one('select count(*) from bank_offer where enrollment_id = :e', e=e2) == 0)
    d.run('delete from course where id = :c', c=d.a['course'])
    ok('rule: deleting the class removes its offers and its sheet\'s status', d.one('select (select count(*) from bank_offer) + (select count(*) from bank_review)') == 0)
def race_bank_offer_and_review(d, runs):
    e1 = d.a['enrollment']; s1, s2, s3 = d.session(), d.session(), d.session()
    errs = []; wrong = []
    for i in range(runs):
        term = 'race-%d' % i
        errs += together(lambda: answer(s1, 0, 'kept', key=u4(), ago=0, term=term), lambda: answer(s2, 1, 'skipped', key=u4(), ago=0, term=term),
                         lambda: offer(s3, [{'text': 'Run %d' % i}, {}], key=u4(), ago=HOUR, term=term))
        got = review(d, term=term)
        if got['decided'] != {e1 + ':0': 'kept', e1 + ':1': 'skipped'} or got['by'].get(e1, {}).get('items', [None])[0] != {'text': 'Run %d' % i}: wrong.append((i, got))
    ok('race: two answers and their offer on no row yet, at once, %d times: no error, both answers and the offer stand' % runs,
       errs == [] and wrong == [], (errs[:2], wrong[:2]))
    errs = []; wrong = []
    for i in range(runs):
        term = 'status-%d' % i
        errs += together(lambda: status(s1, 'done', key=u4(), ago=HOUR if i % 2 else 0, term=term), lambda: status(s2, 'later', key=u4(), ago=0 if i % 2 else HOUR, term=term))
        got = review(d, term=term)
        if got['done'] is not True or got['status'] != ('later' if i % 2 else 'done'): wrong.append((i, got))
    ok('race: Done and Later at once, %d times: Done is always done, and the newer status stands' % runs, errs == [] and wrong == [], (errs[:2], wrong[:2]))
    k = u4(); n = d.idem()
    errs = together(lambda: answer(s1, 7, 'kept', key=k, ago=0), lambda: answer(s2, 7, 'kept', key=k, ago=0))
    ok('race: the same key from two sessions at once: one write', errs == [] and d.idem() == n + 1, (errs, n, d.idem()))

# == The scenarios every file shares ==
def scen_fingerprints(m):
    d = Copy(m, 'fp', bare=True)
    try:
        if has(d, m):
            r = d.file(m['stem'] + '-undo.sql')
            if r != 'ok': sys.exit('could not take the template back: ' + r)
        relies = [(s, md5(d, s)) for s in m['relies']]
        if any(v == 'absent' for _, v in relies): sys.exit('the template lacks a function the file relies on (is 2026121601 in it?)')
        path = os.path.join(HERE, m['file']); text = put_list(open(path).read(), 'relies', ['(%s, %s)' % (q(s), q(v)) for s, v in relies])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = ['(%s, %s)' % (q(s), q(md5(d, s))) for s in m['fns']]
        open(path, 'w').write(put_list(text, 'after', after))
        for suffix, name, rows in (('-live-precheck.sql', 'relies', ['(%s, %s)' % (q(s), q(v)) for s, v in relies]), ('-live-postcheck.sql', 'after', after)):
            p = os.path.join(HERE, m['stem'] + suffix); t = put_list(open(p).read(), name, rows); open(p, 'w').write(t)
        print('written:\n' + '\n'.join(after))
    finally:
        d.close()

def scen_rule(m, name): d = Copy(m, 'rule'); RULES[name](d); d.close()
def scen_race(m, name): d = Copy(m, 'race'); RACES[name](d, int(os.environ.get('FV_RACE_RUNS', '40'))); d.close()

def scen_apply(m, name):
    d = Copy(m, 'apply', with_file=False)
    pre, post = m['stem'] + '-live-precheck.sql', m['stem'] + '-live-postcheck.sql'
    text = text_of(m['file'])
    ok('apply: the file is plain ASCII with no backslash, and small enough to send whole',
       all(ord(ch) < 128 for ch in text) and '\\' not in text and len(text) < 60000, len(text))
    r = d.file(pre); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    def new_rows(): return {k: v for k, v in row_checksums(d.c).items() if k in ['public.' + t for t in m['tables']]}
    # A guard: a function relied on that is not the one tested stops the file with nothing changed.
    d.run("create or replace function fv_private.change_time(p_made_ms_ago bigint) returns timestamptz language sql as 'select now()'")
    changed = catalog(d.c); r = d.file(m['file'])
    ok('apply: with the clock not the one tested, the file stops and the catalog is unchanged', r.startswith('STOPPED') and 'change_time' in r and quiet(differences(changed, catalog(d.c))) == ([], []), r[:200])
    d.close(); d = Copy(m, 'apply2', with_file=False); before = catalog(d.c); rows = row_checksums(d.c)
    r = d.file(m['file']); ok('apply: the file applies', r == 'ok', r)
    gone, came = quiet(differences(before, catalog(d.c)))
    names = [t for t in m['tables']] + [f.split('.')[1].split('(')[0] for f in m['fns']]
    stray = [l for l in came if not any(n in l for n in names) and not l.startswith(('comments', 'default privileges'))]
    ok('apply: nothing that was there is gone or changed, and everything new carries one of the file\'s names', gone == [] and stray == [], (gone[:3], stray[:3]))
    ok('apply: no existing row changed', {k: v for k, v in row_checksums(d.c).items() if k in rows} == rows)
    for f in m['fns']:
        got = ', '.join(x[0] for x in d.all("select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end from pg_proc p, "
                                             "aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = to_regprocedure(:s) and a.grantee <> p.proowner order by 1", s=f))
        ok('apply: %s may be run by a teacher and the service role, and no one else' % f.split('(')[0], got == MAY, got)
    r = d.file(pre); ok('apply: after the apply the pre-check names what is there', r == 'ok' and len(d.rows) == len(m['tables']) + len(m['fns']), d.rows)
    r = d.file(post); ok('apply: the post-check says ok on every row', r == 'ok' and d.rows and all(str(x[1]).startswith('ok') for x in d.rows), d.rows)
    RULES_LIGHT[name](d); once = catalog(d.c); mine = new_rows()
    r = d.file(m['file'])
    ok('apply: a second run changes nothing, in the catalog or in the rows saved since', r == 'ok' and quiet(differences(once, catalog(d.c))) == ([], [])
       and new_rows() == mine and len(mine) == len(m['tables']), r)
    d.close()

def scen_undo(m, name):
    d = Copy(m, 'undo', with_file=False); undo = m['stem'] + '-undo.sql'
    before = catalog(d.c)
    r = d.file(undo); ok('undo: on a database without the file it changes nothing', r == 'ok' and quiet(differences(before, catalog(d.c))) == ([], []), r)
    r = d.file(m['file']); RULES_LIGHT[name](d)
    r2 = d.file(undo); diff = quiet(differences(before, catalog(d.c)))
    ok('undo: after the file and some saves, the undo leaves the catalog as before the file', r == 'ok' and r2 == 'ok' and diff == ([], []), (r, r2, diff[0][:3], diff[1][:3]))
    r = d.file(undo); ok('undo: a second run changes nothing', r == 'ok' and quiet(differences(before, catalog(d.c))) == ([], []), r)
    r = d.file(m['file']); ok('undo: the file applies again after it', r == 'ok' and has(d, m), r)
    d.close()

def scen_collations(m, name):
    seen = {}
    for tag, db in (('icu', None), ('c', os.environ.get('FV_C_DB'))):
        if tag == 'c' and not db:
            ok('collations: FV_C_DB names the template made in C', False); return
        d = Copy(m, 'col_' + tag, with_file=False, template=db)
        loc = d.all('select datlocprovider::text, datcollate from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is collated as named' % tag, loc == (['i', 'en_US.UTF-8'] if tag == 'icu' else ['c', 'C']), loc)
        r = d.file(m['file']); ok('collations %s: the file applies' % tag, r == 'ok', r)
        r = d.file(m['stem'] + '-live-postcheck.sql'); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(str(x[1]).startswith('ok') for x in post), post)
        RULES_LIGHT[name](d)
        seen[tag] = ({s: md5(d, s) for s in m['fns']}, post)
        d.close()
    ok('collations: the fingerprints and the post-check rows are the same under ICU en-US and under C', seen['icu'] == seen['c'])

def light_nsd(d):
    nsd(d, '2026-12-18', True, [d.a['assessment']], ago=0); nsd(d, '2026-12-18', False, [], ago=HOUR)
    ok('(%s) the newer change wins' % d.name[-9:], nsd_row(d, '2026-12-18')[0] is True)
def light_qw(d):
    nqw(d, [cell(d.a['enrollment'], 'points', {'score': 7})], ago=0); nqw(d, [cell(d.a['enrollment'], 'points', None)], ago=HOUR)
    ok('(%s) the newer change wins' % d.name[-9:], qw_list(d) == {d.a['enrollment'] + '|points': {'score': 7}})
def light_bank(d):
    offer(d, [{'text': 'Newer.'}], ago=0); offer(d, [{'text': 'Older.'}], ago=HOUR); answer(d, 0, 'kept', ago=0); status(d, 'done', ago=0)
    got = review(d)
    ok('(%s) the newer change wins' % d.name[-9:], got['by'][d.a['enrollment']]['items'] == [{'text': 'Newer.'}] and got['decided'] and got['done'] is True, got)
RULES = {'no_school_day': rule_no_school_day, 'quiz_written_mark': rule_quiz_written_mark, 'bank_offer_and_review': rule_bank_offer_and_review}
RACES = {'no_school_day': race_no_school_day, 'quiz_written_mark': race_quiz_written_mark, 'bank_offer_and_review': race_bank_offer_and_review}
RULES_LIGHT = {'no_school_day': light_nsd, 'quiz_written_mark': light_qw, 'bank_offer_and_review': light_bank}
SCENARIOS = {'rule': scen_rule, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}

if __name__ == '__main__':
    name = sys.argv[1] if len(sys.argv) > 1 else ''
    if name not in FILES: sys.exit('name the file: ' + ', '.join(FILES))
    m = FILES[name]
    if sys.argv[2:] == ['fingerprints']: scen_fingerprints(m); sys.exit(0)
    try:
        for s in sys.argv[2:] or list(SCENARIOS): SCENARIOS[s](m, name)
    finally:
        for db in SEEDED.values(): admin('drop database if exists "%s" with (force)' % db)
    finish()
