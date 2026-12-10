"""A sent bulletin's kind and files changed from Edit: migrations/2026121001_bulletin_kind_and_files.sql on a database
rebuilt from the repo (scripts/db-rebuild.mjs --check; sections/2026-12-10-bulletin-kind-and-files.md).

    PGPORT=<port> PGDATABASE=<db> python3 bulletin_kind_files.py               every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 bulletin_kind_files.py kind add      or some
    PGPORT=<port> PGDATABASE=<db> python3 bulletin_kind_files.py fingerprints  write the md5 lists the files carry
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template (live's structure): every scenario runs on its own copy, made and
dropped here. A template that already carries this file is taken back by its undo first. Never against gradebook-prod:
a throwaway PostgreSQL 17 only.

  kind      Before the file edit_bulletin refuses kind. After it: a pinned reminder with a last day and a linked
            assessment becomes an announcement with the app's patch, and back to a reminder pinned until a date; each
            sets edited_at; a kind that does not change writes nothing; an announcement with a last day left, a kind
            that is not one of the two, null or not a string are refused with nothing changed; the same key answers the
            first reply.
  add       A photo and a 3-page PDF added to a posted bulletin: uploading, after its last file, the answer's keys,
            paths and bucket; the owner may upload exactly those pages, Teacher B not; finish makes each ready and marks
            the bulletin edited (posted_at unchanged); every bad file is refused with post_bulletin's own message; the
            20 pages (uploading files count) and the class's 2000; not posted, Teacher B's, not there, a class in the
            trash, signed out, a visitor; the same key adds once; a first post's finish still leaves edited_at empty.
  remove    A ready file removed: its row gone, its pages queued once (reason bulletin_file_removed) and handed out by
            the removal worker, the bulletin edited; the last thing on a bulletin refused, nothing changed; a link
            alone, or another ready file, is enough, an uploading one is not; an uploading file removed; on a bulletin
            not yet posted, posted once nothing is left uploading; Teacher B's or not there P0002; the same key answers
            the first reply.
  expired   An added file not finished in two hours is dropped by the list (pages queued, reason bulletin_expired),
            its bulletin and other files kept; one an hour old kept; a bulletin never posted dropped as before; a
            read-only list drops nothing; finish of a dropped file answers gone.
  student   The student's page shows an added file only once it is ready, its links only then, the bulletin edited;
            a new kind shows; a removed file goes from the page.
  released  The released app's calls (post, finish, edit words and pin, show again, list, delete) answer the same and
            leave the same rows with and without the file.
  race      Against each other, in both orders, while another session holds the class's lock: add, remove, finish,
            edit (kind), delete and the list's drop; two removes of a bulletin's last two files; two adds at the 20
            pages. No deadlock, the outcomes the rules allow, each page queued once.
  apply     The fingerprint check no rows; the pre-check no row NOT OK and its counts; each guard stops with the catalog
            unchanged; only the six functions change; no row changes; a second run changes nothing; the post-check
            every row ok; the header's md5s; plain ASCII with no backslash-u.
  undo      After use: the four functions back byte for byte, the two new ones gone, the catalog as before, every row
            kept; a second run and a database without the file change nothing; a changed function stops it; the file
            applies again.
  collations ICU en-US and C: the same md5s, post-check rows and answers.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, nid, sqlstate, message, split, text_of, KEY_ID
from catalog import catalog, differences, row_checksums, table_columns
import student_writing  # gives Db.verify the hashed device token of 2026112401

FILE = '../2026121001_bulletin_kind_and_files.sql'
UNDO = 'bulletin-kind-files-undo.sql'
PRE = 'bulletin-kind-files-live-precheck.sql'
POST = 'bulletin-kind-files-live-postcheck.sql'
FPS = 'bulletin-kind-files-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
A = '11111111-1111-1111-1111-111111111111'; B = '22222222-2222-2222-2222-222222222222'
BUCKET = 'bulletin-files'
RELIED = ['public.fv_owns_course(uuid)', 'public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'public._fv_timezone(text)',
          'fv_private.bulletin_json(uuid)', 'fv_private.bulletin_audience(uuid)', 'fv_private.bulletin_pinned_now(boolean,date,text)',
          'fv_private.bulletin_file_path(uuid,uuid,integer)', 'fv_private.bulletin_file_path_parts(text)',
          'fv_private.bulletin_file_upload_allowed(text)', 'fv_private.bulletin_file_read_allowed(text)', 'fv_private.bulletin_file_removed()',
          'public.post_bulletin(uuid,jsonb,jsonb,uuid)', 'public.list_bulletins(uuid)', 'public.delete_bulletin(uuid,uuid)',
          'student_submit.bulletins(text,uuid,text)', 'student_submit.bulletin_file_links(text,uuid,uuid,text)',
          'student_submit._bulletin_visible(uuid,uuid)']
REPLACED = ['fv_private.bulletin_patched(bulletin,jsonb,boolean)', 'public.edit_bulletin(uuid,jsonb,uuid)',
            'public.finish_bulletin_file(uuid,uuid)', 'fv_private.bulletin_drop_expired(uuid)']
NEW = ['public.add_bulletin_file(uuid,jsonb,uuid)', 'public.remove_bulletin_file(uuid,uuid)']
SIX = REPLACED + NEW

def obj(v): return json.loads(v) if isinstance(v, str) and v[:1] in ('{', '[') else v
def T(d, sql, uid=A, **kw): return obj(d.teacher(sql, uid, **kw))
def S(d, sql, **kw): return obj(d.service(sql, **kw))
def md5(d, sig): return d.one("select coalesce(md5(pg_get_functiondef(to_regprocedure(:s))), 'absent')", s=sig)
def applied(d): return d.one("select to_regprocedure('public.add_bulletin_file(uuid,jsonb,uuid)') is not null")
def q(s): return "'" + s.replace("'", "''") + "'"
def tup(*v): return '(' + ', '.join(q(x) for x in v) + ')'
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def put_list(text, name, rows):
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN %s\n)(.*?)([ \t]*-- FINGERPRINTS-END)' % re.escape(name), re.S)
    m = pat.search(text)
    if not m: sys.exit('no list %s' % name)
    indent = re.match(r'[ \t]*', m.group(3)).group(0)
    return text[:m.start(2)] + ',\n'.join(indent + r for r in rows) + '\n' + text[m.start(3):]
def err(fn):
    """(SQLSTATE, message) of a call that must fail, or None."""
    try: fn()
    except Exception as e: return (sqlstate(e), message(e))
    return None
def sums(d): return row_checksums(d.c, table_columns(d.c))
def changed_tables(a, b): return sorted(t for t in set(a) | set(b) if a.get(t) != b.get(t))

class W: pass

def world(tag, with_file=True, template=None):
    """Teacher A: Science 8 (page on; Cece and Dev with cards; an assessment a), Socials 9 (an assessment a2) and a
    class in the trash; Teacher B: Bravo 10 (page on; Bea with a card)."""
    d = Db('bkf_' + tag, template)
    w = W(); w.d = d
    d.run('set search_path = public')
    if applied(d):
        r = d.file(UNDO)
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: %s' % r)
    if any(md5(d, s) == 'absent' for s in RELIED + REPLACED): sys.exit('the template lacks a bulletin function: rebuild it')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run('grant select, insert, update, delete on storage.objects to anon, authenticated, service_role')
    d.run('grant select on storage.buckets to anon, authenticated, service_role')
    d.run("insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values "
          "('bulletin-files', 'bulletin-files', false, 2097152, array['image/jpeg']) on conflict do nothing")
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k) on conflict do nothing", k=KEY_ID)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def enrol(c, first, uid=A):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                     uid, c=c, f=first)['enrollment_id'])
    w.c = course('Science 8'); w.c2 = course('Socials 9'); w.trash = course('In the Trash'); w.cb = course('Bravo 10', B)
    d.run('update course set student_page_enabled = true where id = any (:ids)', ids=[w.c, w.cb])
    w.cece, w.dev = enrol(w.c, 'Cece'), enrol(w.c, 'Dev'); w.bea = enrol(w.cb, 'Bea', B)
    w.tok = {}
    for e, c, uid in ((w.cece, w.c, A), (w.dev, w.c, A), (w.bea, w.cb, B)):
        code, _pw, _row = d.make(e, c, uid)
        r = d.verify(code, birthday='2012-05-15'); assert r['ok'], r
        w.tok[e] = r['session_token']
    w.a = str(T(d, "create_assessment(:c, 'Lab 1', p_idempotency_key => gen_random_uuid())", c=w.c))
    w.a2 = str(T(d, "create_assessment(:c, 'Lab 2', p_idempotency_key => gen_random_uuid())", c=w.c2))
    w.tb = post(w, {'kind': 'announcement', 'body': 'in the trash'}, c=w.trash)['bulletin']['id']
    d.run("update course set deleted_at = now() - interval '1 day' where id = :c", c=w.trash)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == Calls, as the app makes them ==
def post(w, b, files=None, key=None, uid=A, c=None):
    return T(w.d, 'post_bulletin(:c, cast(:b as jsonb), cast(:f as jsonb), :k)', uid, c=c or w.c, b=json.dumps(b),
             f=None if files is None else json.dumps(files), k=key)
def fin(w, fid, key=None, uid=A): return T(w.d, 'finish_bulletin_file(:f, :k)', uid, f=fid, k=key)
def edit(w, bid, patch, key=None, uid=A): return T(w.d, 'edit_bulletin(:b, cast(:p as jsonb), :k)', uid, b=bid, p=json.dumps(patch), k=key)
def add(w, bid, f, key=None, uid=A): return T(w.d, 'add_bulletin_file(:b, cast(:f as jsonb), :k)', uid, b=bid, f=json.dumps(f), k=key)
def rm(w, fid, key=None, uid=A): return T(w.d, 'remove_bulletin_file(:f, :k)', uid, f=fid, k=key)
def delete(w, bid, uid=A): return T(w.d, 'delete_bulletin(:b, null)', uid, b=bid)
def lst(w, c=None, uid=A): return T(w.d, 'list_bulletins(:c)', uid, c=c or w.c)
def put_page(d, path, size=1000, mime='image/jpeg'):
    d.run("insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', cast(:s as bigint), 'mimetype', cast(:m as text)))",
          b=BUCKET, n=path, s=size, m=mime)
def insert_as(d, uid, name):
    e = err(lambda: d.role('authenticated', "insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', 10, 'mimetype', 'image/jpeg'))",
                           uid, b=BUCKET, n=name))
    return 'ok' if e is None else e[0]
def ready_post(w, b, files=None, c=None, uid=A):
    """A posted bulletin, every file's pages stored and finished: its id."""
    p = post(w, b, files, c=c, uid=uid)
    for f in p['bulletin']['files']:
        for path in f['paths']: put_page(w.d, path)
        r = fin(w, f['id'], uid=uid); assert 'missing' not in r, r
    return p['bulletin']['id']
def added(w, bid, f, store=True, uid=A):
    """A file added to a posted bulletin, its pages stored (not finished): (file id, its paths)."""
    r = add(w, bid, f, uid=uid)
    x = [y for y in r['bulletin']['files'] if y['id'] == r['file_id']][0]
    if store:
        for path in x['paths']: put_page(w.d, path)
    return r['file_id'], x['paths']
def bj(d, bid): return obj(d.one('select fv_private.bulletin_json(:b)', b=bid))
def row(d, bid): return d.all('select kind, body, pinned, pinned_until::text, assessment_id::text, posted_at, edited_at, updated_at from bulletin where id = :b', b=bid)
def queue(d): return sorted(tuple(x) for x in d.all("select path, reason from submission_file_removal where bucket = :b", b=BUCKET))
def has_file(d, fid): return d.one('select count(*) from bulletin_file where id = :f', f=fid) == 1
def feed(w, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.bulletins(:t, :e, 'ip')", t=w.tok[e], e=e)
def links(w, f, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.bulletin_file_links(:t, :e, :f, 'ip')", t=w.tok[e], e=e, f=f)
def tomorrow(d, n=1): return d.one("select ((now() at time zone 'Etc/GMT+7')::date + cast(:n as int))::text", n=n)

# == kind ==
def scen_kind():
    w = world('kind', with_file=False); d = w.d
    b = post(w, {'kind': 'reminder', 'body': 'Lab due', 'pinned': True, 'pinned_until': tomorrow(d), 'assessment_id': w.a})['bulletin']
    r = err(lambda: edit(w, b['id'], {'kind': 'announcement', 'pinned': False, 'pinned_until': None, 'assessment_id': None}))
    ok('kind: before the file, edit refuses a kind (22023, a bulletin has no kind that can be set)', r == ('22023', 'a bulletin has no kind that can be set'), r)
    r = d.file(FILE); ok('kind: the file applies', r == 'ok', r)
    before = row(d, b['id'])
    time.sleep(0.01)
    e = edit(w, b['id'], {'kind': 'announcement', 'pinned': False, 'pinned_until': None, 'assessment_id': None})['bulletin']
    ok('kind: a pinned reminder with a last day and an assessment becomes an announcement with the app\'s patch',
       (e['kind'], e['pinned'], e['pinned_until'], e['assessment_id'], e['body']) == ('announcement', False, None, None, 'Lab due'), e)
    ok('kind: the change sets edited_at and updated_at', e['edited_at'] is not None and e['updated_at'] > b['updated_at'], (e, b))
    ok('kind: the row says so', row(d, b['id'])[0][:5] == ['announcement', 'Lab due', False, None, None], row(d, b['id']))
    time.sleep(0.01)
    until = tomorrow(d, 3)
    r = edit(w, b['id'], {'kind': 'reminder', 'pinned': True, 'pinned_until': until})['bulletin']
    ok('kind: an announcement becomes a reminder pinned until a date', (r['kind'], r['pinned'], r['pinned_until']) == ('reminder', True, until)
       and r['edited_at'] > e['edited_at'], r)
    r2 = edit(w, b['id'], {'kind': 'reminder', 'pinned': True})['bulletin']
    ok('kind: a reminder made a reminder again writes nothing', r2['updated_at'] == r['updated_at'] and r2['edited_at'] == r['edited_at'], (r2, r))
    rows0 = sums(d)
    for label, patch, msg in (
            ('an announcement left with a last day', {'kind': 'announcement'}, 'only a reminder can stay pinned until a date'),
            ('a kind that is not one of the two', {'kind': 'poll'}, 'a bulletin is an announcement or a reminder'),
            ('no kind', {'kind': None}, 'a bulletin is an announcement or a reminder'),
            ('a kind that is not a string', {'kind': 5}, 'kind must be a string')):
        r = err(lambda: edit(w, b['id'], patch))
        ok('kind: refuses %s (22023, %s)' % (label, msg), r == ('22023', msg), r)
    ok('kind: the refusals changed nothing', sums(d) == rows0, changed_tables(rows0, sums(d)))
    # The announcement may keep a link to an assessment when the patch keeps it (the app clears it; the server does not ask).
    x = edit(w, b['id'], {'kind': 'announcement', 'pinned': False, 'assessment_id': w.a})['bulletin']
    ok('kind: to an announcement, unpinning clears the last day as before', (x['kind'], x['pinned'], x['pinned_until'], x['assessment_id']) == ('announcement', False, None, w.a), x)
    key = nid(); first = edit(w, b['id'], {'kind': 'reminder', 'pinned': True}, key)
    edit(w, b['id'], {'kind': 'announcement', 'pinned': False})
    again = edit(w, b['id'], {'kind': 'reminder', 'pinned': True}, key)
    ok('kind: the same key answers the first reply and writes nothing', again == first and row(d, b['id'])[0][0] == 'announcement', (again, row(d, b['id'])))
    ok('kind: Teacher B cannot change it (P0002)', err(lambda: edit(w, b['id'], {'kind': 'reminder'}, uid=B)) == ('P0002', 'bulletin not found'))
    # Words and a kind at once: one edit.
    y = edit(w, b['id'], {'kind': 'reminder', 'pinned': True, 'body': 'Both'})['bulletin']
    ok('kind: words and kind in one edit', (y['kind'], y['body'], y['pinned']) == ('reminder', 'Both', True), y)
    # A first post still takes its kind; a post with no kind is still refused.
    ok('kind: post still takes a kind', post(w, {'kind': 'reminder', 'body': 'p'})['bulletin']['kind'] == 'reminder')
    ok('kind: post with no kind still refused', err(lambda: post(w, {'body': 'p'})) == ('22023', 'a bulletin is an announcement or a reminder'))
    d.close()

# == add ==
def scen_add():
    w = world('add'); d = w.d
    bid = ready_post(w, {'kind': 'announcement', 'body': 'Lab photos'}, [{'kind': 'photo', 'pages': 1}])
    ok('add: (setup) a first post\'s finish leaves edited_at empty', bj(d, bid)['edited_at'] is None and bj(d, bid)['visible'] is True, bj(d, bid))
    b0 = bj(d, bid); time.sleep(0.01)
    key = nid()
    r = add(w, bid, {'kind': 'pdf', 'title': '  Notes  ', 'pages': 3}, key)
    ok('add: the answer is { bulletin, file_id, bucket }', sorted(r) == ['bucket', 'bulletin', 'file_id'] and r['bucket'] == BUCKET, sorted(r))
    f = [x for x in r['bulletin']['files'] if x['id'] == r['file_id']]
    f = f[0] if f else {}
    ok('add: the file uploading, after the last, its name trimmed, its three paths',
       f.get('status') == 'uploading' and f.get('position') == 2 and f.get('title') == 'Notes' and f.get('page_count') == 3
       and f.get('paths') == ['%s/%s/%d.jpg' % (w.c, r['file_id'], n) for n in (1, 2, 3)] and f.get('finish_by'), f)
    ok('add: the bulletin itself is not changed yet (students see nothing new)', row(d, bid) == [[b0['kind'], b0['body'], False, None, None,
       d.one('select posted_at from bulletin where id = :b', b=bid), None, d.one('select updated_at from bulletin where id = :b', b=bid)]]
       and r['bulletin']['updated_at'] == b0['updated_at'] and r['bulletin']['edited_at'] is None, r['bulletin'])
    ok('add: the same key again adds nothing and answers the same', add(w, bid, {'kind': 'pdf', 'title': 'Notes', 'pages': 3}, key) == r
       and d.one('select count(*) from bulletin_file where bulletin_id = :b', b=bid) == 2)
    # The storage policies: the owner writes exactly these pages while the file uploads.
    p1, p2, p3 = f['paths']
    ok('add: Teacher B cannot write the page', insert_as(d, B, p1) == '42501')
    ok('add: the owner cannot write page 4', insert_as(d, A, '%s/%s/4.jpg' % (w.c, r['file_id'])) == '42501')
    ok('add: the owner writes the three pages', all(insert_as(d, A, p) == 'ok' for p in (p1, p2, p3)))
    d.run("update storage.objects set metadata = jsonb_build_object('size', 1500, 'mimetype', 'image/jpeg') where bucket_id = :b and name = any(:n)", b=BUCKET, n=[p1, p2, p3])
    time.sleep(0.01)
    k2 = nid(); m = fin(w, r['file_id'], k2)
    mf = [x for x in m['bulletin']['files'] if x['id'] == r['file_id']][0]
    ok('add: finish makes it ready, its bytes the pages\' total', mf['status'] == 'ready' and mf['bytes'] == 4500 and 'finish_by' not in mf, mf)
    ok('add: finish marks the posted bulletin edited and updated; posted_at is as it was',
       m['bulletin']['edited_at'] is not None and m['bulletin']['updated_at'] > b0['updated_at'] and m['bulletin']['posted_at'] == b0['posted_at'], m['bulletin'])
    ok('add: finish again with its key answers the same', fin(w, r['file_id'], k2) == m)
    e1 = m['bulletin']['edited_at']; time.sleep(0.01)
    ok('add: finish of a ready file again changes nothing', fin(w, r['file_id'])['bulletin']['edited_at'] == e1)
    ok('add: the owner can no longer write its pages', insert_as(d, A, '%s/%s/1.jpg' % (w.c, r['file_id'])) == '42501')
    # A photo, its name Photo; a PDF with no name, PDF.
    ph = add(w, bid, {'kind': 'photo', 'pages': 1})
    pf = add(w, bid, {'kind': 'pdf', 'title': None, 'pages': 1})
    names = {x['id']: (x['title'], x['position']) for x in pf['bulletin']['files']}
    ok('add: a photo is named Photo, a PDF with no name PDF, each after the last', names.get(ph['file_id']) == ('Photo', 3) and names.get(pf['file_id']) == ('PDF', 4), names)
    # Every bad file: refused with post_bulletin's own message.
    rows0 = sums(d)
    bads = [None, [], 'x', {}, {'kind': 'video', 'pages': 1}, {'kind': 'photo', 'pages': 2}, {'kind': 'pdf', 'pages': 0}, {'kind': 'pdf', 'pages': 21},
            {'kind': 'pdf', 'pages': '3'}, {'kind': 'pdf', 'pages': 1.5}, {'kind': 'pdf', 'pages': 1, 'colour': 'red'}, {'kind': 'pdf', 'pages': 1, 'title': 5},
            {'kind': 'pdf', 'pages': 1, 'title': 'x' * 201}, {'kind': 'pdf', 'pages': 1, 'title': ' ' + 'x' * 200 + ' '}]
    for bad in bads:
        ra = err(lambda: add(w, bid, bad))
        rp = err(lambda: post(w, {'kind': 'announcement', 'body': 'x'}, [bad]))
        if bad == {'kind': 'pdf', 'pages': 1, 'title': ' ' + 'x' * 200 + ' '}:
            ok('add: a name of 200 once trimmed is taken, as post takes it', ra is None and rp is None, (ra, rp))
            continue
        ok('add: %s refused as post refuses it (%s)' % (json.dumps(bad)[:40], rp), ra is not None and ra == rp and ra[0] == '22023', (ra, rp))
    d.run("delete from bulletin where course_id = :c and body = 'x' and id <> :b", c=w.c, b=bid)
    d.run("delete from submission_file_removal where bucket = :b", b=BUCKET)
    # 20 pages a bulletin: every file counts, ready or uploading (here 1 + 3 + 1 + 1 + 1 = 7, two still uploading).
    have = d.one('select sum(page_count) from bulletin_file where bulletin_id = :b', b=bid)
    ok('add: (setup) the bulletin has 7 pages, 3 of them uploading', have == 7
       and d.one("select sum(page_count) from bulletin_file where bulletin_id = :b and status = 'uploading'", b=bid) == 3, have)
    ok('add: 13 more pages are taken (20)', add(w, bid, {'kind': 'pdf', 'pages': 13})['file_id'])
    r = err(lambda: add(w, bid, {'kind': 'photo', 'pages': 1}))
    ok('add: one more is refused (22023, 20 pages at most)', r == ('22023', 'a bulletin can have 20 pages at most'), r)
    # The class's 2000.
    hold = ready_post(w, {'kind': 'announcement', 'body': 'hold'})
    have = d.one('select sum(page_count) from bulletin_file where course_id = :c', c=w.c)
    d.run("insert into bulletin_file (course_id, bulletin_id, kind, title, page_count, position) select :c, :b, 'pdf', 'x', 20, g from generate_series(1, :n) g",
          c=w.c, b=hold, n=(1999 - have) // 20)
    d.run("insert into bulletin_file (course_id, bulletin_id, kind, title, page_count, position) values (:c, :b, 'pdf', 'x', :p, 1000)",
          c=w.c, b=hold, p=1999 - have - 20 * ((1999 - have) // 20)) if (1999 - have) % 20 else None
    two = ready_post(w, {'kind': 'announcement', 'body': 'two'})
    ok('add: (setup) the class holds 1999 pages', d.one('select sum(page_count) from bulletin_file where course_id = :c', c=w.c) == 1999)
    r = err(lambda: add(w, two, {'kind': 'pdf', 'pages': 2}))
    ok('add: past the class\'s 2000 refused with post\'s message', r == ('22023', 'a class can hold 2000 bulletin pages at most: delete some bulletins with files first'), r)
    ok('add: up to 2000 taken', add(w, two, {'kind': 'photo', 'pages': 1})['file_id'])
    d.run('delete from bulletin where id = any(:b)', b=[hold, two])
    rows0 = sums(d)
    # Refusals.
    up = post(w, {'kind': 'announcement', 'body': 'still sending'}, [{'kind': 'photo', 'pages': 1}])['bulletin']
    rows0 = sums(d)
    for label, fn, want in (
            ('a bulletin not yet posted', lambda: add(w, up['id'], {'kind': 'photo', 'pages': 1}), ('22023', 'files can be added only to a posted bulletin')),
            ('Teacher B, on A\'s bulletin', lambda: add(w, bid, {'kind': 'photo', 'pages': 1}, uid=B), ('P0002', 'bulletin not found')),
            ('a bulletin that is not there', lambda: add(w, nid(), {'kind': 'photo', 'pages': 1}), ('P0002', 'bulletin not found')),
            ('a bulletin in a class in the trash', lambda: add(w, w.tb, {'kind': 'photo', 'pages': 1}), ('P0002', 'bulletin not found')),
            ('signed out', lambda: T(d, "add_bulletin_file(:b, '{\"kind\":\"photo\",\"pages\":1}'::jsonb, null)", uid='', b=bid), ('PT401', 'not authenticated'))):
        r = err(fn)
        ok('add: refuses %s %s' % (label, want), r == want, r)
    r = err(lambda: d.role('anon', "select add_bulletin_file(:b, '{\"kind\":\"photo\",\"pages\":1}'::jsonb, null)", None, b=bid))
    ok('add: a visitor cannot run it (42501)', r is not None and r[0] == '42501', r)
    r = err(lambda: d.role('service_role', "select add_bulletin_file(:b, '{\"kind\":\"photo\",\"pages\":1}'::jsonb, null)", None, b=bid))
    ok('add: the service role cannot run it (42501)', r is not None and r[0] == '42501', r)
    ok('add: the refusals changed nothing', sums(d) == rows0, changed_tables(rows0, sums(d)))
    # A first post, its files finished one by one: edited_at stays empty (only a posted bulletin is marked).
    p = post(w, {'kind': 'announcement', 'body': 'two files'}, [{'kind': 'photo', 'pages': 1}, {'kind': 'photo', 'pages': 1}])['bulletin']
    for x in p['files']: put_page(d, x['paths'][0])
    m1 = fin(w, p['files'][0]['id']); m2 = fin(w, p['files'][1]['id'])
    ok('add: a first post\'s files finished: posted at the last, never marked edited',
       m1['bulletin']['visible'] is False and m2['bulletin']['visible'] is True and m2['bulletin']['edited_at'] is None, m2['bulletin'])
    d.close()

# == remove ==
def scen_remove():
    w = world('remove'); d = w.d
    bid = ready_post(w, {'kind': 'announcement', 'body': 'Two files'}, [{'kind': 'photo', 'pages': 1}, {'kind': 'pdf', 'pages': 2}])
    ph, pdf = bj(d, bid)['files']
    b0 = bj(d, bid); time.sleep(0.01)
    key = nid(); r = rm(w, pdf['id'], key)
    ok('remove: the answer is { bulletin }', sorted(r) == ['bulletin'], sorted(r))
    ok('remove: the file\'s row is gone, the other kept as it was', not has_file(d, pdf['id']) and r['bulletin']['files'] == [ph], r['bulletin']['files'])
    ok('remove: its two pages are queued once, reason bulletin_file_removed', queue(d) == sorted((p, 'bulletin_file_removed') for p in pdf['paths']), queue(d))
    ok('remove: the bulletin is marked edited and updated; still posted',
       r['bulletin']['edited_at'] is not None and r['bulletin']['updated_at'] > b0['updated_at'] and r['bulletin']['posted_at'] == b0['posted_at'], r['bulletin'])
    b = S(d, 'student_submit.removal_batch(100)')
    ok('remove: the removal worker\'s batch hands out both pages', sorted(x['path'] for x in b['items'] if x['bucket'] == BUCKET) == sorted(pdf['paths']), b)
    q1 = queue(d); rows1 = sums(d)
    ok('remove: the same key answers the first reply and changes nothing', rm(w, pdf['id'], key) == r and sums(d) == rows1)
    ok('remove: again with no key: P0002, bulletin file not found', err(lambda: rm(w, pdf['id'])) == ('P0002', 'bulletin file not found'))
    ok('remove: Teacher B on A\'s file: P0002, nothing changed', err(lambda: rm(w, ph['id'], uid=B)) == ('P0002', 'bulletin file not found') and has_file(d, ph['id']))
    ok('remove: a file id that is not there: P0002', err(lambda: rm(w, nid())) == ('P0002', 'bulletin file not found'))
    r = err(lambda: T(d, 'remove_bulletin_file(:f, null)', uid='', f=ph['id']))
    ok('remove: signed out: PT401', r == ('PT401', 'not authenticated'), r)
    r = err(lambda: d.role('anon', 'select remove_bulletin_file(:f, null)', None, f=ph['id']))
    ok('remove: a visitor cannot run it (42501)', r is not None and r[0] == '42501', r)
    # The last thing on a bulletin.
    only = ready_post(w, {'kind': 'announcement', 'body': ''}, [{'kind': 'photo', 'pages': 1}])
    of = bj(d, only)['files'][0]['id']; rows0 = sums(d)
    r = err(lambda: rm(w, of))
    ok('remove: a bulletin\'s only file, with no words and no link, refused (22023, a bulletin needs words, a link or a file)',
       r == ('22023', 'a bulletin needs words, a link or a file') and sums(d) == rows0, r)
    lk = ready_post(w, {'kind': 'announcement', 'link_url': 'https://example.org'}, [{'kind': 'photo', 'pages': 1}])
    ok('remove: a link alone is enough', rm(w, bj(d, lk)['files'][0]['id'])['bulletin']['files'] == [])
    two = ready_post(w, {'kind': 'announcement', 'body': ''}, [{'kind': 'photo', 'pages': 1}, {'kind': 'photo', 'pages': 1}])
    f1, f2 = [x['id'] for x in bj(d, two)['files']]
    ok('remove: another ready file is enough', [x['id'] for x in rm(w, f1)['bulletin']['files']] == [f2])
    up, _paths = added(w, two, {'kind': 'photo', 'pages': 1})
    r = err(lambda: rm(w, f2))
    ok('remove: an uploading file is not enough: the last ready one refused', r == ('22023', 'a bulletin needs words, a link or a file') and has_file(d, f2), r)
    r = rm(w, up)
    ok('remove: the uploading one may go (nothing of its pages was shown)', not has_file(d, up) and [x['id'] for x in r['bulletin']['files']] == [f2], r)
    ok('remove: an uploading file\'s pages are queued too', ('%s/%s/1.jpg' % (w.c, up), 'bulletin_file_removed') in queue(d), queue(d))
    # On a bulletin not yet posted.
    p = post(w, {'kind': 'announcement', 'body': 'not yet'}, [{'kind': 'photo', 'pages': 1}, {'kind': 'photo', 'pages': 1}])['bulletin']
    put_page(d, p['files'][0]['paths'][0]); fin(w, p['files'][0]['id'])
    r = rm(w, p['files'][1]['id'])
    ok('remove: on a bulletin not yet posted, once nothing is left uploading it is posted, not marked edited',
       r['bulletin']['visible'] is True and r['bulletin']['edited_at'] is None and len(r['bulletin']['files']) == 1, r['bulletin'])
    p = post(w, {'kind': 'announcement', 'body': 'still'}, [{'kind': 'photo', 'pages': 1}, {'kind': 'photo', 'pages': 1}])['bulletin']
    r = rm(w, p['files'][1]['id'])
    ok('remove: on a bulletin not yet posted with a file still uploading: not posted', r['bulletin']['visible'] is False, r['bulletin'])
    # Every page of a removed file once in the queue, whatever happens after.
    delete(w, two)
    ok('remove: deleting the bulletin afterwards queues the rest, each page once',
       len(queue(d)) == len(set(x[0] for x in queue(d))) and ('%s/%s/1.jpg' % (w.c, f2), 'bulletin_removed') in queue(d), queue(d))
    d.close()

# == expired ==
def scen_expired():
    w = world('expired'); d = w.d
    bid = ready_post(w, {'kind': 'announcement', 'body': 'Lab'}, [{'kind': 'photo', 'pages': 1}])
    keep = bj(d, bid)['files'][0]
    old, old_paths = added(w, bid, {'kind': 'pdf', 'pages': 2}, store=False)
    young, _ = added(w, bid, {'kind': 'photo', 'pages': 1}, store=False)
    never = post(w, {'kind': 'announcement', 'body': 'never'}, [{'kind': 'photo', 'pages': 1}])['bulletin']
    # Dated back after every call (each write drops what has expired).
    d.run("update bulletin_file set created_at = now() - interval '2 hours 1 minute' where id = :f", f=old)
    d.run("update bulletin_file set created_at = now() - interval '1 hour' where id = :f", f=young)
    d.run("update bulletin set created_at = now() - interval '3 hours' where id = :b", b=never['id'])
    d.run("update bulletin_file set created_at = now() - interval '3 hours' where bulletin_id = :b", b=never['id'])
    b0 = row(d, bid)
    # A read-only list drops nothing.
    d.begin(); d.run('set transaction read only')
    ls = T(d, 'list_bulletins(:c)', c=w.c)
    d.rollback()
    ok('expired: a read-only list drops nothing', has_file(d, old) and ls is not None)
    lst(w)
    ok('expired: the list drops the added file over two hours old', not has_file(d, old))
    ok('expired: its pages are queued, reason bulletin_expired', sorted(x for x in queue(d) if x[0] in old_paths) == sorted((p, 'bulletin_expired') for p in old_paths), queue(d))
    ok('expired: the bulletin, its ready file and the hour-old upload are kept, the bulletin not marked edited',
       has_file(d, keep['id']) and has_file(d, young) and row(d, bid) == b0, row(d, bid))
    ok('expired: a bulletin never posted is dropped as before', d.one('select count(*) from bulletin where id = :b', b=never['id']) == 0
       and ('%s/%s/1.jpg' % (w.c, never['files'][0]['id']), 'bulletin_expired') in queue(d))
    ok('expired: finish of the dropped file answers gone', fin(w, old) == {'file_id': old, 'status': 'gone'})
    # finish drops it too, under the lock, before reading.
    late, late_paths = added(w, bid, {'kind': 'photo', 'pages': 1})
    d.run("update bulletin_file set created_at = now() - interval '2 hours 1 minute' where id = :f", f=late)
    ok('expired: finish of a file past its two hours, its pages stored: gone, the bulletin as it was',
       fin(w, late) == {'file_id': late, 'status': 'gone'} and row(d, bid) == b0 and not has_file(d, late))
    # add drops it first, so it does not count toward the 20.
    big, _ = added(w, bid, {'kind': 'pdf', 'pages': 18}, store=False)
    d.run("update bulletin_file set created_at = now() - interval '3 hours' where id = :f", f=big)
    ok('expired: an add drops an expired upload first, and it does not count toward the 20', add(w, bid, {'kind': 'pdf', 'pages': 18})['file_id'] and not has_file(d, big))
    ok('expired: the drop answers how many bulletins and files went',
       d.one('select fv_private.bulletin_drop_expired(:c)', c=w.c) == 0)
    d.close()

# == student ==
def scen_student():
    w = world('student'); d = w.d
    bid = ready_post(w, {'kind': 'announcement', 'body': 'Field trip'})
    def mine(): return [x for x in feed(w)['bulletins'] if x['id'] == bid][0]
    ok('student: (setup) the bulletin is on Cece\'s page, not edited', mine()['edited_at'] is None and mine()['files'] == [], mine())
    fid, paths = added(w, bid, {'kind': 'pdf', 'title': 'Form', 'pages': 2})
    ok('student: an added file still uploading is not on her page', mine()['files'] == [] and mine()['edited_at'] is None, mine())
    ok('student: nor are its links', links(w, fid) == {'ok': False, 'error': 'not_found'}, links(w, fid))
    fin(w, fid)
    m = mine()
    ok('student: once ready it is on her page, and the bulletin reads edited', [x['id'] for x in m['files']] == [fid] and m['edited_at'] is not None, m)
    l = links(w, fid)
    ok('student: its links, both pages', l.get('ok') is True and [x['path'] for x in l['pages']] == paths, l)
    edit(w, bid, {'kind': 'reminder', 'pinned': True})
    ok('student: a new kind shows', mine()['kind'] == 'reminder', mine())
    rm(w, fid)
    ok('student: a removed file goes from her page and its links', mine()['files'] == [] and links(w, fid) == {'ok': False, 'error': 'not_found'}, mine())
    ok('student: Bea, in another class, sees none of it', bid not in [x['id'] for x in feed(w, w.bea)['bulletins']])
    d.close()

# == released ==
def norm(v, names):
    s = json.dumps(v, sort_keys=True, default=str)
    s = re.sub(r'"(created_at|updated_at|posted_at|edited_at|shown_again_at|finish_by)": "[^"]*"', r'"\1": "T"', s)
    for u, n in names.items(): s = s.replace(u, n)
    return s
def scen_released():
    got = {}
    for tag, with_file in (('without', False), ('with', True)):
        w = world('released_' + tag, with_file=with_file); d = w.d
        names = {}; out = []
        def say(label, fn):
            try: r = fn()
            except Exception as e: r = 'ERROR %s %s' % (sqlstate(e), message(e))
            if isinstance(r, dict):
                for m in re.findall(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', json.dumps(r)):
                    names.setdefault(m, 'id%d' % len(names))
            out.append((label, norm(r, names)))
            return r
        for k, v in (('C', w.c), ('A', w.a)): names[v] = k
        p = say('post', lambda: post(w, {'kind': 'reminder', 'body': 'Bring it', 'pinned': True}, [{'kind': 'photo', 'pages': 1}]))
        f = p['bulletin']['files'][0]
        put_page(d, f['paths'][0])
        say('finish', lambda: fin(w, f['id']))
        say('edit words', lambda: edit(w, p['bulletin']['id'], {'body': 'Bring it Friday'}))
        say('edit pin', lambda: edit(w, p['bulletin']['id'], {'pinned': False}))
        say('edit kind (refused before)', lambda: edit(w, p['bulletin']['id'], {'kind': 'reminder'}))
        say('again', lambda: T(d, 'show_bulletin_again(:b, null)', b=p['bulletin']['id']))
        say('list', lambda: lst(w))
        say('delete', lambda: delete(w, p['bulletin']['id']))
        got[tag] = (out, d.one("select count(*) from submission_file_removal"), d.one('select count(*) from bulletin'))
        d.close()
    a, b = got['without'], got['with']
    differ = [(x[0], x[1][:300], y[1][:300]) for x, y in zip(a[0], b[0]) if x != y]
    ok('released: every call the released app makes answers the same with and without the file (kind aside)',
       [x[0] for x in differ] == ['edit kind (refused before)'], differ)
    ok('released: the same rows queued and kept', a[1:] == b[1:], (a[1:], b[1:]))

# == race ==
def tconn(d, uid=A):
    c = d.other(); c.run("set deadlock_timeout = '100ms'"); c.run("set statement_timeout = '30s'")
    c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid); c.run('set role authenticated')
    return c
def waits(d, c):
    pid = c.run('select pg_backend_pid()')[0][0]
    return lambda: d.one("select wait_event_type = 'Lock' from pg_stat_activity where pid = :p", p=pid)
def until(cond):
    for _ in range(300):
        if cond(): return True
        time.sleep(0.02)
    return False
def held_race(w, label, first, second):
    """Another session holds the class's lock; first starts and waits, then second; the lock goes. Each is (sql, kw).
    The SQLSTATE each ends with, '' when it commits."""
    d = w.d; out = {}
    h = d.other(); h.run('begin'); h.run("select pg_advisory_xact_lock(hashtext('fv.bulletin'), hashtext(:c))", c=w.c)
    def call(nm, c, sql, kw):
        try: c.run('begin'); c.run('select ' + sql, **kw); c.run('commit'); out[nm] = ''
        except Exception as e:
            out[nm] = sqlstate(e)
            try: c.run('rollback')
            except Exception: pass
        finally: c.close()
    threads = []; waited = True
    for nm, (sql, kw) in (('first', first), ('second', second)):
        c = tconn(d); blocked = waits(d, c)
        th = threading.Thread(target=call, args=(nm, c, sql, kw)); th.start(); threads.append(th)
        waited = until(blocked) and waited
    ok('race: %s: both calls wait behind the class\'s lock' % label, waited)
    h.run('commit'); h.close()
    for th in threads: th.join(40)
    return out
def scen_race():
    w = world('race'); d = w.d
    def setup():
        """A posted bulletin with words, a ready file X, an added file Y with its pages stored, and an added file Z
        past its two hours."""
        bid = ready_post(w, {'kind': 'announcement', 'body': 'race'}, [{'kind': 'photo', 'pages': 1}])
        x = bj(d, bid)['files'][0]['id']
        y, _ = added(w, bid, {'kind': 'photo', 'pages': 1})
        z, _ = added(w, bid, {'kind': 'photo', 'pages': 1}, store=False)
        d.run("update bulletin_file set created_at = now() - interval '3 hours' where id = :f", f=z)
        return bid, x, y, z
    calls = {
        'add': lambda s: ('add_bulletin_file(cast(:b as uuid), cast(:f as jsonb), null)', dict(b=s[0], f=json.dumps({'kind': 'photo', 'pages': 1}))),
        'remove': lambda s: ('remove_bulletin_file(cast(:f as uuid), null)', dict(f=s[1])),
        'finish': lambda s: ('finish_bulletin_file(cast(:f as uuid), null)', dict(f=s[2])),
        'edit': lambda s: ('edit_bulletin(cast(:b as uuid), cast(:p as jsonb), null)', dict(b=s[0], p=json.dumps({'kind': 'reminder', 'pinned': True}))),
        'delete': lambda s: ('delete_bulletin(cast(:b as uuid), null)', dict(b=s[0])),
        'list': lambda s: ('list_bulletins(cast(:c as uuid))', dict(c=w.c)),
    }
    names = ['add', 'remove', 'finish', 'edit', 'delete', 'list']
    for i, one in enumerate(names):
        for two in names[i + 1:]:
            for a, b in ((one, two), (two, one)):
                s = setup(); q0 = set(queue(d))
                r = held_race(w, '%s then %s' % (a, b), calls[a](s), calls[b](s))
                gone = d.one('select count(*) from bulletin where id = :b', b=s[0]) == 0
                # What the rules allow: after a delete, a later add, remove or edit finds nothing (P0002); finish answers gone.
                allowed = {'first': {''}, 'second': {''}}
                if a == 'delete' and b in ('add', 'remove', 'edit'): allowed['second'] = {'P0002'}
                dead = '40P01' in r.values()
                fine = r.get('first') in allowed['first'] and r.get('second') in allowed['second']
                files = {f for f in (s[1], s[2], s[3]) if has_file(d, f)}
                # Z, past its two hours, goes at the first add, finish or list (each drops what has expired first).
                want = set() if gone else ({s[2]} | ({s[1]} if 'remove' not in (a, b) else set())
                                           | ({s[3]} if not {'add', 'finish', 'list'} & {a, b} else set()))
                q = set(queue(d)) - q0
                paths = {('%s/%s/1.jpg' % (w.c, f)) for f in (s[1], s[2], s[3]) if not has_file(d, f)}
                ok('race: %s then %s: no deadlock, each ends as the rules allow, the files left are right, each page gone is queued once'
                   % (a, b), not dead and fine and files == want and {x[0] for x in q} >= paths and len(q) == len({x[0] for x in q}),
                   (r, files, want, sorted(q)))
                if not gone and 'finish' in (a, b):
                    st = d.one('select status from bulletin_file where id = :f', f=s[2])
                    ok('race: %s then %s: the finished file is ready' % (a, b), st == 'ready', st)
    # Two removes of a bulletin's last two files, no words: one goes, the other is refused.
    for order in ('one', 'two'):
        bid = ready_post(w, {'kind': 'announcement', 'body': ''}, [{'kind': 'photo', 'pages': 1}, {'kind': 'photo', 'pages': 1}])
        f1, f2 = [x['id'] for x in bj(d, bid)['files']]
        if order == 'two': f1, f2 = f2, f1
        r = held_race(w, 'two removes (%s)' % order, ('remove_bulletin_file(cast(:f as uuid), null)', dict(f=f1)), ('remove_bulletin_file(cast(:f as uuid), null)', dict(f=f2)))
        ok('race: two removes of the last two files: the first goes, the second refused (22023), one file left',
           r == {'first': '', 'second': '22023'} and d.one('select count(*) from bulletin_file where bulletin_id = :b', b=bid) == 1, r)
    # Two adds at the 20 pages.
    bid = ready_post(w, {'kind': 'announcement', 'body': 'cap'}, [{'kind': 'pdf', 'pages': 18}])
    f = json.dumps({'kind': 'photo', 'pages': 1})
    r = held_race(w, 'two adds at 19 and 20', ('add_bulletin_file(cast(:b as uuid), cast(:f as jsonb), null)', dict(b=bid, f=f)),
                  ('add_bulletin_file(cast(:b as uuid), cast(:f as jsonb), null)', dict(b=bid, f=json.dumps({'kind': 'pdf', 'pages': 2}))))
    ok('race: two adds reaching past 20 at once: the first taken, the second refused (22023)',
       r == {'first': '', 'second': '22023'} and d.one('select sum(page_count) from bulletin_file where bulletin_id = :b', b=bid) == 19, r)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    bid = ready_post(w, {'kind': 'announcement', 'body': 'before'}, [{'kind': 'photo', 'pages': 1}])
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(PRE)
    bad = [x for x in d.rows if x[2] == 'NOT OK']
    counts = {x[0]: x[1] for x in d.rows if x[2] == 'count'}
    ok('apply: the pre-check has no row NOT OK', r == 'ok' and not bad and len(d.rows) > 10, (r, bad))
    ok('apply: the pre-check counts', counts.get('files uploading on a posted bulletin') == '0' and counts.get('bulletins in all') == '2'
       and counts.get('bulletin files in all') == '1', counts)
    cat0 = catalog(d.c); rows0 = sums(d)
    for sig in RELIED + REPLACED:
        defn = d.one("select pg_get_functiondef(to_regprocedure(:s))", s=sig)
        d.run(re.sub(r'AS \$(\w+)\$', r'AS $\1$ ', defn, count=1)); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s changed, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    ok('apply: after those stops the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    for label, mk, undo in (
            ('a function of a new name with other arguments', 'create function public.add_bulletin_file(uuid) returns int language sql as $$ select 1 $$',
             'drop function public.add_bulletin_file(uuid)'),
            ('a function of a new name, as something else', 'create function public.remove_bulletin_file(uuid, uuid) returns int language sql as $$ select 1 $$',
             'drop function public.remove_bulletin_file(uuid, uuid)'),
            ('the trigger bulletin_file_removed off', 'alter table public.bulletin_file disable trigger bulletin_file_removed',
             'alter table public.bulletin_file enable trigger bulletin_file_removed'),
            ('bulletin_file with a column renamed', 'alter table public.bulletin_file rename column bytes to size_bytes',
             'alter table public.bulletin_file rename column size_bytes to bytes'),
            ('bulletin with a column added', 'alter table public.bulletin add column extra text', 'alter table public.bulletin drop column extra'),
            ('a storage policy of bulletin-files changed',
             "alter policy fv_bulletin_files_read on storage.objects using (bucket_id = 'bulletin-files')",
             "alter policy fv_bulletin_files_read on storage.objects using (bucket_id = 'bulletin-files' and fv_private.bulletin_file_read_allowed(name))")):
        d.run(mk); c1 = catalog(d.c); r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(undo)
    c_mid = catalog(d.c)
    ok('apply: after those the catalog is as it was (but for the dropped column\'s slot)',
       [l for l in differences(cat0, c_mid)[0] + differences(cat0, c_mid)[1] if 'dropped' not in l] == [], differences(cat0, c_mid))
    cat0 = c_mid
    r = d.file(FILE); ok('apply: it applies', r == 'ok', r)
    gone, new = differences(cat0, catalog(d.c))
    named = [l for l in gone + new if not l.startswith(('depends ', 'comments on'))]
    short = ['bulletin_patched', 'edit_bulletin', 'finish_bulletin_file', 'bulletin_drop_expired', 'add_bulletin_file', 'remove_bulletin_file']
    ok('apply: only the six functions change (and the count of dependencies two new functions add)',
       gone and new and all(any(s in l for s in short) for l in named), [l for l in named if not any(s in l for s in short)])
    ok('apply: no row changes', sums(d) == rows0, changed_tables(rows0, sums(d)))
    text = text_of(FILE)
    want = dict(listed(text, 'check'))
    ok('apply: the md5s are the header\'s', all(md5(d, s) == want.get(s) for s in SIX) and len(want) == 6, {s: (md5(d, s), want.get(s)) for s in SIX})
    c2 = catalog(d.c); r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == c2, r)
    r = d.file(POST)
    ok('apply: the post-check: every row ok', r == 'ok' and len(d.rows) >= 10 and all(x[1] == 'ok' for x in d.rows), d.rows)
    ok('apply: the bulletin posted before works with the new calls', add(w, bid, {'kind': 'photo', 'pages': 1})['file_id'] is not None)
    for f in FILES:
        t = text_of(f)
        ok('apply: %s is plain ASCII with no backslash-u' % f, all(ord(ch) < 128 for ch in t) and '\\u' not in t.lower())
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c); before = {s: md5(d, s) for s in SIX}
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: (setup) the file applies', r == 'ok', r)
    bid = ready_post(w, {'kind': 'announcement', 'body': 'u'}, [{'kind': 'photo', 'pages': 1}])
    edit(w, bid, {'kind': 'reminder', 'pinned': True})
    fid, _ = added(w, bid, {'kind': 'photo', 'pages': 1}, store=False)
    rm(w, bj(d, bid)['files'][0]['id'])
    rows1 = sums(d)
    r = d.file(UNDO)
    ok('undo: it applies', r == 'ok', r)
    ok('undo: the four functions are live\'s, byte for byte; the two new ones gone', {s: md5(d, s) for s in SIX} == before, {s: md5(d, s) for s in SIX})
    ok('undo: the catalog is as before the file', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    ok('undo: every row is kept (the new kind, the added file, the queued pages)', sums(d) == rows1, changed_tables(rows1, sums(d)))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    ok('undo: after it edit refuses a kind again', err(lambda: edit(w, bid, {'kind': 'announcement'})) == ('22023', 'a bulletin has no kind that can be set'))
    ok('undo: after it the list runs, and an added upload is kept (the old drop takes only bulletins never posted)', lst(w) and has_file(d, fid))
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('public.edit_bulletin(uuid,jsonb,uuid)'))")
    d.run(defn.replace('declare', 'declare ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a function changed since stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.close()

# == collations ==
def scen_collations():
    icu, cdb = os.environ.get('FV_ICU_DB'), os.environ.get('FV_C_DB')
    if not (icu and cdb):
        ok('collations: FV_ICU_DB and FV_C_DB are set', False); return
    seen = {}
    for label, tmpl in (('icu', icu), ('c', cdb)):
        w = world('col_' + label, template=tmpl); d = w.d
        prov = d.one('select datlocprovider from pg_database where datname = current_database()')
        ok('collations: %s is the provider asked for' % label, prov == ('i' if label == 'icu' else 'c'), prov)
        bid = ready_post(w, {'kind': 'reminder', 'body': 'x', 'pinned': True})
        out = [edit(w, bid, {'kind': 'announcement', 'pinned': False})['bulletin']['kind']]
        fid, _ = added(w, bid, {'kind': 'pdf', 'title': 'Zz', 'pages': 2})
        out.append(fin(w, fid)['bulletin']['files'][0]['status'])
        out.append(err(lambda: add(w, bid, {'kind': 'pdf', 'pages': 19})))
        out.append(len(rm(w, fid)['bulletin']['files']))
        r = d.file(POST)
        seen[label] = ({s: md5(d, s) for s in SIX}, [tuple(x) for x in d.rows], out, len(queue(d)))
        ok('collations: %s: the post-check is every row ok' % label, all(x[1] == 'ok' for x in d.rows), d.rows)
        d.close()
    ok('collations: ICU en-US and C give the same md5s, post-check rows and answers', seen['icu'] == seen['c'], seen)

# == fingerprints ==
def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
    try:
        live = {s: md5(d, s) for s in RELIED + REPLACED}
        if 'absent' in live.values(): sys.exit('not on the template: %s' % live)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s, live[s]) for s in RELIED])
        a = text.index('do $guard$'); b = text.index('$guard$;', a + 12) + len('$guard$;')
        c = text.index('do $lastcheck$'); e = text.index('$lastcheck$;', c + 14) + len('$lastcheck$;')
        d.run('set search_path = public')
        r = d.statements(split(text[:a] + text[b:c] + text[e:]))
        if r != 'ok': sys.exit('the file without its guard and last check did not apply: ' + r)
        d.run('set search_path = public')
        after = {s: md5(d, s) for s in SIX}
        if any(md5(d, s) != live[s] for s in RELIED): sys.exit('the file changed a function it relies on')
        text = put_list(text, 'replaces', [tup(s, live[s], after[s]) for s in REPLACED])
        text = put_list(text, 'new', [tup(s, after[s]) for s in NEW])
        text = put_list(text, 'check', [tup(s, after[s]) for s in SIX])
        open(path, 'w').write(text)
        for fn, nm in ((FPS, 'live'), (PRE, 'precheck')):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, nm, [tup(s, live[s]) for s in RELIED + REPLACED]))
        p = os.path.join(HERE, POST); t = open(p).read()
        rows = ["(%s,\n     md5(pg_get_functiondef(to_regprocedure(%s))) is not distinct from %s)" % (q(s + ' is as the file leaves it'), q(s), q(after[s]))
                for s in SIX]
        open(p, 'w').write(put_list(t, 'postcheck', rows))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', [tup(s, after[s], live[s]) for s in REPLACED] + [tup(s, after[s], 'absent') for s in NEW])
        t = put_list(t, 'undo-check', [tup(s, live[s]) for s in REPLACED] + [tup(s, 'absent') for s in NEW])
        open(p, 'w').write(t)
        print('written: %s' % json.dumps(after, indent=1))
    finally:
        d.close()

SCENARIOS = {'kind': scen_kind, 'add': scen_add, 'remove': scen_remove, 'expired': scen_expired, 'student': scen_student,
             'released': scen_released, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for nm in (args or SCENARIOS):
        try:
            SCENARIOS[nm]()
        except Exception:
            import traceback
            ok('%s: ran to the end' % nm, False, traceback.format_exc()[-2500:])
    finish()
