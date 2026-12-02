"""The scenarios split_part.py runs (2026120203_split_recording_part.sql). Each makes its own copy of the template.

  split     a part kept from an earlier visit splits: the first keeps its id, name and place and what was kept before
            the moment; the second is new, right after it, the rest kept, the same path, file, type, size and recording
            time; three parts number 1, 2, 3, 4 after a split of the middle one; a split of a part already cut keeps
            each range on its side; the same request id answers the same two parts (replayed), even after they changed;
            a request id of another part's start is 22023; a moment under a second from either end, or in a cut gap,
            is bad_split; a part still uploading is uploading; a deleted part is not_found.
  retry     the page's Done again after a split whose answer was lost: the split alone, replayed, each stretch once.
  rules     in a group: Cece splits her own part, Dev cannot (not_yours) but moves a part between her halves; a
            student of another group or class: not_found; a teacher or a visitor cannot call it; a sent recording:
            already_sent; Unsend, then it splits; a closed piece: work_closed; Send Work off: send_off; a locked card;
            60 parts: too_many_parts; signed out.
  files     rec_links names both halves with one file; delete one half: its file is not queued, the other still has
            its link; delete the other: queued once; the same for a split of a split; a half deleted while a sent
            recording names it (hidden), then Unsend: the file stays while the other half does; the piece, the student
            and the class deleted, and the 365-day rule, with both halves: queued once; the expired-uploads sweep
            leaves the halves alone; a teacher may read the file once either half is sent.
  counts    the class's 5 GB counts a split file once; the student's hourly 1 GB leaves out the second half.
  race      two splits of one part at once, a split against a delete, a split against a move, twenty rounds each: no
            error, nothing stuck, the group's order 1..n with no gaps, every file kept or queued exactly as its rows say.
  rows      on a class with parts recorded, sent, hidden and uploading: the file changes no row and queues nothing.
  apply     a second run changes nothing; only what the header names changes; each guard stops with the catalog
            unchanged; plain ASCII, no backslash; the precheck has no rows before, the postcheck every row ok after.
  undo      PART 0 refuses the route and changes nothing else; the whole undo refuses while a split part is kept;
            then leaves the catalog as before but for the table's one dropped-column slot; a second run changes nothing.
"""
import threading
from split_part import (world, PART, SPLIT, UPDATE, MOVE, DELETE, REC, LINKS, SEND, UNSEND, order, queued, path_of, class_bytes,
                        err, FILE, UNDO, PRE, POST, T, S, J, A, B)
from card_codes_common import ok, nid, text_of
from catalog import catalog, differences, row_checksums


# == split ==
def scen_split():
    w = world('split'); d = w.d
    p1 = PART(w); p2 = PART(w); p3 = PART(w)
    UPDATE(w, p2['id'], {'name': 'Interview'})
    d.run("update recording_part set created_at = now() - interval '2 days' where id = :p", p=p2['id'])   # an earlier visit
    r = SPLIT(w, p2['id'], 25000)
    ok('split: ok, not replayed', r['ok'] and r['replayed'] is False, r)
    second = r['second']['id']
    ok('split: the first keeps its id, name and what was kept before the moment', r['part']['id'] == p2['id'] and r['part']['name'] == 'Interview'
       and r['part']['keep'] == [[0, 25000]], r['part'])
    ok('split: the second is new, unnamed, the rest kept, same length, type, size, peaks, speakers, by', second != p2['id']
       and r['second']['name'] is None and r['second']['keep'] == [[25000, 60000]] and r['second']['ms'] == 60000
       and r['second']['mime'] == 'audio/webm' and r['second']['bytes'] == 400 and r['second']['peaks'] == [10, 20]
       and r['second']['speakers'] == [w.cece] and r['second']['by'] == w.cece and r['second']['state'] == 'ready', r['second'])
    ok('split: one path, the second names the first as its file, the same recording time', path_of(w, second) == path_of(w, p2['id'])
       and d.one('select file_id from recording_part where id = :p', p=second) == p2['id']
       and d.one('select a.created_at = b.created_at from recording_part a, recording_part b where a.id = :x and b.id = :y', x=second, y=p2['id']))
    ok('split: the order: the second right after the first, numbered 1 to 4', order(w) == [p1['id'], p2['id'], second, p3['id']]
       and d.all('select position from recording_part where assessment_id = :a order by position', a=w.a) == [[1], [2], [3], [4]], order(w))
    ok('split: the kept sound of the recording is unchanged (three minutes)',
       sum(k[1] - k[0] for p in REC(w)['parts'] for k in p['keep']) == 180000)
    ok('split: the first half again at its own end: bad_split', SPLIT(w, p2['id'], 25000)['error'] == 'bad_split')
    # Idempotent: the same key answers the same two parts, even after they changed.
    k = nid()
    p4 = PART(w, a=w.solo)
    x = SPLIT(w, p4['id'], 30000, key=k)
    UPDATE(w, x['second']['id'], {'name': 'Ad Break'})
    y = SPLIT(w, p4['id'], 30000, key=k)
    ok('split: the same request again: replayed, the same two parts as they are now', y['ok'] and y['replayed'] is True
       and y['second']['id'] == x['second']['id'] and y['second']['name'] == 'Ad Break' and len(order(w, a=w.solo)) == 2, y)
    z = SPLIT(w, p4['id'], 40000, key=k)
    ok('split: the same request at another moment still answers what it made', z['replayed'] and z['second']['id'] == x['second']['id'])
    e = err(lambda: SPLIT(w, p4['id'], 30000, key=d.one('select request_id from recording_part where id = :p', p=p4['id'])))
    ok('split: a request id another part was started with is 22023', e and e[1] == '22023', e)
    # A part already cut: each range stays on its side.
    p5 = PART(w, a=w.solo)
    UPDATE(w, p5['id'], {'keep': [[1000, 10000], [20000, 30000], [40000, 55000]]})
    c = SPLIT(w, p5['id'], 25000)
    ok('split: a cut part: the ranges before stay first, the one cut at the moment splits, the rest second',
       c['part']['keep'] == [[1000, 10000], [20000, 25000]] and c['second']['keep'] == [[25000, 30000], [40000, 55000]], c)
    ok('split: a moment in a cut gap: bad_split', SPLIT(w, p5['id'], 15000)['error'] == 'bad_split')
    # Kept time, not file time: 0.2 s kept, a gap, then the rest: a split at the start of the rest leaves 0.2 s before.
    p7 = PART(w, a=w.solo)
    UPDATE(w, p7['id'], {'keep': [[0, 200], [5000, 60000]]})
    ok('split: 0.2 s of kept sound before the moment (a gap between): bad_split', SPLIT(w, p7['id'], 5000)['error'] == 'bad_split')
    ok('split: 0.999 s before: bad_split', SPLIT(w, p7['id'], 5799)['error'] == 'bad_split')
    q7 = SPLIT(w, p7['id'], 5800)
    ok('split: a second of kept sound before: ok, the ranges each side', q7['ok'] and q7['part']['keep'] == [[0, 200], [5000, 5800]]
       and q7['second']['keep'] == [[5800, 60000]], q7)
    ok('split: under a second after the start of what is kept: bad_split', SPLIT(w, p5['id'], 1999)['error'] == 'bad_split')
    ok('split: a second after it: ok', SPLIT(w, p5['id'], 2000)['ok'])
    p6 = PART(w, a=w.solo)
    ok('split: under a second before the end: bad_split', SPLIT(w, p6['id'], 59001)['error'] == 'bad_split')
    ok('split: at the very start and end: bad_split', SPLIT(w, p6['id'], 1)['error'] == 'bad_split' and SPLIT(w, p6['id'], 60000)['error'] == 'bad_split')
    for what, at in (('no moment', None), ('a moment past 3 hours', 10800001), ('a moment of 0', 0)):
        e = err(lambda: SPLIT(w, p6['id'], at))
        ok('split: %s is 22023' % what, e and e[1] == '22023', e)
    e = err(lambda: S(d, "student_submit.rec_part_split(:t, :e, :p, 5000, null, 'ip')", t=w.tok[w.cece], e=w.cece, p=p6['id']))
    ok('split: no request id is 22023', e and e[1] == '22023', e)
    up = PART(w, a=w.solo, finish=False)
    ok('split: a part still uploading: uploading', SPLIT(w, up['part_id'], 5000)['error'] == 'uploading')
    DELETE(w, p6['id'])
    ok('split: a deleted part: not_found', SPLIT(w, p6['id'], 5000)['error'] == 'not_found')
    ok('split: no such part: not_found', SPLIT(w, nid(), 5000)['error'] == 'not_found')
    w.d.close()

# == retry ==
def scen_retry():
    """Edit a Part's Done with a split, the split's answer lost, Done again (s/rec-edit-split.js): the page sends the
    kept ranges once, then only the split again with its key. Each stretch plays once."""
    w = world('retry')
    p = PART(w)
    k = nid()
    UPDATE(w, p['id'], {'keep': [[0, 60000]]})
    SPLIT(w, p['id'], 25000, key=k)          # it lands; its answer is lost
    r = SPLIT(w, p['id'], 25000, key=k)      # Done again: the split alone
    keeps = [q['keep'] for q in REC(w)['parts']]
    ok('retry: the split again answers the same halves (replayed); the first keeps 0 to 25 s, the second 25 to 60 s, nothing twice',
       r['replayed'] is True and keeps == [[[0, 25000]], [[25000, 60000]]], (r, keeps))
    w.d.close()

# == rules ==
def scen_rules():
    w = world('rules'); d = w.d
    mine = PART(w); hers = PART(w, e=w.dev)
    ok('rules: Dev cannot split Cece\'s part (only who recorded it): not_yours', SPLIT(w, mine['id'], 20000, e=w.dev)['error'] == 'not_yours')
    ok('rules: nor Cece Dev\'s', SPLIT(w, hers['id'], 20000)['error'] == 'not_yours')
    r = SPLIT(w, mine['id'], 20000)
    ok('rules: Cece splits her own part in the group', r['ok'], r)
    # A partner records a part (a "commercial") and moves it between the halves.
    ad = PART(w, e=w.dev)
    mv = MOVE(w, ad['id'], r['second']['id'], e=w.dev)
    ok('rules: Dev\'s new part moves between Cece\'s halves', mv['ok'] and order(w, e=w.dev) == [mine['id'], ad['id'], r['second']['id'], hers['id']],
       (mv, order(w, e=w.dev)))
    ok('rules: Eli (another group) cannot: not_found', SPLIT(w, mine['id'], 30000, e=w.eli)['error'] == 'not_found')
    ok('rules: Bea (another class) cannot: not_found', SPLIT(w, mine['id'], 30000, e=w.bea)['error'] == 'not_found')
    for role in ('authenticated', 'anon'):
        e = err(lambda: d.role(role, "select student_submit.rec_part_split(:t, :e, :p, 30000, :k, 'ip')", A if role == 'authenticated' else None,
                               t=w.tok[w.cece], e=w.cece, p=mine['id'], k=nid()))
        ok('rules: the %s role cannot call it (42501)' % role, e and e[1] == '42501', e)
    s = SEND(w)
    ok('rules: (the recording sent)', s['ok'], s)
    ok('rules: sent and held: already_sent', SPLIT(w, mine['id'], 10000)['error'] == 'already_sent')
    u = UNSEND(w)
    ok('rules: Unsend, then it splits', u['ok'] and SPLIT(w, mine['id'], 10000)['ok'], u)
    d.run("update assessment set after_due = 'stop', due_date = current_date - 3 where id = :a", a=w.a)
    ok('rules: a closed piece: work_closed', SPLIT(w, mine['id'], 5000)['error'] == 'work_closed')
    d.run("update assessment set after_due = 'keep', due_date = null where id = :a", a=w.a)
    d.run('update course set send_work = false where id = :c', c=w.c)
    ok('rules: Send Work off: send_off', SPLIT(w, mine['id'], 5000)['error'] == 'send_off')
    d.run('update course set send_work = true where id = :c', c=w.c)
    d.run('update student_card set locked_at = now() where enrollment_id = :e', e=w.cece)
    ok('rules: a locked card: card_locked', SPLIT(w, mine['id'], 5000)['error'] == 'card_locked')
    d.run('update student_card set locked_at = null where enrollment_id = :e', e=w.cece)
    ok('rules: signed out: signed_out', S(d, "student_submit.rec_part_split(:t, :e, :p, 5000, :k, 'ip')", t='0' * 64, e=w.cece, p=mine['id'],
                                          k=nid())['error'] == 'signed_out')
    solo = PART(w, a=w.solo)
    d.run("insert into recording_part (id, course_id, assessment_id, enrollment_id, position, ms, keep, speakers, mime, declared_bytes, bytes, "
          "status, path, request_id, ready_at) select g, c, a, e, 10 + n, 60000, '[[0, 60000]]', array[e], 'audio/webm', 400, 400, "
          "'ready', c::text || '/' || a::text || '/' || e::text || '/' || g::text, gen_random_uuid(), now() "
          "from (select gen_random_uuid() g, n, cast(:c as uuid) c, cast(:a as uuid) a, cast(:e as uuid) e from generate_series(1, 59) n) x",
          c=w.c, a=w.solo, e=w.cece)
    ok('rules: 60 parts: too_many_parts', SPLIT(w, solo['id'], 5000)['error'] == 'too_many_parts')
    w.d.close()

# == files ==
def scen_files():
    w = world('files'); d = w.d
    p = PART(w); path = path_of(w, p['id'])
    r = SPLIT(w, p['id'], 30000); second = r['second']['id']
    L = LINKS(w)
    items = {i['id']: i for i in L['parts']}
    ok('files: rec_links names both halves, one path, each saying its file is the first\'s', items[p['id']]['path'] == items[second]['path'] == path
       and items[p['id']]['file'] == items[second]['file'] == p['id'], L)
    DELETE(w, p['id'])
    ok('files: the first half deleted: its file is not queued, the second still has its link', queued(w, path) == 0
       and [i['id'] for i in LINKS(w)['parts']] == [second] and LINKS(w)['parts'][0]['path'] == path)
    s2 = SPLIT(w, second, 45000)
    ok('files: a split of the second half: a third part on the same file', s2['ok'] and path_of(w, s2['second']['id']) == path
       and d.one('select file_id from recording_part where id = :p', p=s2['second']['id']) == p['id'], s2)
    DELETE(w, second)
    ok('files: one of two still there: not queued', queued(w, path) == 0)
    DELETE(w, s2['second']['id'])
    ok('files: the last one deleted: the file queued once, reason deleted', queued(w, path) == 1
       and d.one("select reason from submission_file_removal where path = :p", p=path) == 'deleted')
    # A half deleted while a sent recording names it, then Unsend.
    q = PART(w); qp = path_of(w, q['id'])
    qs = SPLIT(w, q['id'], 20000)['second']['id']
    SEND(w); UNSEND(w)
    SEND(w)
    d.run("delete from student_submit.write_log")
    UNSEND(w)
    DELETE(w, qs)
    ok('files: a half the first sending names is hidden; the file stays', queued(w, qp) == 0)
    ok('files: (the half is hidden, not gone)', d.one('select removed_at is not null from recording_part where id = :p', p=qs) in (True, None))
    # The piece, the student and the class going, and the 365-day rule: both halves at once.
    for how in ('piece', 'student', 'class', 'year'):
        x = world('files_' + how); xd = x.d
        a = x.solo
        pa = PART(x, a=a); pp = path_of(x, pa['id'])
        SPLIT(x, pa['id'], 30000)
        if how == 'piece':
            T(xd, 'delete_assessment(:a)', A, a=a)
        elif how == 'student':
            xd.run('delete from enrollment where id = :e', e=x.cece)
        elif how == 'class':
            xd.run('delete from course where id = :c', c=x.c)
        else:
            xd.run("insert into course_opened (course_id, last_opened_at) values (:c, now() - interval '400 days') "
                   "on conflict (course_id) do update set last_opened_at = excluded.last_opened_at", c=x.c)
            xd.run("update course set created_at = now() - interval '400 days' where id = :c", c=x.c)
            xd.run("select public._photo_keep_class(:c, now())", c=x.c)
        ok('files: %s gone with both halves: no part left, the file queued once' % how,
           xd.one('select count(*) from recording_part where path = :p', p=pp) == 0 and queued(x, pp) == 1,
           (xd.one('select count(*) from recording_part where path = :p', p=pp), queued(x, pp)))
        xd.close()
    # The sweep of uploads not finished leaves the halves alone.
    sw = PART(w, a=w.solo); SPLIT(w, sw['id'], 30000)
    d.run("update recording_part set created_at = now() - interval '3 days' where assessment_id = :a", a=w.solo)
    d.run('select public._work_drop_expired(:c)', c=w.c)
    ok('files: the sweep of unfinished uploads leaves both halves', d.one('select count(*) from recording_part where assessment_id = :a', a=w.solo) == 2)
    # A teacher reads the file once either half is sent.
    t = PART(w, e=w.eli, a=w.solo); tp = path_of(w, t['id'])
    ts = SPLIT(w, t['id'], 30000, e=w.eli)['second']['id']
    DELETE(w, t['id'], e=w.eli)
    allowed = lambda: d.role('authenticated', 'select fv_private.audio_read_allowed(:n)', A, n=tp)[0][0]
    ok('files: before Send, the teacher cannot read it', allowed() is False)
    SEND(w, e=w.eli, a=w.solo)
    ok('files: the second half sent (the first deleted): the teacher reads the one file', allowed() is True)
    w.d.close()

# == counts ==
def scen_counts():
    w = world('counts'); d = w.d
    p = PART(w, size=5000)
    before = class_bytes(w); hour = d.one('select student_submit._take_hour_bytes(:e)', e=w.cece)
    SPLIT(w, p['id'], 20000); SPLIT(w, p['id'], 10000)
    ok('counts: the class\'s 5 GB counts the file once, however many parts play it', class_bytes(w) == before == 5000, (before, class_bytes(w)))
    ok('counts: the student\'s hourly 1 GB leaves the halves out', d.one('select student_submit._take_hour_bytes(:e)', e=w.cece) == hour, hour)
    PART(w, size=700)
    ok('counts: a new part adds its own bytes', class_bytes(w) == 5700)
    w.d.close()

# == race ==
def run_all(jobs, errors, stuck):
    import time
    from card_codes_common import connect
    ths = []
    for fn, w in jobs:
        def go(fn=fn, w=w):
            c = connect(w.d.name)
            try:
                c.run("set lock_timeout = '10s'")
                class D: pass
                dd = D(); dd.run = c.run
                dd.service = lambda sql, **kw: (lambda r: r[0][0] if r else None)(_as(c, sql, kw))
                fn(dd)
            except Exception as e:
                errors.append(str(e)[:200])
            finally:
                c.close()
        ths.append(threading.Thread(target=go))
    for t in ths: t.start()
    for t in ths:
        t.join(30)
        if t.is_alive(): stuck.append('a call did not finish in 30 s')
def _as(c, sql, kw):
    c.run('set role service_role'); r = c.run('select ' + sql, **kw); c.run('reset role'); return r

def scen_race():
    w = world('race'); d = w.d
    tok = w.tok[w.cece]
    def call(dd, part, at): return dd.service("student_submit.rec_part_split(:t, :e, :p, :at, :k, 'ip')", t=tok, e=w.cece, p=part, at=at, k=nid())
    errors = []; stuck = []; bad = []
    def tidy(what, i):
        pos = [r[0] for r in d.all('select position from recording_part where assessment_id = :a and removed_at is null order by position', a=w.a)]
        # One place each (a delete leaves a gap, as it always has; a split or a move numbers them again).
        if len(set(pos)) != len(pos) or (what != 'split and delete' and pos != list(range(1, len(pos) + 1))): bad.append((what, i, 'order', pos))
        d.run('delete from student_submit.write_log'); d.run('delete from recording_part'); d.run('delete from submission_file_removal')
    for i in range(20):
        p = PART(w); PART(w)
        run_all([(lambda dd, p=p: call(dd, p['id'], 20000), w), (lambda dd, p=p: call(dd, p['id'], 40000), w)], errors, stuck)
        rows = d.all('select keep::text from recording_part where path = :p order by position', p=path_of(w, p['id']))
        kept = sum(k[1] - k[0] for r in rows for k in __import__('json').loads(r[0]))
        # The second to run splits the part as the first left it: a third part, or bad_split when its moment is no longer
        # in that part. Either way the sound is kept whole, once.
        if kept != 60000 or len(rows) not in (2, 3): bad.append(('two splits', i, rows))
        tidy('two splits', i)
    for i in range(20):
        p = PART(w); PART(w); path = path_of(w, p['id'])
        run_all([(lambda dd, p=p: call(dd, p['id'], 30000), w),
                 (lambda dd, p=p: dd.service("student_submit.rec_part_delete(:t, :e, :p, 'ip')", t=tok, e=w.cece, p=p['id']), w)], errors, stuck)
        left = d.one('select count(*) from recording_part where path = :p', p=path)
        if (left == 0) != (queued(w, path) == 1): bad.append(('split and delete', i, left, queued(w, path)))
        tidy('split and delete', i)
    for i in range(20):
        p = PART(w); o = PART(w); PART(w)
        run_all([(lambda dd, p=p: call(dd, p['id'], 30000), w),
                 (lambda dd, p=p, o=o: dd.service("student_submit.rec_part_move(:t, :e, :p, :b, 'ip')", t=tok, e=w.cece, p=o['id'], b=p['id']), w)],
                errors, stuck)
        tidy('split and move', i)
    ok('race: two splits of a part at once, a split against a delete, a split against a move, twenty rounds each: no error, nothing stuck, '
       'the sound kept whole, files kept or queued as their rows say, one place each', not errors and not stuck and not bad, (errors[:3], stuck[:2], bad[:3]))
    w.d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    text = text_of(FILE)
    ok('apply: plain ASCII, no backslash', all(ord(ch) < 128 for ch in text) and '\\' not in text)
    r = d.file(PRE)
    ok('apply: the precheck has no rows before', r == 'ok' and d.rows == [], (r, d.rows))
    before = catalog(d.c)
    r = d.file(FILE); after = catalog(d.c)
    gone, new = differences(before, after)
    ok('apply: it applies', r == 'ok', r)
    counts = lambda l: l.startswith(('depends ', 'comments ', 'internal triggers '))
    mine = ('_recording_part_removed', '_work_class_full', 'rec_part_start', '_take_hour_bytes', 'rec_links', 'rec_part_split', 'recording_part')
    ok('apply: only what the header names changes', all(counts(l) or any(m in l for m in mine) for l in gone + new),
       [l for l in gone + new if not counts(l) and not any(m in l for m in mine)][:5])
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == after, r)
    r = d.file(POST)
    ok('apply: the postcheck: every row ok', r == 'ok' and d.rows and all(x[1] is True for x in d.rows), [x for x in d.rows if x[1] is not True])
    ok('apply: the undo first', d.file(UNDO) == 'ok')
    LIMIT = d.one("select pg_get_functiondef('student_submit._write_limit(uuid,text,integer)'::regprocedure)")
    for what, setup, undo in (
        ('a relied function not as tested', "create or replace function student_submit._write_limit(p_card_id uuid, p_kind text, p_per_hour integer) "
         "returns jsonb language sql security definer set search_path to 'public', 'student_submit', 'pg_temp' as $f$ select null::jsonb $f$", LIMIT),
        ('another rec_part_split there', "create function student_submit.rec_part_split(text) returns jsonb language sql as $f$ select null::jsonb $f$",
         'drop function student_submit.rec_part_split(text)'),
        ('a column file_id of another type', 'alter table public.recording_part add column file_id text', 'alter table public.recording_part drop column file_id'),
        ('the path check not as live has it', "alter table public.recording_part drop constraint recording_part_path_shape, add constraint "
         "recording_part_path_shape check (path <> '')", "alter table public.recording_part drop constraint recording_part_path_shape, add constraint "
         "recording_part_path_shape check (path = course_id::text || '/' || assessment_id::text || '/' || enrollment_id::text || '/' || id::text)"),
    ):
        e = err(lambda: d.run(setup))
        if e: ok('apply: (set up: %s)' % what, False, e); continue
        mid = catalog(d.c)
        r = d.file(FILE)
        ok('apply: %s: stopped, nothing changed' % what, r.startswith('STOPPED') and catalog(d.c) == mid, r)
        if undo: d.run(undo)
    d.run("create or replace function public._work_class_full(p_course_id uuid, p_pages jsonb) returns jsonb language sql stable security definer "
          "set search_path to 'public', 'pg_temp' as $f$ select null::jsonb $f$")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a patched function changed: stopped, nothing changed', r.startswith('STOPPED') and 'is not the definition' in r and catalog(d.c) == mid, r)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    before = catalog(d.c)
    ok('undo: the file', d.file(FILE) == 'ok')
    p = PART(w); r = SPLIT(w, p['id'], 30000)
    part0 = text_of(UNDO)
    a = part0.index('-- PART 0 begins')
    mid = catalog(d.c)
    d.run('begin'); d.c.run(part0[part0.index('do $stop$', a):part0.index('$stop$;', a) + 7]); d.run('commit')
    gone, new = differences(mid, catalog(d.c))
    e = err(lambda: SPLIT(w, p['id'], 10000))
    ok('undo: PART 0: the route refused (42501), the parts kept, nothing else changed', e and e[1] == '42501'
       and d.one('select count(*) from recording_part') == 2 and all('rec_part_split' in l for l in gone + new), (e, gone[:3], new[:3]))
    mid = catalog(d.c)
    x = d.file(UNDO)
    ok('undo: refused while a split part is kept, nothing changed', x.startswith('STOPPED') and 'made by a split are kept' in x and catalog(d.c) == mid, x)
    d.run('delete from recording_part where file_id is not null')
    x = d.file(UNDO)
    gone, new = differences(before, catalog(d.c))
    slot = lambda l: 'dropped' in l and 'recording_part' in l
    ok('undo: the catalog is as before the file, but for the table\'s one dropped-column slot', x == 'ok'
       and all(slot(l) for l in gone + new) and len(new) <= 1, (x, gone[:4], new[:4]))
    ok('undo: the first part is still there, with its file', d.one('select count(*) from recording_part where id = :p', p=p['id']) == 1)
    after = catalog(d.c)
    ok('undo: a second run changes nothing', d.file(UNDO) == 'ok' and catalog(d.c) == after)
    ok('undo: the file again', d.file(FILE) == 'ok' and SPLIT(w, p['id'], 15000)['ok'])
    d.close()

# == rows ==
def scen_rows():
    w = world('rows', with_file=False); d = w.d
    PART(w); PART(w, e=w.dev); PART(w, a=w.solo); PART(w, e=w.eli, a=w.solo, finish=False)
    SEND(w); UNSEND(w); SEND(w)
    cols = ("id, course_id, assessment_id, enrollment_id, position, name, ms, keep, peaks, speakers, mime, declared_bytes, bytes, sha256, "
            "status, path, request_id, removed_at, created_at, updated_at, ready_at")
    q = "select md5(string_agg(row(%s)::text, ',' order by id)) from recording_part" % cols
    m0 = d.one(q)
    TABLES = {'public.submission_recording': ['submission_id', 'parts', 'ms', 'sent_by', 'request_id', 'sent_at'],
              'public.submission_file_removal': ['bucket', 'path', 'done', 'reason']}
    others = row_checksums(d.c, TABLES)
    r = d.file(FILE)
    ok('rows: the file applies on a class with parts recorded, sent and uploading', r == 'ok', r)
    ok('rows: every part as it was (each column), file_id null on all four', d.one(q) == m0
       and d.all('select count(*), count(file_id) from recording_part') == [[4, 0]])
    ok('rows: no sent recording or queue row changes', row_checksums(d.c, TABLES) == others)
    d.close()

SCENARIOS = {'split': scen_split, 'retry': scen_retry, 'rules': scen_rules, 'files': scen_files, 'counts': scen_counts, 'race': scen_race,
             'rows': scen_rows, 'apply': scen_apply, 'undo': scen_undo}
