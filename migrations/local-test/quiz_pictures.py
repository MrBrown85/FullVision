"""Picture on a Question: migrations/2026120804_quiz_pictures.sql (T6 of the Quiz Answers Board build) on a database
rebuilt from the repo (scripts/db-rebuild.mjs --check; sections/2026-12-08-quiz-pictures.md).

    PGPORT=<port> PGDATABASE=<db> python3 quiz_pictures.py               every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 quiz_pictures.py fingerprints  write the md5 lists the files carry
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only. A template that already carries this file is taken back
by its undo first.

  teacher    start_quiz_picture_upload, finish_quiz_picture_upload, set_quiz_picture_description and list_quiz_pictures:
             what each answers (the row, its path, bucket and finish_by); a WebP and a JPEG; the description trimmed;
             the same key answers the first reply, the same id again answers the row as it is; refusals (no sign-in,
             another teacher, a piece with no quiz, another quiz's id, a bad id, description, type or size); finish
             before the upload (missing), of a file of another type or size (bad), and ready with the stored size;
             gone for an unknown picture or another teacher's; an id whose file is queued for removal, or already
             removed, refused at either name; the 100 limit; the sweep (an upload past two hours, a
             ready picture no question names a day on; one a question names, an archived one names, or a day not
             yet passed stays).
  storage    the bucket's settings; a teacher writes exactly the one name while it uploads and within two hours, and
             nothing else (another teacher, another id, another extension, another class's folder, another bucket, a
             visitor, a ready picture's name); reads their own and nobody else's; no change or delete; a careless
             policy added later opens nothing; handout-files as before; who may run the policy helpers.
  student    quiz_picture: the one file's path, type, size and description for a ready picture a question names on a
             quiz the student may open; not_found while uploading, not named, named on another quiz, in another class,
             on a Draft, a piece dated ahead, before a Writes Later day (and found on the day), for an unknown id; a
             closed quiz still shows it; a picture named only by an archived question still shows; a bad session gives
             its own error; only the edge function (and fv_student_submit, where it exists) may run it.
  lifecycle  a question's picture taken off, the question deleted, a picture moved between questions in one save, two
             questions sharing one, an archived question keeping it, the quiz removed, the piece deleted, the class
             purged: each picture that goes queues its file once (bucket quiz-pictures, its path), and none that stays;
             a removed picture named again by a later save is never made again at its name;
             the removal worker's two functions see it; a picture row deleted by hand queues it too.
  race       start against save_quiz, against removing the quiz, finish against confirm_quiz, the description against
             save_quiz, each in both orders while another session holds the class's lock: all save (a start after the
             quiz was removed is refused, not deadlocked). Written with the class's lock taken first, start deadlocks
             with removing the quiz (40P01).
  apply      the fingerprint check and the pre-check return no rows; each guard stops with the catalog unchanged (a
             changed function, a name taken, another policy on storage.objects, a bucket with other settings or with a
             file in it); only the table, its triggers, the functions and the policies change; no row but the bucket's;
             the md5s; a second run changes nothing; the post-check; plain ASCII, no backslash.
  undo       PART 0 alone takes start away; the full undo refuses while a picture, a queued file or a stored file is
             left, then leaves the catalog as before the file (the bucket's row stays); a second run and a database
             without the file change nothing; a changed function stops it; the file applies again.
  collations ICU en-US and C: the same md5s, post-check rows and answers.
"""
import json, os, re, sys, threading
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, sqlstate, text_of, split, refused as refused_in
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs
import quiz_returned as qr
import quiz_writes_later as wl
from quizzes_student import T, S, A, B, choice, tf, textq, payload, tsave, Q, SV, SD, u4
from quiz_overrides import md5, put_list, tup, without_final, refused

FILE = '../2026120804_quiz_pictures.sql'
UNDO = 'quiz-pictures-undo.sql'
PRE = 'quiz-pictures-live-precheck.sql'
POST = 'quiz-pictures-live-postcheck.sql'
FPS = 'quiz-pictures-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
BUCKET = 'quiz-pictures'
MAX = 2097152
START = 'public.start_quiz_picture_upload(uuid,uuid,text,text,integer,uuid)'
FINISH = 'public.finish_quiz_picture_upload(uuid,uuid)'
DESC = 'public.set_quiz_picture_description(uuid,text,uuid)'
LIST = 'public.list_quiz_pictures(uuid)'
STUDENT = 'student_submit.quiz_picture(text,uuid,uuid,uuid,text)'
NEW = ['public._quiz_picture_bucket()', 'public._quiz_picture_max_bytes()', 'public._quiz_picture_path(uuid,uuid,uuid,text)',
       'fv_private.quiz_picture_path_parts(text)', 'public._quiz_picture_object(text)', 'public._quiz_picture_description(text)',
       'public._quiz_picture_json(uuid)', 'public._quiz_picture_sweep(uuid)', 'public._quiz_picture_removed()',
       'public._quiz_picture_unlinked()', 'fv_private.quiz_picture_upload_allowed(text)', 'fv_private.quiz_picture_read_allowed(text)',
       START, FINISH, DESC, LIST, STUDENT]
RELIED = ['public.fv_owns_assessment(uuid)', 'public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)',
          'public._grade_return_lock_first(uuid)', 'public._grade_return_lock(uuid)', 'public._work_hold()',
          'public._fv_timezone(text)', 'public._term_last_day(jsonb,date)', 'student_submit._session_class(text,uuid)',
          'student_submit._quiz_window(uuid,uuid,uuid)', 'student_submit._listed(public.assessment,date)',
          'student_submit.removal_batch(integer)', 'student_submit.removal_done(bigint[])']

def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def applied(d): return d.one("select to_regclass('public.quiz_picture') is not null")
def obj(v): return json.loads(v) if isinstance(v, str) else v

def world(tag, with_file=True, template=None):
    """quizzes_student.py's world (Teacher A's Science 8 with Cece, Dev and Eli on their cards, Wes withdrawn; Socials 9
    with Cecily; Teacher B's Bravo 10 with Bea; Science 8's pieces a, a2 (two tries, in order), au, draft, later,
    plain), as live has it (the undo first if the template carries this file), then, if asked, this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('qp_' + tag, with_file=False, template=template)
    finally:
        qs.applied = keep
    d = w.d
    d.run('set search_path = public')
    # What Supabase gives every project: the storage tables open to the API roles (the policies decide), as
    # handout_files.py has it.
    d.run('grant select, insert, update, delete on storage.objects to anon, authenticated, service_role')
    d.run('grant select on storage.buckets to anon, authenticated, service_role')
    if applied(d):
        r = d.file(UNDO); ok('(setup %s) the template has this file: its undo runs first' % tag, r == 'ok' and not applied(d), r)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == The teacher's calls ==
def start(w, a, pid=None, desc='A line graph of plant height.', mime='image/webp', size=1000, key=None, uid=A):
    return T(w.d, 'start_quiz_picture_upload(:a, cast(:p as uuid), :t, :m, cast(:b as int), cast(:k as uuid))', uid,
             a=a, p=pid or u4(), t=desc, m=mime, b=size, k=key)
def fin(w, pid, key=None, uid=A): return T(w.d, 'finish_quiz_picture_upload(cast(:p as uuid), cast(:k as uuid))', uid, p=pid, k=key)
def describe(w, pid, desc, key=None, uid=A):
    return T(w.d, 'set_quiz_picture_description(cast(:p as uuid), :t, cast(:k as uuid))', uid, p=pid, t=desc, k=key)
def pictures(w, a, uid=A): return T(w.d, 'list_quiz_pictures(:a)', uid, a=a)['pictures']
def store(d, path, mime='image/webp', size=1000, bucket=BUCKET):
    d.run("insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', cast(:s as bigint), 'mimetype', cast(:m as text)))",
          b=bucket, n=path, s=size, m=mime)
def ready(w, a, desc='A line graph of plant height.', mime='image/webp', uid=A):
    s = start(w, a, desc=desc, mime=mime, uid=uid); store(w.d, s['path'], mime, 1234)
    f = fin(w, s['id'], uid=uid); assert f['status'] == 'ready', f
    return f
def err(fn):
    r = refused(fn); return r[0] if r else None
def queued(d, path=None):
    """Rows in the removal queue for quiz-pictures (for one path): [(path, reason)]."""
    return [tuple(x) for x in d.all("select path, reason from submission_file_removal where bucket = 'quiz-pictures' "
                                     "and (cast(:p as text) is null or path = :p) order by path collate \"C\"", p=path)]
def rows(d, a=None): return d.one('select count(*) from quiz_picture where cast(:a as uuid) is null or assessment_id = :a', a=a)

# == A quiz's questions, read and saved back (with their bodies) ==
def as_payload(d, a):
    r = T(d, 'list_quiz(:a)', a=a)
    p = {k: r['quiz'][k] for k in qs.SETTINGS}
    p['questions'] = []
    for q in r['questions']:
        x = {'id': q['id'], 'kind': q['kind'], 'prompt': q['prompt'], 'multiple': q['multiple'], 'points': q['points'],
             'tag_id': q['tag_id'], 'key': {k: q['key'][k] for k in ('answer', 'tolerance', 'why')}}
        if q['choices'] is not None: x['choices'] = q['choices']
        if q.get('body'): x['body'] = q['body']
        if q.get('passage_id'): x['passage_id'] = q['passage_id']
        p['questions'].append(x)
    p['updated_at'] = qs.last_read(d, a)
    return p
def save(d, a, p): return T(d, 'save_quiz(:a, cast(:q as jsonb), null)', a=a, q=json.dumps(p))
def name(d, a, pics):
    """Each question i names pics[i] (None: no picture)."""
    p = as_payload(d, a)
    for q, pid in zip(p['questions'], pics):
        b = dict(q.get('body') or {}); b.pop('picture', None)
        if pid: b['picture'] = pid
        if b: q['body'] = b
        else: q.pop('body', None)
    return save(d, a, p)
def SP(w, pid, e=None, a=None, tok=None):
    e = e or w.cece
    return obj(S(w.d, "student_submit.quiz_picture(:t, :e, :a, cast(:p as uuid), 'ip')", t=tok or w.tok.get(e), e=e, a=a or w.a2, p=pid))

# == teacher ==
def scen_teacher():
    w = world('teacher'); d = w.d; a = w.a2
    pid = u4(); key = u4()
    s = start(w, a, pid, desc='  A line graph of plant height.\n', key=key)
    ok('teacher: start answers the row, uploading, with its path, bucket and finish_by',
       s['id'] == pid and s['assessment_id'] == a and s['status'] == 'uploading' and s['mime'] == 'image/webp'
       and s['bytes'] == 1000 and s['bucket'] == BUCKET and s['path'] == '%s/%s/%s.webp' % (w.c, a, pid) and 'finish_by' in s
       and s['description'] == 'A line graph of plant height.', s)
    ok('teacher: the description is kept trimmed', d.one('select description from quiz_picture where id = :p', p=pid) == 'A line graph of plant height.')
    ok('teacher: the same key again answers the first reply', start(w, a, pid, desc='Other', key=key) == s)
    r = start(w, a, pid, desc='Other words')
    ok('teacher: the same id again with a new key answers the row as it is (one row, its first description)',
       r['id'] == pid and r['description'] == 'A line graph of plant height.' and rows(d, a) == 1, r)
    j = start(w, a, mime='image/jpeg')
    ok('teacher: a JPEG is named .jpg', j['path'].endswith('/%s.jpg' % j['id']) and j['mime'] == 'image/jpeg', j)
    ok('teacher: 300 characters of description are taken', start(w, a, desc='x' * 300)['description'] == 'x' * 300)
    for label, kw, want in (
            ('a description of only spaces', dict(desc=' \t\n '), '22023'), ('301 characters', dict(desc='x' * 301), '22023'),
            ('no description', dict(desc=None), '22023'), ('a PNG', dict(mime='image/png'), '22023'),
            ('0 bytes', dict(size=0), '22023'), ('2 MB and one byte', dict(size=MAX + 1), '22023'),
            ('an id that is not version 4', dict(pid='11111111-1111-1111-1111-111111111111'), '22023'),
            ('Teacher B on A\'s quiz', dict(uid=B), 'P0002'), ('no sign-in', dict(uid=''), 'PT401')):
        ok('teacher: start refuses %s' % label, err(lambda: start(w, a, **kw)) == want, err(lambda: start(w, a, **kw)))
    ok('teacher: start refuses a piece with no quiz', err(lambda: start(w, w.plain)) == 'P0002')
    ok('teacher: start refuses another quiz\'s picture id', err(lambda: start(w, w.a, pid)) == 'P0002')
    ok('teacher: start of 2 MB exactly is taken', start(w, a, size=MAX)['bytes'] == MAX)
    # An id made on the device can come back after its picture was removed: never at a name in the removal queue.
    gone = start(w, a); gpid = gone['id']
    d.run('delete from quiz_picture where id = :p', p=gpid)
    ok('teacher: a removed picture\'s file is queued', queued(d, gone['path']) == [(gone['path'], 'quiz_picture_removed')], queued(d))
    ok('teacher: the same id again while its file is queued is refused, and the queue is as it was',
       err(lambda: start(w, a, gpid)) == '22023' and not d.one('select count(*) from quiz_picture where id = :p', p=gpid)
       and queued(d, gone['path']) == [(gone['path'], 'quiz_picture_removed')])
    ok('teacher: nor as a JPEG at the other name', err(lambda: start(w, a, gpid, mime='image/jpeg')) == '22023')
    d.run("update submission_file_removal set removed_at = now(), done = true where bucket = 'quiz-pictures' and path = :n", n=gone['path'])
    ok('teacher: nor once its file is gone (the row done): a new removal would never be queued',
       err(lambda: start(w, a, gpid)) == '22023' and not d.one('select count(*) from quiz_picture where id = :p', p=gpid))
    ok('teacher: a fresh id is still taken', start(w, a)['status'] == 'uploading')
    # finish
    f = fin(w, pid)
    ok('teacher: finish before the upload: still uploading, missing', f['status'] == 'uploading' and f.get('missing') is True, f)
    store(d, s['path'], 'image/webp', 4321)
    k2 = u4(); f = fin(w, pid, k2)
    ok('teacher: finish once stored: ready, bytes the stored size, no finish_by', f['status'] == 'ready' and f['bytes'] == 4321
       and 'finish_by' not in f and 'missing' not in f, f)
    ok('teacher: the same key again answers the first reply', fin(w, pid, k2) == f)
    ok('teacher: finish again with a new key: ready as before', fin(w, pid)['status'] == 'ready')
    b1 = start(w, a); store(d, b1['path'], 'image/jpeg', 100)
    r = fin(w, b1['id']); ok('teacher: a stored file of another type: bad, still uploading', r.get('bad') is True and r['status'] == 'uploading', r)
    b2 = start(w, a); store(d, b2['path'], 'image/webp', MAX + 1)
    r = fin(w, b2['id']); ok('teacher: a stored file over 2 MB: bad', r.get('bad') is True and r['status'] == 'uploading', r)
    x = u4()
    ok('teacher: finish of an unknown picture: gone', fin(w, x) == {'id': x, 'status': 'gone'})
    ok('teacher: finish of A\'s picture by Teacher B: gone, and it is still A\'s', fin(w, pid, uid=B) == {'id': pid, 'status': 'gone'}
       and d.one('select status from quiz_picture where id = :p', p=pid) == 'ready')
    ok('teacher: finish with no sign-in is refused', err(lambda: fin(w, pid, uid='')) == 'PT401')
    # description
    k3 = u4(); r = describe(w, pid, ' Plant height, Trays A to D. ', k3)
    ok('teacher: a new description, trimmed', r['description'] == 'Plant height, Trays A to D.' and r['status'] == 'ready', r)
    ok('teacher: the same key again answers the first reply', describe(w, pid, 'Something else', k3) == r)
    ok('teacher: a description refuses empty and 301 characters', err(lambda: describe(w, pid, '   ')) == '22023'
       and err(lambda: describe(w, pid, 'y' * 301)) == '22023')
    ok('teacher: Teacher B cannot change it', err(lambda: describe(w, pid, 'Mine', uid=B)) == 'P0002')
    ok('teacher: an unknown picture cannot be described', err(lambda: describe(w, u4(), 'Mine')) == 'P0002')
    # list
    l = pictures(w, a)
    ok('teacher: the list holds every picture of the quiz, oldest first', [p['id'] for p in l][0] == pid and len(l) == rows(d, a)
       and all(set(p) >= {'id', 'assessment_id', 'description', 'mime', 'bytes', 'status', 'path'} for p in l), l)
    ok('teacher: another quiz\'s list is empty', pictures(w, w.a) == [])
    ok('teacher: Teacher B cannot list A\'s, nor a visitor', err(lambda: pictures(w, a, uid=B)) == 'P0002' and err(lambda: pictures(w, a, uid='')) == 'PT401')
    ok('teacher: a piece with no quiz lists none (as list_quiz answers no quiz)', pictures(w, w.plain) == [])
    # The sweep: an upload past two hours, a ready one no question names a day on.
    old_up = start(w, a); d.run("update quiz_picture set created_at = now() - interval '2 hours 1 minute' where id = :p", p=old_up['id'])
    old_free = ready(w, a); d.run("update quiz_picture set created_at = now() - interval '25 hours' where id = :p", p=old_free['id'])
    young_free = ready(w, a); d.run("update quiz_picture set created_at = now() - interval '23 hours' where id = :p", p=young_free['id'])
    named = ready(w, a); d.run("update quiz_picture set created_at = now() - interval '3 days' where id = :p", p=named['id'])
    name(d, a, [named['id']])
    start(w, a)
    left = {x[0] for x in d.all('select id::text from quiz_picture where assessment_id = :a', a=a)}
    ok('teacher: the sweep drops an upload past two hours and a ready picture no question names a day on',
       old_up['id'] not in left and old_free['id'] not in left, left)
    ok('teacher: the sweep keeps one a question names and one younger than a day', named['id'] in left and young_free['id'] in left)
    ok('teacher: each one swept is queued for deletion from storage',
       {p for p, _ in queued(d)} >= {old_up['path'], old_free['path']} and all(r == 'quiz_picture_removed' for _, r in queued(d)), queued(d))
    # The 100 limit: rows made as the owner up to it.
    n = rows(d, a)
    d.run("insert into quiz_picture (id, assessment_id, course_id, description, mime, bytes, status) "
          "select gen_random_uuid(), :a, :c, 'x', 'image/webp', 10, 'ready' from generate_series(1, :n)", a=a, c=w.c, n=100 - n)
    ok('teacher: a 101st picture on a quiz is refused', err(lambda: start(w, a)) == '22023')
    ok('teacher: the same id again is still answered at 100', start(w, a, pid)['id'] == pid)
    ok('teacher: the limit is the quiz\'s own: another quiz takes one', start(w, w.a)['status'] == 'uploading')
    d.close()

# == storage ==
def as_teacher_insert(d, uid, nm, bucket=BUCKET, mime='image/webp'):
    e = refused_in(d, lambda: d.role('authenticated', "insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', 10, 'mimetype', cast(:m as text)))", uid, b=bucket, n=nm, m=mime))
    return 'ok' if e is None else e[1]
def as_role_count(d, role, uid, nm):
    return d.role(role, 'select count(*) from storage.objects where name = :n', uid, n=nm)[0][0]

def scen_storage():
    w = world('storage'); d = w.d; a = w.a2
    s = start(w, a); p = s['path']
    ok('storage: the bucket is private, 2 MB, WebP and JPEG',
       d.all('select public, file_size_limit, allowed_mime_types::text from storage.buckets where id = :b', b=BUCKET) == [[False, MAX, '{image/webp,image/jpeg}']])
    ok('storage: Teacher B cannot write A\'s picture\'s name', as_teacher_insert(d, B, p) == '42501')
    ok('storage: A cannot write another picture id', as_teacher_insert(d, A, '%s/%s/%s.webp' % (w.c, a, u4())) == '42501')
    ok('storage: A cannot write the name with the other extension', as_teacher_insert(d, A, p[:-5] + '.jpg') == '42501')
    ok('storage: A cannot write it under another piece or class', as_teacher_insert(d, A, '%s/%s/%s.webp' % (w.c, w.a, s['id'])) == '42501'
       and as_teacher_insert(d, A, '%s/%s/%s.webp' % (w.c2, a, s['id'])) == '42501')
    ok('storage: A cannot write it into handout-files', as_teacher_insert(d, A, p, bucket='handout-files') == '42501')
    ok('storage: a visitor cannot write it', refused_in(d, lambda: d.role('anon', 'insert into storage.objects (bucket_id, name) values (:b, :n)', b=BUCKET, n=p)) is not None)
    ok('storage: A writes exactly its name while it uploads', as_teacher_insert(d, A, p) == 'ok')
    ok('storage: A reads it; B and a visitor do not', as_role_count(d, 'authenticated', A, p) == 1 and as_role_count(d, 'authenticated', B, p) == 0
       and as_role_count(d, 'anon', None, p) == 0)
    ch = d.role('authenticated', "update storage.objects set metadata = '{}' where name = :n returning 1", A, n=p)
    de = d.role('authenticated', 'delete from storage.objects where name = :n returning 1', A, n=p)
    ok('storage: A can neither change nor delete it', ch == [] and de == [] and d.one('select count(*) from storage.objects where name = :n', n=p) == 1, (ch, de))
    f = fin(w, s['id']); ok('storage: (setup) finished', f['status'] == 'ready', f)
    ok('storage: a ready picture\'s name cannot be written again (no overwrite)', as_teacher_insert(d, A, p) == '42501')
    s2 = start(w, a)
    d.run("update quiz_picture set created_at = now() - interval '2 hours 1 minute' where id = :p", p=s2['id'])
    ok('storage: an upload past its two hours cannot be written', as_teacher_insert(d, A, s2['path']) == '42501')
    d.run('update quiz_picture set created_at = now() where id = :p', p=s2['id'])
    ok('storage: within them it can', as_teacher_insert(d, A, s2['path']) == 'ok')
    d.run("create policy careless on storage.objects for all to public using (true) with check (true)")
    try:
        ok('storage: with a careless policy, B still reads nothing of A\'s, a visitor nothing',
           as_role_count(d, 'authenticated', B, p) == 0 and as_role_count(d, 'anon', None, p) == 0)
        ok('storage: with a careless policy, B still writes nothing, nor A a name never started',
           as_teacher_insert(d, B, '%s/%s/%s.webp' % (w.cb, w.ab, u4())) == '42501' and as_teacher_insert(d, A, '%s/%s/%s.webp' % (w.c, a, u4())) == '42501')
        de = d.role('authenticated', 'delete from storage.objects where name = :n returning 1', B, n=p)
        ok('storage: with a careless policy, B still cannot delete A\'s file', de == [], de)
    finally:
        d.run('drop policy careless on storage.objects')
    ok('storage: the policy helpers: a teacher may run them, a visitor may not',
       all(d.one("select has_function_privilege('authenticated', :s, 'execute') and not has_function_privilege('anon', :s, 'execute')", s=x)
           for x in ('fv_private.quiz_picture_upload_allowed(text)', 'fv_private.quiz_picture_read_allowed(text)')))
    ok('storage: every other helper is run by nobody but its owner',
       not any(d.one("select has_function_privilege(:r, :s, 'execute')", r=r, s=x) for r in ('anon', 'authenticated', 'service_role')
               for x in NEW[:10]))
    d.close()

# == student ==
def scen_student():
    w = world('student'); d = w.d; a = w.a2
    d.run("do $r$ begin if not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then create role fv_student_submit nologin; end if; end $r$")
    r = d.file(FILE); ok('student: the file runs again with fv_student_submit there', r == 'ok', r)
    p1 = ready(w, a, desc='Plant height over six weeks, Trays A to D.')
    up = start(w, a)
    free = ready(w, a)
    name(d, a, [p1['id'], up['id']])
    r = SP(w, p1['id'])
    ok('student: a ready picture a question names: its bucket, path, type, size and description',
       r == {'ok': True, 'bucket': BUCKET, 'picture_id': p1['id'], 'assessment_id': a, 'description': 'Plant height over six weeks, Trays A to D.',
             'mime': 'image/webp', 'bytes': 1234, 'path': p1['path']}, r)
    nf = {'ok': False, 'error': 'not_found'}
    ok('student: still uploading: not_found', SP(w, up['id']) == nf)
    ok('student: ready but no question names it: not_found', SP(w, free['id']) == nf)
    ok('student: asked with another quiz: not_found', SP(w, p1['id'], a=w.a) == nf)
    ok('student: an unknown id: not_found', SP(w, u4()) == nf)
    ok('student: another class\'s student (the same device): not_found', SP(w, p1['id'], e=w.cece2) == nf)
    ok('student: Teacher B\'s student: not_found', SP(w, p1['id'], e=w.bea) == nf)
    bad = SP(w, p1['id'], tok='x' * 80)
    ok('student: a bad session: its own error and nothing else', bad.get('ok') is False and bad.get('error') not in (None, 'not_found') and 'path' not in bad, bad)
    ok('student: Dev and Eli see it too', SP(w, p1['id'], e=w.dev)['ok'] and SP(w, p1['id'], e=w.eli)['ok'])
    T(d, 'set_quiz_write_later(:a, :e, cast(:dy as date), null)', a=a, e=w.dev, dy=wl.today(w, 2))
    ok('student: before Dev\'s Writes Later day: not_found for him, Cece still sees it', SP(w, p1['id'], e=w.dev) == nf and SP(w, p1['id'])['ok'])
    T(d, 'set_quiz_write_later(:a, :e, cast(:dy as date), null)', a=a, e=w.dev, dy=wl.today(w, 0))
    ok('student: on his day he sees it', SP(w, p1['id'], e=w.dev)['ok'])
    wl.setting(w, a, 'stop', wl.today(w, -2))
    ok('student: a closed quiz (No, due two days ago) still shows it, as the returned view needs',
       SP(w, p1['id'])['ok'] and SP(w, p1['id'], e=w.eli)['ok'])
    wl.setting(w, a, 'keep')
    d.run('update assessment set date_assigned = current_date + 3 where id = :a', a=a)
    ok('student: a piece dated ahead: not_found', SP(w, p1['id']) == nf)
    d.run('update assessment set date_assigned = null, is_draft = true where id = :a', a=a)
    ok('student: a Draft: not_found', SP(w, p1['id']) == nf)
    d.run('update assessment set is_draft = false where id = :a', a=a)
    ok('student: assigned again: found', SP(w, p1['id'])['ok'])
    # An answered question with a picture taken out of the quiz is archived, and keeps it.
    Q(w, e=w.eli, a=a); SV(w, w.q2[0], [w.qs2[0]['choices'][0]['id']], e=w.eli, a=a)
    p = as_payload(d, a); p['questions'] = p['questions'][1:]; save(d, a, p)
    ok('student: (setup) the answered question is archived', d.one('select archived_at is not null from quiz_question where id = :q', q=w.q2[0]))
    ok('student: a picture named only by an archived question still shows (the returned view)', SP(w, p1['id'])['ok'])
    ok('student: only the edge function and its login may run it',
       d.one("select has_function_privilege('service_role', :s, 'execute') and has_function_privilege('fv_student_submit', :s, 'execute') "
             "and not has_function_privilege('authenticated', :s, 'execute') and not has_function_privilege('anon', :s, 'execute')", s=STUDENT))
    ok('student: the teacher\'s four are not the edge function\'s',
       not any(d.one("select has_function_privilege('service_role', :s, 'execute') or has_function_privilege('anon', :s, 'execute')", s=x)
               for x in (START, FINISH, DESC, LIST)))
    d.close()

# == lifecycle ==
def scen_lifecycle():
    w = world('lifecycle'); d = w.d; a = w.a2
    p1, p2, p3, p4 = (ready(w, a) for _ in range(4))
    name(d, a, [p1['id'], p2['id'], None])
    ok('lifecycle: (setup) nothing queued yet', queued(d) == [])
    name(d, a, [None, p2['id'], None])
    ok('lifecycle: a question\'s picture taken off: the picture goes and its file is queued once',
       rows(d) == 3 and queued(d, p1['path']) == [(p1['path'], 'quiz_picture_removed')], queued(d))
    name(d, a, [p3['id'], None, p2['id']])
    ok('lifecycle: a picture moved to another question in one save stays', d.one('select count(*) from quiz_picture where id = :p', p=p2['id']) == 1
       and queued(d, p2['path']) == [])
    name(d, a, [p3['id'], p3['id'], p2['id']])
    name(d, a, [None, p3['id'], p2['id']])
    ok('lifecycle: two questions sharing one: taken off one, it stays', d.one('select count(*) from quiz_picture where id = :p', p=p3['id']) == 1
       and queued(d, p3['path']) == [])
    p = as_payload(d, a); p['questions'] = p['questions'][:2]; save(d, a, p)
    ok('lifecycle: an unanswered question deleted: its picture goes', queued(d, p2['path']) == [(p2['path'], 'quiz_picture_removed')]
       and d.one('select count(*) from quiz_picture where id = :p', p=p2['id']) == 0)
    # The id comes back (a save made before the removal lands after it): the question names it, but no file can be
    # made at that name again, so the queued file is never a live one; the student sees nothing.
    name(d, a, [p2['id'], p3['id']])
    ok('lifecycle: a removed picture named again: its start is refused and its queued file stays queued once',
       err(lambda: start(w, a, p2['id'])) == '22023' and queued(d, p2['path']) == [(p2['path'], 'quiz_picture_removed')]
       and SP(w, p2['id'], a=a) == {'ok': False, 'error': 'not_found'}, SP(w, p2['id'], a=a))
    name(d, a, [None, p3['id']])
    name(d, a, [p4['id'], p3['id']])
    Q(w, e=w.eli, a=a); SV(w, w.q2[0], [w.qs2[0]['choices'][0]['id']], e=w.eli, a=a)
    p = as_payload(d, a); p['questions'] = p['questions'][1:]; save(d, a, p)
    ok('lifecycle: an answered question taken out is archived and keeps its picture', queued(d, p4['path']) == []
       and d.one('select count(*) from quiz_picture where id = :p', p=p4['id']) == 1)
    # The removal worker's two functions.
    b = S(d, 'student_submit.removal_batch(100)')
    items = [x for x in b['items'] if x['bucket'] == BUCKET]
    ok('lifecycle: the removal worker is handed the queued files with their bucket', sorted(x['path'] for x in items) == sorted([p1['path'], p2['path']]), b)
    d.run('delete from storage.objects where name = :n', n=p2['path'])  # the worker deleted p2's file, not yet p1's
    r = S(d, 'student_submit.removal_done(cast(:i as bigint[]))', i=[x['id'] for x in items])
    ok('lifecycle: removal_done believes only a file the bucket no longer has', r['gone'] == 1 and len(r['still_there']) == 1, r)
    # The quiz removed (a piece with no tries), the piece deleted, the class purged.
    a3 = str(T(d, "create_assessment(:c, 'Pictures Only', p_score_mode => 'proficiency', p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", c=w.c, g=[w.t[0]]))
    tsave(w, a3, payload([tf(), tf('Seeds need water.')]))
    q3 = [ready(w, a3), ready(w, a3)]; name(d, a3, [q3[0]['id'], q3[1]['id']])
    T(d, 'save_quiz(:a, null, null)', a=a3)
    ok('lifecycle: the quiz removed: each of its pictures is queued once', all(queued(d, x['path']) == [(x['path'], 'quiz_picture_removed')] for x in q3)
       and rows(d, a3) == 0)
    a4 = str(T(d, "create_assessment(:c, 'Deleted Piece', p_score_mode => 'proficiency', p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", c=w.c, g=[w.t[0]]))
    tsave(w, a4, payload([tf()])); q4 = ready(w, a4); name(d, a4, [q4['id']]); unnamed = ready(w, a4)
    T(d, 'delete_assessment(:a)', a=a4)
    ok('lifecycle: the piece deleted: its pictures, named or not, are queued once', queued(d, q4['path']) == [(q4['path'], 'quiz_picture_removed')]
       and queued(d, unnamed['path']) == [(unnamed['path'], 'quiz_picture_removed')])
    left = d.all('select path from (select _quiz_picture_path(course_id, assessment_id, id, mime) as path from quiz_picture where course_id = :c) x', c=w.c)
    d.run("update course set deleted_at = now() - interval '31 days' where id = :c", c=w.c)
    r = d.one('select fv_retention_cleanup()')
    ok('lifecycle: the class purged after its 30 days: every picture left is queued, each once',
       obj(r)['courses_purged'] >= 1 and rows(d) == 0 and left and all(queued(d, x[0]) == [(x[0], 'quiz_picture_removed')] for x in left), (left, queued(d)))
    ok('lifecycle: no path is queued twice', d.one("select count(*) = count(distinct path) from submission_file_removal where bucket = 'quiz-pictures'"))
    # A row deleted by hand.
    x = ready(w, w.ab, uid=B); d.run('delete from quiz_picture where id = :p', p=x['id'])
    ok('lifecycle: a picture row deleted by hand is queued too', queued(d, x['path']) == [(x['path'], 'quiz_picture_removed')])
    d.close()

# == race ==
def scen_race():
    w = world('race'); d = w.d; a = w.a2
    cls = ('1 from course_sync_cursor where course_id = cast(:c as uuid) for update', dict(c=w.c))
    def st(aid, pid=None):
        return ('start_quiz_picture_upload(cast(:a as uuid), cast(:p as uuid), :t, :m, cast(:b as int), null)',
                dict(a=aid, p=pid or u4(), t='A graph.', m='image/webp', b=1000))
    def edit():
        p = as_payload(d, a); p['questions'][0]['points'] = p['questions'][0]['points'] + 1
        return ('save_quiz(cast(:a as uuid), cast(:q as jsonb), null)', dict(a=a, q=json.dumps(p)))
    def fresh():
        x = str(T(d, "create_assessment(:c, 'Race Quiz', p_score_mode => 'proficiency', p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", c=w.c, g=[w.t[0]]))
        tsave(w, x, payload([tf()])); return x
    rm = lambda x: ('save_quiz(cast(:a as uuid), null, null)', dict(a=x))
    Q(w, e=w.cece, a=a); SV(w, w.q2[2], 'First try.', e=w.cece, a=a); SD(w, e=w.cece, a=a)
    t = qr.try_id(d, a, w.cece)
    conf = lambda: ('confirm_quiz(cast(:a as uuid), cast(:m as jsonb), null)', dict(a=a, m=json.dumps([{'attempt_id': t, 'marked': None}])))
    for label, pair in (('start then save_quiz', lambda: (st(a), edit())), ('save_quiz then start', lambda: (edit(), st(a)))):
        r = wl.held_race(w, cls, *pair())
        ok('race: %s, the class\'s lock held: both save' % label, r == {'first': '', 'second': ''}, r)
    x = fresh(); pid = u4()
    r = wl.held_race(w, cls, st(x, pid), rm(x))
    ok('race: start then removing the quiz: both save, and the new picture is queued with the quiz',
       r == {'first': '', 'second': ''} and rows(d, x) == 0 and len(queued(d, '%s/%s/%s.webp' % (w.c, x, pid))) == 1, (r, queued(d)))
    x = fresh()
    r = wl.held_race(w, cls, rm(x), st(x))
    ok('race: removing the quiz then start: the quiz goes, the start is refused (not found), no deadlock',
       r['first'] == '' and r['second'] in ('', 'P0002'), r)
    for label in ('finish then confirm_quiz', 'confirm_quiz then finish'):
        s = start(w, a); store(d, s['path'])
        f = ('finish_quiz_picture_upload(cast(:p as uuid), null)', dict(p=s['id']))
        r = wl.held_race(w, cls, *((f, conf()) if label.startswith('finish') else (conf(), f)))
        ok('race: %s, the class\'s lock held: both save' % label, r == {'first': '', 'second': ''} and d.one('select status from quiz_picture where id = :p', p=s['id']) == 'ready', r)
    s = ready(w, a)
    dsc = ('set_quiz_picture_description(cast(:p as uuid), :t, null)', dict(p=s['id'], t='New words.'))
    for label, pair in (('description then save_quiz', lambda: (dsc, edit())), ('save_quiz then description', lambda: (edit(), dsc))):
        r = wl.held_race(w, cls, *pair())
        ok('race: %s: both save' % label, r == {'first': '', 'second': ''}, r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % START)
    old = "    select a.course_id into _course from assessment a where a.id = p_assessment_id for key share;\n"
    bad = defn.replace(old, "    select a.course_id into _course from assessment a where a.id = p_assessment_id;\n"
                            "    perform _grade_return_lock_first(_course);\n"
                            "    perform 1 from assessment a where a.id = p_assessment_id for key share;\n")
    ok('race: (setup) the class\'s lock moved first', bad != defn)
    d.run(bad)
    x = fresh()
    r = wl.held_race(w, cls, st(x), rm(x))
    ok('race: with the class\'s lock taken before the quiz, start and removing the quiz deadlock (40P01)', '40P01' in r.values(), r)
    d.run(defn)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], d.rows)
    cat0 = catalog(d.c)
    for sig in RELIED:
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        word = 'declare' if 'declare' in defn else ('begin' if 'begin' in defn else 'select')
        d.run(defn.replace(word, word + ' ', 1)); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s changed, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    ok('apply: after those stops the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    for label, mk, undo in (
            ('a function of its name with other arguments', 'create function public.list_quiz_pictures(text) returns int language sql as $$ select 1 $$',
             'drop function public.list_quiz_pictures(text)'),
            ('another policy on storage.objects', 'create policy other on storage.objects for select to authenticated using (false)',
             'drop policy other on storage.objects'),
            ('a bucket quiz-pictures with other settings', "insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('quiz-pictures', 'quiz-pictures', true, 2097152, array['image/webp', 'image/jpeg'])",
             "delete from storage.buckets where id = 'quiz-pictures'"),
            ('a bucket quiz-pictures already holding a file', "insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('quiz-pictures', 'quiz-pictures', false, 2097152, array['image/webp', 'image/jpeg']); insert into storage.objects (bucket_id, name) values ('quiz-pictures', 'x/y.webp')",
             "delete from storage.objects where bucket_id = 'quiz-pictures'; delete from storage.buckets where id = 'quiz-pictures'"),
            ('a table quiz_picture of another shape', 'create table public.quiz_picture (id uuid)', 'drop table public.quiz_picture')):
        for s_ in mk.split('; '): d.run(s_)
        c1 = catalog(d.c); r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        for s_ in undo.split('; '): d.run(s_)
    ok('apply: the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []))
    cols0 = table_columns(d.c); rows0 = row_checksums(d.c, cols0)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = differences(cat0, catalog(d.c))
    names = ('quiz_picture', 'quiz_question_picture', 'depends ', 'internal triggers ', 'comments on ')
    ok('apply: only the table, its index, triggers and comment, the functions and the four policies change (and the counts of what depends on them)',
       came and all(any(n in l for n in names) for l in came + gone), [l for l in came + gone if not any(n in l for n in names)])
    ok('apply: nothing that was there goes but a count line', all(l.startswith(('depends ', 'internal triggers ', 'comments on ')) for l in gone), gone)
    ok('apply: no function that was there changes', not [l for l in gone if l.startswith('function')])
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes but the bucket\'s own new row', [k for k in rows0 if rows1.get(k) != rows0[k]] == ['storage.buckets']
       and d.one("select count(*) from storage.buckets where id = 'quiz-pictures'") == 1, [k for k in rows0 if rows1.get(k) != rows0[k]])
    after = {s: md5(d, s) for s in NEW}
    ok('apply: every new function\'s md5 is in the file, the post-check and the undo',
       all(m in text_of(FILE) and m in text_of(POST) and m in text_of(UNDO) for m in after.values()), after)
    ok('apply: every function it relies on is as before', all(md5(d, s) == v for s, v in listed(text_of(FILE), 'relied')))
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == len(NEW) + 9 and all(x[1] == 'ok' for x in post), post)
    r = d.file(PRE)
    ok('apply: the pre-check after it names the table, the functions, the bucket and the policies', r == 'ok' and len(d.rows) >= len(NEW) + 3, d.rows)
    for f in FILES:
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    text = text_of(UNDO); part0 = text.split('-- PART 0 begins')[1].split('-- PART 0 ends')[0]
    r = d.statements(['begin'] + split(part0) + ['commit'])
    ok('undo: PART 0 alone takes start from teachers and nothing else', r == 'ok'
       and not d.one("select has_function_privilege('authenticated', :s, 'execute')", s=START)
       and d.one("select has_function_privilege('authenticated', :s, 'execute')", s=FINISH))
    ok('undo: after PART 0 a teacher cannot start a picture', err(lambda: start(w, w.a2)) == '42501')
    r = d.file(FILE); ok('undo: the file gives it back', r == 'ok' and d.one("select has_function_privilege('authenticated', :s, 'execute')", s=START), r)
    s = ready(w, w.a2); c1 = catalog(d.c)
    r = d.file(UNDO); ok('undo: refuses while a picture is left, nothing changed', r.startswith('STOPPED') and 'still holds' in r and catalog(d.c) == c1, r)
    d.run('delete from quiz_picture')
    r = d.file(UNDO); ok('undo: refuses while a queued file is not yet gone', r.startswith('STOPPED') and 'not yet gone' in r, r)
    d.run("update submission_file_removal set done = true where bucket = 'quiz-pictures'")
    r = d.file(UNDO); ok('undo: refuses while the bucket holds a file', r.startswith('STOPPED') and 'still holds' in r, r)
    d.run("delete from storage.objects where bucket_id = 'quiz-pictures'")
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % LIST)
    d.run(defn.replace('begin', 'begin ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO); ok('undo: a changed function stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.run(defn)
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok('undo: the catalog is as before the file', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    ok('undo: the bucket is left, empty', d.one("select count(*) from storage.buckets where id = 'quiz-pictures'") == 1
       and d.one("select count(*) from storage.objects where bucket_id = 'quiz-pictures'") == 0)
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies again after it (the empty bucket is taken as its own)', r == 'ok' and applied(d), r)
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
        r = d.file(FPS); ok('collations %s: the fingerprint check returns no rows' % tag, r == 'ok' and d.rows == [], d.rows)
        r = d.file(PRE); ok('collations %s: the pre-check returns no rows' % tag, r == 'ok' and d.rows == [], d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        p = ready(w, w.a2, desc=' Zebra stripes, été. '); name(d, w.a2, [p['id']])
        sp = SP(w, p['id'])
        seen[tag] = ([md5(d, s) for s in NEW], post, sorted(k for k in sp), sp['description'], p['status'])
        d.run('delete from quiz_picture'); d.run("delete from submission_file_removal where bucket = 'quiz-pictures'")
        d.run("delete from storage.objects where bucket_id = 'quiz-pictures'")
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok', r)
        r = d.file(FILE); ok('collations %s: and the file applies again' % tag, r == 'ok', r)
        d.close()
    ok('collations: the same md5s, post-check rows and answers under ICU en-US and under C', seen['icu'] == seen['c'], seen)

# == fingerprints ==
def put_post(text, rows_):
    body = ',\n'.join("    ('%s is as the file leaves it',\n     md5(pg_get_functiondef(to_regprocedure('%s'))) = '%s')" % (s, s, m) for s, m in rows_)
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN postcheck[^\n]*\n)(.*?)([ \t]*-- FINGERPRINTS-END)', re.S)
    m = pat.search(text)
    return text[:m.start(2)] + body + '\n' + text[m.start(3):]

def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
    try:
        before = {s: md5(d, s) for s in RELIED}
        if None in before.values(): sys.exit('not on the template: %s' % before)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s, before[s]) for s in RELIED])
        text = put_list(text, 'new', [tup(s, '-') for s in NEW])
        text = put_list(text, 'after', [tup(s, '-') for s in NEW])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in NEW}
        if any(md5(d, s) != before[s] for s in RELIED): sys.exit('the file changed a function it relies on')
        text = put_list(text, 'new', [tup(s, after[s]) for s in NEW])
        text = put_list(text, 'after', [tup(s, after[s]) for s in NEW])
        open(path, 'w').write(text)
        for fn, nm in ((FPS, 'live'), (PRE, 'precheck')):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, nm, [tup(s, before[s]) for s in RELIED]))
        p = os.path.join(HERE, POST); t = put_post(open(p).read(), [(s, after[s]) for s in NEW])
        open(p, 'w').write(t)
        p = os.path.join(HERE, UNDO); t = open(p).read()
        open(p, 'w').write(put_list(t, 'undo', [tup(s, after[s]) for s in NEW]))
        print('written: %d relied, %d new' % (len(RELIED), len(NEW)))
    finally:
        d.close()

SCENARIOS = {'teacher': scen_teacher, 'storage': scen_storage, 'student': scen_student, 'lifecycle': scen_lifecycle,
             'race': scen_race, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for nm in (args or SCENARIOS):
        SCENARIOS[nm]()
    finish()
