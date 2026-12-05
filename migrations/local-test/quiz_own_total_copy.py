"""A student's own total in a returned grade's copy: migrations/2026120504_quiz_own_total_copy.sql (G7 of the Quiz
Answers Board build) on a database rebuilt from the repo, which has G1, G2 (score.out_of) and 2026120503 as live will
have them (scripts/db-rebuild.mjs --check; sections/2026-12-05-quiz-own-total-copy.md).

    PGPORT=<port> PGDATABASE=<db> python3 quiz_own_total_copy.py fingerprints   write the md5 the files carry
    PGPORT=<port> PGDATABASE=<db> python3 quiz_own_total_copy.py                every scenario below
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  copy      Before the file a score with 8 out of 9 is a copy of 8 and nothing else, and a change of 9 alone is no
            change; after it the copy has out_of 9, a score with no total is the copy it was byte for byte, a
            cleared score and a proficiency piece have none.
  returned  A class that holds grades: the own total changed alone on a returned grade makes a draft (the student
            still sees the returned copy); before the file it did not. Returning sends 8 / 9 to the student page
            (student_submit._returned_grade); the earlier copy is kept as previous, with no total. A first return
            carries it. A rubric piece and a proficiency piece send none. A re-point keeps it (remap).
  withdrawn A withdrawn student's record has each score's out_of.
  apply     the fingerprint check returns no rows, the pre-check only count rows (0 and 0); each guard stops with
            the catalog unchanged, a score with an own total and a grade_return row included; only the four
            functions change; no row changes; the md5s; a second run changes nothing; the post-check; ASCII.
  undo      puts the four functions back at live's md5s, touches no row; a second run, and a database without
            the file, change nothing; a changed function stops it; the file applies again after it.
  collations ICU en-US and C: the same md5s and post-check rows.
"""
import json, os, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, text_of
from catalog import catalog, differences, row_checksums, table_columns
from quizzes_student import T, A

FILE = '../2026120504_quiz_own_total_copy.sql'
UNDO = 'quiz-own-total-copy-undo.sql'
PRE = 'quiz-own-total-copy-live-precheck.sql'
POST = 'quiz-own-total-copy-live-postcheck.sql'
FPS = 'quiz-own-total-copy-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
COPY = 'public._grade_copy(uuid,uuid)'
INUSE = 'public._grade_copy_in_use(jsonb,uuid)'
REMAP = 'public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)'
WD = 'public.get_withdrawn_student_records(uuid)'
FUNCS = (COPY, INUSE, REMAP, WD)
LIVE = {COPY: 'd6ae115df5d072e442a2a2a686e694f2', INUSE: 'befe9f034ce927b2abdf8c8825c402bd',
        REMAP: '9c161107ce8c9b37c7f7b785f8359d2d', WD: 'c0938a84a84fbff35e983a2138f69414'}

def md5(d, sig): return d.one("select md5(pg_get_functiondef(to_regprocedure('%s')))" % sig)
def applied(d): return md5(d, COPY) != LIVE[COPY]
class W: pass

def world(tag, with_file=False, template=None):
    """Teacher A: Science 8 (page on, holds grades until Return) with Cece and Dev; a points piece of 10 (pts), a
    proficiency piece (prof), a rubric-scored points piece is not needed (rubric: a piece with a rubric id set)."""
    d = Db('oc_' + tag, template)
    w = W(); w.d = d
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test')", a=A)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    w.c = str(T(d, "create_course(p_name => 'Science 8', p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", A))
    def enrol(first):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())", A, c=w.c, f=first)['enrollment_id'])
    w.cece, w.dev = enrol('Cece'), enrol('Dev')
    subj = str(d.one('select id from subject where course_id = :c', c=w.c))
    sec = str(T(d, "upsert_section(null, :s, 'Questioning', p_idempotency_key => gen_random_uuid())", A, s=subj))
    w.tag = str(T(d, "upsert_tag(null, :s, 'Tag 0', p_idempotency_key => gen_random_uuid())", A, s=sec))
    def piece(title, mode):
        return str(T(d, "create_assessment(:c, :t, p_score_mode => :m, p_max_points => case when :m = 'points' then 10 end, p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", A, c=w.c, t=title, m=mode, g=[w.tag]))
    w.pts = piece('Quiz', 'points'); w.prof = piece('Lab', 'proficiency')
    d.run("update course set student_page_enabled = true, return_grades = 'on_return' where id = :c", c=w.c)
    ok('(setup %s) the class holds grades until Return' % tag, d.one('select public._grade_return_holds(:e)', e=w.cece) is True)
    if applied(d):  # migrations/baseline now carries this file: put the four functions back first, as the undo does
        r = d.file(UNDO); ok('(setup %s) the baseline has this file: its undo runs first' % tag, r == 'ok', r)
    ok('(setup %s) the template is as live has it, not this file' % tag, not applied(d), md5(d, COPY))
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def US(w, e, value, out_of=None, a=None):
    args = 'p_enrollment_id => :e, p_assessment_id => :a, p_value => cast(:v as numeric)'
    kw = dict(e=e, a=a or w.pts, v=value)
    if out_of is not None: args += ', p_out_of => cast(:o as numeric)'; kw['o'] = out_of
    return T(w.d, 'upsert_score(%s)' % args, A, **kw)
def back(w, e, a=None): return T(w.d, 'return_grades(:a, cast(:e as uuid[]), null)', A, a=a or w.pts, e=[e])
def cpy(w, e, a=None): return w.d.one('select public._grade_copy(:e, :a)', e=e, a=a or w.pts)
def row(w, e, a=None):
    r = w.d.all('select is_draft, returned_at is not null, returned_copy, previous_copy from grade_return where enrollment_id = :e and assessment_id = :a', e=e, a=a or w.pts)
    return r[0] if r else None
def seen(w, e, a=None):
    return w.d.one('select student_submit._returned_grade(:e, :a)', e=e, a=a or w.pts)

# == copy ==
def scen_copy():
    w = world('copy'); d = w.d
    US(w, w.cece, 8, 9); US(w, w.dev, 8)
    before = (cpy(w, w.cece), cpy(w, w.dev))
    ok('copy (before): the own total is in no copy', 'out_of' not in json.dumps(before), before)
    d.run('update score set out_of = null where enrollment_id = :e', e=w.cece)   # the file stops while a total sits on a graded row
    r = d.file(FILE); ok('copy: the file applies', r == 'ok', r)
    US(w, w.cece, 8, 9)
    c, n = cpy(w, w.cece), cpy(w, w.dev)
    ok('copy: 8 out of 9 has out_of 9', c.get('out_of') == 9 and c['value'] == 8, c)
    ok('copy: a score with no total is the copy it was, byte for byte', n == before[1] and 'out_of' not in n, n)
    ok('copy: the rest of 8 / 9 is as before', {k: v for k, v in c.items() if k != 'out_of'} == before[0], c)
    T(d, 'upsert_score(:e, :a, null)', A, e=w.cece, a=w.pts)
    ok('copy: a cleared score has no copy at all', cpy(w, w.cece) is None)
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', A, e=w.cece, a=w.prof, t=w.tag)
    ok('copy: a proficiency piece has no out_of', 'out_of' not in json.dumps(cpy(w, w.cece, w.prof)))
    d.close()

# == returned ==
def scen_returned():
    # control: before the file an own total changed alone is no change
    w = world('retb'); d = w.d
    US(w, w.cece, 8); back(w, w.cece); US(w, w.cece, 8, 9)
    ok('returned (before the file): an own total changed alone is no change to a returned grade', row(w, w.cece)[0] is False, row(w, w.cece))
    d.close()
    w = world('ret', with_file=True); d = w.d
    US(w, w.cece, 8); back(w, w.cece)
    g = seen(w, w.cece)
    ok('returned: a first return, no total: the student gets 8 and none', g['grade']['value'] == 8 and 'out_of' not in g['grade'], g)
    US(w, w.cece, 8, 9)
    r = row(w, w.cece)
    ok('returned: the own total changed alone makes a draft on the returned grade', r[0] is True and r[1] is True, r)
    ok('returned: the returned copy is the one the student had', r[2]['value'] == 8 and 'out_of' not in r[2], r)
    g = seen(w, w.cece)
    ok('returned: until returned again the student still reads 8 with no total', g['grade']['value'] == 8 and 'out_of' not in g['grade'], g)
    back(w, w.cece)
    g = seen(w, w.cece)
    ok('returned: returning sends 8 out of 9', g['grade']['value'] == 8 and g['grade']['out_of'] == 9, g)
    ok('returned: the earlier copy is kept as previous, with no total', g['previous']['value'] == 8 and 'out_of' not in g['previous'], g)
    US(w, w.cece, 8, 9)
    ok('returned: writing the same again is no change', row(w, w.cece)[0] is False, row(w, w.cece))
    US(w, w.cece, 8, 0)
    ok('returned: clearing the total alone makes a draft too', row(w, w.cece)[0] is True, row(w, w.cece))
    back(w, w.cece)
    ok('returned: and the student reads 8 with none again', 'out_of' not in seen(w, w.dev if False else w.cece)['grade'])
    # first return carries it
    US(w, w.dev, 7, 9); back(w, w.dev)
    g = seen(w, w.dev)
    ok('returned: a first return carries the total', g['grade']['out_of'] == 9 and g['grade']['value'] == 7, g)
    # in_use: not on proficiency or rubric work
    ok('returned: _grade_copy_in_use drops the total on a proficiency piece', 'out_of' not in json.dumps(
        d.one("select public._grade_copy_in_use(cast(:c as jsonb), :a)", c=json.dumps({'v': 1, 'value': 3, 'modifier': 0, 'comment': None, 'tags': {}, 'criteria': {}, 'checks': [], 'out_of': 9}), a=w.prof)))
    k = d.one("select public._grade_copy_in_use(cast(:c as jsonb), :a)", c=json.dumps({'v': 1, 'value': 3, 'modifier': 0, 'comment': None, 'tags': {}, 'criteria': {}, 'checks': [], 'out_of': 9}), a=w.pts)
    ok('returned: _grade_copy_in_use keeps it on a points piece', k.get('out_of') == 9, k)
    m = d.one("select public._grade_copy_remap(cast(:c as jsonb), '{}'::jsonb, '{}'::jsonb, '{}'::jsonb)", c=json.dumps({'v': 1, 'value': 8, 'modifier': 0, 'comment': None, 'tags': {}, 'criteria': {}, 'checks': [], 'out_of': 9}))
    ok('returned: a re-point keeps it', m.get('out_of') == 9 and m['value'] == 8, m)
    m = d.one("select public._grade_copy_remap(cast(:c as jsonb), '{}'::jsonb, '{}'::jsonb, '{}'::jsonb)", c=json.dumps({'v': 1, 'value': 8, 'modifier': 0, 'comment': None, 'tags': {}, 'criteria': {}, 'checks': []}))
    ok('returned: a copy with none stays without', 'out_of' not in m, m)
    d.close()

# == withdrawn ==
def scen_withdrawn():
    w = world('wd', with_file=True); d = w.d
    US(w, w.cece, 8, 9); US(w, w.dev, 6)
    d.run('update enrollment set withdrawn_at = now() where id = any (:e)', e=[w.cece, w.dev])
    r = T(d, 'get_withdrawn_student_records(:e)', A, e=w.cece)
    ok('withdrawn: a score row has out_of 9', r['scores'][0]['out_of'] == 9 and r['scores'][0]['max_points'] == 10, r['scores'])
    r = T(d, 'get_withdrawn_student_records(:e)', A, e=w.dev)
    ok('withdrawn: a score with none has out_of null, the piece total beside it', r['scores'][0]['out_of'] is None and r['scores'][0]['max_points'] == 10, r['scores'])
    d.close()

# == apply ==
def scen_apply():
    w = world('apply'); d = w.d
    US(w, w.cece, 8); back(w, w.cece)
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only the two count rows, both 0', r == 'ok' and sorted(x[0] for x in pre) == sorted(['count: scores with their own total', 'count: of those, with a grade_return row (the file stops unless 0)']) and all(x[1] == '0' for x in pre), pre)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, setup, undo_sql):
        d.run(setup); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(undo_sql)
    for sig, old, new in ((COPY, 'select _grade_copy_of(', 'select  _grade_copy_of('), (INUSE, 'select case when p_copy', 'select  case when p_copy'),
                          (REMAP, 'select case when p_copy', 'select  case when p_copy'), (WD, 'declare', 'declare ')):
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        assert old in defn, sig
        stops('%s changed' % sig, defn.replace(old, new, 1), defn)
    d.run('update score set out_of = 9 where enrollment_id = :e', e=w.cece)
    r = d.file(PRE)
    ok('apply: the pre-check counts a score with a total and a row', ['1', '1'] == [x[1] for x in sorted(d.rows)][::-1] or all(x[1] == '1' for x in d.rows), d.rows)
    r = d.file(FILE)
    ok('apply: a score with its own total and a grade_return row stops the file', r.startswith('STOPPED'), r)
    d.run('update score set out_of = null where enrollment_id = :e', e=w.cece)
    ok('apply: after the stops the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    rows0 = row_checksums(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = differences(cat0, catalog(d.c))
    names = ('_grade_copy', '_grade_copy_in_use', '_grade_copy_remap', 'get_withdrawn_student_records')
    ok('apply: only the four functions change', gone and came and all(any(n in l for n in names) for l in gone + came), gone + came)
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes', all(rows1[k] == rows0[k] for k in rows0 if k != 'public.fv_idempotency'), [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok('apply: each md5 is the one the file and the post-check carry', all(md5(d, s) in text_of(FILE) and md5(d, s) in text_of(POST) for s in FUNCS), [md5(d, s) for s in FUNCS])
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
    for f in FILES:
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo'); d = w.d
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    US(w, w.cece, 8, 9); rows1 = row_checksums(d.c)
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok("undo: the four functions are live's again, byte for byte", all(md5(d, s) == LIVE[s] for s in FUNCS), [md5(d, s) for s in FUNCS])
    ok('undo: no row is touched', row_checksums(d.c) == rows1)
    ok('undo: the catalog is as before the file', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and all(md5(d, s) == LIVE[s] for s in FUNCS), r)
    d.run('update score set out_of = null')
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % WD)
    d.run(defn.replace('declare', 'declare ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a changed function stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.close()

# == collations ==
def scen_collations():
    seen_ = {}
    want = {'icu': ['i', 'en-US', 'en_US.UTF-8', 'en_US.UTF-8'], 'c': ['c', None, 'C', 'C']}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('collations: FV_ICU_DB and FV_C_DB name the two templates', False); return
        w = world('col_' + tag, template=db); d = w.d
        loc = d.all('select datlocprovider::text, datlocale, datcollate, datctype from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, want[tag]), loc == want[tag], loc)
        r = d.file(PRE); ok('collations %s: the pre-check returns only count rows' % tag, r == 'ok' and all(x[0].startswith('count: ') for x in d.rows), d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        US(w, w.cece, 8, 9); back(w, w.cece)
        ok('collations %s: 8 out of 9 reaches the student' % tag, seen(w, w.cece)['grade']['out_of'] == 9)
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and all(md5(d, s) == LIVE[s] for s in FUNCS), r)
        d.run('update score set out_of = null')
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok', r)
        seen_[tag] = ([md5(d, s) for s in FUNCS], post)
        d.close()
    ok('collations: the same md5s under ICU en-US and under C', seen_['icu'][0] == seen_['c'][0])
    ok("collations: the post-check's rows are the same under both", seen_['icu'][1] == seen_['c'][1])

SCENARIOS = {'copy': scen_copy, 'returned': scen_returned, 'withdrawn': scen_withdrawn, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    for name in (sys.argv[1:] or SCENARIOS):
        SCENARIOS[name]()
    finish()
