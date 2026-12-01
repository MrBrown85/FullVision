"""The scenarios takes.py runs (2026120108_recording_takes.sql). Each makes its own copy of the template.

  start     a take begins where a part could: the take, 60 names <class>/<piece>/<student>/<take>/<n>; the same
            request replays; a bad type is 22023; Send Work off, a piece taking no recording, a closed piece, a sent
            recording and a locked card are refused by name.
  links     what landed comes back from storage's own record; names skip pieces that landed and stop 120 past the
            newest; a piece number past 1,100 is 22023 and 1,100 names nothing; the device's length and Stop are
            kept; the piece closing mid-take does not stop the take; a dropped take answers gone.
  read      list and read: the unbroken run from piece 0, 200 names at a time with more; a take with a gap.
  isolation another student, a group partner, a student of another class and a teacher can neither list, read, add
            to nor delete Cece's take; no teacher or visitor can call a function, read the table or reach the bucket.
  limits    one take per student per piece (take_exists; replaced only by naming it, its pieces queued); 600 writes
            an hour; the student's 1 GB an hour (pieces landed, names not yet used, parts started) refuses names;
            the class's room is untouched by takes.
  devices   another device: elsewhere while a piece from another device landed in the last 60 seconds (no start, no
            replace); never on the device it came from, even in a new session (the app dropped and reopened); not
            after 60 seconds.
  reuse     the review's sequence: a take id started again while its replaced pieces are still queued for deletion
            answers gone (never comes back under those names), whatever it names to replace.
  expiry    a take with nothing for 30 days goes in the nightly run (its pieces queued, reason expired), one with a
            piece 29 days ago stays; the nightly run visits a class whose only work is a take; the 365-day rule.
  removal   drop, the piece deleted, the student withdrawn, the class to the trash, the class and the student deleted:
            each takes the takes and queues every named piece, with the link's death two hours after the last names.
  race      two rec_take_links and a rec_take_drop at once, twenty rounds; a take kept as a part (part start, upload,
            finish) while its pieces still arrive and links are asked, then dropped; a teacher deleting and saving the
            piece while takes start: no deadlock, no error, nothing stuck, the queue holds every named piece.
  apply     a second run changes nothing; only what the header names changes; each guard stops with the catalog
            unchanged; plain ASCII, no backslash; the fingerprints file has no rows before, the postcheck every row
            ok after.
  undo      PART 0 refuses the routes and changes nothing else; the whole undo leaves the catalog exactly as before,
            refuses while a take is kept, and runs twice.
"""
import threading, time
from takes import (world, START, LINKS, LIST, READ, DROP, LAND, land_seqs, take_id, queued, reasons, rows, err, FILE, UNDO,
                   FPS, POST, TAKES, PIECE, ROUTES, HELPERS, T, S, J, A, B)
from card_codes_common import Db, ok, nid, text_of
from catalog import catalog, differences

def path_ok(w, r, e, a):
    t = take_id(r)
    return all(p['path'] == '%s/%s/%s/%s/%d' % (w.c, a, e, t, p['seq']) for p in r['paths'])

# == start ==
def scen_start():
    w = world('start'); d = w.d
    tid = nid()
    r = START(w, take=tid)
    ok('start: a take with the device\'s id, nothing landed; names for pieces 0 to 59 in student-takes', r['ok'] and not r['replayed']
       and take_id(r) == tid and [p['seq'] for p in r['paths']] == list(range(60)) and r['take']['pieces'] == 0
       and r['take']['last_at'] is None and r['take']['elsewhere'] is False, r)
    ok('start: each name is <class>/<piece>/<student>/<take>/<n>', path_ok(w, r, w.cece, w.a))
    again = START(w, take=tid)
    ok('start: the same take started again replays it', again['ok'] and again['replayed'] and take_id(again) == tid and rows(w) == 1, again)
    w.tok3 = __import__('takes').sign_in(d, w.code[w.cece])
    ok('start: and from a later sign-in of the same student', START(w, take=tid, tok=w.tok3)['replayed'])
    ok('start: the same id for another piece is not_found', START(w, a=w.solo, take=tid)['error'] == 'not_found')
    ok('start: the same id with another type is not_found', START(w, take=tid, mime='audio/ogg')['error'] == 'not_found')
    ok('start: the same id from another student is not_found', START(w, e=w.eli, a=w.solo, take=tid)['error'] == 'not_found')
    e = err(lambda: START(w, a=w.solo, mime='application/octet-stream'))
    ok('start: a type that is not audio is 22023', e and e[1] == '22023', e)
    e = err(lambda: S(d, "student_submit.rec_take_start(:t, :e, :a, 'audio/webm', null, null, :dv, 'ip')", t=w.tok[w.cece], e=w.cece, a=w.solo, dv='d' * 64))
    ok('start: no take id is 22023', e and e[1] == '22023', e)
    ok('start: a piece that takes no recording: not_taking_work', START(w, a=w.essay)['error'] == 'not_taking_work')
    ok('start: a piece that takes no work: not_taking_work', START(w, a=w.none)['error'] == 'not_taking_work')
    ok('start: another class\'s piece: not_found', START(w, a=w.ab)['error'] == 'not_found')
    d.run("update assessment set after_due = 'stop', due_date = current_date - 3 where id = :a", a=w.solo)
    x = START(w, a=w.solo)
    ok('start: a closed piece: work_closed', x['error'] == 'work_closed', x)
    d.run("update assessment set after_due = 'keep', due_date = null where id = :a", a=w.solo)
    d.run('update course set send_work = false where id = :c', c=w.c)
    ok('start: Send Work off: send_off', START(w, a=w.solo)['error'] == 'send_off')
    d.run('update course set send_work = true where id = :c', c=w.c)
    d.run('update student_card set locked_at = now() where enrollment_id = :e', e=w.eli)
    ok('start: a locked card: card_locked', START(w, e=w.eli, a=w.solo)['error'] == 'card_locked')
    d.run('update student_card set locked_at = null where enrollment_id = :e', e=w.eli)
    # A sent recording: a part recorded, uploaded and sent through the existing routes.
    p = S(d, "student_submit.rec_part_start(:t, :e, :a, null, 60000, '[10]'::jsonb, 'audio/webm', 500, :q, 'ip')", t=w.tok[w.eli], e=w.eli, a=w.solo, q=nid())
    d.run("insert into storage.objects (bucket_id, name, metadata) values ('student-audio', :n, jsonb_build_object('size', 400, 'mimetype', 'audio/webm'))", n=p['path'])
    f = S(d, "student_submit.rec_part_finish(:t, :e, :p, true, :h, 'ip')", t=w.tok[w.eli], e=w.eli, p=p['part_id'], h='c' * 64)
    s = S(d, "student_submit.rec_send(:t, :e, :a, null, :q, 'ip')", t=w.tok[w.eli], e=w.eli, a=w.solo, q=nid())
    ok('start: (a recording sent)', f['ok'] and s['ok'], (f, s))
    ok('start: the recording sent: already_sent', START(w, e=w.eli, a=w.solo)['error'] == 'already_sent')
    ok('start: signed out: signed_out', S(d, "student_submit.rec_take_start(:t, :e, :a, 'audio/webm', :k, null, :dv, 'ip')", t='0' * 64,
                                          e=w.cece, a=w.solo, k=nid(), dv='d' * 64)['error'] == 'signed_out')
    d.close()

# == links ==
def scen_links():
    w = world('links'); d = w.d
    r = START(w); t = take_id(r)
    land_seqs(w, r, range(0, 40))
    x = LINKS(w, t, 40, ms=[[n, 10000] for n in range(40)])
    ok('links: names for 40 to 99', [p['seq'] for p in x['paths']] == list(range(40, 100)), [p['seq'] for p in x['paths']][:3])
    ok('links: the take: 40 pieces, 400 seconds as the device said each', x['take']['pieces'] == 40 and x['take']['ms'] == 400000, x['take'])
    ok('links: the row records what landed and the names given', d.one('select cardinality(sizes) from recording_take where id = :t', t=t) == 40
       and d.one('select links_to from recording_take where id = :t', t=t) == 100)
    y = LINKS(w, t, 0, count=50)
    ok('links: what landed in the range asked, by number and size', y['landed'] == [[n, 40000] for n in range(40)], y['landed'][:3])
    ok('links: names for pieces that landed too (an upload never overwrites)', [p['seq'] for p in y['paths']] == list(range(50)))
    rep = LINKS(w, t, 40, count=0, ms=[[39, 7000], [45, 9000]])
    ok('links: count 0 only reports: no names, the lengths kept', rep['paths'] == [] and rep['take']['ms'] == 397000
       and d.one('select piece_ms[46] from recording_take where id = :t', t=t) == 9000, rep['take'])
    land_seqs(w, x, [41, 42])
    ok('links: a piece with no length said counts the interval, 10 seconds', LINKS(w, t, 0, count=0)['take']['ms'] == 397000)
    for bad in ([[1100, 10]], [[1, 0]], [[1, 15001]], [[1]], [['1', 10]], [[1.5, 10]], {'1': 10}, [[n, 1] for n in range(121)]):
        e = err(lambda: LINKS(w, t, 0, count=0, ms=bad))
        ok('links: a bad report %s is 22023' % J(bad)[:30], e and e[1] == '22023', e)
    for dv in ('D' * 64, 'd' * 63, 'x'):
        e = err(lambda: LINKS(w, t, 0, count=0, dev=dv))
        ok('links: a device that is not a SHA-256 is 22023', e and e[1] == '22023', e)
    for f, n in ((1101, 1), (-1, 1), (0, 61), (0, -1)):
        e = err(lambda: LINKS(w, t, f, count=n))
        ok('links: from %d count %d is 22023' % (f, n), e and e[1] == '22023', e)
    d.run("update recording_take set links_to = 1100 where id = :t", t=t)
    base = '%s/%s/%s/%s/' % (w.c, w.a, w.cece, t)
    for n in range(43, 1090): LAND(w, base + str(n), 100)
    f = LINKS(w, t, 1090)
    ok('links: at 1,090 names for 1,090 to 1,099 only', [p['seq'] for p in f['paths']] == list(range(1090, 1100)), [p['seq'] for p in f['paths']])
    ok('links: 1,100 names nothing', LINKS(w, t, 1100)['paths'] == [])
    LAND(w, base + '1100', 100); LAND(w, base + 'x', 100); LAND(w, base + '07', 100)
    g = LINKS(w, t, 1100)
    ok('links: a stored name that is not a piece number from 0 to 1099 is not counted', g['take']['landed'] == 40 + 2 + (1090 - 43), g['take'])
    # The piece closes mid-take: the take keeps taking pieces.
    r2 = START(w, a=w.solo); t2 = take_id(r2)
    d.run("update assessment set after_due = 'stop', due_date = current_date - 3 where id = :a", a=w.solo)
    c = LINKS(w, t2, 60)
    ok('links: the piece closed mid-take: names still given', c['ok'] and len(c['paths']) == 60, c)
    d.run('update course set send_work = false where id = :c', c=w.c)
    ok('links: and with Send Work off', LINKS(w, t2, 60)['ok'])
    d.run('update course set send_work = true where id = :c', c=w.c)
    d.run('update student_card set locked_at = now() where enrollment_id = :e', e=w.cece)
    ok('links: a locked card: card_locked', LINKS(w, t2, 60)['error'] == 'card_locked')
    d.run('update student_card set locked_at = null where enrollment_id = :e', e=w.cece)
    ok('links: a dropped take answers gone', DROP(w, t2)['dropped'] and LINKS(w, t2, 0)['error'] == 'gone')
    d.close()

# == read ==
def scen_read():
    w = world('read'); d = w.d
    r = START(w); t = take_id(r)
    land_seqs(w, r, list(range(0, 10)) + [12])
    li = LIST(w)
    ok('read: the list says the unbroken run (10), its time (100 s), all that landed (11), its type', li['ok'] and len(li['takes']) == 1
       and li['takes'][0]['pieces'] == 10 and li['takes'][0]['ms'] == 100000 and li['takes'][0]['landed'] == 11
       and li['takes'][0]['mime'] == 'audio/webm' and li['takes'][0]['last_at'] is not None, li)
    ok('read: every piece\'s list is the same', LIST(w, every=True)['takes'] == li['takes'])
    ok('read: another piece has none', LIST(w, a=w.solo)['takes'] == [])
    x = READ(w, t)
    ok('read: names for each piece that landed, in order, with sizes', [p['seq'] for p in x['pieces']] == list(range(10)) + [12]
       and all(p['bytes'] == 40000 for p in x['pieces']) and not x['more']
       and all(p['path'] == '%s/%s/%s/%s/%d' % (w.c, w.a, w.cece, t, p['seq']) for p in x['pieces']), x)
    ok('read: from 11', [p['seq'] for p in READ(w, t, 11)['pieces']] == [12])
    d.run("update recording_take set links_to = 1100 where id = :t", t=t)
    base = '%s/%s/%s/%s/' % (w.c, w.a, w.cece, t)
    for n in range(13, 450): LAND(w, base + str(n), 100)
    y = READ(w, t)
    ok('read: 200 at a time, with more', len(y['pieces']) == 200 and y['more'] and READ(w, t, 400)['more'] is False, (len(y['pieces']), y['more']))
    e = err(lambda: READ(w, t, -1))
    ok('read: a negative piece number is 22023', e and e[1] == '22023', e)
    ok('read: a take that is not there: gone', READ(w, nid())['error'] == 'gone')
    d.close()

# == isolation ==
def scen_isolation():
    w = world('iso'); d = w.d
    r = START(w); t = take_id(r)
    land_seqs(w, r, range(5))
    for who, e, tok in (('a group partner', w.dev, None), ('another student', w.eli, None), ('a student of another class', w.bea, None)):
        ok('isolation: %s lists none of it' % who, LIST(w, e=e, tok=tok, every=True)['takes'] == [])
        ok('isolation: %s cannot read it (gone)' % who, READ(w, t, e=e, tok=tok)['error'] in ('gone', 'not_found'))
        ok('isolation: %s cannot ask names for it (gone)' % who, LINKS(w, t, 5, e=e, tok=tok)['error'] in ('gone', 'not_found'))
        ok('isolation: %s cannot delete it' % who, DROP(w, t, e=e, tok=tok) == {'ok': True, 'dropped': False} and rows(w) == 1)
    # Cece's session used for another enrollment: refused before any take is looked at.
    ok('isolation: Cece\'s session naming Dev is not_found', S(d, "student_submit.rec_take_list(:t, :e, null, :dv, 'ip')", t=w.tok[w.cece], e=w.dev, dv='d' * 64)['error'] == 'not_found')
    ok('isolation: Dev\'s session naming Cece is not_found', S(d, "student_submit.rec_take_read(:t, :e, :k, 0, :dv, 'ip')", t=w.tok[w.dev], e=w.cece, k=t, dv='d' * 64)['error'] == 'not_found')
    for role, uid in (('authenticated', A), ('authenticated', B), ('anon', None)):
        for fn in ROUTES + HELPERS:
            name = fn.split('(')[0]
            args = fn[fn.index('(') + 1:-1]
            n = len(args.split(',')) if args else 0
            sql = 'select %s(%s)' % (name, ', '.join(['null'] * n))
            e = err(lambda: d.role(role, sql, uid))
            ok('isolation: %s cannot call %s (42501)' % (role, name), e and e[1] == '42501', e)
        e = err(lambda: d.role(role, 'select * from recording_take', uid))
        ok('isolation: %s cannot read the table (42501)' % role, e and e[1] == '42501', e)
        got = d.role(role, "select count(*) from storage.objects where bucket_id = 'student-takes'", uid)
        ok('isolation: %s sees no piece in the bucket' % role, got[0][0] == 0, got)
        e = err(lambda: d.role(role, "insert into storage.objects (bucket_id, name) values ('student-takes', :n)", uid, n=r['paths'][9]['path']))
        ok('isolation: %s cannot put a piece in the bucket' % role, e is not None, e)
        d.role(role, "update storage.objects set metadata = '{}'::jsonb where bucket_id = 'student-takes'", uid)
        d.role(role, "delete from storage.objects where bucket_id = 'student-takes'", uid)
        ok('isolation: %s changes and deletes no piece' % role,
           d.one("select count(*) from storage.objects where bucket_id = 'student-takes' and metadata ? 'size'") == 5)
    e = err(lambda: S(d, 'public._take_expire(:c)', c=w.c))
    ok('isolation: the edge function cannot call a helper', e and e[1] == '42501', e)
    # The teacher's own reads of recordings name no take.
    lr = T(d, 'list_course_recordings(:c)', A, c=w.c)
    ok('isolation: the teacher\'s list of recordings names no take', t not in J(lr) and 'student-takes' not in J(lr))
    d.close()

# == limits ==
def scen_limits():
    w = world('limits'); d = w.d
    r = START(w); t = take_id(r)
    x = START(w)
    ok('limits: a second take of the same piece: take_exists, naming the first', x['error'] == 'take_exists' and x['take_id'] == t
       and x['started_at'], x)
    land_seqs(w, r, range(3))
    d.run("update recording_take set device_hash = null, started_at = now() - interval '10 minutes'")
    d.run("update storage.objects set created_at = now() - interval '5 minutes' where bucket_id = 'student-takes'")
    ok('limits: replacing another take by a wrong id: take_exists', START(w, replace=nid())['error'] == 'take_exists')
    y = START(w, replace=t)
    ok('limits: replaced by naming it: a new take, the old one gone and its named pieces queued', y['ok'] and take_id(y) != t
       and rows(w) == 1 and queued(w, t) == 60 and reasons(w, t) == ['replaced'], (y, queued(w, t), reasons(w, t)))
    ok('limits: one take per student per piece, as the table holds it',
       err(lambda: d.run("insert into recording_take (id, course_id, assessment_id, enrollment_id, mime) "
                         "values (gen_random_uuid(), :c, :a, :e, 'audio/webm')", c=w.c, a=w.a, e=w.cece))[1] == '23505')
    t = take_id(y)
    # The student's 1 GB an hour: parts started count; then names not used; then pieces landed.
    d.run("delete from student_submit.write_log")
    for i in range(10):
        pid = nid()
        d.run("insert into recording_part (id, course_id, assessment_id, enrollment_id, position, ms, keep, speakers, mime, declared_bytes, status, path, request_id) "
              "values (:p, :c, :a, :e, 1, 1000, '[[0,1000]]'::jsonb, array[:e]::uuid[], 'audio/webm', :b, 'uploading', :path, gen_random_uuid())",
              p=pid, c=w.c, a=w.solo, e=w.cece, b=(1073741824 - 60 * PIECE - 60 * PIECE) // 10 + 1, path='/'.join([w.c, w.solo, w.cece, pid]))
    z = LINKS(w, t, 60)
    ok('limits: names past the hour\'s 1 GB (a part started, 60 names unused): too_many, retry after', z['error'] == 'too_many' and z['retry_after_s'] > 0, z)
    land_seqs(w, y, range(60), size=1000)
    ok('limits: once those pieces landed (small), names again', LINKS(w, t, 60)['ok'])
    n = START(w, a=w.solo)
    ok('limits: a new take starts, and its names are held to the same hour', n['ok'] and LINKS(w, take_id(n), 0)['error'] == 'too_many')
    o = START(w, e=w.eli, a=w.solo)
    ok('limits: another student is not', o['ok'] and LINKS(w, take_id(o), 0, e=w.eli)['ok'], o)
    ok('limits: a call with no names is never held by the hour\'s bytes', LINKS(w, take_id(n), 0, count=0, ms=[[0, 10000]])['ok'])
    d.run("delete from recording_part")
    # 600 writes an hour, with the part writes.
    d.run("insert into student_submit.write_log (card_id, kind) select k.id, 'recording' from student_card k, generate_series(1, 600) "
          "where k.enrollment_id = :e and k.stopped_at is null", e=w.cece)
    ok('limits: the 601st write in the hour: too_many', LINKS(w, t, 120)['error'] == 'too_many')
    ok('limits: a call with no names counts too', LINKS(w, t, 0, count=0, ms=[[0, 10000]])['error'] == 'too_many')
    d.run("delete from student_submit.write_log")
    # The class's room: a take's bytes never count.
    land_seqs(w, LINKS(w, t, 120, count=30), range(120, 150), size=PIECE)
    room = d.one("select public._work_class_full(:c, '[]'::jsonb)", c=w.c)
    ok('limits: the class\'s room counts no take', room is None and d.one(
       "select coalesce(sum(bytes), 0) from recording_part where course_id = :c", c=w.c) == 0, room)
    d.close()

# == devices ==
def scen_devices():
    w = world('devices'); d = w.d
    r = START(w); t = take_id(r)
    land_seqs(w, r, range(4))
    other = LIST(w, tok=w.tok2)['takes'][0]
    ok('devices: a piece landed in the last 60 seconds: elsewhere on another device', other['elsewhere'] is True, other)
    ok('devices: never on the device it came from', LIST(w)['takes'][0]['elsewhere'] is False)
    # The same phone after the app dropped: a new session (signed in again), the same device.
    w.tok3 = __import__('takes').sign_in(d, w.code[w.cece])
    same = LIST(w, tok=w.tok3, dev=__import__('takes').dev_of(w, w.cece, None))['takes'][0]
    ok('devices: the same device reopening within 60 seconds (a new session) gets its take back, not elsewhere',
       same['elsewhere'] is False and same['pieces'] == 4, same)
    ok('devices: another device cannot start over', START(w, tok=w.tok2, replace=t)['error'] == 'elsewhere')
    ok('devices: nor start another take', START(w, tok=w.tok2)['error'] == 'elsewhere')
    ok('devices: the device recording may replace its own take (a new take there)', START(w, replace=t)['ok'] and rows(w) == 1)
    t = take_id(LIST(w)['takes'][0] and {'take': LIST(w)['takes'][0]})
    ok('devices: a take just begun on one device (no piece yet) is not taken by another', START(w, tok=w.tok2, replace=t)['error'] == 'elsewhere')
    land_seqs(w, LINKS(w, t, 0), range(4))
    d.run("update storage.objects set created_at = now() - interval '61 seconds' where bucket_id = 'student-takes'")
    d.run("update recording_take set started_at = now() - interval '5 minutes'")
    other = LIST(w, tok=w.tok2)['takes'][0]
    ok('devices: after 60 seconds with no piece: not elsewhere, and its run to recover', other['elsewhere'] is False and other['pieces'] == 4, other)
    ok('devices: then the other device may start over, naming it', START(w, tok=w.tok2, replace=t)['ok'])
    d.close()

# == reuse ==
def scen_reuse():
    """The review's sequence (Dec 1): A records T1; B begins T2 and replaces T1, which queues T1's pieces; more than
    60 seconds later A signs in and carry() starts T1 again. T1 must not come back under names still queued for
    deletion: gone. T2 stays, and its pieces are not queued."""
    w = world('reuse'); d = w.d
    A = 'a' * 64; B = 'b' * 64
    t1 = nid()
    r1 = START(w, take=t1, dev=A)
    land_seqs(w, r1, [0, 1, 2], age='5 minutes')
    d.run("update recording_take set started_at = now() - interval '10 minutes'")
    t2 = nid()
    x = START(w, take=t2, dev=B, tok=w.tok2)
    ok('reuse: B\'s new take: take_exists, naming T1', x['error'] == 'take_exists' and x['take_id'] == t1, x)
    x = START(w, take=t2, dev=B, tok=w.tok2, replace=t1)
    ok('reuse: B replaces T1 by naming it; T1\'s pieces queued', x['ok'] and queued(w, t1) == 60, x)
    land_seqs(w, x, [0, 1, 2, 3], age='3 minutes')
    d.run("update recording_take set started_at = now() - interval '4 minutes' where id = :t", t=t2)
    y = START(w, take=t1, dev=A)
    ok('reuse: A starting T1 again while its pieces are queued for deletion: gone', y == {'ok': False, 'error': 'gone'}, y)
    y = START(w, take=t1, dev=A, replace=t2)
    ok('reuse: even naming T2 to replace: gone, and T2 stays whole', y == {'ok': False, 'error': 'gone'} and rows(w) == 1
       and queued(w, t2) == 0 and LIST(w, dev=B, tok=w.tok2)['takes'][0]['pieces'] == 4, y)
    d.run("update submission_file_removal set done = true where path like :p", p='%/' + t1 + '/%')
    y = START(w, take=t1, dev=A)
    ok('reuse: once T1\'s removal is done, starting T1 meets T2: take_exists (the device then gives up T1)', y['error'] == 'take_exists'
       and y['take_id'] == t2, y)
    d.close()

# == expiry ==
def nightly(d):
    """The nightly run, through psql: its COMMITs need the simple protocol. It raises at its end when a part of it
    found something (a file stuck in the queue); what it did is committed either way."""
    import os, subprocess
    subprocess.run(['psql', '-X', '-q', '-h', os.environ.get('PGHOST', '127.0.0.1'), '-p', os.environ['PGPORT'], '-U',
                    os.environ.get('PGUSER', 'postgres'), '-d', d.name, '-c', 'call public.photo_lifecycle_nightly()'],
                   capture_output=True, text=True)

def scen_expiry():
    w = world('expiry'); d = w.d
    old = START(w, a=w.solo); t1 = take_id(old)
    land_seqs(w, old, range(3), age='31 days')
    keep = START(w); t2 = take_id(keep)
    land_seqs(w, keep, range(3), age='31 days')
    land_seqs(w, keep, [3], age='29 days')
    d.run("update recording_take set started_at = now() - interval '32 days', links_at = now() - interval '31 days'")
    d.run('delete from submission'); d.run('delete from recording_part')
    ok('expiry: (the class\'s only work is the two takes)', d.one('select count(*) from submission where course_id = :c', c=w.c) == 0)
    nightly(d)
    ok('expiry: the nightly run: a take with nothing for 30 days goes, one with a piece 29 days ago stays',
       d.all('select id from recording_take') == [[t2]], d.all('select id from recording_take'))
    ok('expiry: its named pieces queued, reason expired, deleted again after its last link died',
       queued(w, t1) == 60 and reasons(w, t1) == ['expired']
       and d.one("select bool_and(abs(extract(epoch from link_dies_at - (now() - interval '31 days' + interval '2 hours 10 minutes'))) < 60) from submission_file_removal where path like :p",
                 p='%/' + t1 + '/%'), (queued(w, t1), reasons(w, t1)))
    ok('expiry: the nightly log counts it', d.one("select coalesce(sum(n), 0) from photo_check_log where course_id = :c and kind = 'expired'", c=w.c) >= 1)
    # Names asked again for pieces already named do not keep a take alive (review, Dec 1).
    d.run('delete from submission_file_removal')
    ren = START(w, a=w.solo); t3 = take_id(ren)
    land_seqs(w, ren, range(2), age='40 days')
    d.run("update recording_take set started_at = now() - interval '40 days', links_at = now() - interval '40 days' where id = :t", t=t3)
    d.run("delete from student_submit.write_log")
    ok('expiry: (names asked again for pieces already named)', LINKS(w, t3, 0, count=2)['ok'])
    nightly(d)
    ok('expiry: asking for names does not renew a take: 40 days from its last piece it goes', d.one('select count(*) from recording_take where id = :t', t=t3) == 0)
    # Keep Photos Until: a class not opened for 365 days.
    d.run("insert into course_opened (course_id, last_opened_at) values (:c, now() - interval '400 days') "
          "on conflict (course_id) do update set last_opened_at = excluded.last_opened_at", c=w.c)
    d.run("update course set created_at = now() - interval '400 days' where id = :c", c=w.c)
    d.run("select public._photo_keep_class(:c, now())", c=w.c)
    ok('expiry: the 365-day rule takes the class\'s takes', d.one('select count(*) from recording_take') == 0 and queued(w, t2) == 60
       and reasons(w, t2) == ['not_opened_a_year'], reasons(w, t2))
    d.close()

# == removal ==
def scen_removal():
    w = world('removal'); d = w.d
    def one(a=None, e=None):
        r = START(w, a=a, e=e); land_seqs(w, r, range(2)); return take_id(r)
    t = one()
    ok('removal: drop: gone, 60 named pieces queued, reason deleted', DROP(w, t) == {'ok': True, 'dropped': True}
       and rows(w) == 0 and queued(w, t) == 60 and reasons(w, t) == ['deleted'])
    ok('removal: drop again: dropped false', DROP(w, t) == {'ok': True, 'dropped': False})
    ok('removal: the queue dies two hours ten minutes after the newest names', d.one(
       "select bool_and(link_dies_at > now() + interval '2 hours 9 minutes' and link_dies_at < now() + interval '2 hours 11 minutes') "
       "from submission_file_removal where path like :p", p='%/' + t + '/%'))
    t = one()
    T(d, 'delete_assessment(:a)', A, a=w.a)
    ok('removal: the piece deleted: its takes go and queue', rows(w) == 0 and queued(w, t) == 60)
    t = one(a=w.solo)
    d.run('update enrollment set withdrawn_at = now() where id = :e', e=w.cece)
    ok('removal: the student withdrawn: their takes go at once, reason left_class', rows(w) == 0 and reasons(w, t) == ['left_class'])
    d.run('update enrollment set withdrawn_at = null where id = :e', e=w.cece)
    t = one(a=w.solo, e=w.eli)
    d.run('update course set deleted_at = now() where id = :c', c=w.c)
    ok('removal: the class to the trash: its takes go at once, reason class_deleted', rows(w) == 0 and reasons(w, t) == ['class_deleted'])
    d.run('update course set deleted_at = null where id = :c', c=w.c)
    t = one(a=w.solo, e=w.eli)
    d.run('delete from student where id = (select student_id from enrollment where id = :e)', e=w.eli)
    ok('removal: the student deleted: their takes go and queue', rows(w) == 0 and queued(w, t) == 60)
    t = one(a=w.solo)
    d.run('delete from course where id = :c', c=w.c)
    ok('removal: the class deleted for good: its takes go and queue', rows(w) == 0 and queued(w, t) == 60)
    d.close()

# == race ==
def other(d):
    c = Db.__new__(Db); c.name = d.name; c.c = d.other(); c.in_tx = False; return c

def run_all(fns, errors, stuck):
    def go(fn):
        c = other(fns[0][1].d)
        t0 = time.time()
        try: fn[0](c)
        except Exception as x: errors.append(str(x)[:200])
        if time.time() - t0 > 20: stuck.append(fn[0].__name__)
        c.c.close()
    ts = [threading.Thread(target=go, args=(f,)) for f in fns]
    [t.start() for t in ts]; [t.join(40) for t in ts]

def scen_race():
    w = world('race'); d = w.d
    errors = []; stuck = []; bad = []
    tok = w.tok[w.cece]
    for i in range(20):
        r = START(w, a=w.a if i % 2 else w.solo); t = take_id(r)
        land_seqs(w, r, range(5))
        def links_a(c): S(c, "student_submit.rec_take_links(:t, :e, :k, 5, 60, '[[5, 10000]]'::jsonb, :dv, 'ip')", t=tok, e=w.cece, k=t, dv='d' * 64)
        def links_b(c): S(c, "student_submit.rec_take_links(:t, :e, :k, 0, 30, '[[0, 9000]]'::jsonb, :dv, 'ip')", t=tok, e=w.cece, k=t, dv='d' * 64)
        def drop(c): S(c, "student_submit.rec_take_drop(:t, :e, :k, 'ip')", t=tok, e=w.cece, k=t)
        run_all([(links_a, w), (links_b, w), (drop, w)], errors, stuck)
        if rows(w) != 0 or queued(w, t) < 60: bad.append((i, rows(w), queued(w, t)))
        d.run("delete from student_submit.write_log")
    ok('race: two rec_take_links and a rec_take_drop at once, twenty times: no error, nothing stuck, the take gone and every named piece queued',
       not errors and not stuck and not bad, (errors[:3], stuck, bad[:3]))
    # A take kept as a part while its pieces still arrive.
    errors = []; stuck = []; bad = []
    for i in range(10):
        r = START(w, a=w.solo); t = take_id(r)
        names = [p['path'] for p in r['paths']]
        def pieces(c):
            for n in range(5, 25):
                c.run("insert into storage.objects (bucket_id, name, metadata) values ('student-takes', :n, jsonb_build_object('size', 40000))", n=names[n])
                if n % 5 == 0: S(c, "student_submit.rec_take_links(:t, :e, :k, :f, 0, :m::text::jsonb, :dv, 'ip')", t=tok, e=w.cece, k=t, f=n, m=J([[n, 10000]]), dv='d' * 64)
        def keep(c):
            p = S(c, "student_submit.rec_part_start(:t, :e, :a, null, 60000, '[10]'::jsonb, 'audio/webm', 500, :q, 'ip')", t=tok, e=w.cece, a=w.solo, q=nid())
            if not p.get('ok'): raise Exception('part_start %s' % p)
            c.run("insert into storage.objects (bucket_id, name, metadata) values ('student-audio', :n, jsonb_build_object('size', 400, 'mimetype', 'audio/webm'))", n=p['path'])
            f = S(c, "student_submit.rec_part_finish(:t, :e, :p, true, :h, 'ip')", t=tok, e=w.cece, p=p['part_id'], h='c' * 64)
            if not f.get('ok'): raise Exception('part_finish %s' % f)
            S(c, "student_submit.rec_take_drop(:t, :e, :k, 'ip')", t=tok, e=w.cece, k=t)
        def teacher(c):
            T(c, "update_assessment(:a, :p::text::jsonb, null)", A, a=w.solo, p=J({'title': 'Solo Talk %d' % i}))
        run_all([(pieces, w), (keep, w), (teacher, w)], errors, stuck)
        if rows(w) != 0 or queued(w, t) < 60: bad.append((i, rows(w), queued(w, t)))
        d.run("delete from student_submit.write_log"); d.run('delete from recording_part')
    ok('race: a take kept as a part while its pieces still arrive and a teacher saves the piece, ten times: no error, nothing stuck, the take gone and queued',
       not errors and not stuck and not bad, (errors[:3], stuck, bad[:3]))
    # Takes starting while a teacher deletes the piece.
    errors = []; stuck = []
    for i in range(6):
        a = str(T(d, "create_assessment(:c, :t)", A, c=w.c, t='Gone %d' % i))
        d.run("update assessment set students_send = 'photos', takes_recording = true where id = :a", a=a)
        def start_c(c): S(c, "student_submit.rec_take_start(:t, :e, :a, 'audio/webm', :k, null, :dv, 'ip')", t=w.tok[w.cece], e=w.cece, a=a, k=nid(), dv='d' * 64)
        def start_e(c): S(c, "student_submit.rec_take_start(:t, :e, :a, 'audio/webm', :k, null, :dv, 'ip')", t=w.tok[w.eli], e=w.eli, a=a, k=nid(), dv='d' * 64)
        def delete(c): T(c, 'delete_assessment(:a)', A, a=a)
        run_all([(start_c, w), (delete, w), (start_e, w)], errors, stuck)
        d.run("delete from student_submit.write_log")
    ok('race: takes starting while the teacher deletes the piece: no error, nothing stuck, no take left on it',
       not errors and not stuck and d.one("select count(*) from recording_take t where not exists (select 1 from assessment a where a.id = t.assessment_id)") == 0,
       (errors[:3], stuck))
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
    patched = ('_work_drop_expired', '_photo_keep_class', 'photo_lifecycle_nightly')
    mine = patched + ('take', 'student-takes')
    ok('apply: only what the header names changes', all(counts(l) or any(m in l for m in patched) for l in gone)
       and all(counts(l) or any(m in l for m in mine) for l in new),
       ([l for l in gone if not counts(l) and not any(m in l for m in patched)][:5], [l for l in new if not counts(l) and not any(m in l for m in mine)][:5]))
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == after, r)
    r = d.file(POST)
    ok('apply: the postcheck: every row ok', r == 'ok' and d.rows and all(x[1] is True for x in d.rows), [x for x in d.rows if x[1] is not True])
    ok('apply: the undo first', d.file(UNDO) == 'ok')
    LIMIT = d.one("select pg_get_functiondef('student_submit._write_limit(uuid,text,integer)'::regprocedure)")
    for what, setup, undo in (
        ('a relied function not as tested', "create or replace function student_submit._write_limit(p_card_id uuid, p_kind text, p_per_hour integer) "
         "returns jsonb language sql security definer set search_path to 'public', 'student_submit', 'pg_temp' as $f$ select null::jsonb $f$", LIMIT),
        ('the bucket there and public', "insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values "
         "('student-takes', 'student-takes', true, 262144, array['application/octet-stream'])", "delete from storage.buckets where id = 'student-takes'"),
        ('the bucket there taking audio', "insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values "
         "('student-takes', 'student-takes', false, 262144, array['audio/webm'])", "delete from storage.buckets where id = 'student-takes'"),
        ('another policy naming the bucket', "create policy x_takes on storage.objects for select to authenticated using (bucket_id = 'student-takes')",
         'drop policy x_takes on storage.objects'),
        ('another rec_take_start there', "create function student_submit.rec_take_start(text) returns jsonb language sql as $f$ select null::jsonb $f$",
         'drop function student_submit.rec_take_start(text)'),
        ('a table of the name, not this one', "create table public.recording_take (id uuid primary key)", 'drop table public.recording_take'),
        ('a trigger of the name on another table', "create trigger recording_take_left after update on public.student for each row "
         "execute function public._recording_part_removed()", 'drop trigger recording_take_left on public.student'),
    ):
        e = err(lambda: d.run(setup))
        if e: ok('apply: (set up: %s)' % what, False, e); continue
        mid = catalog(d.c)
        r = d.file(FILE)
        ok('apply: %s: stopped, nothing changed' % what, r.startswith('STOPPED') and catalog(d.c) == mid, r)
        if undo: d.run(undo)
    d.run("create or replace function public._work_drop_expired(p_course_id uuid) returns integer language plpgsql security definer "
          "set search_path to 'public', 'pg_temp' as $f$ begin return 0; end; $f$")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a patched function changed: stopped, nothing changed', r.startswith('STOPPED') and 'is not the definition' in r and catalog(d.c) == mid, r)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    before = catalog(d.c)
    ok('undo: the file', d.file(FILE) == 'ok')
    r = START(w); t = take_id(r)
    part0 = text_of(UNDO)
    a = part0.index('-- PART 0 begins'); b = part0.index('-- PART 0 ends')
    mid = catalog(d.c)
    d.run('begin'); d.run('set local lock_timeout = \'5s\''); d.c.run(part0[part0.index('do $stop$', a):part0.index('$stop$;', a) + 7]); d.run('commit')
    gone, new = differences(mid, catalog(d.c))
    e = err(lambda: LIST(w))
    ok('undo: PART 0: the routes refused (42501), the take kept, nothing else changed', e and e[1] == '42501' and rows(w) == 1
       and all('rec_take_' in l and 'service_role' not in l for l in new) and len(new) == 5, (e, gone[:3], new[:3]))
    mid = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: refused while a take is kept, nothing changed', r.startswith('STOPPED') and 'takes are kept' in r and catalog(d.c) == mid, r)
    d.run('delete from recording_take')
    d.run("delete from storage.objects where bucket_id = 'student-takes'")
    r = d.file(UNDO)
    gone, new = differences(before, catalog(d.c))
    ok('undo: the catalog is exactly as before the file', r == 'ok' and not gone and not new, (r, gone[:3], new[:3]))
    ok('undo: the bucket is gone', not d.one("select count(*) from storage.buckets where id = 'student-takes'"))
    ok('undo: a second run changes nothing', d.file(UNDO) == 'ok' and not any(differences(before, catalog(d.c))))
    ok('undo: the file again', d.file(FILE) == 'ok' and d.one("select to_regclass('public.recording_take') is not null"))
    d.close()

SCENARIOS = {'start': scen_start, 'links': scen_links, 'read': scen_read, 'isolation': scen_isolation, 'limits': scen_limits,
             'devices': scen_devices, 'reuse': scen_reuse, 'expiry': scen_expiry, 'removal': scen_removal, 'race': scen_race, 'apply': scen_apply,
             'undo': scen_undo}
