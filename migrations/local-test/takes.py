"""A take saved as it is recorded: migrations/2026120108_recording_takes.sql on a database rebuilt from the repo and
proved equal to live (scripts/db-rebuild.mjs --check; sections/2026-12-01-takes.md).

    PGPORT=<port> PGDATABASE=<db> python3 takes.py fingerprints   write the md5 lists the file and its checks carry
    PGPORT=<port> PGDATABASE=<db> python3 takes.py                every scenario (takes_scenarios.py says what each checks)
    PGPORT=<port> PGDATABASE=<db> python3 takes.py start race     or some

The database named by PGDATABASE is only a template, without the file: every scenario runs on its own copy, made and
dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from student_writing import T, S, J, sign_in, A, B, W, put_list, q, tup, md5, without_last_check
from card_codes_common import Db, ok, finish, nid, split, text_of, KEY_ID

FILE = '../2026120108_recording_takes.sql'
NIGHTLY = '../2026120107_nightly_jobs_commit.sql'
UNDO = 'takes-undo.sql'
FPS = 'takes-live-fingerprints.sql'
POST = 'takes-live-postcheck.sql'
TAKES = 'student-takes'
AUDIO = 'student-audio'
PIECE = 262144

RELIED = ['student_submit._send_session(text,uuid)', 'student_submit._session_class(text,uuid)',
          'student_submit._rec_ctx(text,uuid,uuid,boolean)', 'student_submit._rec_members(uuid,uuid)',
          'student_submit._rec_locked(uuid,uuid[])', 'student_submit._write_limit(uuid,text,integer)']
PATCHED = ['public._work_drop_expired(uuid)', 'public._photo_keep_class(uuid,timestamp with time zone)', 'public.photo_lifecycle_nightly()']
HELPERS = ['public._take_prefix(public.recording_take)', 'public._take_landed(public.recording_take)',
           'public._take_last_at(public.recording_take)', 'public._take_expire(uuid)', 'public._recording_take_removed()',
           'public._recording_take_left()', 'student_submit._take_json(public.recording_take,text)',
           'student_submit._take_paths(public.recording_take,integer,integer)', 'student_submit._take_hour_bytes(uuid)']
ROUTES = ['student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)',
          'student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)',
          'student_submit.rec_take_list(text,uuid,uuid,text,text)', 'student_submit.rec_take_read(text,uuid,uuid,integer,text,text)',
          'student_submit.rec_take_drop(text,uuid,uuid,text)']
NEW = HELPERS + ROUTES
COLUMNS_SQL = """select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
                   from pg_attribute a where a.attrelid = to_regclass('public.recording_take') and a.attnum > 0 and not a.attisdropped"""

def applied(d): return d.one("select to_regclass('public.recording_take') is not null")

def world(tag, with_file=True):
    """Teacher A: Science 8 (student page and Send Work on; Cece, Dev and Eli with cards, and Cece signed in on a
    second device). Pieces: Podcast (takes a recording, done as a group: Cece and Dev together), Solo Talk (takes a
    recording), Essay (photos, no recording), Nothing (takes no work). Teacher B: Bravo 10 (Bea): B Talk (a recording)."""
    d = Db('tk_' + tag)
    # Once 2026120902 is in the baseline too, its undo goes first (it puts back the procedure as this file leaves it).
    if d.one("select to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)') is not null"):
        r = d.file('quiz-picture-sweep-undo.sql')
        if r != 'ok': sys.exit('the quiz picture sweep undo did not apply: ' + r)
    # migrations/baseline/ is kept as live will be after this file; the undo takes it back to live before it.
    if applied(d):
        r = d.file(UNDO)
        if r != 'ok': sys.exit('the undo did not take the template back to before the file: ' + r)
    if applied(d): sys.exit('the template still has the file after its undo')
    # 2026120107 goes first on live: the nightly procedure this file patches is the one it leaves.
    r = d.file(NIGHTLY)
    if r != 'ok': sys.exit('2026120107_nightly_jobs_commit.sql did not apply: ' + r)
    w = W(); w.d = d
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    for b in ('student-photos', AUDIO):
        d.run("insert into storage.buckets (id, name) values (:b, :b) on conflict do nothing", b=b)
    # As Supabase grants them: row security on storage.objects decides what each role reaches.
    d.run('grant select, insert, update, delete on storage.objects to authenticated, anon')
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
    w.tok = {}; w.code = {}
    for e, c, uid in ((w.cece, w.c, A), (w.dev, w.c, A), (w.eli, w.c, A), (w.bea, w.cb, B)):
        code, _pw, _row = d.make(e, c, uid)
        w.code[e] = code
        w.tok[e] = sign_in(d, code)
    w.tok2 = sign_in(d, w.code[w.cece])   # Cece's second device: its own session
    w.a = piece(w.c, 'Podcast', 'photos_files')
    w.solo = piece(w.c, 'Solo Talk', 'photos')
    w.essay = piece(w.c, 'Essay', 'photos')
    w.none = piece(w.c, 'Nothing', 'nothing')
    w.ab = piece(w.cb, 'B Talk', 'photos', B)
    d.run('update assessment set takes_recording = true where id = any (:ids)', ids=[w.a, w.solo, w.ab, w.none])
    d.run("update assessment set collab_mode = 'groups', group_work = 'group', collab_config = :g::text::jsonb where id = :a",
          a=w.a, g=J({'groups': [[w.cece, w.dev], [w.eli]]}))
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == The edge function's calls ==
def tok_of(w, e, tok): return tok or w.tok[e]
def dev_of(w, e, tok, dev=None):
    """The device a call comes from: given, or one device per session (so Cece's second session is her second
    device). A SHA-256 of a device's random id, as the edge function sends it."""
    import hashlib
    return dev or hashlib.sha256(('device-' + tok_of(w, e, tok)).encode()).hexdigest()
def START(w, e=None, a=None, mime='audio/webm', replace=None, take=None, tok=None, dev=None):
    """rec_take_start, and (as the live half does) the names for pieces 0 to 59 in 'paths'."""
    e = e or w.cece
    r = S(w.d, "student_submit.rec_take_start(:t, :e, :a, :m, :k, :r, :dv, 'ip')", t=tok_of(w, e, tok), e=e, a=a or w.a, m=mime,
          k=take or nid(), r=replace, dv=dev_of(w, e, tok, dev))
    if r.get('ok'):
        r['paths'] = S(w.d, "student_submit.rec_take_links(:t, :e, :k, 0, 60, null, :dv, 'ip')", t=tok_of(w, e, tok), e=e,
                       k=r['take']['take_id'], dv=dev_of(w, e, tok, dev)).get('paths')
    return r
def LINKS(w, take, frm=0, count=60, ms=None, e=None, tok=None, dev=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_take_links(:t, :e, :k, :f, :n, :ms::text::jsonb, :dv, 'ip')", t=tok_of(w, e, tok), e=e, k=take,
             f=frm, n=count, ms=None if ms is None else J(ms), dv=dev_of(w, e, tok, dev))
def LIST(w, a=None, e=None, tok=None, every=False, dev=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_take_list(:t, :e, :a, :dv, 'ip')", t=tok_of(w, e, tok), e=e, a=None if every else (a or w.a),
             dv=dev_of(w, e, tok, dev))
def READ(w, take, frm=0, e=None, tok=None, dev=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_take_read(:t, :e, :k, :f, :dv, 'ip')", t=tok_of(w, e, tok), e=e, k=take, f=frm, dv=dev_of(w, e, tok, dev))
def DROP(w, take, e=None, tok=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_take_drop(:t, :e, :k, 'ip')", t=tok_of(w, e, tok), e=e, k=take)
def LAND(w, path, size=40000, age=None, d=None):
    """A piece landed, as Storage records an upload (age: how long ago, an interval)."""
    (d or w.d).run("insert into storage.objects (bucket_id, name, metadata, created_at) values (:b, :n, "
                   "jsonb_build_object('size', :s::bigint, 'mimetype', 'application/octet-stream'), now() - coalesce(:g::interval, '0'))",
                   b=TAKES, n=path, s=size, g=age)
def land_seqs(w, take_answer, seqs, size=40000, age=None):
    paths = {p['seq']: p['path'] for p in take_answer['paths']}
    for n in seqs: LAND(w, paths[n], size, age)
def take_id(r): return r['take']['take_id']
def queued(w, take=None, path=None):
    if path: return w.d.one("select count(*) from submission_file_removal where bucket = 'student-takes' and path = :p and not done", p=path)
    return w.d.one("select count(*) from submission_file_removal where bucket = 'student-takes' and path like :p and not done", p='%/' + take + '/%')
def reasons(w, take): return sorted(set(r[0] for r in w.d.all("select reason from submission_file_removal where path like :p", p='%/' + take + '/%')))
def rows(w): return w.d.one('select count(*) from recording_take')
def err(fn):
    from student_writing import err as e
    return e(fn)

# == fingerprints ==
def fill(path, lists):
    text = open(path).read()
    for name, rows_ in lists.items():
        text = put_list(text, name, rows_)
    open(path, 'w').write(text)
    return text

def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
    before = {s: md5(d, s) for s in RELIED + PATCHED}
    missing = [s for s, v in before.items() if v is None]
    if missing: sys.exit('not on the template: %s' % missing)
    p = os.path.join(HERE, FILE)
    t = fill(p, {'relied': [tup(s, before[s]) for s in RELIED], 'replaces': [tup(s, before[s], '-') for s in PATCHED],
                 'new': [tup(s, '-') for s in NEW], 'names': ['(%s)' % q(s) for s in NEW], 'columns': [q('-')],
                 'patched': [tup(s, '-') for s in PATCHED], 'check': [tup('-', '-')]})
    r = d.statements(split(without_last_check(t)))
    if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
    after = {s: md5(d, s) for s in PATCHED + NEW}
    cols = d.one(COLUMNS_SQL)
    fill(p, {'replaces': [tup(s, before[s], after[s]) for s in PATCHED], 'new': [tup(s, after[s]) for s in NEW],
             'columns': [q(cols)], 'patched': [tup(s, after[s]) for s in PATCHED],
             'check': [tup(s, after[s]) for s in NEW + PATCHED]})
    fill(os.path.join(HERE, FPS), {'live': [tup(s, before[s]) for s in RELIED + PATCHED]})
    post = dict((s, after[s]) for s in NEW + PATCHED)
    post.update((s, before[s]) for s in RELIED)
    fill(os.path.join(HERE, POST), {'postcheck': [tup(s, v) for s, v in post.items()]})
    # The undo takes back the file's edits, copied whole.
    m = text_of(FILE)
    a = m.index('  _edits text[][] := array['); b = m.index('  _fn   text;', a)
    up = os.path.join(HERE, UNDO); u = open(up).read()
    x = u.index('  -- EDITS-BEGIN\n') + len('  -- EDITS-BEGIN\n'); y = u.index('  -- EDITS-END')
    open(up, 'w').write(u[:x] + m[a:b] + u[y:])
    print('wrote the lists: %d relied, %d patched, %d new' % (len(RELIED), len(PATCHED), len(NEW)))
    d.close()

if __name__ == '__main__':
    import takes_scenarios
    SCENARIOS = dict(takes_scenarios.SCENARIOS, fingerprints=scen_fingerprints)
    for name in (sys.argv[1:] or [k for k in SCENARIOS if k != 'fingerprints']):
        try:
            SCENARIOS[name]()
        except SystemExit:
            raise
        except Exception:
            import traceback
            tb = traceback.format_exc().strip().splitlines()
            ok('%s: ran to the end' % name, False, ' | '.join([tb[-1]] + [l for l in tb if 'takes_scenarios.py' in l][-2:]))
    finish()
