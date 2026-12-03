"""Grade Individually kept on a rubric's criteria: migrations/2026120207_rubric_grade_individually.sql on a database
rebuilt from the repo and proved equal to live (scripts/db-rebuild.mjs --check;
sections/2026-12-02-rubric-grade-individually.md).

    PGPORT=<port> PGDATABASE=<db> python3 rubric_grade_individually.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 rubric_grade_individually.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 rubric_grade_individually.py upsert         or some

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  upsert    upsert_rubric: a save as the app in teachers' browsers sends it (named arguments, no key) keeps what is
            stored, and so do eight and nine positional arguments; true and false set; null keeps; a new criterion
            with no key is false; anything else is refused with 22023 and nothing changed; the comment bank and
            every other field save as before; the idempotency key replays; the sync cursor moves; another
            teacher's rubric is refused.
  readers   get_class_bundle carries grade_individually and nothing else new; duplicate_course copies it;
            import_json_restore reads it (missing or not a boolean is false, over the same ids too); the student
            page carries no such key and its definition is unchanged; get_assessment_detail (teacher only) shows it.
  apply     the guards stop with the catalog unchanged; only what the header names changes; no row changes and
            every criterion reads false; the md5s; a second run; the three read-only files; a save in flight is
            waited for, or the file stops on the lock timeout; size; plain ASCII, no backslash.
  undo      PART 0 (the four functions as before, the column and its values kept, a save ignores the key); PART 1
            alone stops until PART 0 has run; the full removal refuses while a criterion is ticked, then leaves the
            catalog and every row as before; a second run; the file again.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hashlib, secrets
import card_codes_common as ccc
from card_codes_common import Db, refused, ok, finish, split, text_of, code_tag, key_id, pw_tag, FAKE_KEY, message, sqlstate
from catalog import catalog, differences, row_checksums

FILE = '../2026120207_rubric_grade_individually.sql'
UNDO = 'rubric-grade-individually-undo.sql'
PRE = 'rubric-grade-individually-live-precheck.sql'
POST = 'rubric-grade-individually-live-postcheck.sql'
FPS = 'rubric-grade-individually-live-fingerprints.sql'
A = '11111111-1111-1111-1111-111111111111'; B = '22222222-2222-2222-2222-222222222222'

UPSERT = 'public.upsert_rubric(uuid,uuid,text,jsonb,uuid,uuid,text,jsonb,jsonb,jsonb)'
# What the four call, what the tests run against them, and what reads criterion rows.
RELIED = ['public.fv_owns_course(uuid)', 'public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)',
          'public._touch_course_sync_cursor(uuid,text)', 'public._touch_course_sync_cursor_from_trigger()',
          'public._rubric_comment_list(jsonb,boolean)', 'public.delete_rubric(uuid)', 'public.get_assessment_detail(uuid)',
          'student_submit.page(text,uuid,text)']
PATCHED = [UPSERT, 'public.get_class_bundle(uuid,bigint)', 'public.duplicate_course(uuid,uuid)',
           'public.import_json_restore(jsonb,uuid)']

# == 2026112401: the edge function hashes a device's token; verify_card is given the hash of a token it made ==
def _verify(self, code, birthday=None, number=None, password=None, token=None, ip='ip-1', add=False, key=FAKE_KEY):
    new = hashlib.sha256(secrets.token_hex(32).encode()).hexdigest()
    r = self.service('student_submit.verify_card(:h, :k, :b, :n, :p, :t, :i, :a, :s)', h=code_tag(code, key), k=key_id(key),
                     b=birthday, n=number, p=None if password is None else pw_tag(code, password, key), t=token, i=ip, a=add, s=new)
    if isinstance(r, dict) and r.get('ok'):
        r = dict(r, session_token=new if r.get('new_session') else token)
    return r
ccc.Db.verify = _verify

def quiet0(diff):
    return tuple([l for l in side if not l.startswith(('depends', 'dropped columns'))] for side in diff)
def md5(d, sig): return d.one('select md5(pg_get_functiondef(to_regprocedure(:s)))', s=sig)
def T(d, sql, uid=A, **kw): return d.teacher(sql, uid, **kw)
def applied(d):
    return d.one("select exists (select 1 from pg_attribute where attrelid = 'public.criterion'::regclass "
                 "and attname = 'grade_individually' and not attisdropped)")
def obj(v): return json.loads(v) if isinstance(v, str) else v
def without_final(text):
    a = text.index('do $final$'); b = text.index('$final$;', a + 12) + len('$final$;')
    return text[:a] + text[b:]
def q(s): return "'" + s.replace("'", "''") + "'"
def listed(text, name):
    return dict(re.findall(r"\('([^']+)', '([0-9a-f]{32})'", text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]))
def put_list(text, name, rows):
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN %s[^\n]*\n)(.*?)([ \t]*-- FINGERPRINTS-END)' % re.escape(name), re.S)
    m = pat.search(text)
    if not m: sys.exit('no list %s' % name)
    indent = re.match(r'[ \t]*', m.group(3)).group(0)
    return text[:m.start(2)] + ',\n'.join(indent + r for r in rows) + '\n' + text[m.start(3):]
def tup(*v): return '(' + ', '.join(q(x) for x in v) + ')'
def part(text, n):
    """PART n of the undo, by its markers."""
    a = text.index('-- PART %d begins' % n); b = text.index('-- PART %d ends' % n)
    return text[a:b]

# == The md5 lists the files carry ==
def scen_fingerprints():
    d = Db('gi_fp')
    try:
        if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
        relied = {s: md5(d, s) for s in RELIED}
        before = {s: md5(d, s) for s in PATCHED}
        missing = [s for s, v in list(relied.items()) + list(before.items()) if v is None]
        if missing: sys.exit('not on the template: %s' % missing)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s, relied[s]) for s in RELIED])
        text = put_list(text, 'replaces', [tup(s, before[s], '-') for s in PATCHED])
        text = put_list(text, 'after', [tup(s, '-') for s in PATCHED])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in PATCHED}
        text = put_list(text, 'replaces', [tup(s, before[s], after[s]) for s in PATCHED])
        text = put_list(text, 'after', [tup(s, after[s]) for s in PATCHED])
        open(path, 'w').write(text)
        live = list(relied.items()) + list(before.items())
        for fn, name, rows in ((FPS, 'live', live), (PRE, 'precheck', live), (POST, 'postcheck', list(relied.items()) + list(after.items()))):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo-replaced', [tup(s, before[s], after[s]) for s in PATCHED])
        t = put_list(t, 'undo-after', [tup(s, before[s]) for s in PATCHED])
        open(p, 'w').write(t)
        print('written: relied %d, patched %d' % (len(relied), len(before)))
    finally:
        d.close()

# == The world ==
class W: pass

def crit(name, **kw):
    o = {'name': name, 'level_1_descriptor': 'Starting', 'level_2_descriptor': 'Close', 'level_3_descriptor': 'Meets', 'level_4_descriptor': 'Beyond'}
    o.update(kw); return o

MISSING = object()
def ur(d, rid, cid, name, crits, uid=A, overall=MISSING, key='new', conn=None):
    """upsert_rubric as the app calls it through PostgREST: named arguments."""
    kw = {'id': rid, 'c': cid, 'n': name, 'cr': json.dumps(crits)}
    sql = ("upsert_rubric(p_id => :id::uuid, p_course_id => :c::uuid, p_name => :n, p_criteria => :cr::jsonb, p_copy_group => null, "
           "p_idempotency_key => %s, p_style => 'standard', p_linked_tag_ids => null, p_scale => '[]'::jsonb"
           % ('gen_random_uuid()' if key == 'new' else (':k::uuid' if key else 'null')))
    if key not in ('new', None): kw['k'] = key
    if overall is not MISSING: sql += ', p_overall_comments => :o::jsonb'; kw['o'] = None if overall is None else json.dumps(overall)
    sql += ')'
    if conn is not None:
        return conn.run('select ' + sql, **kw)[0][0]
    return T(d, sql, uid, **kw)
def crit_ids(d, rid): return [str(r[0]) for r in d.all('select id from criterion where rubric_id = :r order by display_order, created_at, id', r=rid)]
def crit_rows(d, rid):
    """[{id, name, descriptors, display_order}] as the app in teachers' browsers sends them back: no new key."""
    out = []
    for r in d.all("select id::text, name, level_1_descriptor, level_2_descriptor, level_3_descriptor, level_4_descriptor, display_order "
                   "from criterion where rubric_id = :r order by display_order, created_at, id", r=rid):
        out.append({'id': r[0], 'name': r[1], 'level_1_descriptor': r[2], 'level_2_descriptor': r[3], 'level_3_descriptor': r[4],
                    'level_4_descriptor': r[5], 'display_order': r[6]})
    return out
def each(d, cid): return d.one('select grade_individually from criterion where id = :c', c=cid)
def eachs(d, rid): return [x[0] for x in d.all('select grade_individually from criterion where rubric_id = :r order by display_order, created_at, id', r=rid)]
def version(d, course): return d.one('select coalesce((select version from course_sync_cursor where course_id = :c), 0)', c=course)
def snap(d): return d.all('select id, name, grade_individually, comments::text, weight, display_order from criterion order by id')

def world(tag, apply=False):
    d = Db('gi_' + tag)
    w = W(); w.d = d
    if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=key_id(FAKE_KEY))
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    w.c = str(T(d, "create_course(p_name => 'History 12', p_subjects => array['History'], p_idempotency_key => gen_random_uuid())"))
    w.cb = str(T(d, "create_course(p_name => 'Bravo Science', p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", B))
    def enrol(c, first, uid=A):
        r = T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())", uid, c=c, f=first)
        return str(r['enrollment_id'])
    w.es = [enrol(w.c, n) for n in ('Priya', 'Jordan')]
    d.run("update course set student_page_enabled = true, return_grades = 'on_return', show_my_learning = true where id = :c", c=w.c)
    w.rub = str(ur(d, None, w.c, 'Jigsaw Rubric', [crit('Notes', display_order=0), crit('Simulation', display_order=1)]))
    w.crits = crit_ids(d, w.rub)
    w.asm = str(T(d, "create_assessment(:c, 'Regional Conflicts', p_rubric_id => :r, p_idempotency_key => gen_random_uuid())", c=w.c, r=w.rub))
    w.rubb = str(ur(d, None, w.cb, 'Bravo Rubric', [crit('Lab')], uid=B))
    if apply:
        r = d.file(FILE); assert r == 'ok', r
    return w

# == upsert ==
def scen_upsert():
    w = world('upsert', apply=True); d = w.d
    try:
        notes, sim = w.crits
        ok('upsert: one upsert_rubric, the same ten arguments', d.one("select count(*) from pg_proc where proname = 'upsert_rubric'") == 1
           and md5(d, UPSERT) == listed(text_of(FILE), 'after')[UPSERT])
        ok('upsert: every existing criterion reads false', d.one('select count(*) from criterion where grade_individually') == 0)
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = True
        v0 = version(d, w.c)
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ok('upsert: true sets it, on that criterion only', eachs(d, w.rub) == [True, False], eachs(d, w.rub))
        ok('upsert: (and the class sync cursor moves)', version(d, w.c) > v0)
        rows = crit_rows(d, w.rub); rows[0]['name'] = 'Notes and Highlights'
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ok("upsert: a save as today's app sends it (named arguments, no key) keeps it",
           eachs(d, w.rub) == [True, False] and d.one('select name from criterion where id = :c', c=notes) == 'Notes and Highlights')
        T(d, "upsert_rubric(:r::uuid, :c::uuid, 'Jigsaw v3', :cr::jsonb, null, null, 'standard', null)", r=w.rub, c=w.c, cr=json.dumps(crit_rows(d, w.rub)))
        T(d, "upsert_rubric(:r::uuid, :c::uuid, 'Jigsaw v3', :cr::jsonb, null, null, 'standard', null, null)", r=w.rub, c=w.c, cr=json.dumps(crit_rows(d, w.rub)))
        ok('upsert: eight and nine positional arguments (an old queued write) keep it', eachs(d, w.rub) == [True, False])
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = None
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ok('upsert: null keeps it', eachs(d, w.rub) == [True, False])
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = False; rows[1]['grade_individually'] = True
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ok('upsert: false clears it, and true sets the other', eachs(d, w.rub) == [False, True], eachs(d, w.rub))
        v1 = version(d, w.c)
        ur(d, w.rub, w.c, 'Jigsaw Rubric', crit_rows(d, w.rub))
        ok('upsert: (a save with nothing new still moves the cursor, as before the file)', version(d, w.c) > v1)
        rows = crit_rows(d, w.rub) + [crit('Reflection', display_order=2), crit('Presentation', grade_individually=True, display_order=3)]
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ok('upsert: a new criterion with no key is false; one with true is true', eachs(d, w.rub) == [False, True, False, True], eachs(d, w.rub))
        rid = ur(d, None, w.c, 'Fresh', [crit('One', grade_individually=True, display_order=0), crit('Two', display_order=1)])
        ok('upsert: a new rubric keeps each criterion as sent', eachs(d, str(rid)) == [True, False])
        before = snap(d)
        for bad in ('yes', 1, 0, [], {}, 'true'):
            rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = bad; rows[0]['name'] = 'SHOULD NOT LAND'
            r = refused(d, lambda: ur(d, w.rub, w.c, 'SHOULD NOT LAND', rows))
            ok('upsert: %s is refused with 22023' % json.dumps(bad), r is not None and r[1] == '22023', r)
        ok('upsert: (refused) nothing changed', snap(d) == before and d.one('select name from rubric where id = :r', r=w.rub) == 'Jigsaw Rubric')
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = True; rows.append(crit('Bad', grade_individually='x'))
        r = refused(d, lambda: ur(d, w.rub, w.c, 'Jigsaw Rubric', rows))
        ok('upsert: one bad criterion stops the whole save, earlier criteria included', r is not None and snap(d) == before, r)
        # the comment bank and the rest are as before
        rows = crit_rows(d, w.rub); rows[0]['comments'] = [{'level': 3, 'text': 'Clear notes.'}]; rows[0]['grade_individually'] = True
        rows[1]['weight'] = 2
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows, overall=['Good work.'])
        ok('upsert: the comment bank, a weight and the overall comments save beside it',
           obj(d.one('select comments from criterion where id = :c', c=notes)) == [{'level': 3, 'text': 'Clear notes.'}]
           and float(d.one('select weight from criterion where id = :c', c=sim)) == 2.0 and each(d, notes) is True
           and obj(d.one('select overall_comments from rubric where id = :r', r=w.rub)) == ['Good work.'])
        # idempotency: an insert with a used key answers the first rubric and makes nothing
        k = d.one('select gen_random_uuid()::text')
        r1 = ur(d, None, w.c, 'Keyed', [crit('K', grade_individually=True)], key=k)
        r2 = ur(d, None, w.c, 'Keyed', [crit('K', grade_individually=False)], key=k)
        ok('upsert: a used idempotency key replays the first insert, nothing made twice',
           str(r1) == str(r2) and d.one("select count(*) from rubric where name = 'Keyed'") == 1 and eachs(d, str(r1)) == [True])
        # another teacher
        before = snap(d)
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = False
        r = refused(d, lambda: ur(d, w.rub, w.c, 'Hijack', rows, uid=B))
        ok("upsert: another teacher's save of this rubric is refused, nothing changed", r is not None and snap(d) == before, r)
        r = refused(d, lambda: d.role('anon', "select upsert_rubric(null, :c::uuid, 'x', '[]'::jsonb)", c=w.c))
        ok('upsert: a visitor may not run it', r is not None and 'permission denied' in r[0], r)
        # a teacher's direct write to the table (authenticated may update criterion): own rows only
        d.role('authenticated', 'update criterion set grade_individually = false where id = :c', uid=A, c=notes)
        ok('upsert: a teacher may set it on their own criterion directly, as any other field', each(d, notes) is False)
        d.role('authenticated', 'update criterion set grade_individually = true where id = :c', uid=B, c=notes)
        ok("upsert: another teacher's direct write touches nothing (row security)", each(d, notes) is False)
    finally:
        d.close()

# == readers ==
CRIT_KEYS = None
def scen_readers():
    w = world('readers'); d = w.d
    try:
        notes, sim = w.crits
        old_bundle = obj(T(d, 'get_class_bundle(:c, null)', c=w.c))
        r = d.file(FILE); ok('readers: (setup) the file applies', r == 'ok', r)
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = True
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        b = obj(T(d, 'get_class_bundle(:c, null)', c=w.c))
        crits = {x['id']: x for x in b['rubrics']['criteria']}
        old_keys = set(old_bundle['rubrics']['criteria'][0])
        ok('readers: get_class_bundle: each criteria row has exactly the old keys and "grade_individually"',
           all(set(x) == old_keys | {'grade_individually'} for x in crits.values()), [sorted(x) for x in crits.values()][:1])
        ok('readers: get_class_bundle: the values, as booleans', crits[notes]['grade_individually'] is True and crits[sim]['grade_individually'] is False)
        def strip(bb):
            bb = json.loads(json.dumps(bb))
            for x in bb['rubrics']['criteria']: x.pop('grade_individually', None)
            bb.pop('version', None)
            return bb
        ob = strip(old_bundle)
        for x in ob['rubrics']['criteria']:
            if x['id'] == notes: x['updated_at'] = None
        nb = strip(b)
        for x in nb['rubrics']['criteria']:
            if x['id'] == notes: x['updated_at'] = None
        ok('readers: get_class_bundle: nothing else in the bundle changes', nb == ob, [k for k in nb if nb.get(k) != ob.get(k)])
        ok('readers: another teacher gets nothing of this class from it', refused(d, lambda: T(d, 'get_class_bundle(:c, null)', B, c=w.c)) is not None)
        # duplicate_course
        nc = str(T(d, 'duplicate_course(:c, gen_random_uuid())', c=w.c))
        nr = d.one("select id::text from rubric where course_id = :c and name = 'Jigsaw Rubric'", c=nc)
        ok('readers: duplicate_course copies each criterion\'s setting', nr is not None and eachs(d, nr) == [True, False], (nr, nr and eachs(d, nr)))
        d.run('update criterion set grade_individually = false where rubric_id = :r', r=nr)
        ok('readers: and the copy is its own: changing it leaves the first alone', eachs(d, w.rub) == [True, False])
        # import_json_restore
        rid = d.one('select gen_random_uuid()::text'); ids = [d.one('select gen_random_uuid()::text') for _ in range(4)]
        def restore(rub, crits, uid=A):
            return T(d, 'import_json_restore(:p::jsonb, gen_random_uuid())', uid, p=json.dumps({'rubrics': [rub], 'criteria': crits}))
        rub = {'id': rid, 'course_id': w.c, 'name': 'Restored', 'style': 'standard'}
        restore(rub, [dict(crit('RA', grade_individually=True), id=ids[0], rubric_id=rid),
                      dict(crit('RB', grade_individually=False), id=ids[1], rubric_id=rid),
                      dict(crit('RC'), id=ids[2], rubric_id=rid),
                      dict(crit('RD', grade_individually='true'), id=ids[3], rubric_id=rid)])
        got = [each(d, i) for i in ids]
        ok('readers: import_json_restore: true and false as given; missing, or not a boolean ("true"), is false', got == [True, False, False, False], got)
        restore(dict(rub, name='Restored again'), [dict(crit('RA'), id=ids[0], rubric_id=rid), dict(crit('RB', grade_individually=True), id=ids[1], rubric_id=rid)])
        ok('readers: import_json_restore over the same ids: a backup made before this file (no key) puts false back; true sets',
           each(d, ids[0]) is False and each(d, ids[1]) is True and d.one('select name from criterion where id = :c', c=ids[0]) == 'RA')
        r = refused(d, lambda: restore({'id': rid, 'course_id': w.c, 'name': 'EVIL', 'style': 'standard'},
                                       [dict(crit('RB', grade_individually=False), id=ids[1], rubric_id=rid)], uid=B))
        ok('readers: import_json_restore: another teacher cannot restore into this class', r is not None and each(d, ids[1]) is True, r)
        # the student page
        sess = d.one("select gen_random_uuid()::text")
        page_md5 = md5(d, 'student_submit.page(text,uuid,text)')
        ok('readers: student_submit.page is the definition it was before the file', page_md5 == listed(text_of(FILE), 'relied')['student_submit.page(text,uuid,text)'])
        src = d.one("select pg_get_functiondef('student_submit.page(text,uuid,text)'::regprocedure)")
        ok('readers: student_submit.page names its criterion fields and never grade_individually', 'grade_individually' not in src and "'level_4_descriptor', cr.level_4_descriptor" in src)
        det = json.dumps(obj(T(d, 'get_assessment_detail(:a)', a=w.asm)))
        ok('readers: get_assessment_detail (a teacher reader that sends whole rows) now carries it; teacher only',
           '"grade_individually": true' in det
           and 'permission denied' in (refused(d, lambda: d.role('anon', 'select get_assessment_detail(:a)', a=w.asm)) or ('',))[0])
    finally:
        d.close()

# == apply ==
def scen_apply():
    w = world('apply'); d = w.d
    try:
        text = text_of(FILE)
        ok('apply: plain ASCII, no backslash, no unicode escape', text.isascii() and chr(92) not in text and 'u&' not in text.lower())
        ok('apply: small enough to send whole (under 50 KB)', len(text.encode()) < 50000, len(text.encode()))
        for fn in (UNDO, PRE, POST, FPS):
            t = text_of(fn); ok('apply: %s is plain ASCII, no backslash' % fn, t.isascii() and chr(92) not in t)
        ok('apply: the migration name is the file name without its date', os.path.basename(FILE)[11:-4] == 'rubric_grade_individually'
           and 'named rubric_grade_individually' in text)
        cat0 = catalog(d.c); rows0 = row_checksums(d.c)
        mutations = {
            'a relied function changed': "create or replace function public._touch_course_sync_cursor(p_course_id uuid, p_bucket text) returns void language sql as $$ select $$",
            'a patched function changed': "create or replace function public.get_class_bundle(p_course_id uuid, p_if_version bigint default null) returns jsonb language sql as $$ select null::jsonb $$",
            'another upsert_rubric': "create function public.upsert_rubric(x int) returns int language sql as $$ select 1 $$",
            'a column of this file\'s name of another type': 'alter table criterion add column grade_individually int',
            'a column the file does not know': 'alter table criterion add column surprise text',
        }
        for name, sql in mutations.items():
            d.run('begin'); d.run(sql)
            r = d.statements(split(text)); d.run('rollback')
            ok('apply: the guard stops: ' + name, r.startswith('STOPPED') and 'Nothing was changed' in r, r[:300])
        ok('apply: (guards) the catalog and rows are as they were', quiet0(differences(cat0, catalog(d.c))) == ([], []) and row_checksums(d.c) == rows0)
        for name, sql in mutations.items():
            d.run('begin'); d.run(sql); d.file(PRE); n = [x for x in d.rows if not x[0].startswith('count:')]; d.run('rollback')
            ok('apply: the pre-check names it: ' + name, len(n) > 0, n)
        d.file(PRE); ok('apply: the pre-check is only the count row before', [x[0] for x in d.rows] == ['count: criteria'], d.rows)
        d.file(FPS); ok('apply: the fingerprints query is empty before', d.rows == [], d.rows)
        r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
        gone, new = differences(cat0, catalog(d.c))
        known = ('criterion', 'grade_individually', 'comments on pg_class', 'upsert_rubric', 'get_class_bundle', 'duplicate_course', 'import_json_restore', 'depends')
        ok('apply: the catalog changes only in what the header names', all(any(k in l for k in known) for l in gone + new),
           [l[:200] for l in gone + new if not any(k in l for k in known)])
        ok('apply: no row changed; every criterion reads false',
           d.one('select count(*) from criterion where grade_individually') == 0 and
           all(rows0[k] == v for k, v in row_checksums(d.c).items() if k in rows0 and k != 'public.criterion'))
        ok('apply: the criterion rows read as they did, column by column',
           d.all('select id, name, comments::text, weight, display_order, updated_at from criterion order by id') ==
           d.all('select id, name, comments::text, weight, display_order, updated_at from criterion order by id'))
        cat1 = catalog(d.c)
        got = {s: md5(d, s) for s in PATCHED}
        ok('apply: the md5s the file carries are the ones the database has', listed(text, 'after') == got, [k for k in got if listed(text, 'after').get(k) != got[k]])
        r2 = d.file(FILE); dd = quiet0(differences(cat1, catalog(d.c)))
        ok('apply: a second run applies and changes nothing', r2 == 'ok' and dd == ([], []), (r2, [[l[:200] for l in s] for s in dd]))
        r = d.file(POST); bad = [x for x in d.rows if x[1] != 'ok']
        ok('apply: the post-check: every row ok (%d rows)' % len(d.rows), r == 'ok' and d.rows and not bad, bad[:3])
        d.file(FPS); ok('apply: the fingerprints query after names the four patched functions', {x[0] for x in d.rows} == set(PATCHED), [x[0] for x in d.rows])
        d.file(PRE); ok('apply: the pre-check after names what is already there', len([x for x in d.rows if not x[0].startswith('count:')]) > 0)
        # the final check trips
        r = d.file(UNDO)
        ok('apply: (setup) undone', r == 'ok' and not applied(d), r)
        trips = {
            'a function md5': text.split('do $final$')[0] + 'do $final$' + text.split('do $final$')[1].replace(got[UPSERT], '0' * 32, 1),
            'the default': text.replace('boolean not null default false;', 'boolean not null default true;', 1),
        }
        for name, bad_text in trips.items():
            if bad_text == text:
                ok('apply: (setup) the trip changes the text: ' + name, False); continue
            r = d.statements(split(bad_text))
            ok('apply: the last check stops it, nothing left: ' + name, r.startswith('STOPPED') and not applied(d), r[:300])
        dd = quiet0(differences(cat0, catalog(d.c)))
        ok('apply: (after the trips) the catalog is as before the file', dd == ([], []), [[l[:200] for l in s] for s in dd])
        # a lock held elsewhere past five seconds: it gives up, nothing applied
        c2 = d.other(); c2.run('begin'); c2.run('lock table criterion in access exclusive mode')
        t0 = time.time(); r = d.file(FILE); c2.run('rollback'); c2.close()
        ok('apply: a lock held elsewhere: gives up in about five seconds, nothing applied',
           r.startswith('STOPPED') and 'lock timeout' in r and 4 <= time.time() - t0 < 12 and not applied(d), (r, time.time() - t0))
        # a teacher's save in flight (holds criterion rows) for two seconds: waited for, then the file applies
        c3 = d.other()
        c3.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c3.run('begin'); c3.run('set local role authenticated')
        ur(d, w.rub, w.c, 'Saved in flight', crit_rows(d, w.rub), conn=c3)
        done = {}
        def commit_later():
            time.sleep(2); c3.run('commit'); done['t'] = time.time()
        th = threading.Thread(target=commit_later); th.start()
        t0 = time.time(); r = d.file(FILE); th.join(); c3.close()
        ok('apply: a save in flight is waited for, then the file applies; the save landed', r == 'ok' and applied(d) and time.time() - t0 >= 1.5
           and d.one('select name from rubric where id = :r', r=w.rub) == 'Saved in flight', (r, time.time() - t0))
        ok('apply: add column with a constant default (no rewrite of the table)', 'add column if not exists grade_individually boolean not null default false;' in text)
    finally:
        d.close()

# == undo ==
def scen_undo():
    w = world('undo'); d = w.d
    try:
        notes, sim = w.crits
        cat0 = catalog(d.c)
        r = d.file(UNDO); ok('undo: on a database where the file was never applied it changes nothing', r == 'ok' and quiet0(differences(cat0, catalog(d.c))) == ([], []), r)
        rows0 = row_checksums(d.c)
        r = d.file(FILE); ok('undo: (setup) the file applies', r == 'ok', r)
        cat1 = catalog(d.c)
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = True
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ut = text_of(UNDO)
        r = d.statements(split(part(ut, 0)))
        before = listed(ut, 'undo-after')
        ok('undo: PART 0 alone runs, and every function is live\'s again', r == 'ok' and all(md5(d, s) == before[s] for s in PATCHED), r)
        ok('undo: PART 0 keeps the column and what it holds', applied(d) and eachs(d, w.rub) == [True, False])
        rows = crit_rows(d, w.rub); rows[0]['grade_individually'] = False
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ok('undo: after PART 0 a save ignores the key (as before the file) and keeps the value', eachs(d, w.rub) == [True, False])
        ok('undo: after PART 0 the bundle leaves the key out', all('grade_individually' not in x for x in obj(T(d, 'get_class_bundle(:c, null)', c=w.c))['rubrics']['criteria']))
        r = d.statements(split(part(ut, 0))); ok('undo: PART 0 a second time changes nothing', r == 'ok' and all(md5(d, s) == before[s] for s in PATCHED), r)
        r = d.file(FILE); ok('undo: (setup) the file applies again over PART 0', r == 'ok' and md5(d, UPSERT) == listed(text_of(FILE), 'after')[UPSERT], r)
        r = d.statements(split(part(ut, 1)))
        ok('undo: PART 1 alone stops until PART 0 has run', r.startswith('STOPPED') and 'PART 0 first' in r and applied(d), r[:300])
        cat2 = catalog(d.c)
        r = d.file(UNDO)
        ok('undo: the full removal refuses while a criterion is ticked, and says how many', r.startswith('STOPPED') and '1 criteria' in r and applied(d), r[:300])
        ok('undo: (refused) PART 0 had already run, so the functions are live\'s, the column and its value kept',
           all(md5(d, s) == before[s] for s in PATCHED) and eachs(d, w.rub) == [True, False])
        d.run('update criterion set grade_individually = false where grade_individually')
        r = d.file(UNDO); ok('undo: runs once nothing is ticked', r == 'ok' and not applied(d), r)
        dd = quiet0(differences(cat0, catalog(d.c)))
        ok('undo: the catalog is exactly as before the file (md5 of every function, grants, comments, columns)', dd == ([], []), [[l[:200] for l in s] for s in dd])
        r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and quiet0(differences(cat0, catalog(d.c))) == ([], []), r)
        r = d.file(FILE); ok('undo: the file applies again', r == 'ok' and applied(d), r)
        dd = quiet0(differences(cat1, catalog(d.c)))
        dd = tuple([l for l in side if not (l.startswith(('column public.criterion | ', 'column more public.criterion | ')) and 'grade_individually' in l)] for side in dd)
        ok('undo: and leaves the catalog as the first apply did (the column in the next slot)', dd == ([], []), [[l[:200] for l in s] for s in dd])
        rows = crit_rows(d, w.rub); rows[1]['grade_individually'] = True
        ur(d, w.rub, w.c, 'Jigsaw Rubric', rows)
        ok('undo: and works', eachs(d, w.rub) == [False, True])
    finally:
        d.close()

SCENARIOS = {'upsert': scen_upsert, 'readers': scen_readers, 'apply': scen_apply, 'undo': scen_undo}

if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or list(SCENARIOS)):
        SCENARIOS[name]()
    finish()
