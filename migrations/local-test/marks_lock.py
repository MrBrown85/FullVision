"""Every writer of marks takes the class lock before its first row: migrations/2026121101_marks_lock_class_first.sql on a
database rebuilt from the repo (scripts/db-rebuild.mjs --check; sections/2026-12-11-marks-lock-class-first.md).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 marks_lock.py               every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 marks_lock.py locks                             or some
    PGPORT=<port> PGDATABASE=<db> python3 marks_lock.py fingerprints                      write the md5 lists the files carry

PGDATABASE is only a template (live's structure): every scenario runs on its own copy, made and dropped here, seeded
as grade_audit.py seeds it (teachers A and B through the app's own functions), with 2026121004 and 2026121005 applied,
as live is. Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  locks     docs/migrations.md item 8, grade_audit.py's mark_locks matrix (the 19 real functions that write the mark
            tables, score and term_rating or lock their parents, each against each in both orders, the first paused
            before each of six shared resources) as live is and with the file. The file adds no deadlock, and none is
            left between any two of them.
  same      Every call the app makes on marks and scores (grade_audit.py's mark_steps), a status, a score, a rubric
            move, a restore, a competency, a withdrawn student and a piece deleted, called the same way before and
            after the file, gives the same answer and leaves the same rows and the same history (mark_audit); a
            refusal is the same refusal (a visitor; teacher B on A's student, piece, competency or class; a check from
            another rubric; a student and a piece from two classes).
  reach     The three new functions: teacher B and a visitor get nothing locked (a third session holding A's row or
            class does not hold them up) while A waits for it; anon and service_role may not run them; no role but the
            owner and authenticated may (from the ACLs).
  apply     The pre-check; each guard stops with the catalog unchanged; only the thirteen functions and the three new
            ones change; no row changes; a second run changes nothing; the post-check every row ok, and NOT OK for a
            stray grant, which a run of the file revokes; plain ASCII, no backslash-u.
  undo      Before the file it changes nothing; after it, it puts the thirteen back byte for byte and drops the three,
            every row kept; a second run changes nothing; the file applies again, as the first time.
  wait      With a save open on a mark and its class, the file applies at once; after it, a tick waits for the class
            before it writes its row.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of, connect, admin
from catalog import catalog, differences, row_checksums
import grade_audit as ga

FILE = '../2026121101_marks_lock_class_first.sql'
UNDO = 'marks-lock-undo.sql'
PRE = 'marks-lock-live-precheck.sql'
POST = 'marks-lock-live-postcheck.sql'
A, B = ga.A, ga.B
CHANGED = ['public.upsert_rubric_score(uuid,uuid,uuid,integer,smallint,text,text,text)',
           'public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)',
           'public.set_rubric_check(uuid,uuid,uuid,boolean)',
           'public.upsert_score(uuid,uuid,numeric,smallint,numeric)',
           'public.set_score_status(uuid,uuid,text)',
           'public.clear_score(uuid,uuid)', 'public.clear_row_scores(uuid,uuid)', 'public.clear_column_scores(uuid)',
           'public.move_rubric_scores(uuid,uuid,jsonb,jsonb,uuid)', 'public.import_json_restore(jsonb,uuid)',
           'public.delete_assessment(uuid)', 'public.delete_tag(uuid)', 'public.delete_withdrawn_student(uuid,uuid)']
NEW = ['fv_private.mark_lock_first(uuid,uuid,uuid)', 'fv_private.class_lock_first(uuid[])', 'fv_private.delete_lock_first(text,uuid)']

class Live(ga.MCopy):
    """A copy with 2026121004 and 2026121005 applied (live as it is), and with this file too when applied=True."""
    def __init__(self, tag, applied=False):
        super().__init__(tag, applied=True)
        if applied: assert self.file(FILE) == 'ok', 'the file did not apply: ' + str(self.file(FILE))

def only(ops):
    """MARKS_LOCK_OPS=name,name narrows the matrix while working (the PR's run is the whole matrix)."""
    want = [w.strip() for w in os.environ.get('MARKS_LOCK_OPS', '').split(',') if w.strip()]
    return [o for o in ops if not want or o[0] in want]

def matrix(d):
    ops, bars = only(ga.lock_ops(d)), ga.lock_barriers(d)
    found = []
    for xn, x in ops:
        for yn, y in ops:
            for bn, b in bars:
                r = ga.run_pair(d, x, y, b)
                if '40P01' in r: found.append((xn, yn, bn))
    return found, len(ops) * len(ops) * len(bars)

SINGLE = ('a level, existing', 'a level, new', 'a competency level', 'a tick', 'an untick')

def scenario_locks():
    states = os.environ.get('MARKS_LOCK_STATES', 'live,file').split(',')
    res = {}
    for when in states:
        d = Live('ml_locks_' + when, applied=(when == 'file'))
        ga.lock_setup(d)
        before = row_checksums(d.c)
        t = time.perf_counter()
        res[when], n = matrix(d)
        ok(f'locks: {when}, every run rolled back, rows unchanged', row_checksums(d.c) == before)
        print(f'LOCKS {when}: {n} runs, {len(res[when])} deadlocks, {time.perf_counter() - t:.0f} s')
        for f in res[when]: print(f'LOCKS {when}:', ' / '.join(f))
        d.close()
    if 'live' in res and 'file' in res:
        live, after = res['live'], res['file']
        added = [f for f in after if f not in live]
        gone = [f for f in live if f not in after]
        for f in added: print('LOCKS added by the file:', ' / '.join(f))
        for f in gone: print('LOCKS gone with the file:', ' / '.join(f))
        single = [f for f in after if f[0] in SINGLE or f[1] in SINGLE]
        ok('locks: the file adds no deadlock (every pair, both orders, paused before each shared resource)', not added, added)
        ok('locks: no deadlock left with a single save in it', not single, single)

# Ids made inside a copy (a rubric copy's criteria and checkboxes) differ between copies: those read by name.
MARK_ROWS = """select 'rubric', r.enrollment_id::text, r.assessment_id::text, coalesce(c.name, r.criterion_id::text), r.value, r.modifier, r.comment, r.beyond, r.own_comment
                 from rubric_score r left join criterion c on c.id = r.criterion_id
               union all select 'tag', enrollment_id::text, assessment_id::text, tag_id::text, value, modifier, comment, null, null from tag_score
               union all select 'check', r.enrollment_id::text, r.assessment_id::text, coalesce(k.label, r.check_id::text), null, null, null, null, null
                 from rubric_check_score r left join criterion_check k on k.id = r.check_id
               union all select 'score', enrollment_id::text, assessment_id::text, status, value, modifier, null, null, null from score
               order by 1, 2, 3, 4"""
HISTORY = """select x.kind, x.enrollment_id::text, x.assessment_id::text, coalesce(c.name, k.label, x.target_id::text), x.old_value, x.new_value,
                    x.old_modifier, x.new_modifier, x.changed_by::text
               from mark_audit x left join criterion c on c.id = x.target_id left join criterion_check k on k.id = x.target_id
              order by 1, 2, 3, 4, 5 nulls first, 6 nulls first"""

def more_steps(d):
    """(label, teacher, call): the other writers, as teacher A, after mark_steps and the refusals."""
    i = d.a; c, e1, e2 = i['course'], i['enrollment'], i['enrollment2']
    rub, crit, chk, prof, pts, tg = i['assessment_rubric'], i['criterion'], i['criterion_check'], i['assessment_prof'], i['assessment'], i['tag']
    restore = {'rubric_scores': [{'enrollment_id': e1, 'assessment_id': rub, 'criterion_id': crit, 'value': 2}],
               'tag_scores': [{'enrollment_id': e2, 'assessment_id': prof, 'tag_id': tg, 'value': 4}],
               'rubric_check_scores': [{'enrollment_id': e2, 'assessment_id': rub, 'check_id': chk}],
               'scores': [{'enrollment_id': e2, 'assessment_id': pts, 'value': 7}]}
    copy = (f"""public.upsert_rubric(null, '{c}', 'Alpha Rubric 2', '[{{"name": "Alpha C2", "checks": [{{"level": 3, "label": "Alpha K2"}}]}}]'::jsonb,"""
            " null, gen_random_uuid(), 'advanced')")
    move = (f"""public.move_rubric_scores('{rub}', (select id from rubric where name = 'Alpha Rubric 2'),
                  jsonb_build_object('{crit}', (select c.id from criterion c join rubric r on r.id = c.rubric_id where r.name = 'Alpha Rubric 2')),
                  jsonb_build_object('{chk}', (select k.id from criterion_check k join criterion c on c.id = k.criterion_id
                                                 join rubric r on r.id = c.rubric_id where r.name = 'Alpha Rubric 2')))""")
    return [
        ('a status', A, f"public.set_score_status('{e1}', '{pts}', 'LATE')"),
        ('a score', A, f"public.upsert_score('{e1}', '{pts}', 4)"),
        ('a score cleared', A, f"public.upsert_score('{e1}', '{pts}', null)"),
        ('a restore', A, f"public.import_json_restore({ga.q(json.dumps(restore))}::jsonb, gen_random_uuid())"),
        ('the same restore again', A, f"public.import_json_restore({ga.q(json.dumps(restore))}::jsonb, gen_random_uuid())"),
        ('levels and a tick before the move', A, f"public.upsert_rubric_score('{e2}', '{rub}', '{crit}', 3)"),
        ('a rubric copy', A, copy),
        ('a rubric move', A, move),
        ('B deletes A\'s piece', B, f"public.delete_assessment('{rub}')"),
        ('B deletes A\'s competency', B, f"public.delete_tag('{tg}')"),
        ('B clears A\'s column', B, f"public.clear_column_scores('{rub}')"),
        ('B clears A\'s row', B, f"public.clear_row_scores('{e1}', '{c}')"),
        ('B moves A\'s rubric', B, f"""public.move_rubric_scores('{rub}', '{i['rubric']}', '{{}}'::jsonb)"""),
        ('B deletes A\'s student', B, f"public.delete_withdrawn_student('{e2}')"),
        ('A deletes a student not withdrawn', A, f"public.delete_withdrawn_student('{e2}')"),
        ('A withdraws the student', A, f"public.withdraw_student('{e2}')"),
        ('A deletes the withdrawn student', A, f"public.delete_withdrawn_student('{e2}')"),
        ('A deletes the competency', A, f"public.delete_tag('{tg}')"),
        ('A deletes the piece', A, f"public.delete_assessment('{rub}')"),
        ('A deletes it again', A, f"public.delete_assessment('{rub}')"),
    ]

def refusals(d):
    """(label, teacher, call): calls each save refuses today, as A, B or no one."""
    i, b = d.a, d.b
    e1, rub, crit, chk, prof, tg = i['enrollment'], i['assessment_rubric'], i['criterion'], i['criterion_check'], i['assessment_prof'], i['tag']
    other_chk = d.one(f"select k.id::text from criterion_check k join criterion c on c.id = k.criterion_id where c.rubric_id <> (select rubric_id from assessment where id = '{rub}') limit 1")
    return [
        ('a visitor saves a level', '', f"public.upsert_rubric_score('{e1}', '{rub}', '{crit}', 2)"),
        ('a visitor saves a competency level', '', f"public.upsert_tag_score('{e1}', '{prof}', '{tg}', 2)"),
        ('a visitor ticks', '', f"public.set_rubric_check('{e1}', '{rub}', '{chk}', true)"),
        ('B saves a level on A\'s student', B, f"public.upsert_rubric_score('{e1}', '{rub}', '{crit}', 2)"),
        ('B saves a competency level on A\'s student', B, f"public.upsert_tag_score('{e1}', '{prof}', '{tg}', 2)"),
        ('B ticks on A\'s student', B, f"public.set_rubric_check('{e1}', '{rub}', '{chk}', true)"),
        ('A ticks a check from another rubric', A, f"public.set_rubric_check('{e1}', '{rub}', '{other_chk}', true)"),
        ('A saves a level for B\'s student on A\'s piece', A, f"public.upsert_rubric_score('{b['enrollment']}', '{rub}', '{crit}', 2)"),
        ('A saves a competency level on a rubric piece', A, f"public.upsert_tag_score('{e1}', '{rub}', '{tg}', 2)"),
    ]

def outcome(d, uid, call):
    """'ok' (the answer's kind, not its value: ids differ) or the refusal's SQLSTATE and message."""
    d.begin()
    try:
        v = d.teacher(call, uid)
        d.c.run('commit'); d.in_tx = False
        return 'ok ' + ('null' if v is None else type(v).__name__)
    except Exception as e:
        d.rollback()
        return f'{sqlstate(e)} {message(e)}'

def scenario_same():
    before, after = Live('ml_same0'), Live('ml_same1', applied=True)
    steps = [(l, A, c) for l, c, *_ in ga.mark_steps(before)] + refusals(before) + more_steps(before)
    for label, uid, call in steps:
        x, y = outcome(before, uid, call), outcome(after, uid, call)
        ok(f'same: {label}: {x}', x == y, (x, y))
    ok('same: every mark and score row the same after all of it', before.all(MARK_ROWS) == after.all(MARK_ROWS))
    hb, ha = before.all(HISTORY), after.all(HISTORY)
    ok(f'same: the same history ({len(hb)} rows)', hb == ha and len(hb) > 5, (len(hb), len(ha)))
    before.close(); after.close()

def scenario_reach():
    d = Live('ml_reach', applied=True)
    i = d.a; e1, rub, tg, c = i['enrollment'], i['assessment_rubric'], i['tag'], i['course']
    held = {'the class': f"select 1 from course_sync_cursor where course_id = '{c}' for update",
            'the piece': f"select 1 from assessment where id = '{rub}' for update",
            'the student': f"select 1 from enrollment where id = '{e1}' for update",
            'the competency': f"select 1 from tag where id = '{tg}' for update"}
    # Each function, and the rows of A's it locks (anything held there makes A wait).
    calls = [(f"mark_lock_first", f"select fv_private.mark_lock_first('{e1}', '{rub}', '{tg}')", list(held)),
             (f"class_lock_first", f"select fv_private.class_lock_first(array['{c}'::uuid, null, '{c}'::uuid])", ['the class']),
             (f"delete_lock_first, a piece", f"select fv_private.delete_lock_first('assessment', '{rub}')", ['the class', 'the piece']),
             (f"delete_lock_first, a competency", f"select fv_private.delete_lock_first('tag', '{tg}')", ['the class', 'the competency'])]
    def as_(uid, role='authenticated'):
        s = connect(d.name)
        if uid is not None: s.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid)
        s.run('set role ' + role); s.run("set lock_timeout = '1s'"); s.run('begin')
        return s
    def try_(s, sql):
        try: s.run(sql); return 'ok'
        except Exception as e: return sqlstate(e)
    for name, call, locks in calls:
        for what in locks:
            h = connect(d.name); h.run('begin'); h.run(held[what])
            for who, uid in (('B', B), ('a visitor', '')):
                s = as_(uid); t = time.perf_counter(); r = try_(s, call)
                ok(f'reach: {name}: {who}, with A\'s {what[4:]} held elsewhere, locks nothing and answers at once',
                   r == 'ok' and time.perf_counter() - t < 0.5, r)
                s.run('rollback'); s.close()
            s = as_(A); r = try_(s, call)
            ok(f'reach: {name}: A waits for {what} (lock timeout)', r == '55P03', r)
            s.run('rollback'); s.close()
            h.run('rollback'); h.close()
        for role in ('anon', 'service_role'):
            s = as_(None, role); r = try_(s, call)
            ok(f'reach: {name}: {role} may not run it', r == '42501', r)
            s.run('rollback'); s.close()
    s = as_(A); r = try_(s, "select fv_private.delete_lock_first('student', gen_random_uuid())")
    ok('reach: delete_lock_first refuses a kind it does not know', r == '22023', r); s.run('rollback'); s.close()
    others = d.all("""select p.oid::regprocedure::text, a.grantee::regrole::text from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                       where p.oid in ('fv_private.mark_lock_first(uuid,uuid,uuid)'::regprocedure, 'fv_private.class_lock_first(uuid[])'::regprocedure,
                                       'fv_private.delete_lock_first(text,uuid)'::regprocedure) and a.grantee <> p.proowner order by 1""")
    ok('reach: no role but the owner and authenticated may run them (from the ACLs)',
       [r[1] for r in others] == ['authenticated'] * 3, others)
    d.close()

def scenario_apply():
    src = text_of(FILE)
    ok('apply: plain ASCII, no backslash-u', all(ord(ch) < 128 for ch in src) and '\\u' not in src.lower())
    d = Live('ml_apply')
    cat0, rows0 = catalog(d.c), row_checksums(d.c)
    ok('apply: the pre-check, no row NOT OK', d.file(PRE) == 'ok' and len(d.rows) == 21 and not [r for r in d.rows if 'NOT OK' in str(r)], d.rows)
    breaks = [('a save changed', "create or replace function public.set_rubric_check(p_enrollment_id uuid, p_assessment_id uuid, p_check_id uuid, p_on boolean) returns boolean language sql as 'select true'"),
              ('a relied-on function changed', "create or replace function public.fv_owns_course(cid uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as 'select true'"),
              ('the lock helper changed', "create or replace function public._grade_return_lock_first(p_course_id uuid) returns void language sql security definer set search_path = public, pg_temp as 'select null'"),
              ('mark_lock_first already there, different', "create function fv_private.mark_lock_first(uuid, uuid, uuid) returns void language sql as 'select null'")]
    for label, sql in breaks:
        d.run('begin'); d.run(sql)
        r = d.statements(split(src))
        if r == 'ok': d.run('rollback')
        ok(f'apply: stops on {label}, nothing changed', r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == cat0, r)
    ok('apply: the file runs', d.file(FILE) == 'ok')
    cat1 = catalog(d.c)
    gone, new = differences(cat0, cat1)
    names = [s.split('.')[1].split('(')[0] for s in CHANGED + NEW]
    other = [l for l in gone + new if not any(n in l for n in names) and not l.startswith('depends ')]
    ok('apply: only the thirteen functions and the three new ones change', not other, other)
    ok('apply: no row changes', row_checksums(d.c) == rows0)
    ok('apply: a second run changes nothing', d.file(FILE) == 'ok' and catalog(d.c) == cat1)
    ok('apply: the post-check, every row ok', d.file(POST) == 'ok' and len(d.rows) == 22 and all(r[-1] == 'ok' for r in d.rows), d.rows)
    d.run('create role fv_ml_login nologin')
    for grant, what in (('grant execute on function fv_private.mark_lock_first(uuid,uuid,uuid) to fv_ml_login', 'another role'),
                        ('grant execute on function fv_private.mark_lock_first(uuid,uuid,uuid) to public', 'PUBLIC')):
        d.run(grant)
        d.file(POST); post = [r for r in d.rows if r[-1] != 'ok']
        ok(f'apply: {what} given mark_lock_first: the post-check says NOT OK', len(post) == 1, d.rows)
        ok(f'apply: and a run of the file revokes it', d.file(FILE) == 'ok' and d.file(POST) == 'ok' and all(r[-1] == 'ok' for r in d.rows), d.rows)
    d.run('drop owned by fv_ml_login'); d.run('drop role fv_ml_login')
    d.close()

def scenario_undo():
    d = Live('ml_undo')
    cat0 = catalog(d.c)
    ok('undo: before the file it changes nothing (as a second run)', d.file(UNDO) == 'ok' and catalog(d.c) == cat0)
    ok('undo: the file runs', d.file(FILE) == 'ok')
    cat1 = catalog(d.c)
    for label, call, *_ in ga.mark_steps(d): d.T(call)
    rows = row_checksums(d.c)
    ok('undo: runs', d.file(UNDO) == 'ok')
    gone, new = differences(cat0, catalog(d.c))
    ok('undo: the catalog is as before the file', not gone and not new, (gone[:5], new[:5]))
    ok('undo: every row kept', row_checksums(d.c) == rows)
    ok('undo: the three saves are live\'s, byte for byte', d.file(PRE) == 'ok' and not [r for r in d.rows if 'NOT OK' in str(r)], d.rows)
    ok('undo: a second run changes nothing', d.file(UNDO) == 'ok' and catalog(d.c) == cat0)
    ok('undo: the file applies again, as the first time', d.file(FILE) == 'ok' and catalog(d.c) == cat1)
    d.close()

def scenario_wait():
    """Applying waits for no save, and a save started after the commit takes the new order."""
    d = Live('ml_wait')
    i = d.a
    h = connect(d.name); h.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); h.run('set role authenticated')
    h.run('begin'); h.run(f"select public.upsert_rubric_score('{i['enrollment2']}', '{i['assessment_rubric']}', '{i['criterion']}', 2)")
    t = time.perf_counter(); r = d.file(FILE); took = time.perf_counter() - t
    ok('wait: with a save open on rubric_score and the class, the file applies at once', r == 'ok' and took < 2, (r, took))
    h.run('commit'); h.close()
    c = connect(d.name); c.run('begin'); c.run(f"select 1 from course_sync_cursor where course_id = '{i['course']}' for update")
    s = connect(d.name); s.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); s.run('set role authenticated')
    s.run("set lock_timeout = '1s'"); s.run('begin')
    try:
        s.run(f"select public.set_rubric_check('{i['enrollment2']}', '{i['assessment_rubric']}', '{i['criterion_check']}', true)"); r = 'ok'
    except Exception as e: r = sqlstate(e)
    ok('wait: after it, a tick waits for the class before it writes its row', r == '55P03', r)
    s.run('rollback'); s.close(); c.run('rollback'); c.close()
    d.close()

RELIES = ['public._grade_return_lock_first(uuid)','public._grade_return_lock(uuid)', 'public.fv_owns_course(uuid)']

def fingerprints():
    """Every md5 the file, the undo and the two read-only checks carry, from a copy as live is: the file's sections 1
    and 2 (no guard) run, and each function read before and after."""
    d = Live('ml_fp')
    md5 = lambda s: ga.md5(d, s)
    relies = {s: md5(s) for s in RELIES}
    before = {s: md5(s) for s in CHANGED + NEW}
    src = text_of(FILE)
    body = 'begin;\n' + src[src.index('-- == 1.'):src.index('-- == 3. Everything came out as written ==')] + 'commit;'
    r = d.statements(split(body)); assert r == 'ok', r
    d.run('set search_path = public')
    after = {s: md5(s) for s in CHANGED + NEW}
    d.close()
    ga.fill(FILE, 'relies', [f"('{s}', '{relies[s]}')" for s in RELIES])
    ga.fill(FILE, 'replaces', [f"('{s}', '{before[s]}', '{after[s]}')" for s in CHANGED + NEW])
    ga.fill(FILE, 'check', [f"('{s}', '{after[s]}')" for s in CHANGED + NEW])
    ga.fill(UNDO, 'undo', [f"('{s}', '{after[s]}', '{before[s]}')" for s in CHANGED + NEW])
    ga.fill(UNDO, 'undone', [f"('{s}', '{before[s]}')" for s in CHANGED + NEW])
    ga.fill(PRE, 'pre', [f"('{s}', '{relies[s]}')" for s in RELIES] + [f"('{s}', '{before[s]}')" for s in CHANGED + NEW])
    ga.fill(POST, 'post', [f"('{s}', '{after[s]}')" for s in CHANGED + NEW])
    print('\n'.join(f'{s} {before[s]} -> {after[s]}' for s in CHANGED + NEW))

SCENARIOS = {'same': scenario_same, 'reach': scenario_reach, 'apply': scenario_apply, 'undo': scenario_undo,
             'wait': scenario_wait, 'locks': scenario_locks}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        fingerprints()
        for name in ga.SEEDED.values(): admin('drop database if exists "%s" with (force)' % name)
        sys.exit(0)
    for name in args or SCENARIOS:
        try: SCENARIOS[name]()
        except Exception as e: ok(f'{name}: ran to the end', False, repr(e))
    for name in ga.SEEDED.values(): admin('drop database if exists "%s" with (force)' % name)
    finish()
