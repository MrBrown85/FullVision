"""Split Here on a part kept on the server: migrations/2026120203_split_recording_part.sql on a database rebuilt from the
repo and proved equal to live (scripts/db-rebuild.mjs --check; sections/2026-12-01-split-part.md).

    PGPORT=<port> PGDATABASE=<db> python3 split_part.py fingerprints   write the md5 lists the file and its checks carry
    PGPORT=<port> PGDATABASE=<db> python3 split_part.py                every scenario (split_part_scenarios.py says what each checks)
    PGPORT=<port> PGDATABASE=<db> python3 split_part.py split race      or some

The database named by PGDATABASE is only a template, without the file: every scenario runs on its own copy, made and
dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from student_writing import T, S, J, sign_in, A, B, W, put_list, q, tup, md5, without_last_check
from card_codes_common import Db, ok, finish, nid, split, text_of, KEY_ID

FILE = '../2026120203_split_recording_part.sql'
UNDO = 'split-part-undo.sql'
PRE = 'split-part-live-precheck.sql'
POST = 'split-part-live-postcheck.sql'
AUDIO = 'student-audio'

RELIED = ['student_submit._send_session(text,uuid)', 'student_submit._rec_ctx(text,uuid,uuid,boolean)',
          'student_submit._rec_members(uuid,uuid)', 'student_submit._rec_locked(uuid,uuid[])',
          'student_submit._write_limit(uuid,text,integer)', 'student_submit._rec_part_json(public.recording_part)',
          'public._rec_kept_ms(jsonb)']
PATCHED = ['public._recording_part_removed()', 'public._work_class_full(uuid,jsonb)',
           'student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
           'student_submit._take_hour_bytes(uuid)', 'student_submit.rec_links(text,uuid,uuid,text)']
NEW = ['student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)']
COLUMNS_SQL = """select string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
                   from pg_attribute a where a.attrelid = to_regclass('public.recording_part') and a.attnum > 0 and not a.attisdropped"""
SHAPE_SQL = """select pg_get_constraintdef(oid) from pg_constraint
                where conrelid = to_regclass('public.recording_part') and conname = 'recording_part_path_shape'"""

def applied(d): return d.one("select to_regprocedure('student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)') is not null")

def world(tag, with_file=True):
    """Teacher A: Science 8 (student page and Send Work on; Cece, Dev and Eli with cards). Pieces: Podcast (takes a
    recording, done as a group: Cece and Dev together), Solo Talk (takes a recording). Teacher B: Bravo 10 (Bea):
    B Talk (a recording)."""
    d = Db('sp_' + tag)
    # migrations/baseline/ is kept as live will be after this file; the undo takes it back to live before it.
    if applied(d):
        r = d.file(UNDO)
        if r != 'ok': sys.exit('the undo did not take the template back to before the file: ' + r)
    if applied(d): sys.exit('the template still has the file after its undo')
    w = W(); w.d = d
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    for b in ('student-photos', AUDIO, 'student-takes'):
        d.run("insert into storage.buckets (id, name) values (:b, :b) on conflict do nothing", b=b)
    d.run('grant select, insert, update, delete on storage.objects to authenticated, anon')
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def enrol(c, first, uid=A):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                     uid, c=c, f=first)['enrollment_id'])
    def piece(c, title, uid=A):
        a = str(T(d, "create_assessment(:c, :t)", uid, c=c, t=title))
        d.run("update assessment set students_send = 'photos', takes_recording = true where id = :a", a=a)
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
    w.a = piece(w.c, 'Podcast')
    w.solo = piece(w.c, 'Solo Talk')
    w.ab = piece(w.cb, 'B Talk', B)
    d.run("update assessment set collab_mode = 'groups', group_work = 'group', collab_config = :g::text::jsonb where id = :a",
          a=w.a, g=J({'groups': [[w.cece, w.dev], [w.eli]]}))
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == The edge function's calls ==
def PART(w, e=None, a=None, ms=60000, size=400, finish=True, d=None):
    """A part recorded, uploaded (Storage records it) and finished, as on an earlier visit: its row."""
    d = d or w.d; e = e or w.cece; a = a or w.a
    p = S(d, "student_submit.rec_part_start(:t, :e, :a, null, :ms, '[10, 20]'::jsonb, 'audio/webm', :b, :q, 'ip')",
          t=w.tok[e], e=e, a=a, ms=ms, b=size, q=nid())
    assert p.get('ok'), p
    if not finish: return p
    d.run("insert into storage.objects (bucket_id, name, metadata) values (:k, :n, jsonb_build_object('size', :s::bigint, 'mimetype', 'audio/webm'))",
          k=AUDIO, n=p['path'], s=size)
    f = S(d, "student_submit.rec_part_finish(:t, :e, :p, true, :h, 'ip')", t=w.tok[e], e=e, p=p['part_id'], h='c' * 64)
    assert f.get('ok'), f
    return f['part']
def SPLIT(w, part, at, e=None, key=None, d=None):
    e = e or w.cece
    return S(d or w.d, "student_submit.rec_part_split(:t, :e, :p, :at, :k, 'ip')", t=w.tok[e], e=e, p=part, at=at, k=key or nid())
def UPDATE(w, part, patch, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_part_update(:t, :e, :p, :x::text::jsonb, 'ip')", t=w.tok[e], e=e, p=part, x=J(patch))
def MOVE(w, part, before, e=None, d=None):
    e = e or w.cece
    return S(d or w.d, "student_submit.rec_part_move(:t, :e, :p, :b, 'ip')", t=w.tok[e], e=e, p=part, b=before)
def DELETE(w, part, e=None, d=None):
    e = e or w.cece
    return S(d or w.d, "student_submit.rec_part_delete(:t, :e, :p, 'ip')", t=w.tok[e], e=e, p=part)
def REC(w, e=None, a=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a or w.a)
def LINKS(w, e=None, a=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_links(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a or w.a)
def SEND(w, e=None, a=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_send(:t, :e, :a, null, :q, 'ip')", t=w.tok[e], e=e, a=a or w.a, q=nid())
def UNSEND(w, e=None, a=None):
    e = e or w.cece
    return S(w.d, "student_submit.rec_unsend(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a or w.a)
def order(w, e=None, a=None): return [p['id'] for p in REC(w, e, a)['parts']]
def queued(w, path): return w.d.one("select count(*) from submission_file_removal where bucket = 'student-audio' and path = :p and not done", p=path)
def path_of(w, part): return w.d.one('select path from recording_part where id = :p', p=part)
def class_bytes(w, c=None):
    """The class's stored bytes as _work_class_full counts them (asked with pages that fill it, so it answers its count)."""
    r = w.d.one("select public._work_class_full(:c, jsonb_build_array(jsonb_build_object('bytes', public._work_class_max_bytes(), 'thumb_bytes', 0)))",
                c=c or w.c)
    return r['bytes']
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
    cols0 = d.one(COLUMNS_SQL); shape0 = d.one(SHAPE_SQL)
    p = os.path.join(HERE, FILE)
    t = fill(p, {'relied': [tup(s, before[s]) for s in RELIED], 'replaces': [tup(s, before[s], '-') for s in PATCHED],
                 'new': [tup(s, '-') for s in NEW], 'columns': [q(cols0), q('-')], 'shape': [q(shape0), q('-')],
                 'patched': [tup(s, '-') for s in PATCHED], 'check': [tup('-', '-')]})
    r = d.statements(split(without_last_check(t)))
    if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
    after = {s: md5(d, s) for s in PATCHED + NEW}
    cols1 = d.one(COLUMNS_SQL); shape1 = d.one(SHAPE_SQL)
    fill(p, {'replaces': [tup(s, before[s], after[s]) for s in PATCHED], 'new': [tup(s, after[s]) for s in NEW],
             'columns': [q(cols0), q(cols1)], 'shape': [q(shape0), q(shape1)], 'patched': [tup(s, after[s]) for s in PATCHED],
             'check': [tup(s, after[s]) for s in NEW + PATCHED]})
    fill(os.path.join(HERE, PRE), {'live': [tup(s, before[s]) for s in RELIED + PATCHED], 'columns': [q(cols0)]})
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
    import split_part_scenarios
    SCENARIOS = dict(split_part_scenarios.SCENARIOS, fingerprints=scen_fingerprints)
    for name in (sys.argv[1:] or [k for k in SCENARIOS if k != 'fingerprints']):
        try:
            SCENARIOS[name]()
        except SystemExit:
            raise
        except Exception:
            import traceback
            tb = traceback.format_exc().strip().splitlines()
            ok('%s: ran to the end' % name, False, ' | '.join([tb[-1]] + [l for l in tb if 'split_part_scenarios.py' in l][-2:]))
    finish()
