"""Recordings: migrations/2026120101_audio.sql, 2026120102_audio_routes.sql and 2026120104_audio_teacher.sql on a
database rebuilt from the repo and proved equal to live (scripts/db-rebuild.mjs --check; README.md, "Recordings").

    PGPORT=<port> PGDATABASE=<db> python3 audio.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 audio.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 audio.py parts send     or some

The database named by PGDATABASE is only a template, without the files: every scenario runs on its own copy, made and
dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only. Scenarios: audio_scenarios.py says what
each checks.
"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import student_writing as sw
from student_writing import T, S, J, sign_in, A, B, W, put_list, q, tup, md5
from card_codes_common import Db, ok, finish, nid, split, text_of, KEY_ID

FILES = ['../2026120101_audio.sql', '../2026120102_audio_routes.sql', '../2026120104_audio_teacher.sql']
UNDO = 'audio-undo.sql'
FPS = 'audio-live-fingerprints.sql'
PRE = 'audio-live-precheck.sql'
POST = 'audio-live-postcheck.sql'
AUDIO = 'student-audio'

RELIED1 = ['public.fv_owns_course(uuid)', 'public._work_hold()', 'public._work_class_max_bytes()', 'public._work_class_max_pages()',
           'public._work_max_bytes()', 'public._photo_log(uuid,text,integer,jsonb)']
PATCHED1 = ['public._work_drop_expired(uuid)', 'public._photo_keep_class(uuid,timestamp with time zone)',
            'public._work_class_full(uuid,jsonb)', 'public.photo_lifecycle_nightly()', 'public._assessment_work_json(uuid)']
NEW1 = ['public._rec_keep_ok(jsonb,integer)', 'public._rec_peaks_ok(jsonb)', 'public._rec_transcript_ok(jsonb)', 'public._rec_kept_ms(jsonb)',
        'public._recording_part_removed()', 'public._submission_recording_removed()', 'fv_private.audio_read_allowed(text)']
RELIED2 = ['student_submit._send_session(text,uuid)', 'student_submit._session_class(text,uuid)', 'public._grade_return_lock_first(uuid)',
           'student_submit._work_window(uuid)', 'student_submit._group_members(uuid,uuid)', 'student_submit._grading_started(uuid,uuid)',
           'public._grade_return_holds(uuid)', 'public._work_drop_expired(uuid)', 'student_submit._write_limit(uuid,text,integer)',
           'public._work_class_full(uuid,jsonb)', 'public._work_hold()', 'public._fv_timezone(text)', 'student_submit._listed(public.assessment,date)',
           'student_submit._returned_grade(uuid,uuid)', 'public._revision_state(uuid)', 'public._revision_settle(uuid,uuid,boolean)',
           'public._rec_keep_ok(jsonb,integer)', 'public._rec_peaks_ok(jsonb)',
           'public._rec_transcript_ok(jsonb)', 'public._rec_kept_ms(jsonb)']
HELPERS2 = ['student_submit._rec_members(uuid,uuid)', 'student_submit._rec_ctx(text,uuid,uuid,boolean)', 'student_submit._rec_sent(uuid,uuid[])',
            'student_submit._rec_grading(uuid,uuid[],uuid)', 'student_submit._rec_returned(uuid,uuid)', 'student_submit._rec_name(text)',
            'student_submit._rec_part_json(recording_part)', 'student_submit._rec_parts_json(uuid,uuid[])',
            'student_submit._rec_state(uuid,uuid,uuid[],jsonb)', 'student_submit._rec_attach_target(jsonb,uuid,uuid,uuid)',
            'student_submit._rec_revision(uuid,uuid)', 'student_submit._rec_locked(uuid,uuid[])',
            'student_submit._rec_revision_target(jsonb,uuid,uuid)']
ROUTES2 = ['student_submit.rec_list(text,uuid,text)', 'student_submit.rec(text,uuid,uuid,text)', 'student_submit.rec_links(text,uuid,uuid,text)',
           'student_submit.rec_feedback(text,uuid,uuid,text)',
           'student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)',
           'student_submit.rec_part_where(text,uuid,uuid,text)', 'student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)',
           'student_submit.rec_part_update(text,uuid,uuid,jsonb,text)', 'student_submit.rec_part_move(text,uuid,uuid,uuid,text)',
           'student_submit.rec_part_delete(text,uuid,uuid,text)', 'student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)',
           'student_submit.rec_unsend(text,uuid,uuid,text)', 'student_submit.rec_link(text,uuid,uuid,text,uuid,text)']
NEW2 = HELPERS2 + ROUTES2
RELIED3 = ['public.fv_owns_course(uuid)', 'public.fv_owns_assessment(uuid)', 'public.fv_idem_check(uuid,text)',
           'public.fv_idem_store(uuid,text,jsonb)', 'public._grade_return_lock_first(uuid)', 'public._rec_transcript_ok(jsonb)']
NEW3 = ['public._rec_comment_list(jsonb)', 'public.list_course_recordings(uuid)', 'public.save_recording_comments(uuid,jsonb,integer,uuid)',
        'public.save_recording_transcript(uuid,jsonb,uuid)', 'public.set_assessment_recording(uuid,jsonb,uuid)']
TABLES = ['public.recording_part', 'public.submission_recording', 'public.recording_comments', 'public.recording_transcript',
          'public.submission_link']
COLUMNS_SQL = """select string_agg(c.relname || ': ' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', '
                                    order by c.relname collate "C", a.attnum)
                   from pg_attribute a join pg_class c on c.oid = a.attrelid
                  where c.oid in ('public.recording_part'::regclass, 'public.submission_recording'::regclass,
                                  'public.recording_comments'::regclass, 'public.recording_transcript'::regclass,
                                  'public.submission_link'::regclass)
                    and a.attnum > 0 and not a.attisdropped"""

def applied(d): return d.one("select to_regclass('public.recording_part') is not null")

def without_last_check(text):
    a = text.index('do $lastcheck$'); b = text.index('$lastcheck$;', a + 15) + len('$lastcheck$;')
    return text[:a] + text[b:]

def apply_all(d):
    for f in FILES:
        r = d.file(f)
        if r != 'ok': return '%s: %s' % (f, r)
    return 'ok'

def world(tag, with_file=True):
    """Teacher A: Science 8 (student page and Send Work on; Cece, Dev, Eli and Fay with cards). Pieces: Podcast (photos
    or PDFs, takes a recording, done as a group: Cece and Dev together, Eli alone in a group of one, Fay in none),
    Solo Talk (photos, takes a recording), Essay (photos, no recording), Link It (photos, takes a link), Nothing (takes
    no work). Teacher B: Bravo 10 (Bea with a card): B Talk (takes a recording)."""
    d = Db('au_' + tag)
    if applied(d): sys.exit('the template already has the files: give it a database without them')
    w = W(); w.d = d
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    d.run("insert into storage.buckets (id, name) values ('student-photos', 'student-photos') on conflict do nothing")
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
    w.cece, w.dev, w.eli, w.fay = (enrol(w.c, n) for n in ('Cece', 'Dev', 'Eli', 'Fay'))
    w.bea = enrol(w.cb, 'Bea', B)
    w.tok = {}
    for e, c, uid in ((w.cece, w.c, A), (w.dev, w.c, A), (w.eli, w.c, A), (w.fay, w.c, A), (w.bea, w.cb, B)):
        code, _pw, _row = d.make(e, c, uid)
        w.tok[e] = sign_in(d, code)
    w.a = piece(w.c, 'Podcast', 'photos_files')
    w.solo = piece(w.c, 'Solo Talk', 'photos')
    w.essay = piece(w.c, 'Essay', 'photos')
    w.linkp = piece(w.c, 'Link It', 'photos')
    w.none = piece(w.c, 'Nothing', 'nothing')
    w.ab = piece(w.cb, 'B Talk', 'photos', B)
    d.run("update assessment set collab_mode = 'groups', group_work = 'group', collab_config = :g::text::jsonb where id = :a",
          a=w.a, g=J({'groups': [[w.cece, w.dev], [w.eli]]}))
    if with_file:
        r = apply_all(d); ok('(setup %s) the files apply' % tag, r == 'ok', r)
        settings(w)
    return w

def settings(w):
    d = w.d
    d.run('update assessment set takes_recording = true where id = any (:ids)', ids=[w.a, w.solo, w.ab, w.none])
    d.run('update assessment set takes_link = true where id = :a', a=w.linkp)

# == The student's calls, as the edge function makes them ==
def R(w, fn, e, *args):
    """student_submit.<fn>(session, enrollment, args..., 'ip')."""
    names = ', '.join(':p%d' % i for i in range(len(args)))
    kw = {'p%d' % i: v for i, v in enumerate(args)}
    return S(w.d, "student_submit.%s(:t, :e%s, 'ip')" % (fn, (', ' + names) if args else ''), t=w.tok[e], e=e, **kw)
def START(w, e, a=None, ms=60000, name=None, bytes_=500000, mime='audio/webm', peaks=None, req=None):
    return S(w.d, "student_submit.rec_part_start(:t, :e, :a, :n, :ms, :pk::text::jsonb, :m, :b, :q, 'ip')", t=w.tok[e], e=e,
             a=a or w.a, n=name, ms=ms, pk=J(peaks if peaks is not None else [10, 50, 90]), m=mime, b=bytes_, q=req or nid())
def STORE(w, path, size=400000, mime='audio/webm'):
    w.d.run("insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', :s::bigint, 'mimetype', :m::text))",
            b=AUDIO, n=path, s=size, m=mime)
def FINISH(w, e, part, accepted=True, sha='c' * 64):
    return S(w.d, "student_submit.rec_part_finish(:t, :e, :p, :ok, :h, 'ip')", t=w.tok[e], e=e, p=part, ok=accepted, h=sha)
def PART(w, e, a=None, ms=60000, name=None, size=400000, mime='audio/webm'):
    """A part recorded, uploaded and finished: its id."""
    r = START(w, e, a=a, ms=ms, name=name, mime=mime); assert r['ok'], r
    STORE(w, r['path'], size, mime)
    f = FINISH(w, e, r['part_id']); assert f['ok'], f
    return r['part_id']
def UPDATE(w, e, part, patch): return S(w.d, "student_submit.rec_part_update(:t, :e, :p, :x::text::jsonb, 'ip')", t=w.tok[e], e=e, p=part, x=J(patch))
def MOVE(w, e, part, before): return S(w.d, "student_submit.rec_part_move(:t, :e, :p, :b, 'ip')", t=w.tok[e], e=e, p=part, b=before)
def DELETE(w, e, part): return S(w.d, "student_submit.rec_part_delete(:t, :e, :p, 'ip')", t=w.tok[e], e=e, p=part)
def SEND(w, e, a=None, transcript=None, req=None):
    return S(w.d, "student_submit.rec_send(:t, :e, :a, :x::text::jsonb, :q, 'ip')", t=w.tok[e], e=e, a=a or w.a,
             x=None if transcript is None else J(transcript), q=req or nid())
def UNSEND(w, e, a=None): return S(w.d, "student_submit.rec_unsend(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a or w.a)
def LINK(w, e, url, a=None, req=None):
    return S(w.d, "student_submit.rec_link(:t, :e, :a, :u, :q, 'ip')", t=w.tok[e], e=e, a=a or w.linkp, u=url, q=req or nid())
def REC(w, e, a=None): return S(w.d, "student_submit.rec(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a or w.a)
def LIST(w, e): return S(w.d, "student_submit.rec_list(:t, :e, 'ip')", t=w.tok[e], e=e)
def LINKS(w, e, a=None): return S(w.d, "student_submit.rec_links(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a or w.a)
def FEEDBACK(w, e, a=None): return S(w.d, "student_submit.rec_feedback(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a or w.a)
def order(w, e, a=None): return [p['id'] for p in REC(w, e, a)['parts']]
def queued(w, path):
    return w.d.one("select count(*) from submission_file_removal where bucket = 'student-audio' and path = :p and not done", p=path)
def part_path(w, part): return w.d.one('select path from recording_part where id = :p', p=part)
def err(fn): return sw.err(fn)

# == fingerprints ==
def fill(path, lists):
    text = open(path).read()
    for name, rows in lists.items():
        text = put_list(text, name, rows)
    open(path, 'w').write(text)
    return text

def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
    before = {s: md5(d, s) for s in RELIED1 + PATCHED1 + RELIED3[:4] + [x for x in RELIED2 if not x.startswith('public._rec')]}
    missing = [s for s, v in before.items() if v is None]
    if missing: sys.exit('not on the template: %s' % missing)
    p1, p2, p3 = (os.path.join(HERE, f) for f in FILES)
    # 1: the guard's lists as the template has them; the new ones and the last check left open
    t1 = fill(p1, {'relied': [tup(s, before[s]) for s in RELIED1], 'replaces': [tup(s, before[s], '-') for s in PATCHED1],
                   'new': [tup(s, '-') for s in NEW1], 'patched': [tup(s, '-') for s in PATCHED1], 'columns': [q('-')],
                   'check': [tup('-', '-')]})
    r = d.statements(split(without_last_check(t1)))
    if r != 'ok': sys.exit('2026120101 without its last check did not apply: ' + r)
    after = {s: md5(d, s) for s in PATCHED1 + NEW1}
    cols = d.one(COLUMNS_SQL)
    rel2 = {s: md5(d, s) for s in RELIED2}
    t2 = fill(p2, {'relied': [tup(s, rel2[s]) for s in RELIED2], 'new': [tup(s, '-') for s in NEW2],
                   'names': ['(%s)' % q(s) for s in NEW2], 'check': [tup('-', '-')]})
    r = d.statements(split(without_last_check(t2)))
    if r != 'ok': sys.exit('2026120102 without its last check did not apply: ' + r)
    after.update({s: md5(d, s) for s in NEW2})
    rel3 = {s: md5(d, s) for s in RELIED3}
    t3 = fill(p3, {'relied': [tup(s, rel3[s]) for s in RELIED3], 'new': [tup(s, '-') for s in NEW3], 'check': [tup('-', '-')]})
    r = d.statements(split(without_last_check(t3)))
    if r != 'ok': sys.exit('2026120104 without its last check did not apply: ' + r)
    after.update({s: md5(d, s) for s in NEW3})
    fill(p1, {'replaces': [tup(s, before[s], after[s]) for s in PATCHED1], 'new': [tup(s, after[s]) for s in NEW1],
              'patched': [tup(s, after[s]) for s in PATCHED1], 'columns': [q(cols)],
              'check': [tup(s, after[s]) for s in NEW1 + PATCHED1]})
    fill(p2, {'new': [tup(s, after[s]) for s in NEW2], 'check': [tup(s, after[s]) for s in NEW2]})
    fill(p3, {'new': [tup(s, after[s]) for s in NEW3], 'check': [tup(s, after[s]) for s in NEW3]})
    live = {s: before[s] for s in RELIED1 + PATCHED1}
    live.update({s: before.get(s, rel2.get(s)) for s in RELIED2 if not s.startswith('public._rec') and s not in PATCHED1})
    live.update({s: rel3[s] for s in RELIED3 if not s.startswith('public._rec')})
    fill(os.path.join(HERE, FPS), {'live': [tup(s, v) for s, v in sorted(live.items())]})
    post = {s: after[s] for s in PATCHED1 + NEW1 + NEW2 + NEW3}
    post.update({s: v for s, v in live.items() if s not in PATCHED1})
    fill(os.path.join(HERE, POST), {'postcheck': [tup(s, v) for s, v in post.items()]})
    # The undo takes back 2026120101's edits, copied whole.
    a = t1.index('  _edits text[][] := array['); b = t1.index('  _fn   text;', a)
    up = os.path.join(HERE, UNDO); u = open(up).read()
    x = u.index('  -- EDITS-BEGIN\n') + len('  -- EDITS-BEGIN\n'); y = u.index('  -- EDITS-END')
    open(up, 'w').write(u[:x] + t1[a:b] + u[y:])
    print('wrote the lists: %d relied, %d patched, %d new' % (len(live), len(PATCHED1), len(NEW1 + NEW2 + NEW3)))
    d.close()

if __name__ == '__main__':
    import audio_scenarios
    SCENARIOS = dict(audio_scenarios.SCENARIOS, fingerprints=scen_fingerprints)
    for name in (sys.argv[1:] or [k for k in SCENARIOS if k != 'fingerprints']):
        try:
            SCENARIOS[name]()
        except SystemExit:
            raise
        except Exception:
            import traceback
            tb = traceback.format_exc().strip().splitlines()
            ok('%s: ran to the end' % name, False, ' | '.join([tb[-1]] + [l for l in tb if 'audio_scenarios.py' in l][-2:]))
    finish()
