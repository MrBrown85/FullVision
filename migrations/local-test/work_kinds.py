"""The five kinds of work a piece takes: migrations/2026120205_work_kinds.sql on a database rebuilt from the repo and
proved equal to it (scripts/db-rebuild.mjs --check) (sections/2026-12-01-work-kinds.md).

    PGPORT=<port> PGDATABASE=<db> python3 work_kinds.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 work_kinds.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 work_kinds.py sends race     or some

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here,
taken back to before the file by its undo when the template already has it (migrations/baseline/ is kept as live
will be after the apply). Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  rule      public._work_takes for every one of the 48 ways a row can hold the five answers, and the table's check
            beside it: a row is storable exactly when it takes nothing or the rule has one true. _kind_off for
            every kind of page under every Photos, Files and Text Editor (a photo by Photos, a PDF's page by Files,
            a page from a Word file by Text Editor), writing, no pages at all, and a page that says something else
            (22023).
  before    without the file the two keys are refused, and every kind is taken whatever the piece says.
  teacher   set_assessment_student_work: the four keys stored and answered, alone and all five ticks in one save;
            a value that is not true or false refused; a change that leaves no kind on refused with the row as it
            was; No keeps the ticks and Yes brings them back; the same key twice answers once; another teacher's
            piece is not found; the teacher's list carries both, and says work_kinds for a class with pieces or
            none. set_assessment_recording: the last kind cannot be turned off; everything else as before.
  read      the student page's read (work): takes for pieces of every shape, all false for a piece that takes
            nothing; a link alone (no recording) is offered and taken.
  sends     pages and writing refused as kind_off when their kind is off, through every route that starts them
            (send_start, replace, revision_start, writing_start with each intent), with nothing stored; taken when
            it is on; a draft (writing_save) never refused; a file sent as it is (file_start) and a Word file's
            original (original_start) taken whatever Files says (slice D2 is not in this file); the same request
            again answers as it did after the kind is turned off; a send started before then still finishes.
  rec       a recording part (rec_part_start, rec_take_start) and its send refused as kind_off without Recording; a
            link without Link; not_taking_work only when the piece takes no work; a link alone taken.
  released  everything the released app and the deployed edge function send, on pieces with every default: the
            saves stored as before, the student routes answering exactly as a copy without the file (but for the
            new `takes`), a photo, writing, a Word file, a recording and a link each taken; on a piece set to photos
            a Word file's original is kept and a .doc sent as it is is taken, as without the file.
  race      the file applied while a save is open waits for it and then applies, and stops cleanly past the lock
            timeout; two saves that would each turn off one of a piece's last two kinds, both orders, three times
            each: the second waits, exactly one is refused, one kind is left; a student's recording start waits
            for a teacher's save of the piece and is then held to it; no deadlock.
  roles     no client role can call the two new functions; the twelve patched functions keep the grants they had.
  apply     only what the header names changes in the catalog; a second run changes nothing; each guard stops with
            the catalog unchanged; the precheck before and the postcheck after; plain ASCII, no backslash.
  undo      PART 0 alone: every send is answered as before the file and the ticks stay stored. The whole file: the
            catalog and every function byte for byte as before (but for two empty column slots); it runs twice;
            the file applies again.
"""
import itertools, json, os, re, sys, threading, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import student_writing  # gives Db.verify the hashed device token of 2026112401
from student_writing import sign_in, put_list, md5, without_last_check, tup, words
from card_codes_common import Db, ok, finish, nid, split, text_of, sqlstate, message, connect, KEY_ID
from catalog import catalog, differences

FILE = '../2026120205_work_kinds.sql'
UNDO = 'work-kinds-undo.sql'
PRE = 'work-kinds-live-precheck.sql'
POST = 'work-kinds-live-postcheck.sql'
A = '11111111-1111-1111-1111-111111111111'; B = '22222222-2222-2222-2222-222222222222'
# The teacher's four, then the student page's read, then the seven that refuse (the undo's PART 0 takes those back).
PATCHED = ['public._assessment_work_json(uuid)', 'public.set_assessment_student_work(uuid,jsonb,uuid)',
           'public.set_assessment_recording(uuid,jsonb,uuid)', 'public.list_course_submissions(uuid)',
           'student_submit.work(text,uuid,text)',
           'student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)',
           'student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'student_submit._rec_ctx(text,uuid,uuid,boolean)',
           'student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
           'student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)',
           'student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)', 'student_submit.rec_link(text,uuid,uuid,text,uuid,text)']
RELIED = ['student_submit.send_start(text,uuid,uuid,jsonb,text,text,uuid,text)',
          'student_submit.replace(text,uuid,uuid,jsonb,text,text,uuid,text)',
          'student_submit.writing_start(text,uuid,uuid,text,jsonb,integer,text,text,uuid,text)',
          'student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)',
          'student_submit.original_start(text,uuid,uuid,bigint,text)',
          'student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)',
          'public.list_course_submissions_since(uuid,text)']
NEW = ['public._work_takes(text,boolean,boolean,boolean,boolean)', 'student_submit._kind_off(jsonb,jsonb,boolean)']
BUCKET = 'student-photos'; AUDIO = 'student-audio'
KINDS = ('photos', 'files', 'writing', 'recording', 'link')
NONE_ON = 'a piece that takes work takes at least one of photos, files, writing, a recording or a link'
OFF = {'ok': False, 'error': 'kind_off'}
# Every table a student's send can leave a row in.
HOLDS = ('submission', 'submission_file', 'submission_writing', 'submission_original', 'submission_link', 'submission_recording',
         'recording_part', 'recording_take', 'student_submit.send_log')

def T(d, sql, uid=A, **kw): return d.teacher(sql, uid, **kw)
def S(d, sql, **kw): return d.service(sql, **kw)
def J(x): return json.dumps(x)
def applied(d): return d.one("select to_regprocedure('public._work_takes(text,boolean,boolean,boolean,boolean)') is not null")
def err(fn):
    try: fn()
    except Exception as e: return (sqlstate(e), message(e))
    return None

class W: pass

def world(tag, with_file=True):
    """Teacher A: Science 8 (student page and Send Work on; Cece and Dev with cards). Teacher B: Bravo 10, one piece.
    Pieces are made as they are needed (piece)."""
    d = Db('wk_' + tag)
    w = W(); w.d = d
    if applied(d):
        r = d.file(UNDO)
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: %s' % r)
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    for b in (BUCKET, AUDIO, 'work-originals', 'student-takes'):
        d.run("insert into storage.buckets (id, name) values (:b, :b) on conflict do nothing", b=b)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def enrol(c, first, uid=A):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                     uid, c=c, f=first)['enrollment_id'])
    w.c = course('Science 8'); w.cb = course('Bravo 10', B)
    d.run("update course set student_page_enabled = true, send_work = true where id = any (:ids)", ids=[w.c, w.cb])
    w.cece, w.dev = (enrol(w.c, n) for n in ('Cece', 'Dev'))
    w.tok = {}
    for e in (w.cece, w.dev):
        code, _pw, _row = d.make(e, w.c, A)
        w.tok[e] = sign_in(d, code)
    w.n = 0
    def piece(sends='photos', rec=False, link=False, c=None, uid=A, **cols):
        """A piece, its settings put straight on the table (so a world without the file can make one too)."""
        w.n += 1
        a = str(T(d, "create_assessment(:c, :t)", uid, c=c or w.c, t='Piece %d' % w.n))
        d.run('update assessment set students_send = :s, takes_recording = :r, takes_link = :l where id = :a', s=sends, r=rec, l=link, a=a)
        for k, v in cols.items():
            d.run('update assessment set %s = :v where id = :a' % k, v=v, a=a)
        return a
    w.piece = piece
    w.ab = piece(c=w.cb, uid=B)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def made(w, photos=True, files=False, writing=True, recording=False, link=False):
    """A piece taking exactly these kinds (the file applied)."""
    return w.piece('photos_files' if files else 'photos', recording, link, takes_photos=photos, takes_writing=writing)
def set_work(w, a, patch, uid=A, key=None):
    return T(w.d, 'set_assessment_student_work(:a, cast(:p as jsonb), cast(:k as uuid))', uid, a=a, p=J(patch), k=key or nid())
def set_rec(w, a, patch, uid=A, key=None):
    return T(w.d, 'set_assessment_recording(:a, cast(:p as jsonb), cast(:k as uuid))', uid, a=a, p=J(patch), k=key or nid())
def row(d, a):
    return tuple(d.all('select students_send, takes_photos, takes_writing, takes_recording, takes_link from assessment where id = :a', a=a)[0])
def stored(w):
    """How many rows a student's sends have left, table by table."""
    return tuple(w.d.one('select count(*) from %s' % t) for t in HOLDS)
def WORK(w, e=None):
    e = e or w.cece
    r = S(w.d, "student_submit.work(:t, :e, 'ip')", t=w.tok[e], e=e)
    return {x['id']: x for x in r['assessments']}
def pages(n=1, src=None): return [dict({'width': 1500, 'height': 2000}, **({'from': src} if src else {})) for _ in range(n)]
def PAGES(w, a, pg=None, route='send_start', e=None, req=None):
    e = e or w.cece
    return S(w.d, "student_submit.%s(:t, :e, :a, :p::text::jsonb, null, null, :q, 'ip')" % route, t=w.tok[e], e=e, a=a,
             p=J(pg if pg is not None else pages()), q=req or nid())
def REVISE(w, a, pg=None, e=None, req=None):
    e = e or w.cece
    return S(w.d, "student_submit.revision_start(:t, :e, :a, :p::text::jsonb, null, :q, 'ip')", t=w.tok[e], e=e, a=a,
             p=J(pg if pg is not None else pages()), q=req or nid())
def UPLOAD(w, files):
    for f in files:
        for p in (f['path'], f['thumb_path']):
            w.d.run("insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', 300000, 'mimetype', 'image/jpeg'))",
                    b=BUCKET, n=p)
def FINISH(w, r, e=None, route='send_finish'):
    e = e or w.cece
    UPLOAD(w, r['files'])
    return S(w.d, "student_submit.%s(:t, :e, :s, :f::text::jsonb, 'ip')" % route, t=w.tok[e], e=e, s=r['submission_id'],
             f=J([{'file_id': f['file_id'], 'sha256': 'a' * 64} for f in r['files']]))
def SAVE(w, a, text, base=0, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.writing_save(:t, :e, :a, :b::text::jsonb, :r, 'ip')", t=w.tok[e], e=e, a=a, b=J(words(text)), r=base)
def WRITE(w, a, rev, n=0, intent='new', e=None, req=None, src=None):
    e = e or w.cece
    return S(w.d, "student_submit.writing_start(:t, :e, :a, :i, :p::text::jsonb, :r, null, null, :q, 'ip')", t=w.tok[e], e=e, a=a,
             i=intent, p=J(pages(n, src)), r=rev, q=req or nid())
def FILE_START(w, a, kind='doc', intent='new', e=None, req=None):
    e = e or w.cece
    return S(w.d, "student_submit.file_start(:t, :e, :a, :i, :k, 5000, null, null, :q, 'ip')", t=w.tok[e], e=e, a=a, i=intent, k=kind, q=req or nid())
def ORIGINAL(w, sub, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.original_start(:t, :e, :s, 5000, 'ip')", t=w.tok[e], e=e, s=sub)
def PART(w, a, e=None, req=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_part_start(:t, :e, :a, null, 60000, '[10, 50, 90]'::jsonb, 'audio/webm', 500000, :q, 'ip')",
             t=w.tok[e], e=e, a=a, q=req or nid())
def PART_IN(w, a, e=None):
    """A part recorded, uploaded and finished."""
    e = e or w.cece
    r = PART(w, a, e); assert r['ok'], r
    w.d.run("insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', 400000, 'mimetype', 'audio/webm'))",
            b=AUDIO, n=r['path'])
    f = S(w.d, "student_submit.rec_part_finish(:t, :e, :p, true, :h, 'ip')", t=w.tok[e], e=e, p=r['part_id'], h='c' * 64); assert f['ok'], f
    return r['part_id']
def TAKE(w, a, e=None, take=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_take_start(:t, :e, :a, 'audio/webm', :k, null, :dv, 'ip')", t=w.tok[e], e=e, a=a, k=take or nid(), dv='d' * 64)
def REC_SEND(w, a, e=None, req=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_send(:t, :e, :a, null, :q, 'ip')", t=w.tok[e], e=e, a=a, q=req or nid())
def LINK(w, a, e=None, req=None, url='https://example.test/my-recording'):
    e = e or w.cece
    return S(w.d, "student_submit.rec_link(:t, :e, :a, :u, :q, 'ip')", t=w.tok[e], e=e, a=a, u=url, q=req or nid())
def REC(w, a, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a)
def revision_open(w, a, e=None):
    """The student's photo handed in and returned for a revision."""
    e = e or w.cece
    r = PAGES(w, a, e=e); assert r['ok'], r
    f = FINISH(w, r, e); assert f['ok'], f
    T(w.d, "return_for_revision(:a, :e, '{\"what_to_fix\": \"Add a conclusion.\"}'::jsonb, gen_random_uuid())", a=a, e=e)

def takes_of(send, photos, writing, rec, link):
    on = send != 'nothing'
    return {'photos': on and photos, 'files': send == 'photos_files', 'writing': on and writing, 'recording': on and rec, 'link': on and link}

# == rule ==
def s_rule():
    w = world('rule'); d = w.d
    a = w.piece()
    wrong = []; unstorable = []; n = 0; refused = 0
    for send in ('nothing', 'photos', 'photos_files'):
        for photos, writing, rec, link in itertools.product((True, False), repeat=4):
            n += 1
            want = takes_of(send, photos, writing, rec, link)
            e = err(lambda: d.run('update assessment set students_send = :s, takes_photos = :p, takes_writing = :w, takes_recording = :r, '
                                  'takes_link = :l where id = :a', s=send, p=photos, w=writing, r=rec, l=link, a=a))
            fits = send == 'nothing' or any(want.values())
            refused += 0 if e is None else 1
            if (e is None) != fits or (e is not None and (e[0] != '23514' or 'assessment_takes_one_check' not in e[1])):
                unstorable.append((send, photos, writing, rec, link, e))
            got = d.one('select public._work_takes(:s, :p, :w, :r, :l)', s=send, p=photos, w=writing, r=rec, l=link)
            if got != want: wrong.append((send, photos, writing, rec, link, got))
    ok('rule: public._work_takes answers every one of the %d ways a row can hold the five' % n, n == 48 and not wrong, wrong[:3])
    ok('rule: the check stores a row exactly when it takes nothing or one kind is on (1 of the 48 refused)', not unstorable and refused == 1,
       (refused, unstorable[:3]))
    ok('rule: a new piece takes nothing, with Photos and Text Editor stored as on',
       row(d, w.piece('nothing')) == ('nothing', True, True, False, False))
    def off(t, pg=None, writing=False):
        return d.one('select student_submit._kind_off(cast(:t as jsonb), cast(:p as jsonb), :w)', t=J(t), p=J(pg or []), w=writing)
    bad = []
    for photos, files, writing in itertools.product((True, False), repeat=3):
        t = {'photos': photos, 'files': files, 'writing': writing, 'recording': False, 'link': False}
        for src, want in (('photo', not photos), ('pdf', not files), ('word', not writing), (None, not (photos or files))):
            if off(t, pages(2, src)) != want: bad.append((photos, files, writing, src))
        if off(t, pages(1, 'photo') + pages(1, 'pdf')) != (not (photos and files)): bad.append((photos, files, 'photo and pdf'))
        if off(t, pages(1, 'word'), writing=True) != (not writing): bad.append((photos, files, writing, 'a Word file: its writing and a picture'))
        t = dict(t, writing=False)
        if off(t) is not False: bad.append((photos, files, 'no pages and no writing (a file sent as it is)'))
        if off(t, pages(1, None) if (photos or files) else [], writing=True) is not True: bad.append((photos, files, 'writing'))
        if off(dict(t, writing=True), [], writing=True) is not False: bad.append((photos, files, 'writing on'))
    ok('rule: _kind_off for a photo (Photos), a PDF page (Files), a page from a Word file (Text Editor), a page that does not say, no pages at all and writing, under every Photos, Files and Text Editor', not bad, bad)
    ok('rule: nothing sent is nothing refused', off({k: False for k in KINDS}) is False)
    all_on = {k: True for k in KINDS}
    for pg, why in (([{'from': 'scan'}], 'another word'), ([{'from': 7}], 'a number'), ([{'from': ['photo']}], 'a list')):
        e = err(lambda: off(all_on, pg))
        ok('rule: a page from %s is the caller\'s bug (22023)' % why, e is not None and e[0] == '22023', e)
    ok('rule: a page whose from is null does not say', off(all_on, [{'from': None}]) is False)
    d.close()

# == before ==
def s_before():
    w = world('before', with_file=False); d = w.d
    a = w.piece('photos')
    for k in ('takes_photos', 'takes_writing', 'takes_recording', 'takes_link'):
        e = err(lambda: set_work(w, a, {k: False}))
        ok('before: set_assessment_student_work refuses %s' % k, e == ('22023', 'unknown setting %s' % k), e)
    lst = T(d, 'list_course_submissions(:c)', c=w.c)
    ok('before: the teacher\'s list has neither key, and does not say work_kinds', 'takes_photos' not in lst['assessments'][0] and 'work_kinds' not in lst, sorted(lst))
    ok('before: the student page\'s read has no takes', 'takes' not in WORK(w)[a])
    r = FILE_START(w, a, 'doc')
    ok('before: a .doc sent as it is is taken on a piece set to photos', r.get('ok') is True, r)
    d.close()

# == teacher ==
def s_teacher():
    w = world('teacher'); d = w.d
    a = w.piece('photos')
    r = set_work(w, a, {'takes_photos': False})
    ok('teacher: Photos off is stored and answered', row(d, a) == ('photos', False, True, False, False) and r['takes_photos'] is False
       and r['takes_writing'] is True, r)
    r = set_work(w, a, {'takes_photos': True, 'takes_writing': False})
    ok('teacher: Photos on and Text Editor off in one save', row(d, a) == ('photos', True, False, False, False) and r['takes_writing'] is False, r)
    r = set_work(w, a, {'students_send': 'photos_files', 'takes_photos': False, 'takes_writing': False, 'takes_recording': True, 'takes_link': True})
    ok('teacher: all five ticks in one save', row(d, a) == ('photos_files', False, False, True, True)
       and (r['takes_recording'], r['takes_link']) == (True, True), r)
    r = set_work(w, a, {'students_send': 'photos', 'takes_recording': False})
    ok('teacher: a link alone, with no recording', row(d, a) == ('photos', False, False, False, True), row(d, a))
    was = row(d, a)
    for patch, why in (({'takes_link': False}, 'the last tick turned off'), ({'takes_link': False, 'takes_photos': False}, 'two off, none left'),
                       ({'students_send': 'photos', 'takes_link': False, 'takes_recording': False}, 'the last two off')):
        e = err(lambda: set_work(w, a, patch))
        ok('teacher: %s is refused (22023), the row as it was' % why, e == ('22023', NONE_ON) and row(d, a) == was, (e, row(d, a)))
    r = set_work(w, a, {'takes_link': False, 'takes_writing': True})
    ok('teacher: the last tick off with another turned on in the same save', row(d, a) == ('photos', False, True, False, False), row(d, a))
    r = set_work(w, a, {'students_send': 'photos_files', 'takes_writing': False})
    ok('teacher: Files alone', row(d, a) == ('photos_files', False, False, False, False), row(d, a))
    e = err(lambda: set_work(w, a, {'students_send': 'photos'}))
    ok('teacher: Files off with nothing else on is refused', e == ('22023', NONE_ON) and row(d, a)[0] == 'photos_files', e)
    set_work(w, a, {'students_send': 'nothing'})
    ok('teacher: No keeps the ticks as stored', row(d, a) == ('nothing', False, False, False, False), row(d, a))
    e = err(lambda: set_work(w, a, {'students_send': 'photos'}))
    ok('teacher: Yes with no tick on is refused (Files is not remembered: it is the Yes itself)', e == ('22023', NONE_ON), e)
    set_work(w, a, {'students_send': 'photos', 'takes_photos': True})
    set_work(w, a, {'students_send': 'nothing'}); set_work(w, a, {'students_send': 'photos'})
    ok('teacher: No and then Yes brings Photos back', row(d, a) == ('photos', True, False, False, False), row(d, a))
    set_work(w, a, {'students_send': 'nothing', 'takes_photos': False, 'takes_writing': False})
    ok('teacher: a piece that takes nothing may hold every tick off', row(d, a) == ('nothing', False, False, False, False))
    set_work(w, a, {'students_send': 'photos', 'takes_photos': True, 'takes_writing': True})
    for k in ('takes_photos', 'takes_writing', 'takes_recording', 'takes_link'):
        for v in ('yes', 1, None, [True]):
            e = err(lambda: set_work(w, a, {k: v}))
            if e != ('22023', '%s must be true or false' % k): ok('teacher: %s %r is refused' % (k, v), False, e)
    ok('teacher: a value that is not true or false is refused for each of the four keys (22023)', True)
    e = err(lambda: set_work(w, a, {'takes_files': True}))
    ok('teacher: a key that is not a setting is still refused', e == ('22023', 'unknown setting takes_files'), e)
    e = err(lambda: set_work(w, w.ab, {'takes_photos': False}))
    ok('teacher: another teacher\'s piece is not found, and not changed', e is not None and e[0] == 'P0002' and row(d, w.ab)[1] is True, e)
    key = nid()
    one = set_work(w, a, {'takes_photos': False}, key=key); set_work(w, a, {'takes_photos': True})
    two = set_work(w, a, {'takes_photos': False}, key=key)
    ok('teacher: the same key twice answers once and writes once', one == two and row(d, a)[1] is True, (two, row(d, a)))
    set_work(w, a, {'takes_writing': False})
    lst = {x['id']: x for x in T(d, 'list_course_submissions(:c)', c=w.c)['assessments']}
    ok('teacher: the teacher\'s list carries both keys', lst[a]['takes_photos'] is True and lst[a]['takes_writing'] is False, lst[a])
    whole = T(d, 'list_course_submissions(:c)', c=w.c); since = T(d, 'list_course_submissions_since(:c, null)', c=w.c)
    ok('teacher: the list says this server keeps the kinds (work_kinds), read whole or through _since', whole.get('work_kinds') is True
       and since.get('work_kinds') is True and sorted(whole) == ['assessments', 'bucket', 'course', 'submissions', 'uploads', 'work_kinds'], sorted(whole))
    same = T(d, 'list_course_submissions_since(:c, :v)', c=w.c, v=since['version'])
    ok('teacher: and an unchanged list is still answered in a few bytes', same == {'unchanged': True, 'version': since['version']}, same)
    empty = str(T(d, "create_course(p_name => 'Empty 9', p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())"))
    ok('teacher: a class with no piece says so too', T(d, 'list_course_submissions(:c)', c=empty).get('work_kinds') is True)
    e = err(lambda: T(d, 'list_course_submissions(:c)', B, c=w.c))
    ok('teacher: another teacher\'s class is still not found', e is not None and e[0] == 'P0002', e)
    r = set_work(w, a, {'after_due': 'stop', 'students_see_markup': False})
    ok('teacher: a save of other settings leaves the ticks', row(d, a) == ('photos', True, False, False, False) and r['after_due'] == 'stop', r)
    # set_assessment_recording: the last kind cannot be turned off there either.
    b = made(w, photos=False, writing=False, recording=True, link=True)
    r = set_rec(w, b, {'takes_link': False})
    ok('recording save: one of two turned off', row(d, b) == ('photos', False, False, True, False) and r['takes_link'] is False, r)
    e = err(lambda: set_rec(w, b, {'takes_recording': False}))
    ok('recording save: the last kind off is refused (22023), the row as it was', e == ('22023', NONE_ON) and row(d, b)[3] is True, e)
    r = set_rec(w, b, {'takes_recording': False, 'takes_link': True})
    ok('recording save: swapped for a link in one save', row(d, b) == ('photos', False, False, False, True), row(d, b))
    key = nid()
    one = set_rec(w, b, {'recording_minutes': 5}, key=key); two = set_rec(w, b, {'recording_minutes': 5}, key=key)
    ok('recording save: the same key twice answers once', one == two and one['recording_minutes'] == 5, two)
    c = w.piece('nothing')
    r = set_rec(w, c, {'takes_recording': True})
    ok('recording save: a recording on a piece that took nothing still turns Student Work on (photos_files), as before',
       row(d, c) == ('photos_files', True, True, True, False), row(d, c))
    set_work(w, c, {'students_send': 'nothing'})
    r = set_rec(w, c, {'takes_recording': False})
    ok('recording save: off on a piece that takes nothing is taken', row(d, c) == ('nothing', True, True, False, False), row(d, c))
    dup = str(T(d, 'duplicate_assessment(:a, gen_random_uuid())', a=a))
    ok('teacher: a copy starts taking nothing, both new answers on, as before the file', row(d, dup) == ('nothing', True, True, False, False), row(d, dup))
    d.close()

# == read ==
def s_read():
    w = world('read'); d = w.d
    shapes = [dict(photos=p, files=f, writing=wr, recording=r, link=l)
              for p, f, wr, r, l in itertools.product((True, False), repeat=5) if p or f or wr or r or l]
    ids = {made(w, **s): s for s in shapes}
    seen = WORK(w)
    wrong = [(s, seen.get(a, {}).get('takes')) for a, s in ids.items() if seen.get(a, {}).get('takes') != s]
    ok('read: work says takes for each of the %d shapes a piece that takes work can have' % len(ids), len(ids) == 31 and not wrong, wrong[:3])
    ok('read: and still says students_send beside it, for an older page', all(seen[a]['students_send'] == ('photos_files' if s['files'] else 'photos')
                                                                              for a, s in ids.items()))
    a = made(w)
    r = PAGES(w, a); FINISH(w, r)
    set_work(w, a, {'students_send': 'nothing'})
    ok('read: a piece that stopped taking work, shown for what was sent, takes nothing', WORK(w)[a]['takes'] == {k: False for k in KINDS}, WORK(w)[a]['takes'])
    link_only = made(w, photos=False, writing=False, link=True)
    s = REC(w, link_only)
    ok('read: a link alone: the recording read offers a link and no recording, open', s['ok'] and s['settings']['takes_link'] is True
       and s['settings']['takes_recording'] is False and s['settings']['open'] is True, s.get('settings'))
    lst = S(d, "student_submit.rec_list(:t, :e, 'ip')", t=w.tok[w.cece], e=w.cece)
    ok('read: and the list of recording pieces names it', link_only in [x['assessment_id'] for x in lst['recordings']], lst.get('recordings'))
    d.close()

# == sends ==
def s_sends():
    w = world('sends'); d = w.d
    def refused(name, fn, want=OFF):
        before = stored(w)
        r = fn()
        ok('sends: %s: kind_off, nothing stored' % name, r == want and stored(w) == before, (r, before, stored(w)))
    def taken(name, fn):
        r = fn()
        ok('sends: %s: taken' % name, r.get('ok') is True, r)
        return r
    # Photos off, Files on (a PDF comes as pages).
    a = made(w, photos=False, files=True)
    refused('a photo with Photos off', lambda: PAGES(w, a, pages(1, 'photo')))
    refused('a photo among PDF pages', lambda: PAGES(w, a, pages(2, 'pdf') + pages(1, 'photo')))
    taken('a PDF\'s pages with Files on', lambda: PAGES(w, a, pages(2, 'pdf')))
    taken('a page that does not say, with Files on (an older page of the app)', lambda: PAGES(w, a, e=w.dev))
    # Photos on, Files off.
    b = made(w)
    refused('a PDF\'s pages with Files off', lambda: PAGES(w, b, pages(2, 'pdf')))
    taken('a page from a Word file with Files off: it goes by Text Editor, which is on', lambda: PAGES(w, b, pages(1, 'word'), e=w.dev))
    first = taken('a photo with Photos on', lambda: PAGES(w, b, pages(1, 'photo')))
    FINISH(w, first)
    refused('a Replace with a PDF', lambda: PAGES(w, b, pages(1, 'pdf'), route='replace'))
    taken('a Replace with a photo', lambda: PAGES(w, b, pages(1, 'photo'), route='replace'))
    # A file sent as it is, and a Word file's original, are taken whatever Files says (slice D2 is not in this file).
    # (One file of a student's goes up at a time, so this is Cece's only one here; Dev's is below.)
    b2 = made(w, photos=False, writing=False, recording=True)
    taken('a Pages file sent as it is with Files off, on a piece that takes only a recording (not asked about until D2)',
          lambda: FILE_START(w, b2, 'pages'))
    # Neither Photos nor Files: no page of any kind.
    c = made(w, photos=False)
    for src in ('photo', 'pdf', None):
        refused('a page from %s with neither Photos nor Files' % (src or 'nowhere said'), lambda: PAGES(w, c, pages(1, src)))
    rev = SAVE(w, c, 'My essay.')['rev']
    refused('writing with a photo beside it, Photos off', lambda: WRITE(w, c, rev, n=1, src='photo'))
    # The Word-file flow on a piece that takes only writing: the file's pictures come as pages beside the writing.
    c2 = made(w, photos=False)
    rev2 = SAVE(w, c2, 'From a Word file, with a picture.', e=w.dev)['rev']
    taken('writing with a Word file\'s picture, neither Photos nor Files on', lambda: WRITE(w, c2, rev2, n=1, src='word', e=w.dev))
    sent = taken('writing alone with Text Editor on', lambda: WRITE(w, c, rev))
    taken('the Word file it came from, Files off (not asked about until D2)', lambda: ORIGINAL(w, sent['submission_id']))
    # Text Editor off.
    e = made(w, files=True, writing=False)
    s1 = SAVE(w, e, 'A draft kept while Text Editor is off.')
    ok('sends: a draft is saved with Text Editor off (writing_save is never refused)', s1.get('ok') is True and s1.get('rev') == 1, s1)
    s2 = SAVE(w, e, 'And saved again.', base=1)
    ok('sends: and saved again', s2.get('ok') is True and s2.get('rev') == 2, s2)
    refused('writing alone with Text Editor off', lambda: WRITE(w, e, 2))
    refused('writing with a photo, Text Editor off', lambda: WRITE(w, e, 2, n=1, src='photo'))
    refused('a page from a Word file, Text Editor off, Photos and Files on', lambda: PAGES(w, e, pages(1, 'word')))
    ok('sends: the draft is still there after the refusals', d.one('select rev from writing_draft where assessment_id = :a', a=e) == 2)
    taken('a photo on the same piece', lambda: PAGES(w, e, pages(1, 'photo')))
    taken('a .doc sent as it is with Files on', lambda: FILE_START(w, e, 'doc', e=w.dev))
    # A Word file kept: Files on.
    f = made(w, files=True)
    rev = SAVE(w, f, 'From a Word file.')['rev']
    sent = taken('writing with Text Editor on', lambda: WRITE(w, f, rev))
    o = taken('the Word file it came from, Files on', lambda: ORIGINAL(w, sent['submission_id']))
    # A revision.
    g = made(w, files=True)
    revision_open(w, g)
    set_work(w, g, {'takes_photos': False, 'takes_writing': False})
    refused('a revision with a photo, Photos off', lambda: REVISE(w, g, pages(1, 'photo')))
    rev = SAVE(w, g, 'My revision.')['rev']
    refused('a revision with writing, Text Editor off', lambda: WRITE(w, g, rev, intent='revision'))
    taken('a revision with a PDF\'s pages, Files on', lambda: REVISE(w, g, pages(1, 'pdf')))
    # The same request again answers as it did; a send started before the kind went off still finishes.
    h = made(w)
    req = nid()
    r1 = taken('a photo, before Photos goes off', lambda: PAGES(w, h, pages(1, 'photo'), req=req))
    set_work(w, h, {'takes_photos': False})
    r2 = PAGES(w, h, pages(1, 'photo'), req=req)
    ok('sends: the same request again, after Photos went off, answers the same send', r2.get('ok') is True and r2.get('replayed') is True
       and r2['submission_id'] == r1['submission_id'], r2)
    fin = FINISH(w, r1)
    ok('sends: and that send still finishes (kinds are read when a send starts)', fin.get('ok') is True, fin)
    refused('a new photo on it', lambda: PAGES(w, h, pages(1, 'photo'), route='replace'))
    # A piece that takes nothing answers as it always has.
    n = w.piece('nothing')
    r = PAGES(w, n)
    ok('sends: a piece that takes no work still answers not_found or not_taking_work, never kind_off', r.get('error') in ('not_found', 'not_taking_work'), r)
    e = err(lambda: PAGES(w, b, [{'width': 10, 'height': 10, 'from': 'scan'}], route='replace'))
    ok('sends: a page from somewhere else is the caller\'s bug (22023)', e is not None and e[0] == '22023', e)
    d.close()

# == rec ==
def s_rec():
    w = world('rec'); d = w.d
    link_only = made(w, photos=False, writing=False, link=True)
    rec_only = made(w, photos=False, writing=False, recording=True)
    photos = made(w)
    nothing = w.piece('nothing', rec=True, link=True)
    for name, fn in (('a part', lambda a: PART(w, a)), ('a take', lambda a: TAKE(w, a)), ('a send of the recording', lambda a: REC_SEND(w, a))):
        before = stored(w)
        r = fn(link_only)
        ok('rec: %s on a piece that takes a link and no recording: kind_off, nothing stored' % name, r == OFF and stored(w) == before, r)
        r = fn(photos)
        ok('rec: %s on a piece that takes photos only: kind_off, nothing stored' % name, r == OFF and stored(w) == before, r)
        r = fn(nothing)
        ok('rec: %s on a piece that takes no work: not_taking_work, as before' % name, r == {'ok': False, 'error': 'not_taking_work'}, r)
    before = stored(w)
    r = LINK(w, rec_only)
    ok('rec: a link on a piece that takes a recording and no link: kind_off, nothing stored', r == OFF and stored(w) == before, r)
    r = LINK(w, photos)
    ok('rec: a link on a piece that takes photos only: kind_off', r == OFF and stored(w) == before, r)
    r = LINK(w, nothing)
    ok('rec: a link on a piece that takes no work: not_taking_work, as before', r == {'ok': False, 'error': 'not_taking_work'}, r)
    r = LINK(w, link_only)
    ok('rec: a link alone is taken, with no recording', r.get('ok') is True and d.one('select count(*) from submission_link') == 1, r)
    PART_IN(w, rec_only)
    r = REC_SEND(w, rec_only)
    ok('rec: a recording alone is recorded and sent', r.get('ok') is True and r.get('parts') == 1, r)
    # Recorded, then Recording goes off before Send: the send is refused; the parts stay for when it is back on.
    both = made(w, photos=False, writing=False, recording=True, link=True)
    PART_IN(w, both, w.dev)
    req = nid(); t = nid()
    took = TAKE(w, both, w.dev, take=t)
    set_rec(w, both, {'takes_recording': False})
    r = REC_SEND(w, both, w.dev, req=req)
    ok('rec: a recording made before Recording went off is not sent', r == OFF, r)
    ok('rec: and its part is still there', d.one('select count(*) from recording_part where assessment_id = :a and removed_at is null', a=both) == 1)
    r = TAKE(w, both, w.dev, take=t)
    ok('rec: the take begun before it went off answers again as it did', took.get('ok') is True and r.get('ok') is True and r.get('replayed') is True, r)
    set_rec(w, both, {'takes_recording': True})
    r = REC_SEND(w, both, w.dev, req=req)
    ok('rec: Recording back on: it sends', r.get('ok') is True, r)
    d.close()

# == released ==
def s_released():
    w0 = world('released0', with_file=False); w = world('released')
    def story(x):
        """What the released page and the deployed function do, on pieces with every default: each answer, with the
        ids and times that differ from run to run left out."""
        d = x.d; out = {}
        def keep(name, r):
            r = json.loads(json.dumps(r, default=str))
            def scrub(v):
                if isinstance(v, dict): return {k: scrub(u) for k, u in v.items() if k not in ('takes',) and not re.search(r'(_id|^id|_at|_by|path|^at|^by|^speakers)$|^finish|^files$|^url$', k)}
                if isinstance(v, list): return [scrub(u) for u in v]
                return v
            out[name] = scrub(r)
            return r
        p = x.piece('photos'); pf = x.piece('photos_files'); rc = x.piece('photos_files', rec=True, link=True)
        keep('work', sorted(WORK(x).values(), key=lambda v: v['students_send'] + str(v.get('closes_on'))))
        r = keep('photo start', PAGES(x, p)); keep('photo finish', FINISH(x, r))
        r = keep('replace', PAGES(x, p, route='replace')); keep('replace finish', FINISH(x, r))
        r = keep('pdf pages on photos_files', PAGES(x, pf, pages(3)))
        rev = keep('draft', SAVE(x, pf, 'Typed here.', e=x.dev))['rev']
        s = keep('writing', WRITE(x, pf, rev, e=x.dev))
        keep('word original on photos_files', ORIGINAL(x, s['submission_id'], e=x.dev))
        rev = keep('draft on photos', SAVE(x, p, 'Typed on a photos piece.', e=x.dev))['rev']
        s = keep('writing on photos', WRITE(x, p, rev, e=x.dev))
        keep('part', PART(x, rc, e=x.dev)); keep('take', TAKE(x, rc, e=x.dev))
        PART_IN(x, rc, x.dev); keep('rec send', REC_SEND(x, rc, x.dev))
        keep('rec read', REC(x, rc, x.dev)['settings'])
        n = x.piece('nothing')
        keep('photo on nothing', PAGES(x, n)); keep('part on nothing', PART(x, n)); keep('link on nothing', LINK(x, n))
        return out, p
    was, p0 = story(w0); now, p1 = story(w)
    diff = [k for k in was if was[k] != now.get(k)]
    ok('released: every student route answers as on a copy without the file (%d calls, but for the new takes)' % len(was), not diff and len(was) == len(now),
       [(k, was[k], now.get(k)) for k in diff][:3])
    # A piece set to photos ("Yes, Photos": Files off), where the released page says "Photos or Word files.": a
    # Word file's original is kept and a .doc sent as it is is taken, with the file as without it.
    def word(x, p):
        sub = x.d.one("select s.id from submission s join submission_writing sw on sw.submission_id = s.id "
                      "where s.assessment_id = :a and s.state = 'sent'", a=p)
        o = ORIGINAL(x, sub, e=x.dev)
        f = FILE_START(x, p, 'doc', e=x.cece, intent='replace')
        return o, f, x.d.one('select count(*) from submission_original')
    o0, f0, n0 = word(w0, p0); o1, f1, n1 = word(w, p1)
    ok('released: on a piece set to photos a Word file\'s original is kept, as without the file', o0.get('ok') is True and o1.get('ok') is True
       and row(w.d, p1)[0] == 'photos', (o0, o1))
    ok('released: and a .doc sent as it is is taken, as without the file', f0.get('ok') is True and f1.get('ok') is True and n0 == n1 and n1 >= 2, (f0, f1, n0, n1))
    w0.d.close()
    # The saves the released app makes are stored as before.
    d = w.d; a = w.piece('nothing')
    for patch, want in (({'students_send': 'photos'}, ('photos', True, True, False, False)),
                        ({'students_send': 'photos_files', 'group_work': 'group', 'students_see_markup': False}, ('photos_files', True, True, False, False)),
                        ({'after_due': 'stop'}, ('photos_files', True, True, False, False)),
                        ({'students_send': 'nothing'}, ('nothing', True, True, False, False))):
        r = set_work(w, a, patch)
        ok('released: the app\'s %s is stored as before' % J(patch), row(d, a) == want and r['takes_photos'] is True, (row(d, a), r))
    for patch, want in (({'takes_recording': True, 'takes_link': True, 'recording_minutes': 3}, ('photos_files', True, True, True, True)),
                        ({'takes_recording': False, 'takes_link': False, 'recording_minutes': None}, ('photos_files', True, True, False, False)),
                        ({'self_groups': 'ok', 'self_group_max': 4}, ('photos_files', True, True, False, False))):
        r = set_rec(w, a, patch)
        ok('released: the app\'s recording save %s is stored as before' % J(patch), row(d, a) == want, (row(d, a), r))
    d.close()

# == race ==
def as_teacher(d, uid=A):
    c = connect(d.name)
    c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid); c.run('set role authenticated')
    return c
def as_service(d):
    c = connect(d.name); c.run('set role service_role'); return c

def s_race():
    # 1. The file applied while a teacher's save is open: it waits, then applies; the save stands.
    w = world('race_apply', with_file=False); d = w.d
    a = w.piece('photos')
    c1 = as_teacher(d); c1.run('begin')
    c1.run('select set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())', a=a, p=J({'students_send': 'photos_files'}))
    out = {}
    def apply():
        other = Db.__new__(Db); other.c = connect(d.name); other.rows = []; other.in_tx = False
        out['file'] = other.statements(split(text_of(FILE))); other.c.close()
    th = threading.Thread(target=apply); th.start(); time.sleep(1.0)
    waited = 'file' not in out
    c1.run('commit'); th.join(30); c1.close()
    ok('race: the file waits for an open save of a piece, then applies', waited and out.get('file') == 'ok', out)
    ok('race: and that save stands, with both new answers on', row(d, a) == ('photos_files', True, True, False, False), row(d, a))
    r = d.file(UNDO); cat = catalog(d.c)
    c1 = as_teacher(d); c1.run('begin')
    c1.run('select set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())', a=a, p=J({'students_send': 'photos'}))
    other = Db.__new__(Db); other.c = connect(d.name); other.rows = []; other.in_tx = False
    r = other.statements(split(text_of(FILE))); other.c.close()
    c1.run('commit'); c1.close()
    gone, came = differences(cat, catalog(d.c))
    ok('race: a save held open past five seconds stops the file (lock timeout) with the catalog unchanged',
       r.startswith('STOPPED') and 'lock timeout' in r and not gone and not came, r)
    d.close()
    # 2. Two saves that would each turn off one of the piece's last two kinds: the second waits, one is refused.
    w = world('race'); d = w.d
    work = lambda patch: ('select set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())', J(patch))
    rec = lambda patch: ('select set_assessment_recording(:a, cast(:p as jsonb), gen_random_uuid())', J(patch))
    pairs = [('Photos off (the work save) and Recording off (the recording save)', dict(recording=True, writing=False),
              work({'takes_photos': False}), rec({'takes_recording': False})),
             ('Recording off and Link off, both the recording save', dict(photos=False, writing=False, recording=True, link=True),
              rec({'takes_recording': False}), rec({'takes_link': False})),
             ('Text Editor off and Files off, both the work save', dict(photos=False, files=True),
              work({'takes_writing': False}), work({'students_send': 'photos'}))]
    for name, shape, one, two in pairs:
        for rnd in range(3):
            for first, second in ((one, two), (two, one)):
                a = made(w, **shape)
                c1 = as_teacher(d); c2 = as_teacher(d); out = {}
                c1.run("set lock_timeout = '20s'"); c2.run("set lock_timeout = '20s'")
                c1.run('begin'); c1.run(first[0], a=a, p=first[1])
                def later():
                    try:
                        c2.run('begin'); c2.run(second[0], a=a, p=second[1]); c2.run('commit'); out['two'] = 'ok'
                    except Exception as e:
                        out['two'] = (sqlstate(e), message(e)); c2.run('rollback')
                th = threading.Thread(target=later); th.start(); time.sleep(0.4)
                waited = 'two' not in out
                c1.run('commit'); th.join(30)
                left = sum(1 for v in d.one('select public._work_takes(a.students_send, a.takes_photos, a.takes_writing, a.takes_recording, '
                                            'a.takes_link) from assessment a where a.id = :a', a=a).values() if v)
                ok('race %d (%s, %s first): the second waits and is refused; one kind is left' % (rnd, name, 'one' if first is one else 'other'),
                   waited and out.get('two') == ('22023', NONE_ON) and left == 1, (waited, out, left))
                c1.close(); c2.close()
    # 3. A student's recording start and a teacher's save of the same piece.
    for rnd in range(3):
        a = made(w, recording=True)
        c1 = as_teacher(d); c2 = as_service(d); out = {}
        c1.run('begin'); c1.run(rec({})[0], a=a, p=J({'takes_recording': False}))
        def take():
            try:
                r = c2.run("select student_submit.rec_take_start(:t, :e, :a, 'audio/webm', gen_random_uuid(), null, :dv, 'ip')",
                           t=w.tok[w.cece], e=w.cece, a=a, dv='d' * 64)
                out['take'] = r[0][0]
            except Exception as e: out['take'] = (sqlstate(e), message(e))
        th = threading.Thread(target=take); th.start(); time.sleep(0.4)
        waited = 'take' not in out
        c1.run('commit'); th.join(30)
        ok('race %d: a take started while the teacher turns Recording off waits, then is held to it' % rnd, waited and out.get('take') == OFF, (waited, out))
        # And the other way: the student's send of pages open (its new row points at the piece, which holds the
        # piece's row against a change of its key), the teacher's save waits for it, then both stand.
        b = made(w)
        c2.run('begin')
        r = c2.run("select student_submit.send_start(:t, :e, :a, :p::text::jsonb, null, null, gen_random_uuid(), 'ip')", t=w.tok[w.dev], e=w.dev, a=b, p=J(pages(1, 'photo')))
        out = {}
        def save():
            try:
                c1.run("set lock_timeout = '20s'")
                c1.run(work({})[0], a=b, p=J({'takes_photos': False, 'takes_writing': True})); out['save'] = 'ok'
            except Exception as e: out['save'] = (sqlstate(e), message(e))
        th = threading.Thread(target=save); th.start(); time.sleep(0.4)
        c2.run('commit'); th.join(30)
        ok('race %d: a send in flight and the teacher\'s save of its piece: both finish, no deadlock' % rnd, out.get('save') == 'ok' and r[0][0].get('ok') is True
           and row(d, b)[1] is False and d.one("select count(*) from submission where assessment_id = :a", a=b) == 1, (out, r[0][0]))
        c1.close(); c2.close()
    d.close()

# == roles ==
def acl(d, sig): return d.one('select coalesce(proacl::text, \'\') from pg_proc where oid = to_regprocedure(:s)', s=sig)
def s_roles():
    w0 = world('roles0', with_file=False); before = {s: acl(w0.d, s) for s in PATCHED}; w0.d.close()
    w = world('roles'); d = w.d
    for s in NEW:
        for role in ('anon', 'authenticated', 'service_role'):
            ok('roles: %s cannot call %s' % (role, s.split('(')[0]), not d.one('select has_function_privilege(:r, to_regprocedure(:s), \'execute\')', r=role, s=s))
    for s in PATCHED:
        ok('roles: %s keeps the grants it had' % s.split('(')[0], acl(d, s) == before[s], (before[s], acl(d, s)))
    e = err(lambda: T(d, "_work_takes('photos', true, true, false, false)"))
    ok('roles: a signed-in teacher calling public._work_takes is refused', e is not None and e[0] == '42501', e)
    e = err(lambda: S(d, "student_submit._kind_off('{}'::jsonb, '[]'::jsonb, false)"))
    ok('roles: the edge functions\' key calling student_submit._kind_off is refused', e is not None and e[0] == '42501', e)
    a = w.piece('photos')
    e = err(lambda: d.role('anon', 'select public.set_assessment_student_work(:a, \'{"takes_photos": false}\'::jsonb, gen_random_uuid())', a=a))
    ok('roles: a visitor cannot save a piece\'s kinds', e is not None and e[0] == '42501' and row(d, a)[1] is True, e)
    e = err(lambda: d.role('authenticated', 'update public.assessment set takes_photos = false where id = :a', B, a=a))
    ok('roles: another teacher\'s update of the column reaches no row (row security)', e is None and row(d, a)[1] is True, e)
    # Supabase grants a new function in public to authenticated and service_role by default; the stand-in roles
    # here are given the same default first, so the revoke is what is tested.
    d.file(UNDO)
    d.run('alter default privileges in schema public grant execute on functions to authenticated, service_role')
    r = d.file(FILE)
    ok('roles: with Supabase\'s default grants in place the file still applies', r == 'ok', r)
    for role in ('anon', 'authenticated', 'service_role'):
        ok('roles: and %s still cannot call public._work_takes' % role,
           not d.one("select has_function_privilege(:r, to_regprocedure(:s), 'execute')", r=role, s=NEW[0]))
    d.close()

# == apply ==
EXPECTED = re.compile(r'_work_takes|_kind_off|takes_photos|takes_writing|assessment_takes_one_check|' + '|'.join(
    re.escape(s.split('(')[0]) + r'\(' for s in PATCHED) + r'|^depends pg_(proc|attrdef|constraint|class|type) \| |^dropped columns public\.assessment')
def s_apply():
    w = world('apply', with_file=False); d = w.d
    w.piece('photos'); w.piece('photos_files', rec=True, link=True); w.piece('photos', link=True)
    r = d.file(PRE)
    ok('apply: the precheck, before the file: only the count rows', r == 'ok' and d.rows and all(x[0].startswith('count: ') for x in d.rows), d.rows)
    print('     precheck rows:', d.rows)
    r = d.file(POST)
    ok('apply: the postcheck, before the file, stops or is not all ok', r != 'ok' or not all(x[1] for x in d.rows), (r, d.rows))
    before = catalog(d.c)
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    after = catalog(d.c)
    gone, came = differences(before, after)
    stray = [l for l in gone + came if not EXPECTED.search(l)]
    ok('apply: only what the header names changes (%d lines gone, %d came)' % (len(gone), len(came)), stray == [] and gone and came, stray[:20])
    if os.environ.get('SHOW'): print('\n'.join(['  - ' + l[:200] for l in gone] + ['  + ' + l[:200] for l in came]))
    ok('apply: no row was rewritten: every piece has both new answers on', d.one('select count(*) from assessment where not takes_photos or not takes_writing') == 0)
    r = d.file(FILE)
    ok('apply: a second run applies', r == 'ok', r)
    ok('apply: and changes nothing', differences(after, catalog(d.c)) == ([], []), differences(after, catalog(d.c)))
    a = w.piece('photos'); set_work(w, a, {'takes_photos': False})
    r = d.file(FILE)
    ok('apply: a run after a teacher has turned Photos off applies and leaves it off', r == 'ok' and row(d, a)[1] is False, r)
    set_work(w, a, {'takes_photos': True})
    rows = d.file(POST) == 'ok' and d.rows
    ok('apply: the postcheck is ok on every row (%d)' % len(rows or []), rows and all(x[1] is True for x in rows), rows)
    r = d.file(PRE)
    ok('apply: the precheck, after the file, names what changed', r == 'ok' and any(not x[0].startswith('count: ') for x in d.rows), d.rows)
    d.close()
    for name, sql, why in (
        ('a patched function that is not the one tested',
         "create or replace function student_submit._rec_ctx(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_write boolean) "
         "returns jsonb language sql as $f$ select '{}'::jsonb $f$", 'written against'),
        ('a relied-on function that is not the one tested',
         "create or replace function student_submit.original_start(p_session_token text, p_enrollment_id uuid, p_submission_id uuid, p_bytes bigint, "
         "p_ip_hash text) returns jsonb language sql as $f$ select null::jsonb $f$", 'tested against'),
        ('a new function already there with another body',
         "create function public._work_takes(p_send text, p_photos boolean, p_writing boolean, p_recording boolean, p_link boolean) "
         "returns jsonb language sql as $f$ select '{}'::jsonb $f$", 'already exists'),
        ('a function of a new name with other arguments',
         "create function student_submit._kind_off(p jsonb) returns boolean language sql as $f$ select false $f$", 'other arguments'),
        ('one of the new columns there as something else', "alter table public.assessment add column takes_photos boolean", 'takes_photos'),
        ('the other new column with another default', "alter table public.assessment add column takes_writing boolean not null default false", 'takes_writing'),
        ('the check on students_send not as live has it',
         "alter table public.assessment drop constraint assessment_students_send_check, add constraint assessment_students_send_check "
         "check (students_send in ('nothing', 'photos', 'photos_files', 'files'))", 'assessment_students_send_check'),
        ('the new check there with another rule',
         "alter table public.assessment add constraint assessment_takes_one_check check (students_send <> 'never')", 'assessment_takes_one_check'),
        ('takes_link not as 2026120101 made it', "alter table public.assessment alter column takes_link drop not null", 'takes_link'),
    ):
        g = world('guard', with_file=False)
        g.d.run(sql)
        cat = catalog(g.d.c)
        r = g.d.file(FILE)
        ok('apply: %s stops the file' % name, r.startswith('STOPPED') and 'Nothing was changed' in r and why in r, r)
        ok('apply: %s: and the catalog is unchanged' % name, differences(cat, catalog(g.d.c)) == ([], []))
        g.d.close()
    for f in (FILE, UNDO, PRE, POST):
        raw = open(os.path.join(HERE, f), 'rb').read()
        ok('apply: %s is plain ASCII with no backslash' % f, all(b < 128 for b in raw) and b'\\' not in raw)
    ok('apply: %d bytes' % len(text_of(FILE)), True)

# == undo ==
def part0(): return text_of(UNDO).split('-- PART 0 begins')[1].split('-- PART 0 ends')[0]
def all_md5(d):
    return dict(d.all("select p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
                      "where n.nspname in ('public', 'student_submit', 'fv_private') and p.prokind <> 'a'"))
def s_undo():
    w = world('undo', with_file=False); d = w.d
    before = catalog(d.c); md5s = all_md5(d)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    a = made(w, photos=False, writing=False, link=True); b = made(w, photos=False, files=True); c = made(w)
    ok('undo: before PART 0 a photo is refused on a piece with Photos off', PAGES(w, b, pages(1, 'photo')) == OFF)
    r = d.statements(['begin'] + split(part0()) + ['commit'])
    ok('undo: PART 0 runs', r == 'ok', r)
    ok('undo: after PART 0 the seven student functions that refuse are byte for byte as before the file', len(PATCHED[5:]) == 7
       and all(md5(d, s) == md5s[d.one('select cast(to_regprocedure(:s) as text)', s=s)] for s in PATCHED[5:]))
    ok('undo: after PART 0 no row changed: the ticks stay stored', row(d, a) == ('photos', False, False, False, True) and row(d, b) == ('photos_files', False, True, False, False))
    r1 = PAGES(w, b, pages(1, 'photo')); r2 = PART(w, a)
    ok('undo: after PART 0 every send is answered as before the file (a photo with Photos off taken; a part on a link-only piece not_taking_work)',
       r1.get('ok') is True and r2 == {'ok': False, 'error': 'not_taking_work'}, (r1, r2))
    ok('undo: after PART 0 a teacher can still save the ticks, and the page is still told them',
       set_work(w, c, {'takes_writing': False})['takes_writing'] is False and WORK(w)[c]['takes']['writing'] is False)
    ok('undo: PART 0 again changes nothing', d.statements(['begin'] + split(part0()) + ['commit']) == 'ok')
    r = d.file(UNDO)
    ok('undo: the whole file runs', r == 'ok', r)
    ok('undo: a piece left taking only a link keeps it', d.all('select students_send, takes_recording, takes_link from assessment where id = :a', a=a) == [['photos', False, True]])
    after = catalog(d.c)
    gone, came = differences(before, after)
    # PostgreSQL keeps a slot for each dropped column (nothing reads it): two on assessment.
    slots = lambda l: l.startswith('dropped columns public.assessment')
    ok('undo: the catalog is as before the file, but for two empty column slots', not [l for l in gone + came if not slots(l)], (gone[:5], came[:5]))
    md5after = all_md5(d)
    ok('undo: every function byte for byte as before (%d)' % len(md5s), md5s == md5after, sorted(set(md5s.items()) ^ set(md5after.items()))[:10])
    ok('undo: the student page reads and takes work as before the file', 'takes' not in WORK(w)[b] and PAGES(w, b, pages(1), e=w.dev).get('ok') is True)
    r = d.file(UNDO)
    ok('undo: a second run changes nothing', r == 'ok' and differences(after, catalog(d.c)) == ([], []), r)
    r = d.file(FILE)
    ok('undo: the file applies again after it', r == 'ok' and row(d, b) == ('photos_files', True, True, False, False), (r, row(d, b)))
    d.close()

# == The md5 lists the files carry ==
def fill(path, lists):
    text = open(path).read()
    for name, rows_ in lists.items():
        text = put_list(text, name, rows_)
    open(path, 'w').write(text)
    return text

def s_fingerprints():
    w = world('fp', with_file=False); d = w.d
    before = {s: md5(d, s) for s in RELIED + PATCHED}
    missing = [s for s, v in before.items() if v is None]
    if missing: sys.exit('not on the template: %s' % missing)
    p = os.path.join(HERE, FILE)
    t = fill(p, {'relied': [tup(s, before[s]) for s in RELIED], 'replaces': [tup(s, before[s], '-') for s in PATCHED],
                 'new': [tup(s, '-') for s in NEW], 'patched': [tup(s, '-') for s in PATCHED], 'check': [tup(NEW[0], '-')]})
    r = d.statements(split(without_last_check(t)))
    if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
    after = {s: md5(d, s) for s in PATCHED + NEW}
    fill(p, {'replaces': [tup(s, before[s], after[s]) for s in PATCHED], 'new': [tup(s, after[s]) for s in NEW],
             'patched': [tup(s, after[s]) for s in PATCHED], 'check': [tup(s, after[s]) for s in NEW + PATCHED]})
    fill(os.path.join(HERE, PRE), {'live': [tup(s, before[s]) for s in RELIED + PATCHED]})
    post = dict((s, after[s]) for s in NEW + PATCHED)
    post.update((s, before[s]) for s in RELIED)
    fill(os.path.join(HERE, POST), {'postcheck': [tup(s, v) for s, v in post.items()]})
    # The undo takes back the file's edits, copied whole (twice: PART 0 and the full removal), and knows both md5s.
    m = text_of(FILE)
    a = m.index('  _edits text[][] := array['); b = m.index('  _fn   text;', a)
    up = os.path.join(HERE, UNDO); u = open(up).read()
    u = re.sub(r'(  -- EDITS-BEGIN\n)(.*?)(  -- EDITS-END)', lambda x: x.group(1) + m[a:b] + x.group(3), u, flags=re.S)
    open(up, 'w').write(u)
    fill(up, {'replaces': [tup(s, before[s], after[s]) for s in PATCHED]})
    print('wrote the lists: %d relied, %d patched, %d new' % (len(RELIED), len(PATCHED), len(NEW)))
    for s in PATCHED + NEW: print('  %s  %s -> %s' % (s, before.get(s, 'absent'), after[s]))
    d.close()

SCENARIOS = {'rule': s_rule, 'before': s_before, 'teacher': s_teacher, 'read': s_read, 'sends': s_sends, 'rec': s_rec,
             'released': s_released, 'race': s_race, 'roles': s_roles, 'apply': s_apply, 'undo': s_undo}
if __name__ == '__main__':
    if sys.argv[1:] == ['fingerprints']:
        s_fingerprints(); sys.exit(0)
    for name in (sys.argv[1:] or SCENARIOS):
        try:
            SCENARIOS[name]()
        except SystemExit:
            raise
        except Exception:
            import traceback
            tb = traceback.format_exc().strip().splitlines()
            ok('%s: ran to the end' % name, False, ' | '.join([tb[-1]] + [l for l in tb if 'work_kinds.py' in l][-2:]))
    finish()
