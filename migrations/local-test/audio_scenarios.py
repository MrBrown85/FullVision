"""The scenarios audio.py runs (README.md, "Recordings"). Each runs on its own copy of the template.

  parts      rec-part-start and rec-part-finish: a part made, uploaded and finished; the same request again; every bad
             shape 22023 (length, size, type, peaks, name); a piece that takes no recording, takes no work, closed,
             Send Work off; another student's part; the stored file too big, of another type, refused by the edge
             function (the row goes, its file is queued), not there yet (missing, row kept), past two hours (gone,
             and the expiry deletes it and queues its file); 60 parts and no more; the hour's limit; a full class.
  group      a group's parts in one shared order: a partner renames, moves and names speakers; only the owner keeps
             or deletes; a speaker outside the group is refused; a student in no group and one in a group of one
             record alone; Move Up, Move Down, to the end, before itself refused.
  send       rec-send: no parts, a part still uploading, the transcript's shape; the snapshot (names, kept ranges,
             speakers, the total, the transcript); the same request again; a second Send by a partner is already_sent;
             changes refused while sent; a recording sent beside photos (Also Sent); a part kept for a sent recording
             that a student deletes (hidden, its file kept until the recording goes); late after the due date.
  unsend     rec-unsend by a partner; work holding photos keeps them; refused once grading started (a level saved for
             any member, a comment at a moment), once closed, for work the teacher handed in; twice is unsent false.
  feedback   comments reach the student once returned (and at once in a class that returns at once), never while
             Missing or with Students See Mark Up off; the criteria they name with the returned level.
  link       rec-link: takes_link only; bad links 22023; a second link replaces the first; Unsend takes it back.
  teacher    list_course_recordings, save_recording_comments (rev, changed, the key replays, 22023 for a bad list),
             save_recording_transcript (saved, deleted), set_assessment_recording (each setting, the Student Work flip,
             the key replays, 22023 for bad values); teacher B, signed out and a visitor refused for each.
  isolation  B's student and B reach nothing of A's; no signed-in, visiting or service role reads the tables; the
             bucket: teacher A reads a sent part's file and not a draft's, B reads nothing, no one writes.
  removal    a part's file is queued when the part, its student, its piece or its class is deleted, on the teacher's
             Delete of the work (the parts a student had deleted while it was in go too), and by the 365-day rule;
             the class's bytes count its recordings.
  race       two members of a group moving parts and pressing Send and Unsend at once, and a third student's part
             writes in the same class, twenty rounds: no deadlock, no call past 20 s, the order one permutation, at
             most one recording sent, the snapshot whole.
  apply      the fingerprints file has no rows before, the precheck only its count rows; all three apply; a second
             run changes nothing; the postcheck every row ok; each guard stops with the catalog unchanged; photo
             sends and Unsend answer as before; plain ASCII, no backslash.
  review     the independent review's cases: the student who pressed Send deleted, their recording on a partner's
             work and the teacher's comments stay; 3 parts uploading at once and 1 GB an hour per student, and parts
             uploading never count against the class (a photo send still starts); the expiry's count and Keep Photos
             Until's log include parts; a closed piece refuses rename and move, not a student's own delete.
  again      Sent Again: returned for revision, the parts change, the student sends version 2 (the first snapshot
             kept, a part it names kept though deleted), the teacher's list carries the first sending; Unsend of
             version 2 opens the revision again; a comment on version 2 stops Unsend.
  marks      a comment with no words only when its id starts mk-; rec-feedback says mark: true.
  undo       PART 0 refuses every recording call and leaves photo sends working; the full removal refuses while a
             part or a setting is kept, then leaves the catalog as before the files; a second run changes nothing.
"""
import json, re, threading, time
import audio
from audio import (world, settings, apply_all, START, STORE, FINISH, PART, UPDATE, MOVE, DELETE, SEND, UNSEND, LINK, REC,
                   LIST, LINKS, FEEDBACK, order, queued, part_path, err, FILES, UNDO, FPS, PRE, POST, TABLES)
from student_writing import T, S, J, A, B, PHOTOS, UPLOAD
from student_writing import FINISH as PFINISH, UNSEND as PUNSEND
from card_codes_common import Db, ok, nid, split, text_of
from catalog import catalog, differences

def code(fn):
    e = err(fn); return e[1] if e else None
def parts_n(w): return w.d.one('select count(*) from recording_part')

# == parts ==
def scen_parts():
    w = world('parts'); d = w.d
    req = nid()
    r = START(w, w.cece, name='  Intro  ', req=req)
    ok('parts: a part starts: uploading, named (trimmed), its whole length kept, its recorder the speaker',
       r['ok'] and r['part']['state'] == 'uploading' and r['part']['name'] == 'Intro' and r['part']['keep'] == [[0, 60000]]
       and r['part']['speakers'] == [w.cece] and r['bucket'] == 'student-audio', r)
    ok('parts: its file name is <class>/<piece>/<student>/<part>', r['path'] == '/'.join([w.c, w.a, w.cece, r['part_id']]), r['path'])
    again = START(w, w.cece, name='Other', req=req)
    ok('parts: the same request again answers the same part and makes nothing', again['replayed'] and again['part_id'] == r['part_id']
       and parts_n(w) == 1, again)
    m = FINISH(w, w.cece, r['part_id'])
    ok('parts: finish before the file is there: missing, the part kept', m['error'] == 'missing' and parts_n(w) == 1, m)
    STORE(w, r['path'], 400000)
    f = FINISH(w, w.cece, r['part_id'])
    ok('parts: finish: ready, with the stored size', f['ok'] and f['part']['state'] == 'ready' and f['part']['bytes'] == 400000, f)
    ok('parts: a second finish answers the same', FINISH(w, w.cece, r['part_id'])['replayed'])
    for label, kw in (('a length of 0', {'ms': 0}), ('over 3 hours', {'ms': 10800001}), ('a size of 0', {'bytes_': 0}),
                      ('over 100 MB', {'bytes_': 104857601}), ('a video type', {'mime': 'video/webm'}),
                      ('a type with its codec', {'mime': 'audio/webm;codecs=opus'}), ('401 peaks', {'peaks': [1] * 401}),
                      ('a peak of 101', {'peaks': [101]}), ('a peak that is text', {'peaks': ['5']}), ('a name of 31', {'name': 'x' * 31}),
                      ('a name with a tab', {'name': 'a' + chr(9) + 'b'})):
        ok('parts: %s is 22023' % label, code(lambda: START(w, w.cece, **kw)) == '22023')
    ok('parts: 3 hours exactly and a 30-character name fit', START(w, w.cece, ms=10800000, name='x' * 30)['ok'])
    ok('parts: a piece that takes no recording', START(w, w.cece, a=w.essay)['error'] == 'not_taking_work')
    ok('parts: a piece that takes no work, though takes_recording is on', START(w, w.cece, a=w.none)['error'] == 'not_taking_work')
    ok("parts: another teacher's piece is not_found", START(w, w.cece, a=w.ab)['error'] == 'not_found')
    d.run("update assessment set due_date = current_date - 2, after_due = 'stop' where id = :a", a=w.solo)
    ok('parts: a closed piece is work_closed', START(w, w.cece, a=w.solo)['error'] == 'work_closed')
    d.run("update assessment set after_due = 'keep' where id = :a", a=w.solo)
    ok('parts: late but open is taken', START(w, w.cece, a=w.solo)['ok'])
    d.run('update course set send_work = false where id = :c', c=w.c)
    ok('parts: Send Work off is send_off', START(w, w.cece)['error'] == 'send_off')
    d.run('update course set send_work = true where id = :c', c=w.c)
    # the stored file
    for label, size, mime, why in (('larger than said', 600000, 'audio/webm', 'bad_file'), ('another type', 300000, 'audio/ogg', 'bad_file')):
        r = START(w, w.cece); STORE(w, r['path'], size, mime)
        f = FINISH(w, w.cece, r['part_id'])
        ok('parts: a stored file %s: %s, the part gone, its file queued' % (label, why),
           f['error'] == why and d.one('select count(*) from recording_part where id = :p', p=r['part_id']) == 0 and queued(w, r['path']) == 1, f)
    r = START(w, w.cece); STORE(w, r['path'])
    f = FINISH(w, w.cece, r['part_id'], accepted=False)
    ok('parts: the edge function found no audio: not_audio, gone, queued', f['error'] == 'not_audio' and queued(w, r['path']) == 1, f)
    ok("parts: another student cannot finish Cece's part", FINISH(w, w.dev, START(w, w.cece)['part_id'])['error'] == 'gone')
    ok('parts: a finish with a bad sha256 is 22023', code(lambda: FINISH(w, w.cece, r['part_id'], sha='xyz')) == '22023')
    # Cece has 3 parts uploading now, her limit: they go before the next.
    ok('parts: a 4th part uploading at once is too_many_uploading', START(w, w.cece)['error'] == 'too_many_uploading')
    d.run("delete from recording_part where status = 'uploading' and enrollment_id = :e", e=w.cece)
    r = START(w, w.cece); STORE(w, r['path'])
    d.run("update recording_part set created_at = now() - interval '3 hours' where id = :p", p=r['part_id'])
    ok('parts: past two hours a finish is gone, and its file queued', FINISH(w, w.cece, r['part_id'])['error'] == 'gone' and queued(w, r['path']) == 1)
    r = START(w, w.cece)
    d.run("update recording_part set created_at = now() - interval '3 hours' where id = :p", p=r['part_id'])
    d.one('select _work_drop_expired(:c)', c=w.c)
    ok("parts: the class's expiry deletes a part not finished in two hours and queues its file",
       d.one('select count(*) from recording_part where id = :p', p=r['part_id']) == 0 and queued(w, r['path']) == 1)
    # 60 parts
    d.run('delete from recording_part')
    d.run("""insert into recording_part (id, course_id, assessment_id, enrollment_id, position, ms, keep, speakers, mime, declared_bytes,
                                         status, path, request_id)
             select x.id, :c::uuid, :a::uuid, :e::uuid, n, 1000, '[[0,1000]]', array[:e::uuid], 'audio/webm', 10, 'uploading',
                    :c::text || '/' || :a::text || '/' || :e::text || '/' || x.id, gen_random_uuid()
               from (select g as n, gen_random_uuid() as id from generate_series(1, 59) g) x""", c=w.c, a=w.a, e=w.dev)
    ok('parts: the 60th part is taken', START(w, w.cece)['ok'])
    ok('parts: the 61st is too_many_parts', START(w, w.cece)['error'] == 'too_many_parts')
    d.run('delete from recording_part')
    d.run("insert into student_submit.write_log (card_id, kind) select (select card_id from student_submit.device_session_enrollment where enrollment_id = :e limit 1), "
          "'recording' from generate_series(1, 600)", e=w.cece)
    ok("parts: the hour's 600 part writes: too_many", START(w, w.cece)['error'] == 'too_many')
    d.run("delete from student_submit.write_log")
    d.run("""insert into recording_part (id, course_id, assessment_id, enrollment_id, position, ms, keep, speakers, mime, declared_bytes,
                                         bytes, status, path, request_id, ready_at)
             select x.id, :c::uuid, :a::uuid, :e::uuid, n, 1000, '[[0,1000]]', array[:e::uuid], 'audio/webm', 104857600, 104857600, 'ready',
                    :c::text || '/' || :a::text || '/' || :e::text || '/' || x.id, gen_random_uuid(), now()
               from (select g as n, gen_random_uuid() as id from generate_series(1, 52) g) x""", c=w.c, a=w.solo, e=w.fay)
    ok("parts: a class whose recordings hold 5 GB: class_full", START(w, w.cece, bytes_=1000000)['error'] == 'class_full')
    full = d.one('select _work_class_full(:c, \'[]\'::jsonb)', c=w.c)
    ok("parts: and photos count against the same 5 GB", full is not None, full)
    d.close()

# == group ==
def scen_group():
    w = world('group'); d = w.d
    p1 = PART(w, w.cece, name='One'); p2 = PART(w, w.dev, name='Two'); p3 = PART(w, w.cece, name='Three')
    ok('group: the group sees one order, from either member', order(w, w.cece) == [p1, p2, p3] and order(w, w.dev) == [p1, p2, p3])
    rec = REC(w, w.dev)
    ok('group: the members are the two, with names and initials', [m['id'] for m in rec['members']] == sorted([w.cece, w.dev])
       and {m['initials'] for m in rec['members']} == {'CT', 'DT'}, rec['members'])
    u = UPDATE(w, w.dev, p1, {'name': 'Opening', 'speakers': [w.cece, w.dev]})
    ok("group: a partner renames a part and names who speaks", u['ok'] and u['part']['name'] == 'Opening'
       and sorted(u['part']['speakers']) == sorted([w.cece, w.dev]), u)
    ok('group: an empty name is no name', UPDATE(w, w.dev, p1, {'name': '  '})['part']['name'] is None)
    ok("group: a partner cannot change what is kept: not_yours", UPDATE(w, w.dev, p1, {'keep': [[0, 1000]]})['error'] == 'not_yours')
    k = UPDATE(w, w.cece, p1, {'keep': [[0, 1000], [5000, 60000]]})
    ok('group: the owner cuts a part: two kept ranges', k['ok'] and k['part']['keep'] == [[0, 1000], [5000, 60000]], k)
    for label, keep in (('overlapping', [[0, 5000], [4000, 6000]]), ('past its end', [[0, 60001]]), ('backwards', [[5000, 1000]]),
                        ('empty', []), ('fractions', [[0.5, 1000]]), ('text', [['0', '1000']]), ('out of order', [[5000, 6000], [0, 1000]])):
        ok('group: kept ranges %s are 22023' % label, code(lambda: UPDATE(w, w.cece, p1, {'keep': keep})) == '22023')
    ok('group: a speaker outside the group: not_in_group', UPDATE(w, w.cece, p1, {'speakers': [w.fay]})['error'] == 'not_in_group')
    ok('group: an unknown change is 22023', code(lambda: UPDATE(w, w.cece, p1, {'colour': 'red'})) == '22023')
    ok("group: a partner cannot delete a part: not_yours", DELETE(w, w.dev, p1)['error'] == 'not_yours')
    m = MOVE(w, w.dev, p3, p1)
    ok('group: a partner moves the third part first', m['ok'] and order(w, w.cece) == [p3, p1, p2], (m, order(w, w.cece)))
    ok('group: to the end', MOVE(w, w.cece, p3, None)['ok'] and order(w, w.dev) == [p1, p2, p3])
    ok('group: Move Down (before the one after next)', MOVE(w, w.cece, p1, p3)['ok'] and order(w, w.cece) == [p2, p1, p3])
    ok('group: before itself is not_found', MOVE(w, w.cece, p1, p1)['error'] == 'not_found')
    ok('group: positions stay 1, 2, 3', d.all('select position from recording_part order by position') == [[1], [2], [3]])
    ok("group: Fay, in no group, records alone", order(w, w.fay) == [] and PART(w, w.fay) and len(order(w, w.fay)) == 1
       and len(order(w, w.cece)) == 3)
    ok("group: Eli, a group of one, records alone", PART(w, w.eli) and len(order(w, w.eli)) == 1)
    ok("group: another group's part is not_found", MOVE(w, w.eli, p1, None)['error'] == 'not_found'
       and UPDATE(w, w.eli, p1, {'name': 'x'})['error'] == 'not_found' and DELETE(w, w.eli, p1)['error'] == 'not_found')
    dl = DELETE(w, w.cece, p1)
    ok('group: the owner deletes a part; it goes and its file is queued', dl['deleted'] and order(w, w.dev) == [p2, p3]
       and queued(w, '/'.join([w.c, w.a, w.cece, p1])) == 1, dl)
    ok('group: deleting it again: deleted false', DELETE(w, w.cece, p1) == {'ok': True, 'deleted': False})
    lst = {x['assessment_id']: x for x in LIST(w, w.dev)['recordings']}
    ok("group: rec-list: the group's parts and length, and a partner's new part", lst[w.a]['summary']['parts'] == 2
       and lst[w.a]['summary']['ms'] == 120000 and lst[w.a]['summary']['status'] == 'draft', lst[w.a])
    ok('group: rec-list leaves out a piece that takes no work or no recording', w.none not in lst and w.essay not in lst and w.linkp in lst)
    d.close()

# == send ==
TR = lambda p: {'lang': 'en', 'lines': [{'at': 0, 'part': p, 'text': 'Hello, we are'}, {'at': 4000, 'part': p, 'text': 'here.'}]}
def scen_send():
    w = world('send'); d = w.d
    ok('send: nothing recorded: no_parts', SEND(w, w.cece)['error'] == 'no_parts')
    p1 = PART(w, w.cece, name='One')
    up = START(w, w.dev)
    ok("send: a partner's part still uploading: uploading", SEND(w, w.cece)['error'] == 'uploading')
    STORE(w, up['path']); FINISH(w, w.dev, up['part_id']); p2 = up['part_id']
    UPDATE(w, w.cece, p1, {'keep': [[0, 30000]]})
    for label, t in (('lines that are not a list', {'lang': 'en', 'lines': 'x'}), ('an empty line', {'lang': 'en', 'lines': [{'at': 0, 'part': p1, 'text': ''}]}),
                     ('another key', {'lang': 'en', 'lines': [], 'extra': 1}), ('no lang', {'lines': []})):
        ok('send: a transcript with %s is 22023' % label, code(lambda: SEND(w, w.cece, transcript=t)) == '22023')
    req = nid()
    s = SEND(w, w.cece, transcript=dict(TR(p1), by='students'), req=req)
    ok('send: sent: two parts, the kept length', s['ok'] and s['parts'] == 2 and s['ms'] == 90000, s)
    snap = json.loads(d.one('select parts::text from submission_recording where submission_id = :s', s=s['submission_id']))
    ok('send: the snapshot: each part as it was, in order', [x['id'] for x in snap] == [p1, p2] and snap[0]['keep'] == [[0, 30000]]
       and snap[0]['name'] == 'One' and snap[1]['by'] == w.dev, snap)
    ok('send: the transcript is kept, without its by', json.loads(d.one('select transcript::text from submission_recording')) == TR(p1))
    ok('send: new work, sent by the student, on the sender', d.all("select enrollment_id, sent_by, state, version from submission") ==
       [[w.cece, 'student', 'sent', 1]])
    n = d.one('select count(*) from submission')
    ok('send: the same request again: the same answer, nothing new', SEND(w, w.cece, req=req)['replayed'] and d.one('select count(*) from submission') == n)
    ok("send: a partner's Send: already_sent", SEND(w, w.dev)['error'] == 'already_sent')
    r = REC(w, w.dev)
    ok('send: the partner sees it sent, by Cece, with the transcript', r['status'] == 'sent' and r['sent_by'] == w.cece
       and r['transcript']['by'] == 'students' and r['can_unsend'], r)
    for label, fn in (('rename', lambda: UPDATE(w, w.dev, p2, {'name': 'x'})), ('move', lambda: MOVE(w, w.dev, p2, p1)),
                      ('delete', lambda: DELETE(w, w.dev, p2)), ('a new part', lambda: START(w, w.dev))):
        ok('send: while sent, %s is already_sent' % label, fn()['error'] == 'already_sent')
    # A member leaves the group after Send: the sent recording keeps their part; deleted now, it is hidden and kept.
    d.run("update assessment set collab_config = :g::text::jsonb where id = :a", a=w.a, g=J({'groups': [[w.cece], [w.dev], [w.eli]]}))
    ok('send: Dev, out of the group, sees only his own part', order(w, w.dev) == [p2])
    dl = DELETE(w, w.dev, p2)
    ok("send: Dev deletes it: hidden, kept for the sent recording, its file not queued", dl['deleted'] and order(w, w.dev) == []
       and d.one('select removed_at is not null from recording_part where id = :p', p=p2) and queued(w, part_path(w, p2)) == 0, dl)
    lc = T(d, 'list_course_recordings(:c)', c=w.c)['recordings'][0]
    ok("send: the teacher still has both parts, Dev's file kept", [p['id'] for p in lc['parts']] == [p1, p2] and all(p['kept'] for p in lc['parts']), lc['parts'])
    path2 = part_path(w, p2)
    ok('send: Cece unsends', UNSEND(w, w.cece)['unsent'])
    ok("send: with the sent recording gone, Dev's deleted part goes and its file is queued",
       d.one('select count(*) from recording_part where id = :p', p=p2) == 0 and queued(w, path2) == 1)
    ok("send: Cece's part stays hers", order(w, w.cece) == [p1])
    # Also Sent: photos first, then the recording on the same work
    ph = PHOTOS(w, 2, e=w.eli, a=w.a); UPLOAD(w, ph['files']); PFINISH(w, ph['submission_id'], ph['files'], e=w.eli)
    PART(w, w.eli)
    s = SEND(w, w.eli)
    ok('send: beside photos, the recording joins the same work', s['ok'] and s['submission_id'] == ph['submission_id']
       and d.one('select count(*) from submission where enrollment_id = :e', e=w.eli) == 1, s)
    d.run("update assessment set due_date = current_date - 1 where id = :a", a=w.solo)
    PART(w, w.fay, a=w.solo)
    s = SEND(w, w.fay, a=w.solo)
    ok('send: after the due date: late', s['late'] and d.one('select is_late from submission where id = :s', s=s['submission_id']), s)
    ok('send: Fay sees it sent', REC(w, w.fay, a=w.solo)['status'] == 'sent')
    d.close()

# == unsend ==
def scen_unsend():
    w = world('unsend'); d = w.d
    ok('unsend: nothing sent: unsent false', UNSEND(w, w.cece) == {'ok': True, 'unsent': False})
    PART(w, w.cece); s = SEND(w, w.cece)
    u = UNSEND(w, w.dev)
    ok("unsend: a partner unsends: the work goes (it held nothing else)", u['unsent'] and d.one('select count(*) from submission') == 0, u)
    ok('unsend: twice: unsent false', UNSEND(w, w.dev)['unsent'] is False)
    ok('unsend: the parts stay, a draft again', REC(w, w.cece)['status'] == 'draft' and len(order(w, w.cece)) == 1)
    s = SEND(w, w.dev)
    T(d, "upsert_score(:e, :a, 3)", e=w.dev, a=w.a)
    ok("unsend: a level saved for a member: grading_started", UNSEND(w, w.cece)['error'] == 'grading_started'
       and REC(w, w.cece)['can_unsend'] is False)
    d.run('delete from score'); d.run('delete from grade_return')
    ok('unsend: with the level gone it may go again', REC(w, w.cece)['can_unsend'])
    T(d, "save_recording_comments(:s, :c::text::jsonb, null, gen_random_uuid())", s=s['submission_id'], c=J([{'id': 'a', 'at': 1000, 'text': 'Nice start'}]))
    ok('unsend: a comment at a moment: grading_started', UNSEND(w, w.cece)['error'] == 'grading_started')
    T(d, "save_recording_comments(:s, '[]'::jsonb, null, gen_random_uuid())", s=s['submission_id'])
    d.run("update assessment set due_date = current_date - 2, after_due = 'stop' where id = :a", a=w.a)
    ok('unsend: closed: work_closed', UNSEND(w, w.cece)['error'] == 'work_closed')
    d.run("update assessment set after_due = 'keep' where id = :a", a=w.a)
    ok('unsend: open again: unsent', UNSEND(w, w.cece)['unsent'])
    # photos kept
    ph = PHOTOS(w, 1, e=w.eli, a=w.a); UPLOAD(w, ph['files']); PFINISH(w, ph['submission_id'], ph['files'], e=w.eli)
    PART(w, w.eli); SEND(w, w.eli)
    u = UNSEND(w, w.eli)
    ok('unsend: work with photos keeps the photos', u['unsent'] and d.one('select count(*) from submission_file f join submission s on s.id = f.submission_id where s.enrollment_id = :e', e=w.eli) == 1
       and d.one('select count(*) from submission_recording') == 0, u)
    ok("unsend: the student's photo Unsend still works after", PUNSEND(w, e=w.eli, a=w.a)['unsent'])
    PART(w, w.fay, a=w.solo); s = SEND(w, w.fay, a=w.solo)
    d.run("update submission set sent_by = 'teacher', card_id = null where id = :s", s=s['submission_id'])
    u = UNSEND(w, w.fay, a=w.solo)
    ok("unsend: on work the teacher handed in, only the recording goes; the teacher's work stays", u['unsent']
       and d.one('select count(*) from submission where id = :s', s=s['submission_id']) == 1
       and d.one('select count(*) from submission_recording') == 0, u)
    ok('unsend: and the student can send their recording again, onto it', SEND(w, w.fay, a=w.solo)['submission_id'] == s['submission_id'])
    d.close()

# == feedback ==
def scen_feedback():
    w = world('feedback'); d = w.d
    PART(w, w.cece); s = SEND(w, w.cece)
    crit = d.one("insert into rubric (id, course_id, name) values (gen_random_uuid(), :c, 'Talk') returning id", c=w.c)
    k1 = d.one("insert into criterion (rubric_id, name, display_order) values (:r, 'Voice', 1) returning id", r=crit)
    d.run('update assessment set rubric_id = :r where id = :a', r=crit, a=w.a)
    T(d, "save_recording_comments(:s, :c::text::jsonb, null, gen_random_uuid())", s=s['submission_id'],
      c=J([{'id': 'a', 'at': 1500, 'crit': k1, 'text': 'Clear voice'}, {'id': 'b', 'at': 9000, 'crit': None, 'text': 'Good ending'}]))
    f = FEEDBACK(w, w.dev)
    ok('feedback: before return, nothing reaches the student', f['ok'] and f['returned'] is False and f['comments'] == [], f)
    # A level saved for Dev, then the piece returned to him (a level saved after a return takes the return back).
    d.run("insert into rubric_score (enrollment_id, assessment_id, criterion_id, value) values (:e, :a, :k, 3)", e=w.dev, a=w.a, k=k1)
    d.run("insert into grade_return (enrollment_id, assessment_id, is_draft, returned_at) values (:e, :a, false, now()) "
          "on conflict (enrollment_id, assessment_id) do update set is_draft = false, returned_at = now()", e=w.dev, a=w.a)
    f = FEEDBACK(w, w.dev)
    ok('feedback: returned to Dev: both comments, at their moments, and the criterion with his level', f['returned']
       and [c['at'] for c in f['comments']] == [1500, 9000] and f['criteria'] == [{'id': k1, 'name': 'Voice', 'level': 3, 'modifier': 0}], f)
    ok('feedback: not returned to Cece yet: nothing for her', FEEDBACK(w, w.cece)['returned'] is False)
    ok('feedback: rec says returned for Dev', REC(w, w.dev)['status'] == 'returned')
    d.run("insert into score (enrollment_id, assessment_id, status) values (:e, :a, 'NS') "
          "on conflict (enrollment_id, assessment_id) do update set status = 'NS'", e=w.dev, a=w.a)
    ok('feedback: Missing: nothing', FEEDBACK(w, w.dev)['returned'] is False)
    d.run("delete from score")
    d.run('update assessment set students_see_markup = false where id = :a', a=w.a)
    ok('feedback: Students See Mark Up off: nothing', FEEDBACK(w, w.dev)['returned'] is False)
    d.run('update assessment set students_see_markup = true where id = :a', a=w.a)
    d.run("update course set return_grades = 'on_save' where id = :c", c=w.c)
    ok('feedback: a class that returns at once: Cece reads them now', FEEDBACK(w, w.cece)['returned'] and len(FEEDBACK(w, w.cece)['comments']) == 2)
    ok("feedback: another group's student reads nothing of it", FEEDBACK(w, w.eli)['comments'] == [])
    d.close()

# == link ==
def scen_link():
    w = world('link'); d = w.d
    ok('link: a piece that takes no link: not_taking_work', LINK(w, w.cece, 'https://example.com/a', a=w.a)['error'] == 'not_taking_work')
    for bad in ('http://example.com/talk', 'ftp://example.com/a', 'https://exa mple.com', 'javascript:alert(1)', 'https://' + 'a' * 1995, 'https://x'):
        ok('link: %r is 22023' % bad[:30], code(lambda: LINK(w, w.cece, bad)) == '22023')
    req = nid()
    l = LINK(w, w.cece, '  https://example.com/talk  ', req=req)
    ok('link: sent: new work holding the link, trimmed', l['ok'] and l['url'] == 'https://example.com/talk'
       and d.one('select count(*) from submission where enrollment_id = :e', e=w.cece) == 1, l)
    ok('link: the same request: replayed', LINK(w, w.cece, 'https://other.example', req=req)['replayed'])
    l2 = LINK(w, w.cece, 'https://example.com/better')
    ok('link: a second link replaces the first on the same work', l2['submission_id'] == l['submission_id']
       and d.one('select url from submission_link') == 'https://example.com/better')
    ok('link: rec shows it', REC(w, w.cece, a=w.linkp)['link']['url'] == 'https://example.com/better')
    ok('link: the teacher lists it', T(d, 'list_course_recordings(:c)', c=w.c)['links'][0]['url'] == 'https://example.com/better')
    ok('link: Unsend takes it back', UNSEND(w, w.cece, a=w.linkp)['unsent'] and d.one('select count(*) from submission_link') == 0
       and d.one('select count(*) from submission') == 0)
    d.close()

# == teacher ==
def scen_teacher():
    w = world('teacher'); d = w.d
    PART(w, w.cece); s = SEND(w, w.cece); sub = s['submission_id']
    lc = T(d, 'list_course_recordings(:c)', c=w.c)
    ok('teacher: the list: one recording, its two settings rows and more', len(lc['recordings']) == 1 and lc['recordings'][0]['submission_id'] == sub
       and lc['bucket'] == 'student-audio' and {x['assessment_id'] for x in lc['settings']} >= {w.a, w.solo, w.linkp}, lc)
    ok("teacher: B cannot list A's class (P0002)", code(lambda: T(d, 'list_course_recordings(:c)', B, c=w.c)) == 'P0002')
    ok('teacher: signed out (PT401)', code(lambda: T(d, 'list_course_recordings(:c)', '', c=w.c)) == 'PT401')
    key = nid()
    c1 = T(d, "save_recording_comments(:s, :c::text::jsonb, 0, :k)", s=sub, c=J([{'id': 'a', 'at': 10, 'text': 'One'}]), k=key)
    ok('teacher: comments saved: rev 1', c1 == {'result': 'saved', 'submission_id': sub, 'rev': 1}, c1)
    ok('teacher: the same key replays', T(d, "save_recording_comments(:s, '[]'::jsonb, 0, :k)", s=sub, k=key) == c1
       and T(d, 'list_course_recordings(:c)', c=w.c)['recordings'][0]['comments'] == [{'id': 'a', 'at': 10, 'crit': None, 'text': 'One'}])
    ch = T(d, "save_recording_comments(:s, '[]'::jsonb, 0, gen_random_uuid())", s=sub)
    ok('teacher: a stale rev: changed, nothing saved', ch['result'] == 'changed' and ch['rev'] == 1, ch)
    for label, lst in (('a missing id', [{'at': 1, 'text': 'x'}]), ('a twice id', [{'id': 'a', 'at': 1, 'text': 'x'}, {'id': 'a', 'at': 2, 'text': 'y'}]),
                       ('a negative moment', [{'id': 'a', 'at': -1, 'text': 'x'}]), ('a blank text', [{'id': 'a', 'at': 1, 'text': '  '}]),
                       ('a criterion that is not an id', [{'id': 'a', 'at': 1, 'crit': 'Voice', 'text': 'x'}]),
                       ('301 comments', [{'id': str(i), 'at': i, 'text': 'x'} for i in range(301)]), ('2,001 characters', [{'id': 'a', 'at': 1, 'text': 'x' * 2001}])):
        ok('teacher: comments with %s are 22023' % label, code(lambda: T(d, "save_recording_comments(:s, :c::text::jsonb, null, null)", s=sub, c=J(lst))) == '22023')
    ok("teacher: B cannot save comments on A's (P0002)", code(lambda: T(d, "save_recording_comments(:s, '[]'::jsonb, null, null)", B, s=sub)) == 'P0002')
    tr = {'lang': 'en', 'lines': [{'at': 0, 'part': 'p1', 'text': 'Made here'}], 'by': 'teacher'}
    ok('teacher: a transcript saved', T(d, "save_recording_transcript(:s, :t::text::jsonb, gen_random_uuid())", s=sub, t=J(tr))['result'] == 'saved')
    tt = T(d, 'list_course_recordings(:c)', c=w.c)['recordings'][0]['teacher_transcript']
    ok("teacher: the list has it, by the teacher; the students' page never does", tt['by'] == 'teacher' and tt['lines'][0]['text'] == 'Made here'
       and 'Made here' not in json.dumps(REC(w, w.cece)), tt)
    ok('teacher: a bad transcript is 22023', code(lambda: T(d, "save_recording_transcript(:s, '{\"lines\": 1}'::jsonb, null)", s=sub)) == '22023')
    ok('teacher: null deletes it', T(d, "save_recording_transcript(:s, null, null)", s=sub)['result'] == 'deleted'
       and d.one('select count(*) from recording_transcript') == 0)
    ok("teacher: B cannot save a transcript on A's (P0002)", code(lambda: T(d, "save_recording_transcript(:s, null, null)", B, s=sub)) == 'P0002')
    # settings
    k = nid()
    r = T(d, "set_assessment_recording(:a, :p::text::jsonb, :k)", a=w.essay, p=J({'takes_recording': True, 'recording_minutes': 5, 'recording_minutes_per': 'each'}), k=k)
    ok('teacher: settings saved', r['takes_recording'] and r['recording_minutes'] == 5 and r['recording_minutes_per'] == 'each' and r['students_send'] == 'photos', r)
    ok('teacher: the same key replays', T(d, "set_assessment_recording(:a, '{}'::jsonb, :k)", a=w.essay, k=k) == r)
    d.run("update assessment set students_send = 'nothing', takes_recording = false, takes_link = false where id = :a", a=w.none)
    r = T(d, "set_assessment_recording(:a, '{\"takes_link\": true}'::jsonb, null)", a=w.none)
    ok('teacher: a link turned on for a piece that took no work: it now takes Photos or PDFs', r['takes_link'] and r['students_send'] == 'photos_files', r)
    r = T(d, "set_assessment_recording(:a, '{\"self_groups\": \"ok\", \"self_group_max\": 4, \"recording_minutes\": null}'::jsonb, null)", a=w.essay)
    ok('teacher: self groups and a null', r['self_groups'] == 'ok' and r['self_group_max'] == 4 and r['recording_minutes'] is None, r)
    for label, p in (('an unknown key', {'colour': 1}), ('minutes 0', {'recording_minutes': 0}), ('minutes 601', {'recording_minutes': 601}),
                     ('minutes 1.5', {'recording_minutes': 1.5}), ('minutes as text', {'recording_minutes': '5'}), ('per some', {'recording_minutes_per': 'some'}),
                     ('takes_recording as text', {'takes_recording': 'yes'}), ('self groups maybe', {'self_groups': 'maybe'}), ('a group of 1', {'self_group_max': 1}),
                     ('a list', [])):
        ok('teacher: settings with %s are 22023' % label, code(lambda: T(d, "set_assessment_recording(:a, :p::text::jsonb, null)", a=w.essay, p=J(p))) == '22023')
    sw = {x['id']: x for x in T(d, 'list_course_submissions(:c)', c=w.c)['assessments']}
    ok("teacher: the class's Student Work answers carry the six settings", sw[w.essay]['self_groups'] == 'ok'
       and sw[w.essay]['takes_recording'] is True and sw[w.essay]['recording_minutes_per'] == 'each'
       and set(sw[w.essay]) >= {'takes_link', 'recording_minutes', 'self_group_max'}, sw[w.essay])
    ok("teacher: B cannot change A's piece (P0002)", code(lambda: T(d, "set_assessment_recording(:a, '{}'::jsonb, null)", B, a=w.essay)) == 'P0002')
    e = err(lambda: d.role('anon', "select set_assessment_recording(:a, '{}'::jsonb, null)", a=w.essay))
    ok('teacher: a visitor cannot call it (42501)', e and e[1] == '42501', e)
    d.close()

# == isolation ==
def scen_isolation():
    w = world('isolation'); d = w.d
    p1 = PART(w, w.cece); draft = PART(w, w.fay, a=w.solo)
    s = SEND(w, w.cece)
    ok("isolation: B's student reaches no part of A's", UPDATE(w, w.bea, p1, {'name': 'x'})['error'] == 'not_found'
       and MOVE(w, w.bea, p1, None)['error'] == 'not_found' and DELETE(w, w.bea, p1)['error'] == 'not_found'
       and FINISH(w, w.bea, p1)['error'] == 'gone')
    ok("isolation: B's student cannot open A's piece", REC(w, w.bea)['error'] == 'not_found' and LINKS(w, w.bea)['error'] == 'not_found'
       and SEND(w, w.bea)['error'] == 'not_found' and UNSEND(w, w.bea)['error'] == 'not_found')
    ok("isolation: a class's other student cannot read the group's files", LINKS(w, w.fay)['parts'] == [])
    for role, uid in (('authenticated', A), ('anon', None)):
        for t in TABLES:
            e = err(lambda: d.role(role, 'select count(*) from %s' % t, uid))
            ok('isolation: %s cannot read %s' % (role, t), e and e[1] == '42501', e)
        e = err(lambda: d.role(role, "select student_submit.rec_list('x', :e, 'ip')", uid, e=w.cece))
        ok('isolation: %s cannot call a student route' % role, e and e[1] == '42501', e)
    e = err(lambda: d.role('service_role', 'select count(*) from public.recording_part'))
    ok('isolation: the service role reads the tables only through the functions', e and e[1] == '42501', e)
    e = err(lambda: d.role('service_role', "select student_submit._rec_members(:a, :e)", a=w.a, e=w.cece))
    ok('isolation: the service role cannot call a helper', e and e[1] == '42501', e)
    sent_path = part_path(w, p1); draft_path = part_path(w, draft)
    STORE_ROWS = d.all("select name from storage.objects where bucket_id = 'student-audio'")
    def sees(role, uid, path):
        try:
            return d.role(role, "select count(*) from storage.objects where bucket_id = 'student-audio' and name = :n", uid, n=path)[0][0]
        except Exception as x:
            return 'refused'
    ok("isolation: teacher A reads the sent part's file", sees('authenticated', A, sent_path) == 1)
    ok("isolation: teacher A does not read a draft's file", sees('authenticated', A, draft_path) == 0)
    ok("isolation: teacher B reads neither", sees('authenticated', B, sent_path) == 0 and sees('authenticated', B, draft_path) == 0)
    ok('isolation: a visitor reads nothing', sees('anon', None, sent_path) in (0, 'refused'))
    for role, uid in (('authenticated', A), ('anon', None)):
        e = err(lambda: d.role(role, "insert into storage.objects (bucket_id, name) values ('student-audio', :n)", uid, n=w.c + '/x'))
        ok('isolation: %s cannot put a file in the bucket' % role, e is not None, e)
    ok('isolation: the files stored are the two parts', len(STORE_ROWS) == 2)
    d.close()

# == removal ==
def scen_removal():
    w = world('removal'); d = w.d
    pc = PART(w, w.cece); pd = PART(w, w.dev); pf = PART(w, w.fay, a=w.solo); pe = PART(w, w.eli)
    paths = {p: part_path(w, p) for p in (pc, pd, pf, pe)}
    used = d.one('select (_work_class_full(:c, \'[{"bytes": 5368709120, "thumb_bytes": 0}]\'::jsonb)->>\'bytes\')::bigint', c=w.c)
    ok("removal: the class's bytes count its recordings", used == 4 * 400000, used)
    d.run('delete from enrollment where id = :e', e=w.fay)
    ok("removal: a student deleted: their part goes, its file queued", queued(w, paths[pf]) == 1)
    s = SEND(w, w.cece)
    x = T(d, 'delete_submission(:s, gen_random_uuid())', s=s['submission_id'])
    ok("removal: the teacher's Delete of the work: the recording goes, the parts stay the students'", x['deleted']
       and d.one('select count(*) from submission_recording') == 0 and len(order(w, w.cece)) == 2, x)
    d.run('delete from assessment where id = :a', a=w.a)
    ok("removal: the piece deleted: its parts go, their files queued", queued(w, paths[pc]) == 1 and queued(w, paths[pd]) == 1 and queued(w, paths[pe]) == 1)
    p2 = PART(w, w.cece, a=w.solo); path2 = part_path(w, p2)
    d.run("update recording_part set created_at = now() - interval '400 days' where id = :p", p=p2)
    d.run("insert into course_opened (course_id, last_opened_at) values (:c, now() - interval '400 days') "
          "on conflict (course_id) do update set last_opened_at = excluded.last_opened_at", c=w.c)
    d.run("update course set created_at = now() - interval '500 days' where id = :c", c=w.c)
    d.one('select _photo_keep_class(:c, now())', c=w.c)
    ok('removal: a class not opened for 365 days: its parts go, their files queued', queued(w, path2) == 1
       and d.one('select count(*) from recording_part where course_id = :c', c=w.c) == 0)
    p3 = PART(w, w.cece, a=w.solo); path3 = part_path(w, p3)
    d.run('update course set created_at = now() where id = :c', c=w.c)
    src = d.one("select pg_get_functiondef('public.photo_lifecycle_nightly()'::regprocedure)")
    ok('removal: the nightly run visits every class with a part', 'from public.recording_part p' in src)
    d.run('delete from course where id = :c', c=w.c)
    ok('removal: the class deleted: its parts go, their files queued', queued(w, path3) == 1)
    items = S(d, 'student_submit.removal_batch(100)')['items']
    ok("removal: the removal worker is handed them in the bucket student-audio", {i['path'] for i in items if i['bucket'] == 'student-audio'} >= {path2, path3})
    d.close()

# == race ==
def scen_race():
    w = world('race'); d = w.d
    errors = []; slow = []
    def run(fn, label):
        c = Db.__new__(Db); c.name = d.name; c.c = d.other(); c.in_tx = False
        ww = audio.W(); ww.d = c; ww.tok = w.tok; ww.a = w.a; ww.solo = w.solo
        t0 = time.time()
        try: fn(ww)
        except Exception as x: errors.append((label, str(x)[:200]))
        if time.time() - t0 > 20: slow.append(label)
        c.c.close()
    for i in range(20):
        d.run('delete from submission'); d.run('delete from recording_part')
        ps = [PART(w, e) for e in (w.cece, w.dev, w.cece, w.dev)]
        import random
        jobs = [
            (lambda ww: [MOVE(ww, w.cece, random.choice(ps), random.choice(ps + [None])) for _ in range(4)], 'cece moves'),
            (lambda ww: [MOVE(ww, w.dev, random.choice(ps), random.choice(ps + [None])) for _ in range(4)], 'dev moves'),
            (lambda ww: (SEND(ww, w.cece), UNSEND(ww, w.cece), SEND(ww, w.cece)), 'cece sends'),
            (lambda ww: (SEND(ww, w.dev), UPDATE(ww, w.dev, ps[1], {'name': 'Round %d' % i})), 'dev sends'),
            (lambda ww: PART(ww, w.fay, a=w.solo), 'fay records'),
        ]
        ts = [threading.Thread(target=run, args=job) for job in jobs]
        [t.start() for t in ts]; [t.join(40) for t in ts]
        pos = d.all('select position from recording_part where assessment_id = :a order by position', a=w.a)
        if sorted(order(w, w.cece)) != sorted(ps): errors.append(('order', i))
        if len({p[0] for p in pos}) != len(pos): errors.append(('positions', i, pos))
        n = d.one('select count(*) from submission_recording')
        if n > 1: errors.append(('two sent', i, n))
        if n == 1 and json.loads(d.one('select parts::text from submission_recording'))[0]['id'] not in ps: errors.append(('snapshot', i))
    ok('race: two members moving, sending and unsending at once, and a third recording, twenty rounds: no error, nothing stuck, one order, at most one sent',
       not errors and not slow, (errors[:3], slow))
    d.close()

# == apply ==
EXPECTED = ('_assessment_work_json', 'rec', 'recording', 'audio', '_work_drop_expired', '_photo_keep_class', '_work_class_full', 'photo_lifecycle_nightly',
            'write_log', 'takes_recording', 'recording_minutes', 'takes_link', 'self_group', 'submission_link', 'student-audio')
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    r = d.file(FPS)
    ok('apply: the fingerprints file has no rows before', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(PRE)
    ok('apply: the precheck has only its two count rows', r == 'ok' and len(d.rows) == 2 and all(x[0].startswith('count:') for x in d.rows), d.rows)
    before = catalog(d.c)
    r = apply_all(d); after = catalog(d.c)
    ok('apply: all three apply', r == 'ok', r)
    gone, new = differences(before, after)
    counts = lambda l: l.startswith(('depends ', 'comments ', 'internal triggers '))
    odd = [l for l in gone + new if not counts(l) and not any(x in l for x in EXPECTED)]
    ok('apply: only what the headers name changes', not odd, odd[:5])
    r = apply_all(d)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == after, r)
    r = d.file(POST)
    ok('apply: the postcheck: every row ok', r == 'ok' and d.rows and all(x[1] is True for x in d.rows), [x for x in d.rows if x[1] is not True])
    texts = [text_of(f) for f in FILES]
    ok('apply: plain ASCII, no backslash', all(all(ord(ch) < 128 for ch in t) and '\\' not in t for t in texts))
    d.close()
    # each guard stops with nothing changed
    def stopped(tag, setup, f=0, label=''):
        w = world(tag, with_file=False); d = w.d
        if f: assert apply_all_upto(d, f) == 'ok'
        d.run(setup); mid = catalog(d.c)
        r = d.file(FILES[f])
        ok('apply: %s: stopped, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == mid, r)
        d.close()
    stopped('g1', "create or replace function public._work_hold() returns interval language sql stable set search_path to 'public', 'pg_temp' as $f$ select interval '3 hours' $f$",
            label='a relied function not as tested')
    stopped('g2', "insert into storage.buckets (id, name, public) values ('student-audio', 'student-audio', true)", label='a public bucket of that name')
    stopped('g3', "alter table public.assessment add column takes_link boolean", label='one of the six settings already there')
    stopped('g4', "create table public.submission_link (x int)", label='one of the tables already there')
    stopped('g5', "create function student_submit.rec_send(int) returns int language sql as $f$ select 1 $f$", f=1, label='a rec function with other arguments')
    stopped('g6', "create function public.list_course_recordings(int) returns int language sql as $f$ select 1 $f$", f=2, label='a teacher function with other arguments')
    # The teams file (2026120103) adds self_groups and self_group_max the same way: either order gives one catalog.
    TEAMS = ["alter table public.assessment add column if not exists self_groups text not null default 'no'",
             "alter table public.assessment add column if not exists self_group_max integer",
             "do $s$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_self_groups_check') then "
             "alter table public.assessment add constraint assessment_self_groups_check check (self_groups in ('no', 'yes', 'ok')); end if; "
             "if not exists (select 1 from pg_constraint where conrelid = 'public.assessment'::regclass and conname = 'assessment_self_group_max_check') then "
             "alter table public.assessment add constraint assessment_self_group_max_check check (self_group_max is null or self_group_max between 2 and 99); end if; end $s$"]
    w = world('teams_first', with_file=False); d = w.d
    for s in TEAMS: d.run(s)
    r = apply_all(d); first = catalog(d.c)
    ok("apply: after the teams file's two columns, the files apply", r == 'ok', r)
    d.close()
    w = world('teams_after', with_file=False); d = w.d
    apply_all(d)
    for s in TEAMS: d.run(s)
    # The columns' places on the table follow the order the two files ran in; nothing reads them.
    place = lambda lines: sorted(re.sub(r'\{pg_attver=\d+\}', '', re.sub(r'^(column public\.assessment \| )\d+ \| ', r'\1', l))
                                 for l in lines if 'cron.job' not in l)
    ok('apply: the teams file after these: the same catalog either way, but for the columns\' places',
       place(first) == place(catalog(d.c)), [x for x in place(catalog(d.c)) if x not in place(first)][:3])
    d.close()
    # the photo routes answer as before
    w = world('released'); d = w.d
    ph = sw_photos(w, w.cece, w.essay)
    ok('apply: a photo send and its Unsend answer as before', ph and PUNSEND(w, e=w.cece, a=w.essay)['unsent'])
    d.close()

def apply_all_upto(d, n):
    for f in FILES[:n]:
        r = d.file(f)
        if r != 'ok': return r
    return 'ok'
def sw_photos(w, e, a):
    r = PHOTOS(w, 1, e=e, a=a); UPLOAD(w, r['files'])
    return PFINISH(w, r['submission_id'], r['files'], e=e)['ok']

# == undo ==
def part0(): return text_of(UNDO).split('-- PART 0 begins')[1].split('-- PART 0 ends')[0]
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    before = catalog(d.c)
    apply_all(d); settings(w)
    PART(w, w.cece)
    r = d.statements(split(part0()))
    ok('undo: PART 0 applies', r == 'ok', r)
    e = err(lambda: REC(w, w.cece))
    ok('undo: after PART 0 a route is refused', e and e[1] == '42501', e)
    e = err(lambda: T(d, 'list_course_recordings(:c)', c=w.c))
    ok("undo: and the teacher's calls", e and e[1] == '42501', e)
    ok('undo: photo sends still work', sw_photos(w, w.cece, w.essay))
    mid = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: the full removal refuses while a part is kept, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    d.run('delete from recording_part')
    r = d.file(UNDO)
    ok('undo: and while a setting is on', r.startswith('STOPPED') and 'setting' in r, r)
    d.run('update assessment set takes_recording = false, takes_link = false')
    d.run("insert into student_submit.write_log (card_id, kind) select card_id, 'recording' from student_submit.device_session_enrollment limit 1")
    r = d.file(UNDO)
    gone, new = differences(before, catalog(d.c))
    # PostgreSQL keeps a slot for each dropped column (nothing reads it); the six settings leave six on assessment.
    slots = lambda l: l.startswith('dropped columns public.assessment')
    ok('undo: the catalog is as before the files', r == 'ok' and not [l for l in gone + new if not slots(l)], (r, gone[:3], new[:3]))
    ok('undo: the photo work stays', d.one("select count(*) from submission where state = 'sent'") == 1)
    ok('undo: a second run changes nothing', d.file(UNDO) == 'ok' and not [l for l in sum(differences(before, catalog(d.c)), []) if not slots(l)])
    ok('undo: the files again', apply_all(d) == 'ok')
    d.close()

# == review: the fixes from the independent review, and Sent Again ==
def scen_review():
    w = world('review'); d = w.d
    # 1. Deleting the student who pressed Send keeps a recording on a partner's work, with the teacher's comments.
    d.run('update assessment set takes_link = true where id = :a', a=w.a)
    l = LINK(w, w.cece, 'https://example.com/our-talk', a=w.a)
    PART(w, w.dev); s = SEND(w, w.dev)
    ok("review: Dev's recording goes on Cece's work, the group's", s['submission_id'] == l['submission_id'], (s, l))
    T(d, "save_recording_comments(:s, :c::text::jsonb, null, gen_random_uuid())", s=s['submission_id'], c=J([{'id': 'a', 'at': 1, 'text': 'Kept'}]))
    d.run('delete from enrollment where id = :e', e=w.dev)
    ok("review: Dev deleted: the recording on Cece's work stays, with the teacher's comments, its sender null",
       d.all('select sent_by from submission_recording where submission_id = :s', s=s['submission_id']) == [[None]]
       and d.one('select count(*) from recording_comments') == 1 and d.one('select count(*) from submission_link') == 1)
    # 2. Parts uploading do not fill the class; each student has their own limits.
    d.run("update assessment set collab_mode = 'none', group_work = 'each' where id = :a", a=w.a)
    for i in range(3): START(w, w.eli, a=w.solo, bytes_=104857600)
    ok('review: a 4th part uploading at once: too_many_uploading', START(w, w.eli, a=w.solo)['error'] == 'too_many_uploading')
    ok('review: parts uploading do not count against the class', d.one("select _work_class_full(:c, '[]'::jsonb)", c=w.c) is None
       and d.one("select (_work_class_full(:c, '[{\"bytes\": 5368709121, \"thumb_bytes\": 0}]'::jsonb)->>'bytes')::bigint", c=w.c) < 104857600)
    d.run("update recording_part set status = 'ready', bytes = declared_bytes, ready_at = now() where enrollment_id = :e", e=w.eli)
    d.run("""insert into recording_part (id, course_id, assessment_id, enrollment_id, position, ms, keep, speakers, mime, declared_bytes,
                                         bytes, status, path, request_id, ready_at)
             select x.id, :c::uuid, :a::uuid, :e::uuid, 10 + x.n, 1000, '[[0,1000]]', array[:e::uuid], 'audio/webm', 104857600, 104857600, 'ready',
                    :c::text || '/' || :a::text || '/' || :e::text || '/' || x.id, gen_random_uuid(), now()
               from (select g as n, gen_random_uuid() as id from generate_series(1, 7) g) x""", c=w.c, a=w.solo, e=w.eli)
    r = START(w, w.eli, a=w.solo, bytes_=104857600)
    ok("review: over 1 GB started in an hour: too_many, with when to try again", r['error'] == 'too_many' and r['retry_after_s'] > 0, r)
    ph = PHOTOS(w, 1, e=w.fay, a=w.essay)
    ok("review: a photo send in the same class still starts", ph['ok'], ph)
    # 3. The logs say when parts go.
    d.run('delete from recording_part where enrollment_id = :e', e=w.eli)
    st = START(w, w.fay, a=w.solo)
    d.run("update recording_part set created_at = now() - interval '3 hours' where id = :p", p=st['part_id'])
    ok("review: the expiry's count includes a part it deleted", d.one('select _work_drop_expired(:c)', c=w.c) >= 1)
    pid = PART(w, w.fay, a=w.solo)
    d.run("update recording_part set created_at = now() - interval '400 days' where id = :p", p=pid)
    d.run("insert into course_opened (course_id, last_opened_at) values (:c, now() - interval '400 days') "
          "on conflict (course_id) do update set last_opened_at = excluded.last_opened_at", c=w.c)
    d.run("update course set created_at = now() - interval '500 days' where id = :c", c=w.c)
    d.one('select _photo_keep_class(:c, now())', c=w.c)
    ok('review: Keep Photos Until logs the parts it took', d.one("select n from photo_check_log where course_id = :c and detail ? 'recording_parts'", c=w.c) == 1)
    d.run('update course set created_at = now() where id = :c', c=w.c)
    d.run('delete from course_opened where course_id = :c', c=w.c)
    # 5. Closed: no rename or move; delete still works.
    p1 = PART(w, w.fay, a=w.solo); p2 = PART(w, w.fay, a=w.solo)
    d.run("update assessment set due_date = current_date - 2, after_due = 'stop' where id = :a", a=w.solo)
    ok('review: closed: rename is work_closed', UPDATE(w, w.fay, p1, {'name': 'x'})['error'] == 'work_closed')
    ok('review: closed: move is work_closed', MOVE(w, w.fay, p2, p1)['error'] == 'work_closed')
    ok('review: closed: the student may still delete their own part', DELETE(w, w.fay, p2)['deleted'])
    d.run("update assessment set after_due = 'keep' where id = :a", a=w.solo)
    d.close()

def scen_again():
    """Sent Again: returned for revision, the group changes its parts and sends again."""
    w = world('again'); d = w.d
    p1 = PART(w, w.cece, name='One'); p2 = PART(w, w.dev, name='Two')
    s1 = SEND(w, w.cece)
    ok('again: while sent, a change is refused', UPDATE(w, w.cece, p1, {'name': 'x'})['error'] == 'already_sent')
    d.run("insert into revision_request (course_id, assessment_id, enrollment_id, state, what_to_fix, keep_grade, first_submission_id, "
          "first_version, created_by, revise_by) values (:c, :a, :e, 'open', 'Say more about the ending', true, :s, 1, :t, current_date + 3)",
          c=w.c, a=w.a, e=w.cece, s=s1['submission_id'], t=A)
    r = REC(w, w.cece)
    ok("again: rec says revise, with the last day and what to fix", r['status'] == 'revise'
       and r['revise']['what_to_fix'] == 'Say more about the ending' and r['revise']['revise_by'], r.get('revise'))
    ok('again: the parts may change now', UPDATE(w, w.dev, p2, {'name': 'Two, again'})['ok'])
    ok("again: Cece deletes her part; the first sending still names it, so it is kept, hidden", DELETE(w, w.cece, p1)['deleted']
       and d.one('select removed_at is not null from recording_part where id = :p', p=p1))
    p3 = PART(w, w.cece, name='Three')
    s2 = SEND(w, w.cece)
    rows = d.all("select version from submission where enrollment_id = :e and assessment_id = :a and state = 'sent' order by version", e=w.cece, a=w.a)
    ok('again: sent again: version 2, a new submission; version 1 kept', s2['ok'] and rows == [[1], [2]] and s2['submission_id'] != s1['submission_id'], (s2, rows))
    snap = [x['id'] for x in json.loads(d.one('select parts::text from submission_recording where submission_id = :s', s=s2['submission_id']))]
    ok('again: the new snapshot: the parts as they are now', snap == [p2, p3], snap)
    ok('again: the first snapshot is unchanged', [x['id'] for x in json.loads(d.one('select parts::text from submission_recording where submission_id = :s', s=s1['submission_id']))] == [p1, p2])
    ok('again: the revision request knows it is in', d.one("select revision_in_at is not null from revision_request where enrollment_id = :e", e=w.cece))
    ok('again: rec says sent; changes held again', REC(w, w.cece)['status'] == 'sent' and UPDATE(w, w.dev, p2, {'name': 'x'})['error'] == 'already_sent')
    lc = [x for x in T(d, 'list_course_recordings(:c)', c=w.c)['recordings'] if x['submission_id'] == s2['submission_id']][0]
    ok("again: the teacher's list: version 2 with the first sending to compare", lc['version'] == 2 and lc['first']['submission_id'] == s1['submission_id']
       and [p['id'] for p in lc['first']['parts']] == [p1, p2] and all(p['kept'] for p in lc['first']['parts']), lc.get('first'))
    ok('again: a second Send is already_sent', SEND(w, w.dev)['error'] == 'already_sent')
    u = UNSEND(w, w.dev)
    ok('again: Unsend of the version sent again: it goes, the revision is open again', u['unsent']
       and d.one("select count(*) from submission where state = 'sent'") == 1 and REC(w, w.cece)['status'] == 'revise', u)
    s3 = SEND(w, w.cece)
    T(d, "save_recording_comments(:s, :c::text::jsonb, null, gen_random_uuid())", s=s3['submission_id'], c=J([{'id': 'a', 'at': 1, 'text': 'Better'}]))
    ok('again: a comment on the version sent again: no Unsend', UNSEND(w, w.cece)['error'] == 'grading_started')
    d.close()

def scen_marks():
    w = world('marks'); d = w.d
    PART(w, w.cece); s = SEND(w, w.cece)
    k = d.one("insert into rubric (id, course_id, name) values (gen_random_uuid(), :c, 'Talk') returning id", c=w.c)
    crit = d.one("insert into criterion (rubric_id, name, display_order) values (:r, 'Voice', 1) returning id", r=k)
    d.run('update assessment set rubric_id = :r where id = :a', r=k, a=w.a)
    ok('marks: an empty comment is 22023', code(lambda: T(d, "save_recording_comments(:s, :c::text::jsonb, null, null)", s=s['submission_id'],
                                                         c=J([{'id': 'c1', 'at': 1, 'crit': crit, 'text': ''}]))) == '22023')
    T(d, "save_recording_comments(:s, :c::text::jsonb, null, null)", s=s['submission_id'],
      c=J([{'id': 'mk-1', 'at': 4200, 'crit': crit, 'text': ''}, {'id': 'c1', 'at': 9000, 'crit': None, 'text': 'Clear'}]))
    d.run("update course set return_grades = 'on_save' where id = :c", c=w.c)
    f = FEEDBACK(w, w.cece)
    ok('marks: a mark (mk-, no words) is kept and reaches the student marked', [(c['id'], c['mark'], c['text']) for c in f['comments']]
       == [('mk-1', True, ''), ('c1', False, 'Clear')] and f['criteria'][0]['id'] == crit, f)
    d.close()

SCENARIOS = {'review': scen_review, 'again': scen_again, 'marks': scen_marks, 'parts': scen_parts, 'group': scen_group, 'send': scen_send, 'unsend': scen_unsend, 'feedback': scen_feedback,
             'link': scen_link, 'teacher': scen_teacher, 'isolation': scen_isolation, 'removal': scen_removal, 'race': scen_race,
             'apply': scen_apply, 'undo': scen_undo}
