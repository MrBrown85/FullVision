"""A student's own total on a points score: migrations/2026120502_score_out_of.sql (G2 of the Quiz Answers Board
build) on a database rebuilt from the repo with 2026120501 in it, and proved equal to the baseline
(scripts/db-rebuild.mjs --check; sections/2026-12-05-score-out-of.md).

    PGPORT=<port> PGDATABASE=<db> python3 score_out_of.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 score_out_of.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 score_out_of.py write read     or some
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  write     upsert_score with p_out_of: stored with a score; null keeps the row's total (a new row has none); 0
            clears it; a cleared score (null value) has none; a change of the total alone saved (updated_at moves),
            the same call twice writes nothing; refused (bad_out_of): below 0, over 100000; another teacher's student refused; no sign-in refused; a visitor may not run it.
  released  What the app in teachers' browsers sends: upsert_score with three named arguments and with four (the
            + or -), upsert_tag_score on a points piece (which calls upsert_score with three): each answers and
            writes as before the file, and keeps a score's own total as it is.
  read      get_class_bundle's score_rows carry out_of as an eighth element (null when none); get_gradebook's score
            object carries out_of; get_assessment_detail's score row carries it (to_jsonb, unchanged).
  restore   import_json_restore brings a score's out_of back; a total of 0, below 0, over 100000, a string or none
            restores as null; the rest of the score as before.
  apply     each guard stops with the catalog unchanged; only what the header names changes; no row changes; the
            header's md5s; a second run changes nothing; the fingerprints, pre-check and post-check files; plain
            ASCII, no backslash, size.
  undo      PART 0 puts the three readers and live's four-argument upsert_score back at live's md5s and grants,
            keeping every row; PART 1 alone stops until PART 0 has run; the full removal refuses while a score has its
            own total, then leaves the catalog and every row as before; a second run; the file applied again after it.
  collations On ICU en-US and on C: pre-check, apply, second run, post-check, a write, undo, apply again; the same
            md5s and post-check rows under both.
"""
import json, os, re, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of, message, sqlstate
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs
from quizzes_student import T, A, B

FILE = '../2026120502_score_out_of.sql'
UNDO = 'score-out-of-undo.sql'
PRE = 'score-out-of-live-precheck.sql'
POST = 'score-out-of-live-postcheck.sql'
FPS = 'score-out-of-live-fingerprints.sql'

RELIED = ['public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)', 'public._score_audit_diff(uuid,numeric,numeric,text,text)',
          'public.get_assessment_detail(uuid)']
PATCHED = ['public.get_class_bundle(uuid,bigint)', 'public.get_gradebook(uuid)', 'public.import_json_restore(jsonb,uuid)']
OLD = 'public.upsert_score(uuid,uuid,numeric,smallint)'
NEW = 'public.upsert_score(uuid,uuid,numeric,smallint,numeric)'

SCORE_COLS = ['id', 'enrollment_id', 'assessment_id', 'value', 'status', 'comment', 'modifier', 'report_note', 'course_id']

def md5(d, sig): return d.one('select md5(pg_get_functiondef(to_regprocedure(:s)))', s=sig)
def applied(d): return d.one("select to_regprocedure('public.upsert_score(uuid,uuid,numeric,smallint,numeric)') is not null")
def q(s): return "'" + s.replace("'", "''") + "'"
def tup(*v): return '(' + ', '.join(q(x) for x in v) + ')'
def without_final(text):
    a = text.index('do $final$'); b = text.index('$final$;', a + 12) + len('$final$;')
    return text[:a] + text[b:]
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def put_list(text, name, rows):
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN %s[^\n]*\n)(.*?)([ \t]*-- FINGERPRINTS-END)' % re.escape(name), re.S)
    m = pat.search(text)
    if not m: sys.exit('no list %s' % name)
    indent = re.match(r'[ \t]*', m.group(3)).group(0)
    return text[:m.start(2)] + ',\n'.join(indent + r for r in rows) + '\n' + text[m.start(3):]
def part(text, n):
    a = text.index('-- PART %d begins' % n); b = text.index('-- PART %d ends' % n)
    return text[a:b]
def refused(fn):
    """(sqlstate, message, detail) of a call that must fail, or None if it did not."""
    try:
        fn(); return None
    except Exception as e:
        a = e.args[0] if e.args and isinstance(e.args[0], dict) else {}
        return (a.get('C'), a.get('M'), a.get('D'))
def _acl_sorted(l):
    """A catalog line with each {acl} list in a fixed order: recreating a function (the undo's upsert_score) may list
    the same grants in another order, which grants nothing different."""
    return re.sub(r'\{([^{}]*)\}', lambda m: '{' + ','.join(sorted(m.group(1).split(','))) + '}', l)
def quiet(diff):
    gone, came = ([_acl_sorted(l) for l in side if not l.startswith(('depends', 'dropped columns'))] for side in diff)
    return [l for l in gone if l not in came], [l for l in came if l not in gone]
def num_eq(x, y):
    if x is None or y is None: return x is None and y is None
    try: return float(x) == float(y)
    except Exception: return False

# == The md5 lists the files carry ==
def scen_fingerprints():
    d = Db('so_fp')
    try:
        if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
        relied = {s: md5(d, s) for s in RELIED}
        before = {s: md5(d, s) for s in PATCHED}
        old = md5(d, OLD)
        missing = [s for s, v in list(relied.items()) + list(before.items()) + [(OLD, old)] if v is None]
        if missing: sys.exit('not on the template: %s' % missing)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s, relied[s]) for s in RELIED])
        text = put_list(text, 'replaces', [tup(s, before[s], before[s]) for s in PATCHED])
        text = put_list(text, 'upsert', [tup(OLD, old), tup(NEW, '-')])
        text = put_list(text, 'after', [tup(s, '-') for s in PATCHED + [NEW]])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in PATCHED + [NEW]}
        text = put_list(text, 'replaces', [tup(s, before[s], after[s]) for s in PATCHED])
        text = put_list(text, 'upsert', [tup(OLD, old), tup(NEW, after[NEW])])
        text = put_list(text, 'after', [tup(s, after[s]) for s in PATCHED + [NEW]])
        open(path, 'w').write(text)
        live = list(relied.items()) + list(before.items()) + [(OLD, old)]
        for fn, name, rows in ((FPS, 'live', live), (PRE, 'precheck', live),
                               (POST, 'postcheck', list(relied.items()) + [(s, after[s]) for s in PATCHED + [NEW]])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo-upsert', [tup(OLD, old), tup(NEW, after[NEW])])
        t = put_list(t, 'undo-replaced', [tup(s, before[s], after[s]) for s in PATCHED])
        t = put_list(t, 'undo-after', [tup(s, before[s]) for s in PATCHED] + [tup(OLD, old)])
        open(p, 'w').write(t)
        print('written: relied %d, patched %d, upsert_score %s -> %s' % (len(relied), len(before), old, after[NEW]))
    finally:
        d.close()

# == The world ==
class W: pass
def world(tag, with_file=True, template=None):
    """Teacher A: Science 8 with Cece and Dev, a points piece of 10 (pts), a proficiency piece (prof) with one
    competency; Teacher B: Bravo 10 with Bea and a points piece (ptsb)."""
    d = Db('so_' + tag, template)
    w = W(); w.d = d
    if applied(d):
        r = d.file(UNDO)
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: %s' % r)
    # The stand-in cron.job lacks columns live's has; catalog() reads them.
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def enrol(c, first, uid=A):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                     uid, c=c, f=first)['enrollment_id'])
    def piece(c, title, uid=A, mode='points', tags_=()):
        return str(T(d, "create_assessment(:c, :t, p_score_mode => :m, p_max_points => case when :m = 'points' then 10 end, "
                        "p_tag_ids => cast(:g as uuid[]))", uid, c=c, t=title, m=mode, g=list(tags_)))
    w.c = course('Science 8'); w.cb = course('Bravo 10', B)
    w.cece, w.dev = enrol(w.c, 'Cece'), enrol(w.c, 'Dev'); w.bea = enrol(w.cb, 'Bea', B)
    subj = str(d.one('select id from subject where course_id = :c', c=w.c))
    sec = str(T(d, "upsert_section(null, :s, 'Questioning', p_idempotency_key => gen_random_uuid())", A, s=subj))
    w.tag = str(T(d, "upsert_tag(null, :s, 'Tag 0', p_idempotency_key => gen_random_uuid())", A, s=sec))
    w.pts = piece(w.c, 'Quiz', tags_=[w.tag]); w.prof = piece(w.c, 'Lab', mode='proficiency', tags_=[w.tag])
    w.ptsb = piece(w.cb, 'Bravo Quiz', B)
    if qs.NONSUPER:
        flags = qs.as_live_postgres(d)
        ok('(setup %s) every later statement is a role that is not a superuser, as live\'s postgres' % tag, flags == 'falsetruetrue', flags)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def US(w, e, a, value, out_of=None, mod=None, uid=A, named=True):
    """upsert_score as the app calls it: named arguments, p_out_of only when given (as the new app sends it)."""
    args = 'p_enrollment_id => :e, p_assessment_id => :a, p_value => cast(:v as numeric)'
    if mod is not None: args += ', p_modifier => cast(:m as smallint)'
    if out_of is not None: args += ', p_out_of => cast(:o as numeric)'
    kw = dict(e=e, a=a, v=value)
    if mod is not None: kw['m'] = mod
    if out_of is not None: kw['o'] = out_of
    return T(w.d, 'upsert_score(%s)' % args, uid, **kw)
def score(w, e, a):
    r = w.d.all('select value, out_of, modifier, updated_at from score where enrollment_id = :e and assessment_id = :a', e=e, a=a)
    return tuple(r[0]) if r else None
def score_rows(w):
    """Every score by student's first name and piece's title (the two copies' ids differ)."""
    return w.d.all("select st.first_name || '/' || a.title as k, s.value::text, s.status, s.comment, s.modifier, s.report_note "
                   "from score s join enrollment e on e.id = s.enrollment_id join student st on st.id = e.student_id "
                   "join assessment a on a.id = s.assessment_id order by st.first_name || '/' || a.title collate \"C\"")

# == write ==
def scen_write():
    w = world('write'); d = w.d
    US(w, w.cece, w.pts, 8, 9)
    s = score(w, w.cece, w.pts)
    ok('write: a score and its own total are stored', num_eq(s[0], 8) and num_eq(s[1], 9), s)
    US(w, w.dev, w.pts, 7)
    ok('write: a new score without p_out_of has no total (the piece\'s)', score(w, w.dev, w.pts)[1] is None, score(w, w.dev, w.pts))
    t0 = score(w, w.cece, w.pts)[3]
    d.run('select pg_sleep(0.01)')
    US(w, w.cece, w.pts, 8, 9)
    ok('write: the same call again writes nothing', score(w, w.cece, w.pts)[3] == t0)
    US(w, w.cece, w.pts, 8, 8.5)
    s = score(w, w.cece, w.pts)
    ok('write: a change of the total alone is saved', num_eq(s[1], 8.5) and s[3] != t0, s)
    US(w, w.cece, w.pts, 7)
    s = score(w, w.cece, w.pts)
    ok('write: p_out_of null keeps the row\'s total (a new value, the same total)', num_eq(s[0], 7) and num_eq(s[1], 8.5), s)
    US(w, w.cece, w.pts, 6, 0)
    s = score(w, w.cece, w.pts)
    ok('write: p_out_of 0 clears the total, back to the piece\'s', num_eq(s[0], 6) and s[1] is None, s)
    US(w, w.cece, w.pts, 6, 9); t1 = score(w, w.cece, w.pts)[3]
    d.run('select pg_sleep(0.01)')
    US(w, w.cece, w.pts, 6)
    ok('write: the same score again with p_out_of null writes nothing', score(w, w.cece, w.pts)[3] == t1)
    US(w, w.cece, w.pts, None, 9)
    s = score(w, w.cece, w.pts)
    ok('write: a null value takes no total (a cleared score has none)', s[0] is None and s[1] is None, s)
    US(w, w.cece, w.pts, 5)
    ok('write: a score typed after a clear has the piece\'s total', score(w, w.cece, w.pts)[1] is None)
    US(w, w.cece, w.pts, 0, 0)
    ok('write: p_out_of 0 on a new row stores no total', score(w, w.cece, w.pts)[1] is None)
    for bad in (-1, 100001):
        e = refused(lambda: US(w, w.dev, w.pts, 5, bad))
        ok('write: a total of %s is refused (bad_out_of, 22023)' % bad, e and e[0] == '22023' and e[1] == 'bad_out_of', e)
    ok('write: a refused call left the score as it was', num_eq(score(w, w.dev, w.pts)[0], 7) and score(w, w.dev, w.pts)[1] is None)
    US(w, w.dev, w.pts, 5, 100000)
    ok('write: a total of 100000 is taken', num_eq(score(w, w.dev, w.pts)[1], 100000))
    e = refused(lambda: US(w, w.bea, w.ptsb, 5, 9, uid=A))
    ok("write: another teacher's student is refused", e is not None and score(w, w.bea, w.ptsb) is None, e)
    e = refused(lambda: d.role('authenticated', "select upsert_score(cast(:e as uuid), cast(:a as uuid), 5, null, 9)", None, e=w.dev, a=w.pts))
    ok('write: no sign-in is refused (not authenticated)', e and e[0] == 'PT401', e)
    ok('write: a visitor (anon) may not run it', not d.one("select has_function_privilege('anon', :f, 'execute')", f=NEW))
    ok('write: a teacher and the service role may', d.one("select has_function_privilege('authenticated', :f, 'execute') and has_function_privilege('service_role', :f, 'execute')", f=NEW))
    ok('write: one upsert_score', d.one("select count(*) from pg_proc where proname = 'upsert_score'") == 1)
    d.close()

# == released ==
def scen_released():
    """The same calls on a copy without the file and on one with it: the same answers' shape and the same rows."""
    seen = {}
    for tag, with_file in (('rel_before', False), ('rel_after', True)):
        w = world(tag, with_file=with_file); d = w.d
        r1 = US(w, w.cece, w.pts, 8)
        r2 = US(w, w.dev, w.prof, 3, mod=1)
        r3 = T(d, 'upsert_tag_score(:e, :a, :t, 6, cast(0 as smallint), null)', e=w.dev, a=w.pts, t=w.tag)
        r4 = T(d, 'upsert_score(:e, :a, 3)', e=w.cece, a=w.prof)
        seen[tag] = ([type(x).__name__ for x in (r1, r2, r3, r4)], score_rows(w))
        ok('released (%s): each call answers a score id' % tag, all(isinstance(x, str) and len(x) == 36 for x in (r1, r2, r3, r4)), (r1, r2, r3, r4))
        if with_file:
            US(w, w.cece, w.pts, 8, 9)
            US(w, w.cece, w.pts, 7)
            ok('released: three named arguments keep a score\'s own total (they cannot set or clear one)', num_eq(score(w, w.cece, w.pts)[1], 9) and num_eq(score(w, w.cece, w.pts)[0], 7), score(w, w.cece, w.pts))
            US(w, w.dev, w.pts, 6, 9)
            T(d, 'upsert_tag_score(:e, :a, :t, 5, cast(0 as smallint), null)', e=w.dev, a=w.pts, t=w.tag)
            ok('released: upsert_tag_score on a points piece keeps it too', num_eq(score(w, w.dev, w.pts)[1], 9) and num_eq(score(w, w.dev, w.pts)[0], 5), score(w, w.dev, w.pts))
            US(w, w.cece, w.prof, 3, mod=-1)
            ok('released: four named arguments (the + or -) work', score(w, w.cece, w.prof)[2] == -1)
        d.close()
    ok('released: the same rows with and without the file', seen['rel_before'][1] == seen['rel_after'][1], seen)

# == read ==
def scen_read():
    w = world('read'); d = w.d
    US(w, w.cece, w.pts, 8, 9); US(w, w.dev, w.pts, 7)
    b = T(d, 'get_class_bundle(:c, null)', c=w.c)
    gb = b.get('gradebook', b) if isinstance(b, dict) else b
    rows = gb['score_rows']
    studs = [s['enrollment_id'] for s in gb['students']]; asms = [a['id'] for a in gb['assessments']]
    by = {(studs[r[0]], asms[r[1]]): r for r in rows}
    rc, rd = by.get((w.cece, w.pts)), by.get((w.dev, w.pts))
    ok('read: get_class_bundle score_rows have eight elements', rc is not None and len(rc) == 8 and len(rd) == 8, rows)
    ok('read: the eighth is the total, or null', rc and num_eq(rc[7], 9) and rd[7] is None, (rc, rd))
    g = T(d, 'get_gradebook(:c)', c=w.c)
    sc = g['cells'][w.cece][w.pts]['score']; sd = g['cells'][w.dev][w.pts]['score']
    ok('read: get_gradebook\'s score carries out_of', num_eq(sc.get('out_of'), 9) and 'out_of' in sd and sd['out_of'] is None, (sc, sd))
    det = T(d, 'get_assessment_detail(:a)', a=w.pts)
    sc = [x for x in det['students'] if x.get('enrollment_id') == w.cece] if isinstance(det, dict) and 'students' in det else []
    txt = json.dumps(det)
    ok('read: get_assessment_detail\'s score row carries out_of (to_jsonb, unchanged)', '"out_of": 9' in txt, txt[:600])
    d.close()

# == restore ==
def scen_restore():
    w = world('restore'); d = w.d
    US(w, w.cece, w.pts, 8, 9); US(w, w.dev, w.pts, 7, 9)
    def payload(**extra):
        rows = []
        for e, o in ((w.cece, extra.get('cece', 9)), (w.dev, extra.get('dev', None))):
            r = {'enrollment_id': e, 'assessment_id': w.pts, 'value': 8, 'status': None, 'comment': 'Kept', 'modifier': 0}
            if o != 'none': r['out_of'] = o
            rows.append(r)
        return json.dumps({'scores': rows})
    d.run('delete from score where assessment_id = :a', a=w.pts)
    r = T(d, 'import_json_restore(cast(:p as jsonb), null)', p=payload())
    ok('restore: a backup with out_of restores', isinstance(r, dict), r)
    ok('restore: a score\'s own total comes back', num_eq(score(w, w.cece, w.pts)[1], 9), score(w, w.cece, w.pts))
    ok('restore: a null total stays null', score(w, w.dev, w.pts)[1] is None)
    ok('restore: the rest of the score as before', num_eq(score(w, w.cece, w.pts)[0], 8)
       and d.one('select comment from score where enrollment_id = :e and assessment_id = :a', e=w.cece, a=w.pts) == 'Kept')
    for bad, label in ((0, '0'), (-3, 'below 0'), (100001, 'over 100000'), ('9', 'a string'), ('none', 'none')):
        T(d, 'import_json_restore(cast(:p as jsonb), null)', p=payload(cece=bad))
        ok('restore: a total of %s restores as null' % label, score(w, w.cece, w.pts)[1] is None, score(w, w.cece, w.pts))
    T(d, 'import_json_restore(cast(:p as jsonb), null)', p=payload(cece=12.5))
    ok('restore: then a total of 12.5 comes back over it', num_eq(score(w, w.cece, w.pts)[1], 12.5))
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    US(w, w.cece, w.pts, 8); US(w, w.dev, w.prof, 3, mod=1)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only count rows', r == 'ok' and pre and all(x[0].startswith('count: ') for x in pre), pre)
    r = d.file(FPS)
    ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, setup, undo_sql):
        d.run(setup)
        c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(undo_sql)
    defn = d.one("select pg_get_functiondef(to_regprocedure('public.upsert_tag_score(uuid,uuid,uuid,integer,smallint,text)'))")
    stops('a relied-on function changed', defn.replace('return upsert_score(', 'return  upsert_score('), defn)
    defn = d.one("select pg_get_functiondef(to_regprocedure('public.get_gradebook(uuid)'))")
    stops('a patched function changed', defn.replace("'status', sc.status,", "'status',  sc.status,"), defn)
    defn = d.one("select pg_get_functiondef(to_regprocedure(:s))", s=OLD)
    stops('upsert_score changed', defn.replace('_m smallint := coalesce', '_m smallint :=  coalesce'), defn)
    stops('a second upsert_score', 'create function public.upsert_score(uuid) returns int language sql as $$ select 1 $$',
          'drop function public.upsert_score(uuid)')
    stops('a column added to score', 'alter table public.score add column extra int', 'alter table public.score drop column extra')
    stops('an out_of of another type', 'alter table public.score add column out_of int', 'alter table public.score drop column out_of')
    ok('apply: after the stops the catalog is as it was (but for dropped-column slots)', quiet(differences(cat0, catalog(d.c))) == ([], []),
       quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    cat1 = catalog(d.c)
    gone, came = quiet(differences(cat0, cat1))
    names = ('out_of', 'upsert_score', 'get_class_bundle', 'get_gradebook', 'import_json_restore', 'comments on')
    ok('apply: only what the header names changes', all(any(n in l for n in names) for l in gone + came), [l for l in gone + came if not any(n in l for n in names)])
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes (every table, its old columns)', all(rows1[k] == rows0[k] for k in rows0),
       [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok('apply: every score has out_of null', d.one('select count(*) from score where out_of is not null') == 0)
    hdr = {n: m for n, m in listed(text_of(FILE), 'after')}
    ok("apply: every function is the header's md5", all(md5(d, s) == hdr[s] for s in PATCHED + [NEW]), {s: md5(d, s) for s in PATCHED + [NEW]})
    ok('apply: the four-argument upsert_score is gone', md5(d, OLD) is None)
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
    raw = text_of(FILE)
    ok('apply: plain ASCII, no backslash', all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    ok('apply: small enough to send whole (under 64 KB)', len(raw.encode()) < 64000, len(raw.encode()))
    for f in (UNDO, PRE, POST, FPS):
        t_ = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in t_) and '\\' not in t_)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    US(w, w.cece, w.pts, 8); US(w, w.dev, w.prof, 3, mod=1)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c); score0 = row_checksums(d.c, {'public.score': SCORE_COLS})
    grants0 = d.all("select a.grantee::regrole::text, a.privilege_type from pg_proc p, aclexplode(p.proacl) a where p.oid = to_regprocedure(:f) order by 1, 2", f=OLD)
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: PART 1 on a database without the file changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(UNDO)
    ok('undo: the whole file on a database without the file changes nothing', r == 'ok' and quiet(differences(cat0, catalog(d.c))) == ([], []), r)
    before = {s: md5(d, s) for s in PATCHED + [OLD]}
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    US(w, w.cece, w.pts, 8, 9)
    kept = row_checksums(d.c, {'public.score': ['id', 'value', 'out_of', 'modifier', 'comment', 'status']})
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: PART 1 alone stops until PART 0 has run', r.startswith('STOPPED') and 'PART 0' in r, r)
    r = d.statements(split(part(text_of(UNDO), 0)))
    ok('undo: PART 0 runs', r == 'ok', r)
    ok("undo: PART 0 puts the three readers and upsert_score back at live's md5s", all(md5(d, s) == before[s] for s in PATCHED + [OLD]),
       {s: md5(d, s) for s in PATCHED + [OLD]})
    ok('undo: PART 0 drops the five-argument upsert_score', md5(d, NEW) is None)
    grants1 = d.all("select a.grantee::regrole::text, a.privilege_type from pg_proc p, aclexplode(p.proacl) a where p.oid = to_regprocedure(:f) order by 1, 2", f=OLD)
    ok("undo: upsert_score's grants are live's", grants1 == grants0, (grants0, grants1))
    ok('undo: PART 0 keeps every row (and each total)', row_checksums(d.c, {'public.score': ['id', 'value', 'out_of', 'modifier', 'comment', 'status']}) == kept)
    US(w, w.dev, w.pts, 4)
    ok('undo: after PART 0 the released call works', num_eq(score(w, w.dev, w.pts)[0], 4))
    d.run('delete from score where enrollment_id = :e and assessment_id = :a', e=w.dev, a=w.pts)
    r = d.statements(split(part(text_of(UNDO), 0)))
    ok('undo: PART 0 a second time changes nothing', r == 'ok' and all(md5(d, s) == before[s] for s in PATCHED + [OLD]), r)
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: the full removal refuses while a score has its own total', r.startswith('STOPPED') and 'Nothing was changed' in r, r)
    d.run('update public.score set out_of = null where out_of is not null')
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: then the full removal runs', r == 'ok', r)
    ok('undo: the catalog is as before the file (but for dropped-column slots)', quiet(differences(cat0, catalog(d.c))) == ([], []),
       quiet(differences(cat0, catalog(d.c))))
    # Every score as before the file (the total written and cleared above moved only its updated_at).
    ok('undo: every row as before the file', row_checksums(d.c, {'public.score': SCORE_COLS}) == score0,
       (row_checksums(d.c, {'public.score': SCORE_COLS}), score0))
    # The scenario's own writes move score's grade_return state and the sync cursor; nothing else may change.
    rows1 = row_checksums(d.c)
    ok('undo: every other table as before the file', all(rows1.get(k) == rows0[k] for k in rows0 if k not in ('public.score', 'public.grade_return', 'public.course_sync_cursor')),
       [k for k in rows0 if rows1.get(k) != rows0[k]])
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
        w = world('col_' + tag, with_file=False, template=db); d = w.d
        loc = d.all('select datlocprovider::text, datlocale, datcollate, datctype from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, want[tag]), loc == want[tag], loc)
        r = d.file(PRE); ok('collations %s: the pre-check returns only count rows' % tag, r == 'ok' and all(x[0].startswith('count: ') for x in d.rows), d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        fp = {s: md5(d, s) for s in PATCHED + [NEW] + RELIED}
        US(w, w.cece, w.pts, 8, 9)
        ok('collations %s: a score with its own total is stored' % tag, num_eq(score(w, w.cece, w.pts)[1], 9))
        d.run('update public.score set out_of = null')
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and not applied(d), r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok' and applied(d), r)
        seen[tag] = (fp, post)
        d.close()
    ok('collations: the fingerprints are the same under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

SCENARIOS = {'write': scen_write, 'released': scen_released, 'read': scen_read, 'restore': scen_restore, 'apply': scen_apply,
             'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
