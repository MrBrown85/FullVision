"""Keep Pages and .doc: migrations/2026120106_keep_pages_doc.sql on a database rebuilt from the repo and proved equal
to live (scripts/db-rebuild.mjs --check), with the bucket work-originals as 2026113001 made it
(sections/2026-12-01-keep-pages-doc.md).

    PGPORT=<port> PGDATABASE=<db> python3 keep_pages_doc.py           every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 keep_pages_doc.py send race  or some

The database named by PGDATABASE is only a template, without the file: every scenario runs on its own copy, made
and dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  send      Send Just the File: a start answers the one name (<class>/<submission>.pages) and nothing is handed
            in yet; the student's list says sending; the finish hands it in (sent, no pages, no writing, the file
            ready with the measured size); the student's list says kept: pages; the teacher's list says kept
            {kind, bytes}; the teacher's link answers kind and the name; the same request replays (start and
            finish); a .doc the same way; Unsend removes it and queues its file.
  replace   Replace: a file replaces photos (the photos queued), photos replace a file (its file queued); a new
            send over a file sent is already_sent; grading started is grading_started.
  refused   bad intent, kind and size (22023); the edge function refused the bytes: not_kept, the send goes and its
            file is queued; another student's send is not_found; signed out; a finish past two hours is expired
            and the file queued; Send Work off; a piece that takes nothing; a class's kept files over 2 GB is
            class_full, counted at the declared size while uploading; a request id used for photos; twenty an
            hour for file_where.
  unchanged what was there works as before: photos, writing alone, a Word file kept with writing (.docx, its
            path, the grader's reader), add_student_writing; a finish with no files and no writing or kept file
            is still 22023; a send with no pages and no writing is still 22023 outside file_start, and
            fv.send_kept_file set by hand gives a send that can never be finished.
  room      the room is asked after the class's expired sends are dropped: stale uploads stop counting and go;
            one kept file uploading at a time for a student (another piece: one_at_a_time; the same piece again
            replaces it); 200 MB a student (student_full) while the class has room; a measured size over the
            declared one is refused (not_kept), the send goes and its file is queued.
  remove    the teacher's Delete and Keep Photos Until remove a kept file and queue it; the removal reason.
  roles     no signed-in or visiting role can call the three or the helper, read the table, or reach the bucket.
  race      Send Just the File and a send of photos at once, ten times: one sent each time, nothing stuck; the
            same request from two devices at once: one submission.
  apply     a second run changes nothing; only what the header names changes; each guard stops with the catalog
            unchanged; plain ASCII, no backslash; the fingerprints file has no rows before, the postcheck every
            row ok after.
  undo      the undo leaves the catalog exactly as before the file, keeps a kept Word file, refuses while a .doc
            or Pages file is kept, and runs twice.
"""
import json, os, sys, threading, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from student_writing import (T, S, J, SAVE, START, PHOTOS, UPLOAD, FINISH, UNSEND, WORK, sent_rows, err, words, sign_in,
                             BUCKET, A, B, W)
from card_codes_common import Db, ok, finish, nid, text_of, KEY_ID, sqlstate
from catalog import catalog, differences

FILE = '../2026120106_keep_pages_doc.sql'
UNDO = 'keep-pages-doc-undo.sql'
FPS = 'keep-pages-doc-live-fingerprints.sql'
POST = 'keep-pages-doc-live-postcheck.sql'
DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
SHA = 'c' * 64

def there(d): return d.one("select to_regprocedure('student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)') is not null")

def world(tag, with_file=True):
    """Teacher A: Science 8 (Cece, Dev and Eli with cards; Essay takes photos, Quiz Day nothing). Teacher B: Bravo 10."""
    d = Db('kp_' + tag)
    if there(d): sys.exit('the template already has file_start: give it a database without the file')
    if d.one("select allowed_mime_types from storage.buckets where id = 'work-originals'") != [DOCX]:
        sys.exit("the template needs the bucket work-originals as 2026113001 made it (insert it once; README)")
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
    w.none = piece(w.c, 'Quiz Day', 'nothing')
    w.poster = piece(w.c, 'Poster', 'photos')
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == The edge function's calls ==
def FSTART(w, kind='pages', n=5000, intent='new', e=None, a=None, req=None, tok=None):
    e = e or w.cece
    return S(w.d, "student_submit.file_start(:t, :e, :a, :i, :k, :n, null, null, :q, 'ip')", t=tok or w.tok[e], e=e,
             a=a or w.a, i=intent, k=kind, n=n, q=req or nid())
def FWHERE(w, sub, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.file_where(:t, :e, :s, 'ip')", t=w.tok[e], e=e, s=sub)
def FFINISH(w, sub, sha=SHA, n=4800, e=None, tok=None):
    e = e or w.cece
    return S(w.d, "student_submit.file_finish(:t, :e, :s, :n, :h, 'ip')", t=tok or w.tok[e], e=e, s=sub, n=n, h=sha)
def STORE(w, path): w.d.run("insert into storage.objects (bucket_id, name, metadata) values ('work-originals', :n, '{}'::jsonb)", n=path)
def orow(w, sub): return w.d.all("select status, bytes, split_part(path, '.', 2), path from submission_original where submission_id = :s", s=sub)
def queued(w, path): return w.d.one("select count(*) from submission_file_removal where bucket = 'work-originals' and path = :p and not done", p=path)
def state(w, sub): return w.d.one('select state from submission where id = :s', s=sub)
def file_in(w, kind='pages', e=None):
    r = FSTART(w, kind, e=e); assert r['ok'], r
    STORE(w, r['path']); f = FFINISH(w, r['submission_id'], e=e); assert f['ok'], f
    return r['submission_id'], r['path']
def photos_in(w, e=None, pages=1):
    r = PHOTOS(w, pages, e=e); assert r['ok'], r
    UPLOAD(w, r['files']); f = FINISH(w, r['submission_id'], r['files'], e=e); assert f['ok'], f
    return r['submission_id']
def class_list(w): return T(w.d, 'list_course_submissions(:c)', c=w.c)['submissions']

# == send ==
def scen_send():
    w = world('send'); d = w.d
    req = nid()
    r = FSTART(w, 'pages', req=req)
    sub = r['submission_id']
    ok('send: a start answers the one name to upload to, in work-originals',
       r['ok'] and r['state'] == 'sending' and r['bucket'] == 'work-originals' and r['path'] == '%s/%s.pages' % (w.c, sub), r)
    ok('send: the file is uploading, a Pages file, at the size declared', orow(w, sub) == [['uploading', 5000, 'pages', r['path']]], orow(w, sub))
    ok('send: nothing is handed in yet', state(w, sub) == 'sending' and sent_rows(w) == [])
    ok("send: the student's list says sending", WORK(w)[w.a]['sending']['submission_id'] == sub)
    again = FSTART(w, 'pages', req=req)
    ok('send: the same request replays: the same name, nothing more made', again['ok'] and again['replayed'] and again['path'] == r['path']
       and d.one('select count(*) from submission') == 1, again)
    ok('send: the same request with another kind is not_found', FSTART(w, 'doc', req=req)['error'] == 'not_found')
    wh = FWHERE(w, sub)
    ok('send: file_where answers its name and kind', wh == {'ok': True, 'bucket': 'work-originals', 'path': r['path'], 'kind': 'pages'}, wh)
    STORE(w, r['path'])
    f = FFINISH(w, sub)
    ok('send: the finish hands it in', f['ok'] and f['pages'] == 0 and state(w, sub) == 'sent', f)
    ok('send: the file is ready, with the measured size and sha256',
       d.all('select status, bytes, sha256 from submission_original where submission_id = :s', s=sub) == [['ready', 4800, SHA]])
    ok('send: no pages and no writing', d.one('select count(*) from submission_file where submission_id = :s', s=sub) == 0
       and d.one('select count(*) from submission_writing where submission_id = :s', s=sub) == 0)
    sent = WORK(w)[w.a]['sent']
    ok("send: the student's list says kept: pages, no pages, no writing, can change",
       sent['kept'] == 'pages' and sent['pages'] == 0 and sent['writing'] is None and sent['can_change'], sent)
    ok('send: the student never gets the name', 'path' not in json.dumps(WORK(w)))
    lst = [s for s in class_list(w) if s['id'] == sub]
    ok("send: the teacher's list says kept {kind, bytes}", lst and lst[0]['kept'] == {'kind': 'pages', 'bytes': 4800} and lst[0]['files'] == [], lst)
    l = S(d, 'student_submit.teacher_original_link(:u, :s)', u=A, s=sub)
    ok("send: the teacher's link answers its kind, name, title and student",
       l['ok'] and l['kind'] == 'pages' and l['path'] == r['path'] and l['title'] == 'Essay' and l['first'] == 'Cece', l)
    ok("send: teacher B gets no link", S(d, 'student_submit.teacher_original_link(:u, :s)', u=B, s=sub)['error'] == 'not_found')
    ok('send: the same finish again is answered as done', FFINISH(w, sub)['replayed'])
    ok('send: file_where after it is in is not_found', FWHERE(w, sub)['error'] == 'not_found')
    ok('send: get_submission_writing has nothing to read (no writing)',
       err(lambda: T(d, 'get_submission_writing(:s)', s=sub)) == ('writing not found', 'P0002'))
    # a .doc, by Dev
    dsub, dpath = file_in(w, 'doc', e=w.dev)
    ok('send: a .doc the same way, named .doc', dpath.endswith('/%s.doc' % dsub) and orow(w, dsub)[0][:3] == ['ready', 4800, 'doc'])
    u = UNSEND(w)
    ok("send: the student's Unsend removes it and queues its file", u.get('ok') and orow(w, sub) == [] and queued(w, r['path']) == 1, u)
    ok("send: and Dev's .doc is untouched", orow(w, dsub)[0][0] == 'ready')
    d.close()

# == replace ==
def scen_replace():
    w = world('replace'); d = w.d
    ps = photos_in(w)
    ppaths = [x[0] for x in d.all('select path from submission_file where submission_id = :s', s=ps)]
    r = FSTART(w, 'pages', intent='replace')
    STORE(w, r['path']); f = FFINISH(w, r['submission_id'])
    ok('replace: a file replaces photos', f['ok'] and [x[0] for x in sent_rows(w)] == [r['submission_id']], (f, sent_rows(w)))
    ok('replace: the photos are queued', all(d.one("select count(*) from submission_file_removal where path = :p", p=p) == 1 for p in ppaths))
    ok('replace: a new send over the file sent is already_sent', FSTART(w, 'doc')['error'] == 'already_sent')
    p = PHOTOS(w, 1, route='replace')
    UPLOAD(w, p['files']); f2 = FINISH(w, p['submission_id'], p['files'])
    ok('replace: photos replace the file, and its file is queued', f2['ok'] and orow(w, r['submission_id']) == []
       and queued(w, r['path']) == 1, f2)
    fsub, fpath = file_in(w, 'pages', e=w.dev)
    T(d, "upsert_score(:e, :a, 3)", e=w.dev, a=w.a)
    g = FSTART(w, 'doc', intent='replace', e=w.dev)
    ok('replace: grading started is grading_started, and the file stays', g['error'] == 'grading_started' and orow(w, fsub)[0][0] == 'ready', g)
    d.close()

# == refused ==
def scen_refused():
    w = world('refused'); d = w.d
    for what, fn in (('intent revision', lambda: FSTART(w, intent='revision')), ('kind docx', lambda: FSTART(w, 'docx')),
                     ('kind docm', lambda: FSTART(w, 'docm')), ('0 bytes', lambda: FSTART(w, n=0)),
                     ('over 20 MB', lambda: FSTART(w, n=20971521)),
                     ('a finish with a bad sha256', lambda: FFINISH(w, nid(), sha='x'))):
        e = err(fn)
        ok('refused: %s is 22023' % what, e and e[1] == '22023', e)
    ok('refused: nothing was made', d.one('select count(*) from submission') == 0)
    r = FSTART(w)
    f = FFINISH(w, r['submission_id'], sha=None)
    ok('refused: the edge function refused the bytes: not_kept, the send goes and its file is queued',
       f == {'ok': False, 'error': 'not_kept'} and d.one('select count(*) from submission') == 0 and queued(w, r['path']) == 1, f)
    ok("refused: the removal says why", d.one("select reason from submission_file_removal where path = :p", p=r['path']) == 'refused')
    r = FSTART(w)
    ok("refused: another student's send is not_found", FFINISH(w, r['submission_id'], e=w.dev)['error'] == 'not_found'
       and FWHERE(w, r['submission_id'], e=w.dev)['error'] == 'not_found')
    ok('refused: signed out', FSTART(w, tok='x' * 64).get('ok') is False and FFINISH(w, r['submission_id'], tok='x' * 64).get('ok') is False)
    d.run("update submission set created_at = now() - interval '3 hours' where id = :s", s=r['submission_id'])
    ok('refused: file_where past two hours is not_found', FWHERE(w, r['submission_id'])['error'] == 'not_found')
    f = FFINISH(w, r['submission_id'])
    ok('refused: a finish past two hours is expired, and the file is queued',
       f['error'] == 'expired' and orow(w, r['submission_id']) == [] and queued(w, r['path']) == 1, f)
    d.run('update course set send_work = false where id = :c', c=w.c)
    ok('refused: Send Work off is send_off', FSTART(w)['error'] == 'send_off')
    d.run('update course set send_work = true where id = :c', c=w.c)
    ok('refused: a piece that takes nothing', FSTART(w, a=w.none)['error'] in ('not_taking_work', 'not_found'))
    # the class's kept files: 2 GB together, counted at the declared size while uploading
    # 102 files of 20 MB (Eli's, on Quiz Day, by hand): 8 MB left of 2 GB.
    d.run("insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, sent_at, version) "
          "select :c, :a, :e, 'sent', 'teacher', now(), v from generate_series(1, 102) v", c=w.c, a=w.none, e=w.eli)
    d.run("insert into submission_original (submission_id, course_id, path, status, bytes, added_by, sha256, ready_at) "
          "select s.id, s.course_id, s.course_id || '/' || s.id || '.pages', r.status, 20971520, 'student', "
          "case when r.status = 'ready' then repeat('d', 64) end, case when r.status = 'ready' then now() end "
          "from submission s cross join lateral (select case when s.version % 2 = 0 then 'uploading' else 'ready' end as status) r "
          "where s.enrollment_id = :e", e=w.eli)
    ok('refused: over 2 GB of kept files in the class is class_full, those uploading counted at their declared size',
       FSTART(w, n=9000000)['error'] == 'class_full')
    ok('refused: under it is taken', FSTART(w, n=8000000)['ok'])
    d.run("update submission_original set path = replace(path, '.pages', '.docx') where course_id = :c and status = 'ready'", c=w.c)
    ok('refused: Word files kept with writing are not counted', FSTART(w, n=9000000, e=w.dev)['ok'])
    d.run('delete from submission where enrollment_id = :e', e=w.eli)
    # a request id already used for photos
    req = nid()
    p = PHOTOS(w, 1, e=w.eli, req=req)
    ok('refused: a request id used for a send of photos is not_found', FSTART(w, e=w.eli, req=req)['error'] == 'not_found'
       and d.one('select count(*) from submission_original where submission_id = :s', s=p['submission_id']) == 0)
    # twenty reads an hour
    d.run('delete from submission where enrollment_id = :e', e=w.eli)
    r = FSTART(w, e=w.eli)
    got = [FWHERE(w, r['submission_id'], e=w.eli).get('error') for _ in range(21)]
    ok('refused: file_where twenty an hour for a card, then too_many', got[:20] == [None] * 20 and got[20] == 'too_many', got[-3:])
    d.close()

# == unchanged ==
def scen_unchanged():
    w = world('unchanged'); d = w.d
    ps = photos_in(w)
    ok('unchanged: photos are sent as before, with no kept field', WORK(w)[w.a]['sent']['kept'] is None
       and [s for s in class_list(w) if s['id'] == ps][0]['kept'] is None)
    UNSEND(w)
    rev = SAVE(w, words('My writing'), 0)['rev']
    s = START(w, rev)
    ok('unchanged: writing alone is handed in as before', s['ok'] and s['state'] == 'sent', s)
    o = S(d, "student_submit.original_start(:t, :e, :s, 5000, 'ip')", t=w.tok[w.cece], e=w.cece, s=s['submission_id'])
    ok('unchanged: a Word file kept with writing: .docx, kind docx', o['ok'] and o['path'].endswith('.docx')
       and orow(w, s['submission_id'])[0][2] == 'docx', o)
    f = S(d, "student_submit.original_finish(:t, :e, :s, 4000, :h, 'ip')", t=w.tok[w.cece], e=w.cece, s=s['submission_id'], h=SHA)
    ok("unchanged: and the grader's reader says original_bytes", f['ok'] and T(d, 'get_submission_writing(:s)', s=s['submission_id'])['original_bytes'] == 4000)
    ok('unchanged: a kept Word file is not called kept on the lists', WORK(w)[w.a]['sent']['kept'] is None
       and [x for x in class_list(w) if x['id'] == s['submission_id']][0]['kept'] is None)
    l = S(d, 'student_submit.teacher_original_link(:u, :s)', u=A, s=s['submission_id'])
    ok("unchanged: its link says docx", l['ok'] and l['kind'] == 'docx', l)
    a = T(d, "add_student_writing(:a, :e, :b::text::jsonb, 'new', gen_random_uuid())", a=w.a, e=w.dev, b=J(words('By the teacher')))
    ok('unchanged: add_student_writing as before', a['result'] == 'sent' and a['submission']['kept'] is None, a)
    p = PHOTOS(w, 1, e=w.eli)
    e = err(lambda: FINISH(w, p['submission_id'], [], e=w.eli))
    ok('unchanged: a finish with no files for photos is still 22023', e and e[1] == '22023', e)
    e = err(lambda: S(d, "student_submit.send_start(:t, :e, :a, '[]'::jsonb, null, null, :q, 'ip')", t=w.tok[w.eli], e=w.eli, a=w.a, q=nid()))
    ok('unchanged: a send of no pages outside file_start is still 22023', e and e[1] == '22023', e)
    d.begin()
    d.run("set local fv.send_kept_file = 'on'")
    x = S(d, "student_submit.send_start(:t, :e, :a, '[]'::jsonb, null, null, :q, 'ip')", t=w.tok[w.eli], e=w.eli, a=w.a, q=nid())
    e = err(lambda: FINISH(w, x['submission_id'], [], e=w.eli)) if x.get('ok') else None
    d.rollback()
    ok('unchanged: the setting set by hand gives at most a send that can never be finished', (not x.get('ok')) or (e and e[1] == '22023'), (x, e))
    d.close()

# == room ==
def big_rows(w, e, n, status, age='0'):
    """n kept Pages files of 20 MB for e, by hand, sent on Quiz Day (versions from 1), status ready or uploading."""
    d = w.d
    start = (d.one('select coalesce(max(version), 0) from submission where enrollment_id = :e and assessment_id = :a', e=e, a=w.none) or 0) + 1
    d.run("insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, sent_at, version, created_at) "
          "select :c, :a, :e, 'sent', 'teacher', now(), v, now() - (:age || ' hours')::interval from generate_series(:s::int, :s::int + :n::int - 1) v",
          c=w.c, a=w.none, e=e, s=start, n=n, age=age)
    ready = status == 'ready'
    d.run("insert into submission_original (submission_id, course_id, path, status, bytes, added_by, sha256, ready_at, started_at) "
          "select s.id, s.course_id, s.course_id || '/' || s.id || '.pages', :st, 20971520, 'student', "
          "case when :r then repeat('d', 64) end, case when :r then now() end, now() - (:age || ' hours')::interval "
          "from submission s where s.enrollment_id = :e and s.assessment_id = :a and s.version >= :s::int",
          st=status, r=ready, e=e, a=w.none, s=start, age=age)

def scen_room():
    w = world('room'); d = w.d
    # Stale: 103 uploads of 20 MB (over 2 GB) started three hours ago, their sends never finished.
    d.run("insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, created_at, request_id) "
          "select :c, :a, e, 'sending', 'student', now() - interval '3 hours', gen_random_uuid() "
          "from (values (:x::uuid), (:y::uuid)) v(e)", c=w.c, a=w.poster, x=w.dev, y=w.eli)
    big_rows(w, w.eli, 103, 'uploading', age='3')
    ok('room: before, the class holds over 2 GB of stale uploads', d.one("select sum(bytes) from submission_original") > 2147483648)
    r = FSTART(w)
    ok('room: stale uploads past the two hours do not count: the start is taken', r['ok'], r)
    ok('room: and the expired sends were dropped, their files queued',
       d.one("select count(*) from submission where state = 'sending' and created_at < now() - interval '2 hours'") == 0)
    # one at a time
    o = FSTART(w, a=w.poster)
    ok('room: a second kept file uploading for another piece is one_at_a_time', o == {'ok': False, 'error': 'one_at_a_time'}, o)
    again = FSTART(w)
    ok('room: the same piece again replaces the one uploading', again['ok'] and orow(w, r['submission_id']) == [] and queued(w, r['path']) == 1, again)
    STORE(w, again['path']); f = FFINISH(w, again['submission_id'])
    ok('room: once it is in, another piece is taken', f['ok'] and FSTART(w, a=w.poster)['ok'])
    # 200 MB a student
    d.run("delete from submission where enrollment_id = :e", e=w.eli)
    big_rows(w, w.dev, 9, 'ready')        # 180 MB
    u = FSTART(w, e=w.dev, n=20971520)
    STORE(w, u['path'])
    ok('room: up to 200 MB is taken', u['ok'] and FFINISH(w, u['submission_id'], n=20971520, e=w.dev)['ok'], u)
    s = FSTART(w, e=w.dev, a=w.poster, n=1)
    ok('room: a student past 200 MB of kept files is student_full', s == {'ok': False, 'error': 'student_full'}, s)
    ok('room: another student in the class still has room', FSTART(w, e=w.eli, n=20971520)['ok'])
    # measured over declared
    d.run("delete from submission where enrollment_id = :e", e=w.eli)
    m = FSTART(w, e=w.eli, n=5000)
    STORE(w, m['path'])
    f = FFINISH(w, m['submission_id'], n=5001, e=w.eli)
    ok('room: a file bigger than its start declared is not_kept; the send goes and its file is queued',
       f == {'ok': False, 'error': 'not_kept'} and state(w, m['submission_id']) is None and queued(w, m['path']) == 1, f)
    m = FSTART(w, e=w.eli, n=5000)
    STORE(w, m['path'])
    ok('room: the size declared exactly is taken', FFINISH(w, m['submission_id'], n=5000, e=w.eli)['ok'])
    d.close()

# == remove ==
def scen_remove():
    w = world('remove'); d = w.d
    sub, path = file_in(w)
    x = T(d, 'delete_submission(:s, gen_random_uuid())', s=sub)
    ok("remove: the teacher's Delete removes it and queues its file", x['deleted'] and orow(w, sub) == [] and queued(w, path) == 1, x)
    sub, path = file_in(w, 'doc', e=w.dev)
    d.run("update submission_original set started_at = now() - interval '400 days' where submission_id = :s", s=sub)
    d.run("insert into course_opened (course_id, last_opened_at) values (:c, now() - interval '400 days') "
          "on conflict (course_id) do update set last_opened_at = excluded.last_opened_at", c=w.c)
    d.run("update course set created_at = now() - interval '500 days' where id = :c", c=w.c)
    d.one('select _photo_keep_class(:c, now())', c=w.c)
    ok('remove: Keep Photos Until removes it and queues its file', orow(w, sub) == [] and queued(w, path) == 1, (orow(w, sub), queued(w, path)))
    r = FSTART(w, e=w.eli)
    d.run("update submission set created_at = now() - interval '3 hours' where id = :s", s=r['submission_id'])
    d.run("update submission_original set started_at = now() - interval '3 hours' where submission_id = :s", s=r['submission_id'])
    d.one('select _work_drop_expired(:c)', c=w.c)
    ok('remove: a send not finished in two hours goes, and its file is queued', orow(w, r['submission_id']) == [] and queued(w, r['path']) == 1)
    d.close()

# == roles ==
def scen_roles():
    w = world('roles'); d = w.d
    for fn, args in (('student_submit.file_start', "'x', :s, :s, 'new', 'pages', 1, null, null, :s, 'ip'"),
                     ('student_submit.file_where', "'x', :s, :s, 'ip'"), ('student_submit.file_finish', "'x', :s, :s, 1, null, 'ip'"),
                     ('student_submit._kept_room', ':s, :s, :s, 1')):
        for role, uid in (('authenticated', A), ('anon', None)):
            e = err(lambda: d.role(role, 'select %s(%s)' % (fn, args), uid, s=w.c))
            ok('roles: %s cannot call %s (42501)' % (role, fn.split('.')[1]), e and e[1] == '42501', e)
    e = err(lambda: S(d, "student_submit._kept_room(:c, :c, :c, 1)", c=w.c))
    ok('roles: the edge function cannot call the helper', e and e[1] == '42501', e)
    e = err(lambda: d.role('authenticated', 'select path from submission_original', A))
    ok('roles: a signed-in teacher cannot read the table', e and e[1] == '42501', e)
    for role, uid in (('authenticated', A), ('anon', None)):
        e = err(lambda: d.role(role, "insert into storage.objects (bucket_id, name) values ('work-originals', :n)", uid, n=w.c + '/y.pages'))
        ok('roles: %s cannot put a file in the bucket' % role, e is not None, e)
    d.close()

# == race ==
def scen_race():
    w = world('race'); d = w.d
    stuck = []; errors = []
    for i in range(10):
        e = [w.cece, w.dev, w.eli][i % 3]
        d.run('delete from submission where enrollment_id = :e', e=e)
        tok = w.tok[e]
        def run(fn):
            c = Db.__new__(Db); c.name = d.name; c.c = d.other(); c.in_tx = False
            t0 = time.time()
            try: fn(c)
            except Exception as x: errors.append(str(x)[:200])
            if time.time() - t0 > 20: stuck.append(fn.__name__)
            c.c.close()
        def kept(c):
            r = S(c, "student_submit.file_start(:t, :e, :a, 'new', 'pages', 5000, null, null, :q, 'ip')", t=tok, e=e, a=w.a, q=nid())
            if r.get('ok'):
                c.run("insert into storage.objects (bucket_id, name, metadata) values ('work-originals', :n, '{}'::jsonb)", n=r['path'])
                S(c, "student_submit.file_finish(:t, :e, :s, 4800, :h, 'ip')", t=tok, e=e, s=r['submission_id'], h=SHA)
        def photos(c):
            r = S(c, "student_submit.send_start(:t, :e, :a, :p::text::jsonb, null, null, :q, 'ip')", t=tok, e=e, a=w.a,
                  p=J([{'width': 1500, 'height': 2000}]), q=nid())
            if r.get('ok'):
                for f in r['files']:
                    for p in (f['path'], f['thumb_path']):
                        c.run("insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', 300000, 'mimetype', 'image/jpeg'))", b=BUCKET, n=p)
                S(c, "student_submit.send_finish(:t, :e, :s, :f::text::jsonb, 'ip')", t=tok, e=e, s=r['submission_id'],
                  f=J([{'file_id': f['file_id'], 'sha256': 'a' * 64} for f in r['files']]))
        ts = [threading.Thread(target=run, args=(f,)) for f in (kept, photos)]
        [t.start() for t in ts]; [t.join(30) for t in ts]
        if len(sent_rows(w, e=e)) != 1: errors.append(('rows', i, sent_rows(w, e=e)))
    ok('race: Send Just the File and a send of photos at once, ten times: one sent each time, no error, nothing stuck',
       not errors and not stuck, (errors[:3], stuck))
    d.run('delete from submission where enrollment_id = :e', e=w.cece)
    req = nid(); out = []
    def same():
        c = Db.__new__(Db); c.name = d.name; c.c = d.other(); c.in_tx = False
        out.append(S(c, "student_submit.file_start(:t, :e, :a, 'new', 'doc', 5000, null, null, :q, 'ip')", t=w.tok[w.cece], e=w.cece, a=w.a, q=req))
        c.c.close()
    ts = [threading.Thread(target=same) for _ in range(2)]
    [t.start() for t in ts]; [t.join(30) for t in ts]
    ok('race: the same request from two devices at once: one submission, one file, the same name twice',
       d.one('select count(*) from submission where enrollment_id = :e', e=w.cece) == 1
       and d.one('select count(*) from submission_original o join submission s on s.id = o.submission_id where s.enrollment_id = :e', e=w.cece) == 1
       and len(out) == 2 and out[0]['path'] == out[1]['path'], out)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    text = text_of(FILE)
    ok('apply: plain ASCII, no backslash', all(ord(ch) < 128 for ch in text) and '\\' not in text)
    r = d.file(FPS)
    ok('apply: the fingerprints file has no rows before', r == 'ok' and d.rows == [], (r, d.rows))
    before = catalog(d.c)
    r = d.file(FILE); after = catalog(d.c)
    gone, new = differences(before, after)
    ok('apply: it applies', r == 'ok', r)
    counts = lambda l: l.startswith(('depends ', 'comments ', 'internal triggers '))
    patched = ('_send_begin', '_work_check_send_files', '_submission_json', 'student_submit.work(', 'teacher_original_link',
               'submission_original', 'work-originals')
    mine = patched + ('file_start', 'file_where', 'file_finish', '_kept_room', 'kind')
    ok('apply: only what the header names changes', all(counts(l) or any(m in l for m in patched) for l in gone)
       and all(counts(l) or any(m in l for m in mine) for l in new),
       ([l for l in gone if not counts(l) and not any(m in l for m in patched)][:5], [l for l in new if not counts(l) and not any(m in l for m in mine)][:5]))
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == after, r)
    r = d.file(POST)
    ok('apply: the postcheck: every row ok', r == 'ok' and d.rows and all(x[1] is True for x in d.rows), d.rows)
    ok('apply: the undo first', d.file(UNDO) == 'ok')
    HOLD = d.one("select pg_get_functiondef('public._work_hold()'::regprocedure)")
    for what, setup, undo in (
        ('a relied function not as tested', "create or replace function public._work_hold() returns interval language sql immutable "
         "set search_path to 'public', 'pg_temp' as $f$ select interval '3 hours' $f$", HOLD),
        ('a patched function not as tested', "comment on function public._submission_json(uuid) is 'x'", None),
        ('the bucket made public', "update storage.buckets set public = true where id = 'work-originals'",
         "update storage.buckets set public = false where id = 'work-originals'"),
        ('the bucket taking another type', "update storage.buckets set allowed_mime_types = array['text/plain'] where id = 'work-originals'",
         "update storage.buckets set allowed_mime_types = array['%s'] where id = 'work-originals'" % DOCX),
        ('another file_start there', "create function student_submit.file_start(text) returns jsonb language sql as $f$ select null::jsonb $f$",
         'drop function student_submit.file_start(text)'),
        ('another column on the table', "alter table submission_original add column extra text", 'alter table submission_original drop column extra'),
        ('another path check', "alter table submission_original drop constraint submission_original_path_shape; "
         "alter table submission_original add constraint submission_original_path_shape check (path like '%.docx')",
         "alter table submission_original drop constraint submission_original_path_shape; alter table submission_original add constraint "
         "submission_original_path_shape check (path = course_id::text || '/' || submission_id::text || '.docx')"),
    ):
        d.run(setup)
        mid = catalog(d.c)
        r = d.file(FILE)
        stopped = r.startswith('STOPPED') and catalog(d.c) == mid
        if what == 'a patched function not as tested':
            # A comment is not part of pg_get_functiondef: the file applies, and must.
            stopped = r == 'ok'; d.file(UNDO)
        ok('apply: %s: stopped, nothing changed' % what, stopped, r)
        if undo: d.run(undo)
    d.run("create or replace function public._work_check_send_files(p_submission_id uuid, p_files jsonb) returns void "
          "language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $f$ begin perform 1; end; $f$")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a patched function changed: stopped, nothing changed', r.startswith('STOPPED') and 'is not the definition' in r and catalog(d.c) == mid, r)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    before = catalog(d.c)
    rev = SAVE(w, words('With a Word file'), 0)['rev']
    s = START(w, rev)
    ok('undo: the file', d.file(FILE) == 'ok')
    S(d, "student_submit.original_start(:t, :e, :s, 5000, 'ip')", t=w.tok[w.cece], e=w.cece, s=s['submission_id'])
    S(d, "student_submit.original_finish(:t, :e, :s, 4000, :h, 'ip')", t=w.tok[w.cece], e=w.cece, s=s['submission_id'], h=SHA)
    r = d.file(UNDO)
    gone, new = differences(before, catalog(d.c))
    ok('undo: the catalog is exactly as before the file', r == 'ok' and not gone and not new, (r, gone[:3], new[:3]))
    ok('undo: a kept Word file stays, named .docx', d.all('select status, path like :p from submission_original', p='%.docx') == [['ready', True]])
    ok('undo: a second run changes nothing', d.file(UNDO) == 'ok' and not any(differences(before, catalog(d.c))))
    ok('undo: the file again', d.file(FILE) == 'ok' and there(d))
    file_in(w, 'pages', e=w.dev)
    mid = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: refused while a Pages file is kept, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    d.close()

SCENARIOS = {'send': scen_send, 'replace': scen_replace, 'refused': scen_refused, 'unchanged': scen_unchanged,
             'room': scen_room, 'remove': scen_remove, 'roles': scen_roles, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo}

if __name__ == '__main__':
    for name in (sys.argv[1:] or list(SCENARIOS)):
        try:
            SCENARIOS[name]()
        except Exception:
            import traceback
            ok('%s: ran to the end' % name, False, traceback.format_exc()[-400:])
    finish()
