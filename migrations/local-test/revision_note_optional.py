"""What to Fix may be empty: migrations/2026120601_revision_note_optional.sql on a database rebuilt from the repo and
proved equal to the baseline (scripts/db-rebuild.mjs --check; sections/2026-12-06-revision-note-optional.md).

    PGPORT=<port> PGDATABASE=<db> python3 revision_note_optional.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 revision_note_optional.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 revision_note_optional.py write read     or some
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here,
taken back to before the file by its undo when the template already has it (migrations/baseline/ is kept as live
will be after the apply). Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  before    without the file an empty note is refused three ways: return_for_revision, set_revision_request (22023)
            and the table's check (23514).
  write     return_for_revision: '' and a note of spaces are taken and stored as ''; a note keeps its words, trimmed
            of the spaces at its ends; 2000 characters taken, 2001 refused, 2001 that trim to 2000 taken; a missing
            what_to_fix, null, a number, a list and an object refused (22023) with nothing written. set_revision_request:
            a note made empty, blank, given words again; 2001 refused; null refused; a patch without what_to_fix
            leaves an empty note empty. The same key twice answers once. Another teacher's student, and another
            teacher's request, are not found. The table takes '' and refuses 2001 characters straight.
  read      the teacher's list_course_feedback and the student page's feedback route and _rec_revision send an empty
            note as "" (a string, not null), next to a note with words.
  released  what the app in teachers' browsers sends today (a note with words, then a changed note and day) answers
            and writes the same rows with and without the file.
  apply     each guard stops with the catalog unchanged (a patched function changed, a second function of the name,
            the check changed, the check missing); only the check and the two functions change; no row changes; the
            header's md5s; a second run changes nothing; the fingerprints, pre-check and post-check files; plain
            ASCII, no backslash, size.
  undo      PART 1 alone stops until PART 0 has run; PART 0 puts both functions back at live's md5s and grants,
            keeping every row (an empty note stays), and an empty note is refused again; PART 1 refuses while a note
            is empty, then (the note given words) puts live's check back; the catalog as before the file; a second
            run; the file applies again after it.
  collations On ICU en-US and on C: pre-check, apply, second run, post-check, an empty note, undo, apply again; the
            same md5s and post-check rows under both.
"""
import json, os, re, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of, KEY_ID
from catalog import catalog, differences, row_checksums, table_columns
import student_writing  # gives Db.verify the hashed device token of 2026112401
import quizzes_student as qs
from quizzes_student import T, S, A, B

FILE = '../2026120601_revision_note_optional.sql'
UNDO = 'revision-note-optional-undo.sql'
PRE = 'revision-note-optional-live-precheck.sql'
POST = 'revision-note-optional-live-postcheck.sql'
FPS = 'revision-note-optional-live-fingerprints.sql'

PATCHED = ['public.return_for_revision(uuid,uuid,jsonb,uuid)', 'public.set_revision_request(uuid,jsonb,uuid)']
READERS = ['public._revision_json(uuid)', 'public.list_course_feedback(uuid)', 'student_submit._rec_revision(uuid,uuid)',
           'student_submit._rec_state(uuid,uuid,uuid[],jsonb)', 'student_submit.feedback(text,uuid,text)']
OLD_CHECK = 'CHECK (((char_length(what_to_fix) >= 1) AND (char_length(what_to_fix) <= 2000)))'
NEW_CHECK = 'CHECK ((char_length(what_to_fix) <= 2000))'

def md5(d, sig): return d.one('select md5(pg_get_functiondef(to_regprocedure(:s)))', s=sig)
def check_def(d):
    return d.one("select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.revision_request'::regclass "
                 "and conname = 'revision_request_what_to_fix_check'")
def applied(d): return check_def(d) == NEW_CHECK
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
    """(sqlstate, message) of a call that must fail, or None if it did not."""
    try:
        fn(); return None
    except Exception as e:
        a = e.args[0] if e.args and isinstance(e.args[0], dict) else {}
        return (a.get('C'), a.get('M'))
def quiet(diff):
    gone, came = ([l for l in side if not l.startswith(('depends', 'dropped columns'))] for side in diff)
    return [l for l in gone if l not in came], [l for l in came if l not in gone]

# == The md5 lists the files carry ==
def scen_fingerprints():
    d = Db('rno_fp')
    try:
        if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
        before = {s: md5(d, s) for s in PATCHED}
        readers = {s: md5(d, s) for s in READERS}
        missing = [s for s, v in list(before.items()) + list(readers.items()) if v is None]
        if missing: sys.exit('not on the template: %s' % missing)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'replaces', [tup(s, before[s], before[s]) for s in PATCHED])
        text = put_list(text, 'after', [tup(s, '-') for s in PATCHED])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in PATCHED}
        text = put_list(text, 'replaces', [tup(s, before[s], after[s]) for s in PATCHED])
        text = put_list(text, 'after', [tup(s, after[s]) for s in PATCHED])
        open(path, 'w').write(text)
        for fn, name, rows in ((FPS, 'live', list(before.items()) + list(readers.items())), (PRE, 'precheck', list(before.items())),
                               (POST, 'postcheck', [(s, after[s]) for s in PATCHED])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', [tup(s, before[s], after[s]) for s in PATCHED])
        t = put_list(t, 'undo-live', [tup(s, before[s]) for s in PATCHED])
        open(p, 'w').write(t)
        print('written: %s' % {s: (before[s], after[s]) for s in PATCHED})
    finally:
        d.close()

# == The world ==
class W: pass
def world(tag, with_file=True, template=None):
    """Teacher A: Science 8 (student page on; Cece and Dev with cards), two pieces, Essay and Lab. Teacher B: Bravo 10
    with Bea and B Essay."""
    d = Db('rno_' + tag, template)
    w = W(); w.d = d
    if applied(d):
        r = d.file(UNDO)
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: %s' % r)
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def enrol(c, first, uid=A):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                     uid, c=c, f=first)['enrollment_id'])
    w.c = course('Science 8'); w.cb = course('Bravo 10', B)
    d.run("update course set student_page_enabled = true, send_work = true where id = any (:ids)", ids=[w.c, w.cb])
    w.cece, w.dev = enrol(w.c, 'Cece'), enrol(w.c, 'Dev'); w.bea = enrol(w.cb, 'Bea', B)
    w.tok = {}
    for e in (w.cece, w.dev):
        code, _pw, _row = d.make(e, w.c, A)
        w.tok[e] = student_writing.sign_in(d, code)
    w.a = str(T(d, "create_assessment(:c, 'Essay')", c=w.c))
    w.lab = str(T(d, "create_assessment(:c, 'Lab')", c=w.c))
    w.ab = str(T(d, "create_assessment(:c, 'B Essay')", B, c=w.cb))
    if qs.NONSUPER:
        flags = qs.as_live_postgres(d)
        ok('(setup %s) every later statement is a role that is not a superuser, as live\'s postgres' % tag, flags == 'falsetruetrue', flags)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def RET(w, req, a=None, e=None, uid=A, key=None):
    """return_for_revision as the app calls it; req is sent as JSON text, or a raw JSON string when it is a str."""
    body = req if isinstance(req, str) else json.dumps(req)
    return T(w.d, 'return_for_revision(cast(:a as uuid), cast(:e as uuid), cast(:r as jsonb), cast(:k as uuid))', uid,
             a=a or w.a, e=e or w.cece, r=body, k=key or qs.u4())
def SET(w, rid, patch, uid=A, key=None):
    body = patch if isinstance(patch, str) else json.dumps(patch)
    return T(w.d, 'set_revision_request(cast(:r as uuid), cast(:p as jsonb), cast(:k as uuid))', uid, r=rid, p=body, k=key or qs.u4())
def note(w, a=None, e=None):
    r = w.d.all("select what_to_fix from revision_request where assessment_id = :a and enrollment_id = :e and state = 'open'",
                a=a or w.a, e=e or w.cece)
    return r[0][0] if r else None
def count(w): return w.d.one('select count(*) from revision_request')
def rows(w):
    """Every request by student and piece, without ids and times (two copies' ids differ)."""
    return w.d.all("select st.first_name || '/' || a.title, r.state, r.what_to_fix, r.revise_by::text, r.criterion_ids::text, r.keep_grade, "
                   "r.first_version from revision_request r join enrollment e on e.id = r.enrollment_id join student st on st.id = e.student_id "
                   "join assessment a on a.id = r.assessment_id order by st.first_name || '/' || a.title collate \"C\"")
def cancel(w, rid): T(w.d, 'cancel_revision(cast(:r as uuid), gen_random_uuid())', r=rid)

# == before ==
def scen_before():
    w = world('before', with_file=False); d = w.d
    e = refused(lambda: RET(w, {'what_to_fix': ''}))
    ok('before: return_for_revision refuses an empty note (22023)', e == ('22023', 'what_to_fix must be 1 to 2000 characters'), e)
    r = RET(w, {'what_to_fix': 'Add a conclusion.'})
    e = refused(lambda: SET(w, r['request']['id'], {'what_to_fix': ''}))
    ok('before: set_revision_request refuses an empty note (22023)', e == ('22023', 'what_to_fix must be 1 to 2000 characters'), e)
    e = refused(lambda: d.run("update revision_request set what_to_fix = ''"))
    ok("before: the table's check refuses an empty note (23514)", e is not None and e[0] == '23514', e)
    d.close()

# == write ==
def scen_write():
    w = world('write'); d = w.d
    r = RET(w, {'what_to_fix': ''})
    ok('write: return_for_revision takes an empty note (made)', r.get('result') == 'made' and r['request']['what_to_fix'] == '', r)
    ok("write: stored as '' (not null)", note(w) == '', note(w))
    cancel(w, r['request']['id'])
    r = RET(w, {'what_to_fix': '    ', 'revise_by': '2027-01-15'})
    ok("write: a note of spaces is stored as ''", r.get('result') == 'made' and note(w) == '', (r, note(w)))
    rid = r['request']['id']
    r = SET(w, rid, {'what_to_fix': '  Add a conclusion.  '})
    ok('write: set_revision_request gives it words, trimmed at both ends', r.get('result') == 'saved' and note(w) == 'Add a conclusion.', (r, note(w)))
    r = SET(w, rid, {'what_to_fix': ''})
    ok('write: set_revision_request makes a note empty', r.get('result') == 'saved' and note(w) == '' and r['request']['what_to_fix'] == '', (r, note(w)))
    SET(w, rid, {'what_to_fix': 'x'}); r = SET(w, rid, {'what_to_fix': '   '})
    ok('write: and a note of spaces empty', note(w) == '', (r, note(w)))
    r = SET(w, rid, {'revise_by': '2027-02-01'})
    ok('write: a patch without what_to_fix leaves an empty note empty', note(w) == ''
       and d.one('select revise_by::text from revision_request where id = :r', r=rid) == '2027-02-01', note(w))
    for bad, label in (('x' * 2001, '2001 characters'), (None, 'null'), (5, 'a number'), (['a'], 'a list')):
        e = refused(lambda: SET(w, rid, {'what_to_fix': bad}))
        ok('write: set_revision_request refuses %s (22023)' % label, e is not None and e[0] == '22023', e)
    ok('write: the refused patches left the note as it was', note(w) == '')
    r = SET(w, rid, {'what_to_fix': 'y' * 2000})
    ok('write: set_revision_request takes 2000 characters', note(w) == 'y' * 2000, r)
    cancel(w, rid)
    r = RET(w, {'what_to_fix': 'z' * 2000})
    ok('write: return_for_revision takes 2000 characters', r.get('result') == 'made' and note(w) == 'z' * 2000)
    cancel(w, r['request']['id'])
    r = RET(w, {'what_to_fix': ' ' + 'z' * 2000 + ' '})
    ok('write: 2002 characters that trim to 2000 are taken, trimmed', r.get('result') == 'made' and note(w) == 'z' * 2000)
    cancel(w, r['request']['id'])
    n0 = count(w)
    for bad, label in (({'what_to_fix': 'z' * 2001}, '2001 characters'), ({}, 'no what_to_fix'), ({'what_to_fix': None}, 'null'),
                       ({'what_to_fix': 7}, 'a number'), ({'what_to_fix': ['a']}, 'a list'), ({'what_to_fix': {'t': 'a'}}, 'an object'),
                       ({'what_to_fix': '', 'colour': 'red'}, 'an unknown field beside an empty note')):
        e = refused(lambda: RET(w, bad))
        ok('write: return_for_revision refuses %s (22023)' % label, e is not None and e[0] == '22023', e)
    e = refused(lambda: RET(w, {'what_to_fix': 'z' * 2001}))
    ok('write: and says why', e == ('22023', 'what_to_fix must be text of at most 2000 characters'), e)
    ok('write: the refused calls wrote nothing', count(w) == n0)
    key = qs.u4()
    r1 = RET(w, {'what_to_fix': ''}, e=w.dev, key=key); r2 = RET(w, {'what_to_fix': ''}, e=w.dev, key=key)
    ok('write: the same key twice answers once (one request)', r1 == r2 and d.one("select count(*) from revision_request where enrollment_id = :e and state = 'open'", e=w.dev) == 1, (r1, r2))
    r = RET(w, {'what_to_fix': ''}, e=w.dev)
    ok('write: a second request while one is open answers already_open', r.get('result') == 'already_open', r)
    e = refused(lambda: RET(w, {'what_to_fix': ''}, a=w.ab, e=w.bea))
    ok("write: another teacher's student is not found (P0002)", e is not None and e[0] == 'P0002', e)
    rb = RET(w, {'what_to_fix': 'Bea, label it.'}, a=w.ab, e=w.bea, uid=B)
    e = refused(lambda: SET(w, rb['request']['id'], {'what_to_fix': ''}))
    ok("write: another teacher's request is not found, and keeps its note", e is not None and e[0] == 'P0002'
       and note(w, a=w.ab, e=w.bea) == 'Bea, label it.', e)
    e = refused(lambda: d.role('anon', "select return_for_revision(cast(:a as uuid), cast(:e as uuid), '{\"what_to_fix\": \"\"}'::jsonb, null)", a=w.a, e=w.cece))
    ok('write: a visitor (anon) may not run it', e is not None, e)
    e = refused(lambda: d.run("update revision_request set what_to_fix = repeat('w', 2001) where id = :r", r=rb['request']['id']))
    ok("write: the table's check refuses 2001 characters straight (23514)", e is not None and e[0] == '23514', e)
    d.run("update revision_request set what_to_fix = '' where id = :r", r=rb['request']['id'])
    ok("write: the table takes '' straight", note(w, a=w.ab, e=w.bea) == '')
    d.close()

# == read ==
def scen_read():
    w = world('read'); d = w.d
    RET(w, {'what_to_fix': ''})
    RET(w, {'what_to_fix': 'Label the diagram.'}, a=w.lab)
    f = T(d, 'list_course_feedback(:c)', c=w.c)
    revs = {x['assessment_id']: x for x in f['revisions']}
    ok("read: the teacher's list sends the empty note as \"\"", revs[w.a]['what_to_fix'] == '' and revs[w.lab]['what_to_fix'] == 'Label the diagram.', revs)
    fb = S(d, "student_submit.feedback(:t, :e, 'ip')", t=w.tok[w.cece], e=w.cece)
    txt = json.dumps(fb)
    ok("read: the student's feedback route sends it as \"\" (a string, not null)", '"what_to_fix": ""' in txt and '"what_to_fix": "Label the diagram."' in txt
       and '"what_to_fix": null' not in txt, txt[:800])
    # An inner function no client role may run (the recording routes call it): read as its owner.
    rv = d.one('select student_submit._rec_revision(cast(:e as uuid), cast(:a as uuid))', e=w.cece, a=w.a)
    ok('read: _rec_revision (read by the recording routes) sends it as ""', rv is not None and rv['what_to_fix'] == '' and rv['state'] == 'open', rv)
    d.close()

# == released ==
def scen_released():
    """What the app in teachers' browsers sends today, on a copy without the file and on one with it."""
    seen = {}
    for tag, with_file in (('rel_before', False), ('rel_after', True)):
        w = world(tag, with_file=with_file); d = w.d
        r1 = RET(w, {'what_to_fix': 'Add a conclusion.', 'revise_by': '2027-01-15', 'criterion_ids': [], 'keep_grade': True})
        r2 = SET(w, r1['request']['id'], {'what_to_fix': 'Add a conclusion and a title.', 'revise_by': '2027-01-20'})
        r3 = RET(w, {'what_to_fix': ' Label it. '}, a=w.lab, e=w.dev)
        seen[tag] = ([r1['result'], r2['result'], r3['result']], rows(w))
        ok('released (%s): each call answers as it did' % tag, seen[tag][0] == ['made', 'saved', 'made'], seen[tag][0])
        d.close()
    ok('released: the same rows with and without the file', seen['rel_before'][1] == seen['rel_after'][1], seen)

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    RET(w, {'what_to_fix': 'Add a conclusion.'}); RET(w, {'what_to_fix': 'Label it.'}, a=w.lab, e=w.dev)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only count rows', r == 'ok' and pre and all(x[0].startswith('count: ') for x in pre), pre)
    r = d.file(FPS)
    ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, setup, undo_sql):
        d.run(setup)
        c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r)
        d.run(undo_sql)
    for sig in PATCHED:
        defn = d.one("select pg_get_functiondef(to_regprocedure(:s))", s=sig)
        stops('%s changed' % sig, defn.replace("using errcode = '22023';", "using errcode =  '22023';", 1), defn)
    stops('a second return_for_revision', 'create function public.return_for_revision(uuid) returns int language sql as $$ select 1 $$',
          'drop function public.return_for_revision(uuid)')
    stops('the check changed', 'alter table public.revision_request drop constraint revision_request_what_to_fix_check; '
          'alter table public.revision_request add constraint revision_request_what_to_fix_check check (char_length(what_to_fix) between 1 and 1000)',
          'alter table public.revision_request drop constraint revision_request_what_to_fix_check; '
          'alter table public.revision_request add constraint revision_request_what_to_fix_check check (char_length(what_to_fix) between 1 and 2000)')
    stops('the check missing', 'alter table public.revision_request drop constraint revision_request_what_to_fix_check',
          'alter table public.revision_request add constraint revision_request_what_to_fix_check check (char_length(what_to_fix) between 1 and 2000)')
    ok('apply: after the stops the catalog is as it was', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    cat1 = catalog(d.c)
    gone, came = quiet(differences(cat0, cat1))
    names = ('revision_request_what_to_fix_check', 'return_for_revision', 'set_revision_request')
    ok('apply: only what the header names changes', gone and came and all(any(n in l for n in names) for l in gone + came),
       [l for l in gone + came if not any(n in l for n in names)] or (gone, came))
    ok('apply: the check is 0 to 2000 characters', check_def(d) == NEW_CHECK, check_def(d))
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes (every table)', all(rows1[k] == rows0[k] for k in rows0), [k for k in rows0 if rows1.get(k) != rows0[k]])
    hdr = {n: m for n, m in listed(text_of(FILE), 'after')}
    ok("apply: both functions are the header's md5", all(md5(d, s) == hdr[s] for s in PATCHED), {s: md5(d, s) for s in PATCHED})
    ok('apply: the readers are untouched', all(md5(d, s) == v for s, v in listed(text_of(FPS), 'live') if s in READERS))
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
    RET(w, {'what_to_fix': 'Add a conclusion.'}, a=w.lab)
    cat0 = catalog(d.c)
    grants = lambda: d.all("select p.oid::regprocedure::text, a.grantee::regrole::text, a.privilege_type from pg_proc p, aclexplode(p.proacl) a "
                           "where p.oid = any (array[to_regprocedure(:x), to_regprocedure(:y)]) and a.grantee <> 0 order by 1, 2, 3", x=PATCHED[0], y=PATCHED[1])
    grants0 = grants()
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: PART 1 on a database without the file changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(UNDO)
    ok('undo: the whole file on a database without the file changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    before = {s: md5(d, s) for s in PATCHED}
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    rid = RET(w, {'what_to_fix': ''})['request']['id']
    kept = row_checksums(d.c, {'public.revision_request': ['id', 'what_to_fix', 'state', 'revise_by']})
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: PART 1 alone stops until PART 0 has run', r.startswith('STOPPED') and 'PART 0' in r, r)
    r = d.statements(split(part(text_of(UNDO), 0)))
    ok('undo: PART 0 runs', r == 'ok', r)
    ok("undo: PART 0 puts both functions back at live's md5s", all(md5(d, s) == before[s] for s in PATCHED), {s: md5(d, s) for s in PATCHED})
    ok("undo: and their grants are live's", grants() == grants0, (grants0, grants()))
    ok('undo: PART 0 keeps every row (the empty note stays)', row_checksums(d.c, {'public.revision_request': ['id', 'what_to_fix', 'state', 'revise_by']}) == kept
       and note(w) == '')
    e = refused(lambda: RET(w, {'what_to_fix': ''}, e=w.dev))
    ok('undo: after PART 0 an empty note is refused again', e is not None and e[0] == '22023', e)
    e = refused(lambda: SET(w, rid, {'what_to_fix': ''}))
    ok('undo: by set_revision_request too', e is not None and e[0] == '22023', e)
    r = RET(w, {'what_to_fix': 'Fix it.'}, e=w.dev)
    ok('undo: a note with words is still taken', r.get('result') == 'made', r)
    r = d.statements(split(part(text_of(UNDO), 0)))
    ok('undo: PART 0 a second time changes nothing', r == 'ok' and all(md5(d, s) == before[s] for s in PATCHED), r)
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: PART 1 refuses while a note is empty, nothing changed', r.startswith('STOPPED') and 'empty note' in r and check_def(d) == NEW_CHECK, r)
    SET(w, rid, {'what_to_fix': 'See the marks on your pages.'})
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: then PART 1 puts live\'s check back', r == 'ok' and check_def(d) == OLD_CHECK, (r, check_def(d)))
    ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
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
        fp = {s: md5(d, s) for s in PATCHED + READERS}
        rid = RET(w, {'what_to_fix': ''})['request']['id']
        ok('collations %s: an empty note is taken' % tag, note(w) == '')
        SET(w, rid, {'what_to_fix': 'Words.'})
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and not applied(d), r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok' and applied(d), r)
        seen[tag] = (fp, post)
        d.close()
    ok('collations: the fingerprints are the same under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

SCENARIOS = {'before': scen_before, 'write': scen_write, 'read': scen_read, 'released': scen_released, 'apply': scen_apply,
             'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
