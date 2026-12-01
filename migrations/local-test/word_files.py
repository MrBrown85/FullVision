"""Word files: migrations/2026113001_word_files.sql on a database rebuilt from the repo and proved equal to live
(scripts/db-rebuild.mjs --check; README.md, "Word files").

    PGPORT=<port> PGDATABASE=<db> python3 word_files.py            every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 word_files.py new race   or some

The database named by PGDATABASE is only a template, without the file: every scenario runs on its own copy, made
and dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  new       mode new: writing alone handed in by the teacher (sent_by teacher, no pages, the writing whole, the
            class's list carries writing: {chars, start}, the grader's reader reads it); the same key replays and
            makes nothing more; something already in answers already_sent and makes nothing; the student cannot
            Unsend it; the teacher's comments save on it; the teacher's Delete puts it in the student's draft.
  add       mode add: the writing joins the student's photos (same submission, same pages); again is has_writing;
            nothing in is nothing_sent; on paper is on_paper; none of these is remembered; the student's Unsend
            then takes the photos and leaves the writing as the student's draft.
  replace   mode replace: the student's writing goes back to the draft (a newer draft is kept), the photos go
            with the old submission, the teacher's writing takes its place at the same version; nothing in is
            nothing_sent; a revision (version 2) keeps its version.
  refused   a bad body, an empty one, 60,001 characters, over 600,000 bytes, a bad mode (22023); another teacher's
            piece or student, a withdrawn student (P0002); signed out (PT401); a visitor cannot call it; nothing
            is made by any of them.
  race      the teacher's new and the student's send of writing at once, ten times: never two sent at one
            version, never a stuck call; the same key from two devices at once makes one submission.
  apply     a second run changes nothing; each guard stops with the catalog unchanged; only the one function
            and its grants and comment change; plain ASCII, no backslash; the fingerprints file has no rows
            before, the postcheck every row ok after.
  original  the Word file kept: a student's start and finish for their own writing sent in the last two hours
            (another's, an old one, signed out, no writing: refused); a refused file's row goes and its file is
            queued; one ready per submission; past two hours a finish is gone and the expiry queues it; the
            teacher's start, finish and link for their own class only (B: not_found); the grader's reader says
            original_bytes; Unsend, Delete and Keep Photos Until remove it and queue its file; over 20 MB is 22023;
            no signed-in or visiting role can call the five, read the table, or read or write the bucket.
  undo      the undo leaves the catalog exactly as before the file, keeps the writing handed in, refuses while an
            original is kept, and runs twice.
"""
import json, os, sys, threading, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import student_writing as sw
from student_writing import (T, S, J, SAVE, READ, START, PHOTOS, UPLOAD, FINISH, UNSEND, WORK, draft_row, sent_rows, err,
                             words, doc, para, sign_in, HASH, BUCKET, A, B, W)
from card_codes_common import Db, ok, finish, nid, split, text_of, KEY_ID, sqlstate
from catalog import catalog, differences

FILE = '../2026113001_word_files.sql'
UNDO = 'word-files-undo.sql'
FPS = 'word-files-live-fingerprints.sql'
POST = 'word-files-live-postcheck.sql'
FN = 'public.add_student_writing(uuid,uuid,jsonb,text,uuid)'

def there(d): return d.one("select to_regprocedure(:f) is not null", f=FN)

def world(tag, with_file=True):
    """Teacher A: Science 8 (Cece, Dev and Eli with cards; Essay takes photos). Teacher B: Bravo 10 (Bea; B Essay)."""
    d = Db('wf_' + tag)
    if there(d): sys.exit('the template already has add_student_writing: give it a database without the file')
    w = W(); w.d = d
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    d.run("insert into storage.buckets (id, name) values (:b, :b) on conflict do nothing", b=BUCKET)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def enrol(c, first, uid=A):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                     uid, c=c, f=first)['enrollment_id'])
    def piece(c, title, sends, uid=A):
        a = str(T(d, "create_assessment(:c, :t)", uid, c=c, t=title))
        d.run('update assessment set students_send = :s where id = :a', s=sends, a=a)
        return a
    w.c = course('Science 8'); w.cb = course('Bravo 10', B)
    d.run("update course set student_page_enabled = true, send_work = true where id = any (:ids)", ids=[w.c, w.cb])
    w.cece, w.dev, w.eli = (enrol(w.c, n) for n in ('Cece', 'Dev', 'Eli'))
    w.bea = enrol(w.cb, 'Bea', B)
    w.card = {}; w.tok = {}
    for e, c, uid in ((w.cece, w.c, A), (w.dev, w.c, A), (w.eli, w.c, A), (w.bea, w.cb, B)):
        code, _pw, _row = d.make(e, c, uid)
        w.card[e] = code
        w.tok[e] = sign_in(d, code)
    w.a = piece(w.c, 'Essay', 'photos')
    w.ab = piece(w.cb, 'B Essay', 'photos', B)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def ADD(w, body, mode='new', e=None, a=None, key=None, uid=A):
    return T(w.d, "add_student_writing(:a, :e, :b::text::jsonb, :m, :k)", uid, a=a or w.a, e=e or w.cece,
             b=J(body), m=mode, k=key or nid())
def photos_in(w, e, pages=1):
    r = PHOTOS(w, pages, e=e); assert r['ok'], r
    UPLOAD(w, r['files']); f = FINISH(w, r['submission_id'], r['files'], e=e); assert f['ok'], f
    return r['submission_id']
def words_in(w, text, e):
    cur = draft_row(w, e)
    rev = SAVE(w, words(text), cur[0] if cur else 0, e=e)['rev']
    r = START(w, rev, e=e); assert r['ok'], r
    return r['submission_id']
def subs(w): return w.d.one('select count(*) from submission')

# == new ==
def scen_new():
    w = world('new'); d = w.d
    body = doc(para('A Letter From the Home Front', t='h1'), para('Dear Thomas, the ', {'x': 'factory', 'b': True}, ' is loud.'))
    key = nid()
    r = ADD(w, body, key=key)
    rows = sent_rows(w)
    ok('new: handed in, one sent submission holding the writing and no pages',
       r['result'] == 'sent' and len(rows) == 1 and rows[0][2] == 0 and json.loads(rows[0][3]) == body, (r, rows))
    sub = rows[0][0]
    ok('new: sent by the teacher, version 1, not on paper',
       d.all('select sent_by, version, on_paper, state from submission where id = :s', s=sub) == [['teacher', 1, False, 'sent']])
    ok('new: the answer carries writing {chars, start} as the class list does',
       r['submission']['writing']['chars'] == len('A Letter From the Home Front\nDear Thomas, the factory is loud.')
       and r['submission']['writing']['start'].startswith('A Letter From the Home Front'), r['submission'].get('writing'))
    ok('new: draft_rev is empty (it came from no draft)', d.one('select draft_rev from submission_writing where submission_id = :s', s=sub) is None)
    g = T(d, 'get_submission_writing(:s)', s=sub)
    ok("new: the grader's reader reads it", g['body'] == body and g['comments'] == [], g)
    n = subs(w)
    again = ADD(w, body, key=key)
    ok('new: the same key replays the answer and makes nothing', again == r and subs(w) == n, (again, subs(w)))
    other = ADD(w, words('Something else'))
    ok('new: with work in, already_sent and nothing made', other['result'] == 'already_sent' and subs(w) == n, other)
    u = UNSEND(w)
    ok("new: the student cannot Unsend the teacher's work", not u.get('ok') or not u.get('unsent'), u)
    ok('new: and it is still in', len(sent_rows(w)) == 1)
    c = T(d, "save_writing_comments(:s, :c::text::jsonb, 0, gen_random_uuid())", s=sub, c=J([{'id': 'c1', 'start': 0, 'end': 8, 'text': 'Strong title'}]))
    ok("new: the teacher's comments save on it", c and c.get('result', c.get('ok')) not in (None, False, 'changed'), c)
    x = T(d, 'delete_submission(:s, gen_random_uuid())', s=sub)
    ok("new: the teacher's Delete removes it", x['deleted'] and sent_rows(w) == [], x)
    ok("new: and puts the writing in the student's draft (2026112702's rule for every removal)",
       draft_row(w) is not None and draft_row(w)[2] == body, draft_row(w))
    ok('new: another student is untouched', sent_rows(w, e=w.dev) == [] and draft_row(w, e=w.dev) is None)
    d.close()

# == add ==
def scen_add():
    w = world('add'); d = w.d
    sub = photos_in(w, w.cece, 2)
    r = ADD(w, words('The words that go with my photos'), 'add')
    rows = sent_rows(w)
    ok('add: the writing joins the photos: the same submission, both pages kept',
       r['result'] == 'sent' and rows == [[sub, 1, 2, json.dumps(words('The words that go with my photos'), separators=(', ', ': '))]]
       or (len(rows) == 1 and rows[0][0] == sub and rows[0][2] == 2 and json.loads(rows[0][3]) == words('The words that go with my photos')), (r, rows))
    ok('add: still sent by the student', d.one('select sent_by from submission where id = :s', s=sub) == 'student')
    n = subs(w)
    again = ADD(w, words('Other words'), 'add')
    ok('add: again is has_writing, nothing changed',
       again['result'] == 'has_writing' and json.loads(sent_rows(w)[0][3]) == words('The words that go with my photos') and subs(w) == n, again)
    ok('add: nothing in is nothing_sent', ADD(w, words('x'), 'add', e=w.dev)['result'] == 'nothing_sent')
    T(d, "mark_handed_in_paper(:a, array[:e]::uuid[], gen_random_uuid())", a=w.a, e=w.eli)
    p = ADD(w, words('x'), 'add', e=w.eli)
    ok('add: on paper is on_paper', p['result'] == 'on_paper', p)
    k = nid()
    first = ADD(w, words('x'), 'add', e=w.dev, key=k)
    photos_in(w, w.dev)
    later = ADD(w, words('Now it goes'), 'add', e=w.dev, key=k)
    ok('add: an answer that is not sent is not remembered: the same key goes once the work is in',
       first['result'] == 'nothing_sent' and later['result'] == 'sent', (first, later))
    u = UNSEND(w)
    ok("add: the student's Unsend takes the photos", u.get('ok') and sent_rows(w) == [], u)
    ok("add: and leaves the writing as the student's draft", draft_row(w)[2] == words('The words that go with my photos'), draft_row(w))
    d.close()

# == replace ==
def scen_replace():
    w = world('replace'); d = w.d
    words_in(w, 'My own first try', w.cece)
    SAVE(w, words('A newer draft'), 0, e=w.cece)
    r = ADD(w, words("The teacher's copy"), 'replace')
    rows = sent_rows(w)
    ok("replace: the teacher's writing takes the place of the student's, at version 1",
       r['result'] == 'sent' and len(rows) == 1 and rows[0][1] == 1 and json.loads(rows[0][3]) == words("The teacher's copy"), (r, rows))
    ok("replace: and is the teacher's now", d.one('select sent_by from submission where id = :s', s=rows[0][0]) == 'teacher')
    ok("replace: the student's newer draft is kept", draft_row(w)[2] == words('A newer draft'), draft_row(w))
    words_in(w, 'Sent, no draft after', w.dev)
    ADD(w, words('Replaced'), 'replace', e=w.dev)
    ok("replace: with no newer draft, the student's writing becomes the draft", draft_row(w, e=w.dev)[2] == words('Sent, no draft after'))
    old = photos_in(w, w.eli, 3)
    ADD(w, words('Instead of the scan'), 'replace', e=w.eli)
    rows = sent_rows(w, e=w.eli)
    ok('replace: photos go with the old submission', len(rows) == 1 and rows[0][2] == 0 and rows[0][0] != old
       and d.one('select count(*) from submission_file f where f.submission_id = :s', s=old) == 0, rows)
    q = d.one("select count(*) from information_schema.tables where table_name = 'work_removal'")
    if q:
        ok("replace: the old photos are queued for removal from storage, as Replace Them's are",
           d.one('select count(*) from work_removal') >= 3, d.all('select * from work_removal limit 3'))
    ok('replace: nothing in is nothing_sent', ADD(w, words('x'), 'replace', e=w.dev, a=w.a)['result'] == 'sent'
       and ADD(w, words('x'), 'replace', e=w.bea, a=w.ab, uid=B)['result'] == 'nothing_sent')
    # a revision keeps its version
    d.run("update submission set version = 2 where enrollment_id = :e and assessment_id = :a and state = 'sent'", e=w.cece, a=w.a)
    ADD(w, words('Revision copy'), 'replace')
    ok('replace: a revision (version 2) keeps its version', [r[1] for r in sent_rows(w)] == [2], sent_rows(w))
    d.close()

# == refused ==
def scen_refused():
    w = world('refused'); d = w.d
    n = subs(w)
    def code(fn): e = err(fn); return e[1] if e else None
    ok('refused: a body the rule refuses (22023)', code(lambda: ADD(w, {'v': 1, 'blocks': [{'t': 'p', 'c': [{'x': 'x', 'q': 1}]}]})) == '22023')
    ok('refused: HTML instead of writing (22023)', code(lambda: ADD(w, '<p>hi</p>')) == '22023')
    ok('refused: empty writing (22023)', code(lambda: ADD(w, doc())) == '22023')
    ok('refused: 60,001 characters (22023)', code(lambda: ADD(w, doc(para('a' * 30000), para('b' * 30000)))) == '22023')
    fits = ADD(w, doc(para('a' * 30000), para('b' * 29999)), e=w.dev)
    ok('refused: 60,000 characters exactly fits', fits['result'] == 'sent', fits)
    ok('refused: a bad mode (22023)', code(lambda: ADD(w, words('x'), 'append')) == '22023')
    ok("refused: another teacher's piece (P0002)", code(lambda: ADD(w, words('x'), a=w.ab)) == 'P0002')
    ok("refused: another teacher's student (P0002)", code(lambda: ADD(w, words('x'), e=w.bea)) == 'P0002')
    ok("refused: teacher B on A's piece (P0002)", code(lambda: ADD(w, words('x'), uid=B)) == 'P0002')
    d.run('update enrollment set withdrawn_at = now() where id = :e', e=w.eli)
    ok('refused: a withdrawn student (P0002)', code(lambda: ADD(w, words('x'), e=w.eli)) == 'P0002')
    ok('refused: signed out (PT401)', code(lambda: ADD(w, words('x'), uid='')) == 'PT401')
    e = err(lambda: d.role('anon', "select add_student_writing(:a, :e, '{}'::jsonb, 'new', null)", a=w.a, e=w.cece))
    ok('refused: a visitor cannot call it (42501)', e and e[1] == '42501', e)
    ok('refused: nothing made by any of them', subs(w) == n + 1, subs(w))
    d.close()

# == race ==
def scen_race():
    w = world('race'); d = w.d
    stuck = []; errors = []
    for i in range(10):
        e = [w.cece, w.dev, w.eli][i % 3]
        d.run('delete from writing_draft'); d.run('delete from submission where enrollment_id = :e', e=e)
        tok = w.tok[e]
        rev = SAVE(w, words('Student %d' % i), 0, e=e)['rev']
        def student():
            c = Db.__new__(Db); c.name = d.name; c.c = d.other(); c.in_tx = False
            t0 = time.time()
            try:
                S(c, "student_submit.writing_start(:t, :e, :a, 'new', '[]'::jsonb, :r, null, null, :q, 'ip')", t=tok, e=e, a=w.a, r=rev, q=nid())
            except Exception as x: errors.append(('student', str(x)[:200]))
            if time.time() - t0 > 20: stuck.append('student')
            c.c.close()
        def teacher():
            c = Db.__new__(Db); c.name = d.name; c.c = d.other(); c.in_tx = False
            t0 = time.time()
            try:
                T(c, "add_student_writing(:a, :e, :b::text::jsonb, 'new', gen_random_uuid())", a=w.a, e=e, b=J(words('Teacher %d' % i)))
            except Exception as x: errors.append(('teacher', str(x)[:200]))
            if time.time() - t0 > 20: stuck.append('teacher')
            c.c.close()
        ts = [threading.Thread(target=f) for f in (student, teacher)]
        [t.start() for t in ts]; [t.join(30) for t in ts]
        rows = sent_rows(w, e=e)
        if len(rows) != 1: errors.append(('rows', i, rows))
    ok('race: the teacher and the student at once, ten times: one sent each time, no error, nothing stuck',
       not errors and not stuck, (errors[:3], stuck))
    d.run('delete from submission where enrollment_id = :e', e=w.cece)
    key = nid(); out = []
    def same():
        c = Db.__new__(Db); c.name = d.name; c.c = d.other(); c.in_tx = False
        out.append(T(c, "add_student_writing(:a, :e, :b::text::jsonb, 'new', :k)", a=w.a, e=w.cece, b=J(words('Twice')), k=key))
        c.c.close()
    ts = [threading.Thread(target=same) for _ in range(2)]
    [t.start() for t in ts]; [t.join(30) for t in ts]
    ok('race: the same key from two devices at once: one submission, the same answer twice',
       len(sent_rows(w)) == 1 and len(out) == 2 and out[0] == out[1], (out, sent_rows(w)))
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    r = d.file(FPS)
    ok('apply: the fingerprints file has no rows before', r == 'ok' and d.rows == [], (r, d.rows))
    before = catalog(d.c)
    r = d.file(FILE); after = catalog(d.c)
    gone, new = differences(before, after)
    ok('apply: it applies', r == 'ok', r)
    # New objects add rows to pg_depend's shape, the count of comments and (a foreign key) internal triggers.
    counts = lambda l: l.startswith(('depends ', 'comments ', 'internal triggers '))
    mine = ('add_student_writing', 'original', '_work_drop_expired', '_photo_keep_class', 'get_submission_writing', 'work-originals')
    ok('apply: only what the header names changes', all(counts(l) or any(m in l for m in mine[2:5]) for l in gone) and new
       and all(counts(l) or any(m in l for m in mine) for l in new), ([l for l in gone if not counts(l)][:3], [l for l in new if not counts(l) and not any(m in l for m in mine)][:5]))
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == after, r)
    r = d.file(POST)
    ok('apply: the postcheck: every row ok', r == 'ok' and d.rows and all(x[1] is True for x in d.rows), d.rows)
    # each guard stops with nothing changed
    text = text_of(FILE)
    d.file(UNDO); base = catalog(d.c)
    d.run("create or replace function public._writing_back_to_draft(p_submission_id uuid) returns void language sql "
          "security definer set search_path to 'public', 'pg_temp' as $f$ select 1 $f$")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a relied function not as tested: stopped, nothing changed',
       r.startswith('STOPPED') and 'is not the definition' in r and catalog(d.c) == mid, r)
    d.close()
    w = world('apply1', with_file=False); d = w.d
    d.run("insert into storage.buckets (id, name, public) values ('work-originals', 'work-originals', true)")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a public bucket of that name there: stopped, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    d.close()
    w = world('apply2', with_file=False); d = w.d
    d.run("create function public.add_student_writing(uuid, uuid, jsonb, text, uuid) returns jsonb language sql as $f$ select null::jsonb $f$")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: another add_student_writing there: stopped, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    d.run('drop function public.add_student_writing(uuid, uuid, jsonb, text, uuid)')
    d.run("create function public.add_student_writing(uuid, uuid, jsonb) returns jsonb language sql as $f$ select null::jsonb $f$")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: one with other arguments there: stopped, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    ok('apply: plain ASCII, no backslash', all(ord(ch) < 128 for ch in text) and '\\' not in text)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    before = catalog(d.c)
    d.file(FILE)
    ADD(w, words('Kept after the undo'))
    r = d.file(UNDO)
    gone, new = differences(before, catalog(d.c))
    ok('undo: the catalog is exactly as before the file', r == 'ok' and not gone and not new, (r, gone[:3], new[:3]))
    ok('undo: the writing handed in stays, and the grader still reads it',
       len(sent_rows(w)) == 1 and T(d, 'get_submission_writing(:s)', s=sent_rows(w)[0][0])['body'] == words('Kept after the undo'))
    ok('undo: a second run changes nothing', d.file(UNDO) == 'ok' and not any(differences(before, catalog(d.c))))
    ok('undo: the file again', d.file(FILE) == 'ok' and there(d))
    sub = words_in(w, 'With its Word file', w.dev)
    OSTART(w, sub, e=w.dev); OFINISH(w, sub, e=w.dev)
    mid = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: refused while an original is kept, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    d.close()

# == original ==
SHA = 'b' * 64
def OSTART(w, sub, e=None, n=5000, tok=None):
    e = e or w.cece
    return S(w.d, "student_submit.original_start(:t, :e, :s, :n, 'ip')", t=tok or w.tok[e], e=e, s=sub, n=n)
def OFINISH(w, sub, sha=SHA, e=None, n=4800):
    e = e or w.cece
    return S(w.d, "student_submit.original_finish(:t, :e, :s, :n, :h, 'ip')", t=w.tok[e], e=e, s=sub, n=n, h=sha)
def TSTART(w, sub, uid=A, n=6000): return S(w.d, 'student_submit.teacher_original_start(:u, :s, :n)', u=uid, s=sub, n=n)
def TFINISH(w, sub, uid=A, sha=SHA, n=5900): return S(w.d, 'student_submit.teacher_original_finish(:u, :s, :n, :h)', u=uid, s=sub, n=n, h=sha)
def TLINK(w, sub, uid=A): return S(w.d, 'student_submit.teacher_original_link(:u, :s)', u=uid, s=sub)
def orow(w, sub): return w.d.all('select status, bytes, added_by, path from submission_original where submission_id = :s', s=sub)
def queued(w, path): return w.d.one("select count(*) from submission_file_removal where bucket = 'work-originals' and path = :p and not done", p=path)

def scen_original():
    w = world('original'); d = w.d
    sub = words_in(w, 'From my Word file', w.cece)
    r = OSTART(w, sub)
    ok('original: a student starts it for their own writing: the one name to upload to',
       r['ok'] and r['bucket'] == 'work-originals' and r['path'] == '%s/%s.docx' % (w.c, sub), r)
    ok('original: uploading, by the student', orow(w, sub) == [['uploading', 5000, 'student', r['path']]], orow(w, sub))
    f = OFINISH(w, sub)
    ok('original: the finish makes it ready, with the measured size', f['ok'] and orow(w, sub)[0][:2] == ['ready', 4800], (f, orow(w, sub)))
    ok('original: a second start is has_original', OSTART(w, sub)['error'] == 'has_original')
    ok('original: a second finish is answered as done', OFINISH(w, sub)['ok'])
    g = T(d, 'get_submission_writing(:s)', s=sub)
    ok("original: the grader's reader says original_bytes", g['original_bytes'] == 4800, g)
    # refusals for the student
    other = words_in(w, 'Dev writes', w.dev)
    ok("original: another student's submission is not_found", OSTART(w, other)['error'] == 'not_found')
    ok('original: signed out is refused', OSTART(w, sub, tok='x' * 64).get('ok') is False)
    old = words_in(w, 'Old send', w.eli)
    d.run("update submission set sent_at = now() - interval '3 hours' where id = :s", s=old)
    ok('original: writing sent more than two hours ago is not_found', OSTART(w, old, e=w.eli)['error'] == 'not_found')
    e = err(lambda: OSTART(w, other, e=w.dev, n=20971521))
    ok('original: over 20 MB is 22023', e and e[1] == '22023', e)
    # refused bytes
    r = OSTART(w, other, e=w.dev)
    f = OFINISH(w, other, sha=None, e=w.dev)
    ok("original: the edge function refused the bytes: not_word, the row goes and its file is queued",
       f['error'] == 'not_word' and orow(w, other) == [] and queued(w, r['path']) == 1, (f, orow(w, other)))
    # past two hours
    r = OSTART(w, other, e=w.dev)
    d.run("update submission_original set started_at = now() - interval '3 hours' where submission_id = :s", s=other)
    ok('original: a finish past two hours is gone', OFINISH(w, other, e=w.dev)['error'] == 'gone')
    d.one('select _work_drop_expired(:c)', c=w.c)
    ok('original: and the expiry deletes it and queues its file', orow(w, other) == [] and queued(w, r['path']) == 1)
    # the teacher's
    d.run('delete from submission where enrollment_id = :e', e=w.eli)
    tsub = ADD(w, words("Added from a Word file"), e=w.eli)['submission']['id']
    ok("original: teacher B cannot start one in A's class", TSTART(w, tsub, uid=B)['error'] == 'not_found')
    r = TSTART(w, tsub)
    ok("original: the teacher starts one for writing in their class", r['ok'] and orow(w, tsub)[0][2] == 'teacher', (r, orow(w, tsub)))
    ok('original: no link before it is ready', TLINK(w, tsub)['error'] == 'not_found')
    ok("original: teacher B cannot finish it", TFINISH(w, tsub, uid=B)['error'] == 'not_found' and orow(w, tsub)[0][0] == 'uploading')
    ok('original: the teacher finishes it', TFINISH(w, tsub)['ok'] and orow(w, tsub)[0][:2] == ['ready', 5900])
    l = TLINK(w, tsub)
    ok("original: the link: its name, the piece's title and the student's name",
       l['ok'] and l['path'] == '%s/%s.docx' % (w.c, tsub) and l['title'] == 'Essay' and l['first'] == 'Eli', l)
    ok("original: teacher B gets no link", TLINK(w, tsub, uid=B)['error'] == 'not_found')
    d.run('delete from submission where enrollment_id = :e', e=w.dev)
    ps = photos_in(w, w.dev)
    ok('original: no original for photos alone', TSTART(w, ps)['error'] == 'not_found')
    # removals
    path = orow(w, sub)[0][3]
    u = UNSEND(w)
    ok("original: the student's Unsend removes it and queues its file", u.get('ok') and orow(w, sub) == [] and queued(w, path) == 1, u)
    tpath = orow(w, tsub)[0][3]
    x = T(d, 'delete_submission(:s, gen_random_uuid())', s=tsub)
    ok("original: the teacher's Delete removes it and queues its file", x['deleted'] and orow(w, tsub) == [] and queued(w, tpath) == 1)
    ksub = words_in(w, 'Kept a while', w.cece)
    OSTART(w, ksub); OFINISH(w, ksub)
    kpath = orow(w, ksub)[0][3]
    d.run("update submission_original set started_at = now() - interval '400 days' where submission_id = :s", s=ksub)
    d.run("insert into course_opened (course_id, last_opened_at) values (:c, now() - interval '400 days') "
          "on conflict (course_id) do update set last_opened_at = excluded.last_opened_at", c=w.c)
    d.run("update course set created_at = now() - interval '500 days' where id = :c", c=w.c)
    d.one('select _photo_keep_class(:c, now())', c=w.c)
    ok('original: Keep Photos Until removes it with the pages and queues its file', orow(w, ksub) == [] and queued(w, kpath) == 1,
       (orow(w, ksub), queued(w, kpath)))
    ok('original: and the writing stays', len(sent_rows(w)) == 1)
    # roles
    for fn, args in (('student_submit.teacher_original_link', ':s, :s'), ('student_submit.original_start', "'x', :s, :s, 1, 'ip'")):
        e = err(lambda: d.role('authenticated', 'select %s(%s)' % (fn, args), A, s=w.c))
        ok('original: a signed-in teacher cannot call %s (42501)' % fn.split('.')[1], e and e[1] == '42501', e)
    e = err(lambda: d.role('authenticated', 'select count(*) from submission_original', A))
    ok('original: a signed-in teacher cannot read the table', e and e[1] == '42501', e)
    d.run("insert into storage.objects (bucket_id, name, metadata) values ('work-originals', :n, '{}'::jsonb)", n=w.c + '/x.docx')
    for role, uid in (('authenticated', A), ('anon', None)):
        try:
            seen = d.role(role, "select count(*) from storage.objects where bucket_id = 'work-originals'", uid)[0][0]
        except Exception as x:
            seen = 'refused: ' + sqlstate(x)
        ok('original: %s sees nothing in the bucket' % role, seen in (0, 'refused: 42501'), seen)
        e = err(lambda: d.role(role, "insert into storage.objects (bucket_id, name) values ('work-originals', :n)", uid, n=w.c + '/y.docx'))
        ok('original: %s cannot put a file in it' % role, e is not None, e)
    d.close()

SCENARIOS = {'new': scen_new, 'add': scen_add, 'replace': scen_replace, 'refused': scen_refused, 'race': scen_race,
             'original': scen_original, 'apply': scen_apply, 'undo': scen_undo}

if __name__ == '__main__':
    for name in (sys.argv[1:] or list(SCENARIOS)):
        try:
            SCENARIOS[name]()
        except Exception:
            import traceback
            ok('%s: ran to the end' % name, False, traceback.format_exc()[-1500:])
    finish()
