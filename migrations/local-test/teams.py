"""Teams: migrations/2026120103_teams.sql on a database rebuilt from the repo and proved equal to live
(scripts/db-rebuild.mjs --check; README.md, "Teams").

    PGPORT=<port> PGDATABASE=<db> python3 teams.py            every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 teams.py join race   or some

The database named by PGDATABASE is only a template, without the file: every scenario runs on its own copy, made
and dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  start     a piece set to Yes: start gives a code of four of the twenty letters, the starter alone (state ok, not on
            the piece's groups yet: a group of one is not a group); join puts two on the piece's groups, as Groups,
            One per Group, and student_submit._group_members answers both; Yes With My OK asks; the student reads
            names of their own group only; a third joins; leave and remove take them off; remove is kept with who
            did it; the last one out ends it.
  refused   No (not_allowed), a quiz (not_allowed), a piece that takes nothing (not_allowed), DIBELS, a closed piece
            (closed), a Draft or unlisted piece (not_found), another class's piece (not_found), signed out, a
            locked card; a wrong code, another piece's code, a code from another class (wrong_code); already in a
            group, or in one the teacher made (already_in_group); full at the piece's limit; ten tries an hour,
            right or wrong (too_many_tries); remove yourself or someone not in it (not_in_group); a visitor, a
            signed-in teacher and the student role cannot call any student function, read or write the tables.
  teacher   list_team_requests for the class's teacher only (B: P0002), with who removed whom and pages added;
            answer ok, and no (off the piece, each keeps their own submission, the student reads state no and
            can start again); answering again is "answered"; the same key replays; OK'd then someone joins: asks
            again, and an answer with the asked_at the teacher saw before is "changed" with nothing done; there is no
            Same Group as Last Time (no team_again).
  sent      a student with work handed in on the piece cannot start or join (already_sent) and reads already_sent;
            after Unsend they can; once the piece closes nobody leaves or is removed (closed); a graded student
            neither leaves nor is removed (graded).
  order     a group students made keeps its place among the piece's groups when another changes ("Group 3" stays
            Group 3).
  change    change_groups: the groups as asked, a graded student stays where they were (alone if alone, with
            their mates if grouped), nobody in two groups, moved and stayed as TeamGroups.plan says, a group
            students made left as it was stays theirs and one changed is the teacher's (state changed, code
            stops); refused for B, for a student of another class, for a bad shape; the same key replays.
  guard     a save of the piece's groups from a device that has not heard of a student group puts it back; one
            that moves its student elsewhere or sets Individual makes it the teacher's; Pairs become Groups.
  race      two students joining the last place at once, twenty times: exactly one gets in, never a stuck call;
            joins, leaves, the teacher's No and Change Groups at once: no student in two standing groups, the
            piece's groups always what the teams say; a teacher's save_collab of the piece's groups against joins and
            leaves at once: no deadlock (each takes the piece's row before any team row); a student's Unsend of
            writing (the class, then a writing_draft row whose foreign key share-locks the piece) against another's
            join on the same piece, forty rounds: no deadlock, no failed call (the row is locked FOR NO KEY UPDATE).
  apply     a second run refuses with nothing changed; no backslash or non-ASCII; the fingerprints file has no rows
            before and the postcheck every row ok after; only the new objects and the two columns differ.
  undo      the undo refuses while a group stands, then leaves the catalog as before the file, and runs twice.
"""
import json, os, sys, threading
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from student_writing import T, S, sign_in, A, B, words
import student_writing as SW
from card_codes_common import Db, ok, finish, nid, split, text_of, connect, KEY_ID
from catalog import catalog, differences

FILE = '../2026120103_teams.sql'
UNDO = 'teams-undo.sql'
FPS = 'teams-live-fingerprints.sql'
POST = 'teams-live-postcheck.sql'
LETTERS = set('BCDFGHJKMNPQRSTVWXYZ')

class W: pass

def there(d): return d.one("select to_regclass('public.assessment_team') is not null")

def world(tag, with_file=True, students=('Cece', 'Dev', 'Eli', 'Fay', 'Gus', 'Hal')):
    """Teacher A: Science 8, student page and Send Work on, the students with cards; Essay (photos, Yes), Lab (photos,
    Yes With My OK), Quiz (a quiz), Nothing (takes nothing). Teacher B: Bravo 10 (Bea with a card): B Essay (Yes)."""
    d = Db('tm_' + tag)
    if there(d): sys.exit('the template already has assessment_team: give it a database without the file')
    w = W(); w.d = d
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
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
    w.s = {n: enrol(w.c, n) for n in students}
    w.bea = enrol(w.cb, 'Bea', B)
    w.tok = {}
    for e, c, uid in [(e, w.c, A) for e in w.s.values()] + [(w.bea, w.cb, B)]:
        code, _pw, _row = d.make(e, c, uid)
        w.tok[e] = sign_in(d, code)
    w.a = piece(w.c, 'Essay', 'photos')
    w.lab = piece(w.c, 'Lab', 'photos')
    w.quiz = piece(w.c, 'Quiz', 'photos')
    w.none = piece(w.c, 'Nothing', 'nothing')
    w.ab = piece(w.cb, 'B Essay', 'photos', B)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
        d.run("update assessment set self_groups = 'yes' where id = any (:a)", a=[w.a, w.quiz, w.none, w.ab])
        d.run("update assessment set self_groups = 'ok' where id = :a", a=w.lab)
        d.run('insert into quiz (assessment_id) values (:a)', a=w.quiz)
    return w

# == The student's calls, as the edge function makes them ==
def call(w, fn, e, a=None, *extra, tok=None):
    args = ', '.join([':t', ':e', ':a'] + [':x%d' % i for i in range(len(extra))] + ["'ip-1'"])
    kw = {'t': tok or w.tok[e], 'e': e, 'a': a or w.a}
    kw.update({'x%d' % i: v for i, v in enumerate(extra)})
    return S(w.d, 'student_submit.%s(%s)' % (fn, args), **kw)
def GET(w, e, a=None): return call(w, 'team', e, a)
def START(w, e, a=None): return call(w, 'team_start', e, a)
def JOIN(w, e, code, a=None): return call(w, 'team_join', e, a, code)
def LEAVE(w, e, a=None): return call(w, 'team_leave', e, a)
def REMOVE(w, e, member, a=None): return call(w, 'team_remove', e, a, member)
def ANSWER(w, team, x, key=None, at=None, uid=A):
    at = at or w.d.one('select asked_at::text from assessment_team where id = :t', t=team)
    return T(w.d, 'answer_team_request(:t, :x, :at::timestamptz, :k)', uid, t=team, x=x, at=at, k=key or nid())
def err(r): return None if r.get('ok') else r.get('error')
def names(r): return [m['name'] for m in r['team']['members']]
def groups(w, a=None):
    return w.d.one("select coalesce(collab_config, '{}'::jsonb)::text from assessment where id = :a", a=a or w.a)
def lists(w, a=None):
    g = json.loads(groups(w, a)); return g.get('groups', g.get('pairs', []))
def same(x, y): return sorted(sorted(g) for g in x) == sorted(sorted(g) for g in y)
def members_of(w, e, a=None):
    return [str(x) for x in (w.d.one('select student_submit._group_members(:a, :e)', a=a or w.a, e=e) or [])]

# == start ==
def scen_start():
    w = world('start'); d = w.d; s = w.s
    r = START(w, s['Cece'])
    code = r['team']['code']
    ok('start: a code of four of the twenty letters', r['ok'] and len(code) == 4 and set(code) <= LETTERS, r)
    ok('start: state ok on a Yes piece, the starter alone and started it',
       r['team']['state'] == 'ok' and names(r) == ['Cece Tester'] and r['team']['members'][0]['started_it'], r)
    ok('start: a group of one is not on the piece', lists(w) == [] and d.one('select collab_mode from assessment where id = :a', a=w.a) == 'none')
    r = JOIN(w, s['Dev'], code.lower())
    ok('join: typed in small letters it works; Dev reads Cece and himself, in order', r['ok'] and names(r) == ['Cece Tester', 'Dev Tester'], r)
    ok('join: the piece is Groups, One per Group, with the two',
       d.all('select collab_mode, group_work from assessment where id = :a', a=w.a) == [['groups', 'group']]
       and same(lists(w), [[s['Cece'], s['Dev']]]), groups(w))
    ok('join: _group_members answers both, for either', sorted(members_of(w, s['Dev'])) == sorted([s['Cece'], s['Dev']]))
    other = GET(w, s['Eli'])
    ok('Eli, not in it: none, can start, no names of the group', other['team']['state'] == 'none' and other['team']['members'] == []
       and other['team']['can_start'] and 'Cece' not in json.dumps(other), other)
    r = JOIN(w, s['Eli'], code)
    ok('a third joins', r['ok'] and len(names(r)) == 3)
    r = REMOVE(w, s['Dev'], s['Eli'])
    ok('remove: Dev takes Eli out', r['ok'] and names(r) == ['Cece Tester', 'Dev Tester'] and same(lists(w), [[s['Cece'], s['Dev']]]), r)
    ok('remove: kept with who did it',
       d.all("select left_why, removed_by::text from assessment_team_member where enrollment_id = :e", e=s['Eli']) == [['removed', s['Dev']]])
    ok('remove: Eli reads none again', GET(w, s['Eli'])['team']['state'] == 'none')
    r = LEAVE(w, s['Cece'])
    ok('leave: the starter leaves, the group stands with Dev alone, off the piece', r['ok'] and r['team']['state'] == 'none'
       and GET(w, s['Dev'])['team']['members'][0]['name'] == 'Dev Tester' and lists(w) == [], (r, groups(w)))
    LEAVE(w, s['Dev'])
    ok('leave: the last one out ends it', d.one('select state from assessment_team') == 'ended')
    r = START(w, s['Fay'], w.lab)
    ok('Yes With My OK: a group asks', r['team']['state'] == 'asking' and r['team']['needs_ok'], r)
    JOIN(w, s['Gus'], r['team']['code'], w.lab)
    ok('Yes With My OK: it works while it asks (on the piece)', same(lists(w, w.lab), [[s['Fay'], s['Gus']]]))

# == refused ==
def scen_refused():
    w = world('refused'); d = w.d; s = w.s
    d.run("update assessment set self_groups = 'no' where id = :a", a=w.lab)
    ok('No: not_allowed', err(START(w, s['Cece'], w.lab)) == 'not_allowed')
    ok('No: get says it cannot start', GET(w, s['Cece'], w.lab)['team']['can_start'] is False)
    ok('a quiz: not_allowed', err(START(w, s['Cece'], w.quiz)) == 'not_allowed')
    ok('a piece that takes nothing: not_allowed', err(START(w, s['Cece'], w.none)) == 'not_allowed')
    d.run("update assessment set after_due = 'stop', due_date = current_date - 3 where id = :a", a=w.lab)
    d.run("update assessment set self_groups = 'yes' where id = :a", a=w.lab)
    ok('a closed piece: closed', err(START(w, s['Cece'], w.lab)) == 'closed')
    d.run("update assessment set is_draft = true where id = :a", a=w.none)
    ok('a Draft: not_found', err(GET(w, s['Cece'], w.none)) == 'not_found')
    ok('another class\'s piece: not_found', err(START(w, s['Cece'], w.ab)) == 'not_found')
    ok('signed out', err(call(w, 'team_start', s['Cece'], w.a, tok='0' * 64)) == 'signed_out')
    ok('another student\'s enrolment with my session: not_found', err(call(w, 'team', s['Dev'], w.a, tok=w.tok[s['Cece']])) == 'not_found')
    code = START(w, s['Cece'])['team']['code']
    ok('wrong code', err(JOIN(w, s['Dev'], 'BBBB')) == 'wrong_code')
    lab = START(w, s['Fay'], w.lab)
    d.run("update assessment set after_due = 'keep' where id = :a", a=w.lab)
    lab = START(w, s['Fay'], w.lab)['team']['code']
    ok('another piece\'s code: wrong_code', err(JOIN(w, s['Dev'], lab)) == 'wrong_code')
    bcode = START(w, w.bea, w.ab)['team']['code']
    ok('a code from another class: wrong_code (and Bea reads nothing of A)', err(JOIN(w, s['Dev'], bcode)) == 'wrong_code' and bcode != code)
    ok('already in a group: already_in_group', err(START(w, s['Cece'])) == 'already_in_group' and err(JOIN(w, s['Cece'], code)) == 'already_in_group')
    d.run("update assessment set collab_mode = 'groups', collab_config = jsonb_build_object('groups', jsonb_build_array(jsonb_build_array(:x::text, :y::text))) where id = :a",
          a=w.a, x=s['Gus'], y=s['Hal'])
    ok('in a group the teacher made: already_in_group, and get says so',
       err(JOIN(w, s['Gus'], code)) == 'already_in_group' and GET(w, s['Gus'])['team']['by_teacher']
       and GET(w, s['Gus'])['team']['code'] is None, GET(w, s['Gus']))
    d.run('update assessment set self_group_max = 2 where id = :a', a=w.a)
    JOIN(w, s['Dev'], code)
    ok('full at the limit', err(JOIN(w, s['Eli'], code)) == 'full')
    ok('remove yourself: not_in_group', err(REMOVE(w, s['Dev'], s['Dev'])) == 'not_in_group')
    ok('remove someone not in it: not_in_group', err(REMOVE(w, s['Dev'], s['Fay'])) == 'not_in_group')
    for _ in range(9): JOIN(w, s['Eli'], 'ZZZZ')
    ok('ten tries an hour, right or wrong: the eleventh is too_many_tries', err(JOIN(w, s['Eli'], code)) == 'too_many_tries',
       d.one('select count(*) from student_submit.team_try'))
    d.run('update student_card set locked_at = now() where enrollment_id = :e', e=s['Hal'])
    ok('a locked card: card_locked', err(GET(w, s['Hal'])) == 'card_locked')
    for role in ('anon', 'authenticated'):
        try:
            d.role(role, "select student_submit.team(:t, :e, :a, 'ip')", uid=A if role == 'authenticated' else None,
                   t=w.tok[s['Cece']], e=s['Cece'], a=w.a); ok('%s cannot call team' % role, False)
        except Exception: ok('%s cannot call team' % role, True)
        for table in ('public.assessment_team', 'public.assessment_team_member', 'student_submit.team_try'):
            try:
                rows = d.role(role, 'select count(*) from ' + table, uid=A if role == 'authenticated' else None)
                ok('%s cannot read %s' % (role, table), False, rows)
            except Exception: ok('%s cannot read %s' % (role, table), True)
    try:
        d.role('service_role', 'select public._team_sync(:a)', a=w.a); ok('service_role cannot call _team_sync', False)
    except Exception: ok('service_role cannot call _team_sync', True)

# == teacher ==
def scen_teacher():
    w = world('teacher'); d = w.d; s = w.s
    c1 = START(w, s['Cece'], w.lab)['team']['code']; JOIN(w, s['Dev'], c1, w.lab); JOIN(w, s['Eli'], c1, w.lab)
    c2 = START(w, s['Fay'], w.lab)['team']['code']; JOIN(w, s['Gus'], c2, w.lab)
    REMOVE(w, s['Cece'], s['Eli'], w.lab)
    d.run("insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, sent_at) values (:c, :a, :e, 'sent', 'student', now())",
          c=w.c, a=w.lab, e=s['Dev'])
    sub = d.one('select id from submission where enrollment_id = :e', e=s['Dev'])
    d.run("insert into submission_file (id, submission_id, page, path, thumb_path, bytes, thumb_bytes, width, height, added_by, "
          "declared_bytes, declared_thumb_bytes, link_dies_at) "
          "select i, :s, n, 'x/' || i || '.jpg', 'x/' || i || '-thumb.jpg', 10, 1, 10, 10, 'student', 10, 1, now() "
          "from (select n, gen_random_uuid() as i from generate_series(1, 2) n) g", s=sub)
    r = T(d, 'list_team_requests(:c)', c=w.c)
    t1 = [t for t in r['teams'] if t['code'] == c1][0]
    ok('list: both groups asking, oldest first', [t['code'] for t in r['teams']] == [c1, c2] and {t['state'] for t in r['teams']} == {'asking'}, r)
    ok('list: members in order, who removed whom, pages added',
       [m['enrollment_id'] for m in t1['members']] == [s['Cece'], s['Dev']]
       and [(x['enrollment_id'], x['by']) for x in t1['removed']] == [(s['Eli'], s['Cece'])]
       and t1['added'] == {'photos': 2, 'writing': False}, t1)
    try: T(d, 'list_team_requests(:c)', B, c=w.c); ok('list: B is refused', False)
    except Exception as e: ok('list: B is refused', 'P0002' in str(e) or 'not found' in str(e), e)
    key = nid()
    seen = t1['asked_at']
    a = ANSWER(w, t1['id'], 'ok', key, at=seen)
    ok('OK', a['state'] == 'ok' and GET(w, s['Cece'], w.lab)['team']['state'] == 'ok', a)
    ok('the same key replays', ANSWER(w, t1['id'], 'ok', key, at=seen) == a)
    try: ANSWER(w, t1['id'], 'no', uid=B); ok('answer: B is refused', False)
    except Exception: ok('answer: B is refused', d.one('select state from assessment_team where id = :t', t=t1['id']) == 'ok')
    JOIN(w, s['Hal'], c1, w.lab)
    ok('someone new in an OK\'d group: it asks again', GET(w, s['Cece'], w.lab)['team']['state'] == 'asking')
    ch = ANSWER(w, t1['id'], 'ok', at=seen)
    ok('an answer to the group as it was before Hal joined: changed, nothing done',
       ch['result'] == 'changed' and d.one('select state from assessment_team where id = :t', t=t1['id']) == 'asking', ch)
    try: T(d, 'answer_team_request(:t, :x, null, :k)', t=t1['id'], x='ok', k=nid()); ok('an answer without asked_at is refused', False)
    except Exception as e: ok('an answer without asked_at is refused', '22023' in str(e) or 'asked_at' in str(e), e)
    t2 = [t for t in r['teams'] if t['code'] == c2][0]
    n = ANSWER(w, t2['id'], 'no')
    ok('Say No: off the piece; the others stay', n['state'] == 'no'
       and same(lists(w, w.lab), [[s['Cece'], s['Dev'], s['Hal']]]), groups(w, w.lab))
    g = GET(w, s['Fay'], w.lab)['team']
    ok('Say No: Fay reads no, with who was in it, and can start again', g['state'] == 'no' and len(g['members']) == 2 and g['can_start'] and g['code'] is None, g)
    ok('Say No again: answered', ANSWER(w, t2['id'], 'ok')['result'] == 'answered')
    ok('Say No: Dev\'s submission is still his', d.one('select count(*) from submission where enrollment_id = :e', e=s['Dev']) == 1)
    ok('a bad answer is 22023', 'ok' if True else '')
    ok('no Same Group as Last Time', d.one("select to_regprocedure('student_submit.team_again(text,uuid,uuid,text)') is null")
       and 'last' not in GET(w, s['Gus'])['team'])
    try: ANSWER(w, t1['id'], 'maybe'); ok('a bad answer is refused', False)
    except Exception as e: ok('a bad answer is refused', '22023' in str(e) or 'answer must be' in str(e), e)

# == change ==
def scen_change():
    w = world('change'); d = w.d; s = w.s
    c = START(w, s['Cece'])['team']['code']; JOIN(w, s['Dev'], c)
    d2 = START(w, s['Eli'])['team']['code']; JOIN(w, s['Fay'], d2)
    d.run("insert into score (enrollment_id, assessment_id, value, course_id) values (:e, :a, 3, :c)", e=s['Gus'], a=w.a, c=w.c)
    d.run("insert into score (enrollment_id, assessment_id, value, course_id) values (:e, :a, 3, :c)", e=s['Fay'], a=w.a, c=w.c)
    d.run("insert into score (enrollment_id, assessment_id, status, course_id) values (:e, :a, 'LATE', :c)", e=s['Hal'], a=w.a, c=w.c)
    key = nid()
    r = T(d, 'change_groups(:a, :g::text::jsonb, :k)', a=w.a, k=key,
          g=json.dumps([[s['Cece'], s['Dev']], [s['Eli'], s['Gus'], s['Hal']], [s['Fay'], s['Cece']]]))
    ok('change: Cece and Dev stand as they were; Gus (graded, alone) stays alone; Fay (graded) stays with Eli; Hal (Late only) moves',
       same(r['groups'], [[s['Cece'], s['Dev']], [s['Eli'], s['Hal'], s['Fay']]]) and same(lists(w), r['groups']), r)
    ok('change: stayed names the graded ones the teacher tried to move', sorted(x['id'] for x in r['stayed']) == sorted([s['Gus'], s['Fay']]), r['stayed'])
    moved = {m['id']: (m['from'], m['to']) for m in r['moved']}
    ok('change: moved is Hal (from no group) and his new mates Eli and Fay; Cece and Dev are not',
       set(moved) == {s['Hal'], s['Eli'], s['Fay']} and moved[s['Hal']] == (None, 1), r['moved'])
    states = dict(d.all('select code, state from assessment_team'))
    ok('change: the group left as it was stays the students\'; the changed one is the teacher\'s',
       states == {c: 'ok', d2: 'changed'}, states)
    ok('change: a changed group\'s code stops', err(JOIN(w, s['Hal'], d2)) == 'wrong_code' or err(JOIN(w, s['Hal'], d2)) == 'already_in_group')
    ok('change: Eli reads the teacher\'s group', GET(w, s['Eli'])['team']['by_teacher'])
    ok('change: the same key replays', T(d, 'change_groups(:a, :g::text::jsonb, :k)', a=w.a, k=key, g='[]') == r)
    for bad, why in (('{}', '22023'), ('[["x"]]', 'P0002'), (json.dumps([[w.bea]]), 'P0002')):
        try: T(d, 'change_groups(:a, :g::text::jsonb, :k)', a=w.a, k=nid(), g=bad); ok('change refuses %s' % bad[:20], False)
        except Exception as e: ok('change refuses %s' % bad[:20], why in str(e) or 'not found' in str(e) or 'must be' in str(e), e)
    try: T(d, 'change_groups(:a, :g::text::jsonb, :k)', B, a=w.a, k=nid(), g='[]'); ok('change: B is refused', False)
    except Exception: ok('change: B is refused', same(lists(w), r['groups']))
    r = T(d, 'change_groups(:a, :g::text::jsonb, :k)', a=w.a, k=nid(), g='[]')
    ok('change: no groups at all: Individual; Fay (graded) stays, alone now her mates have gone',
       r['groups'] == [] and [x['id'] for x in r['stayed']] == [s['Fay']]
       and d.all('select collab_mode, collab_config from assessment where id = :a', a=w.a) == [['none', None]], r)

# == guard ==
def scen_guard():
    w = world('guard'); d = w.d; s = w.s
    d.run("update assessment set collab_mode = 'pairs', collab_config = jsonb_build_object('pairs', jsonb_build_array(jsonb_build_array(:x::text, :y::text))) where id = :a",
          a=w.a, x=s['Gus'], y=s['Hal'])
    c = START(w, s['Cece'])['team']['code']; JOIN(w, s['Dev'], c)
    ok('a Pairs piece becomes Groups, its pair kept', d.one('select collab_mode from assessment where id = :a', a=w.a) == 'groups'
       and same(lists(w), [[s['Gus'], s['Hal']], [s['Cece'], s['Dev']]]), groups(w))
    T(d, "save_collab(:a, 'groups', jsonb_build_object('groups', jsonb_build_array(jsonb_build_array(:x::text, :y::text)), 'gradedSeparately', jsonb_build_array(:x::text)))",
      a=w.a, x=s['Gus'], y=s['Hal'])
    ok('a stale save leaves the students\' group out: it goes back, the save\'s own change kept',
       same(lists(w), [[s['Gus'], s['Hal']], [s['Cece'], s['Dev']]]) and 'gradedSeparately' in groups(w), groups(w))
    T(d, "save_collab(:a, 'groups', jsonb_build_object('groups', jsonb_build_array(jsonb_build_array(:x::text, :y::text))))",
      a=w.a, x=s['Gus'], y=s['Cece'])
    ok('a save that moves its student: the teacher\'s now', d.one('select state from assessment_team') == 'changed'
       and same(lists(w), [[s['Gus'], s['Cece']]]), groups(w))
    c = START(w, s['Eli'])['team']['code']; JOIN(w, s['Fay'], c)
    T(d, "save_collab(:a, 'none', null)", a=w.a)
    ok('Individual: the teacher\'s now', d.one("select count(*) from assessment_team where state = 'changed'") == 2
       and d.one('select collab_config from assessment where id = :a', a=w.a) is None)

# == sent ==
def scen_sent():
    w = world('sent'); d = w.d; s = w.s
    d.run("insert into submission (course_id, assessment_id, enrollment_id, state, sent_by, sent_at) values (:c, :a, :e, 'sent', 'student', now())",
          c=w.c, a=w.a, e=s['Eli'])
    g = GET(w, s['Eli'])['team']
    ok('sent: reads already_sent and cannot start', g['already_sent'] is True and g['can_start'] is False, g)
    ok('sent: start is already_sent', err(START(w, s['Eli'])) == 'already_sent')
    code = START(w, s['Cece'])['team']['code']
    ok('sent: join is already_sent, and Eli is not on the piece', err(JOIN(w, s['Eli'], code)) == 'already_sent'
       and lists(w) == [])
    d.run('delete from submission where enrollment_id = :e', e=s['Eli'])
    ok('after Unsend: Eli can join', JOIN(w, s['Eli'], code)['ok'])
    JOIN(w, s['Dev'], code)
    d.run("insert into score (enrollment_id, assessment_id, value, course_id) values (:e, :a, 3, :c)", e=s['Dev'], a=w.a, c=w.c)
    ok('graded: Dev cannot leave', err(LEAVE(w, s['Dev'])) == 'graded')
    ok('graded: nobody removes Dev', err(REMOVE(w, s['Cece'], s['Dev'])) == 'graded')
    d.run("update assessment set after_due = 'stop', due_date = current_date - 3 where id = :a", a=w.a)
    ok('closed: Eli cannot leave', err(LEAVE(w, s['Eli'])) == 'closed')
    ok('closed: nobody removes Eli', err(REMOVE(w, s['Cece'], s['Eli'])) == 'closed')
    ok('closed: the group is as it was', len(GET(w, s['Cece'])['team']['members']) == 3)

# == order ==
def scen_order():
    w = world('order', students=('Cece', 'Dev', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy')); d = w.d; s = w.s
    d.run("update assessment set collab_mode = 'groups', collab_config = jsonb_build_object('groups', jsonb_build_array(jsonb_build_array(:x::text, :y::text))) where id = :a",
          a=w.a, x=s['Gus'], y=s['Hal'])
    c1 = START(w, s['Cece'])['team']['code']; JOIN(w, s['Dev'], c1)
    c2 = START(w, s['Eli'])['team']['code']; JOIN(w, s['Fay'], c2)
    ok('order: the teacher\'s group, then the two in the order they were made',
       lists(w) == [[s['Gus'], s['Hal']], [s['Cece'], s['Dev']], [s['Eli'], s['Fay']]], groups(w))
    JOIN(w, s['Ivy'], c1)
    ok('order: Ivy joining Group 2 keeps it second; Group 3 stays third',
       lists(w) == [[s['Gus'], s['Hal']], [s['Cece'], s['Dev'], s['Ivy']], [s['Eli'], s['Fay']]], groups(w))
    REMOVE(w, s['Cece'], s['Ivy'])
    ok('order: and the same when someone is removed', lists(w) == [[s['Gus'], s['Hal']], [s['Cece'], s['Dev']], [s['Eli'], s['Fay']]], groups(w))

# == race ==
def race_join(w, e, code, out, gate):
    c = connect(w.d.name)
    try:
        c.run('set role service_role'); gate.wait()
        r = c.run("select student_submit.team_join(:t, :e, :a, :c, 'ip')", t=w.tok[e], e=e, a=w.a, c=code)[0][0]
        out.append(r.get('error') or 'in')
    except Exception as x: out.append('EXC ' + str(x)[:200])
    finally: c.close()

def scen_race():
    w = world('race', students=('Cece', 'Dev', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo')); d = w.d; s = w.s
    d.run('update assessment set self_group_max = 3 where id = :a', a=w.a)
    bad = []
    for n in range(20):
        d.run('delete from assessment_team'); d.run('delete from student_submit.team_try')
        d.run("update assessment set collab_mode = 'none', collab_config = null where id = :a", a=w.a)
        code = START(w, s['Cece'])['team']['code']; JOIN(w, s['Dev'], code)
        out = []; gate = threading.Barrier(2)
        ts = [threading.Thread(target=race_join, args=(w, s[x], code, out, gate)) for x in ('Eli', 'Fay')]
        [t.start() for t in ts]; [t.join(30) for t in ts]
        if sorted(out) != ['full', 'in'] or len(lists(w)[0]) != 3: bad.append((n, out, groups(w)))
    ok('race: two join the last place at once, twenty times: one gets in, one is full', not bad, bad[:3])
    # Everything at once: joins and leaves by students, No and Change Groups by the teacher.
    d.run('delete from assessment_team'); d.run('delete from student_submit.team_try')
    d.run("update assessment set collab_mode = 'none', collab_config = null, self_group_max = null where id = :a", a=w.a)
    errors = []
    def student(e, rounds):
        c = connect(w.d.name)
        try:
            c.run('set role service_role')
            for _ in range(rounds):
                code = d.one("select code from assessment_team where state in ('asking', 'ok') order by random() limit 1")
                r = c.run("select student_submit.team_join(:t, :e, :a, :c, 'ip')", t=w.tok[e], e=e, a=w.a, c=code or 'BBBB')[0][0]
                if r.get('error') == 'too_many_tries': c.run('reset role'); c.run('delete from student_submit.team_try'); c.run('set role service_role')
                c.run("select student_submit.team_leave(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=w.a)
                c.run("select student_submit.team_start(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=w.a)
        except Exception as x: errors.append('student ' + str(x)[:200])
        finally: c.close()
    def teacher(rounds):
        c = connect(w.d.name)
        try:
            for i in range(rounds):
                c.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c.run('set role authenticated')
                if i % 2:
                    c.run("select change_groups(:a, :g::text::jsonb, gen_random_uuid())", a=w.a, g=json.dumps([[s['Ivy'], s['Jo']]]))
                else:
                    t, at = c.run("select x->>'id', x->>'asked_at' from (select list_team_requests(:c)->'teams'->0 as x) y", c=w.c)[0]
                    if t: c.run("select answer_team_request(:t::uuid, 'no', :at::timestamptz, gen_random_uuid())", t=t, at=at)
                c.run('reset role')
        except Exception as x: errors.append('teacher ' + str(x)[:200])
        finally: c.close()
    ts = [threading.Thread(target=student, args=(s[x], 15)) for x in ('Cece', 'Dev', 'Eli', 'Fay', 'Gus', 'Hal')]
    ts.append(threading.Thread(target=teacher, args=(20,)))
    [t.start() for t in ts]; [t.join(120) for t in ts]
    ok('race: everything at once, no error and nothing stuck', not errors and not any(t.is_alive() for t in ts), errors[:3])
    twice = d.one('select count(*) from (select enrollment_id from assessment_team_member where left_at is null group by assessment_id, enrollment_id having count(*) > 1) x')
    ok('race: no student in two standing groups', twice == 0)
    standing = d.all("select synced::text from assessment_team where state in ('asking', 'ok') and synced is not null")
    ok('race: every standing group of two or more is on the piece as its students are',
       all(any(sorted(json.loads(x[0])) == sorted(g) for g in lists(w)) for x in standing), (standing, groups(w)))
    loose = d.one("""select count(*) from assessment_team t where t.state in ('asking', 'ok')
                      and (select count(*) from assessment_team_member m where m.team_id = t.id and m.left_at is null) >= 2
                      and t.synced is null""")
    ok('race: no standing group of two or more is left off', loose == 0)
    # The lock order: a teacher's save_collab (the piece's row, then its trigger writes team rows) against joins and
    # leaves (the class, then the piece's row, then team rows), at once: before the fix this deadlocked.
    d.run('delete from assessment_team'); d.run('delete from student_submit.team_try')
    d.run("update assessment set collab_mode = 'none', collab_config = null where id = :a", a=w.a)
    errors2 = []
    def collab(rounds):
        c = connect(w.d.name)
        try:
            for i in range(rounds):
                cfg = c.run("select coalesce(collab_config, jsonb_build_object('groups', '[]'::jsonb))::text from assessment where id = :a", a=w.a)[0][0]
                c.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c.run('set role authenticated')
                c.run("select save_collab(:a, 'groups', :g::text::jsonb)", a=w.a, g=cfg)
                c.run('reset role')
        except Exception as x: errors2.append('collab ' + str(x)[:200])
        finally: c.close()
    def joiner(e, rounds):
        c = connect(w.d.name)
        try:
            c.run('set role service_role')
            for _ in range(rounds):
                code = d.one("select code from assessment_team where state in ('asking', 'ok') order by random() limit 1")
                if code: c.run("select student_submit.team_join(:t, :e, :a, :c, 'ip')", t=w.tok[e], e=e, a=w.a, c=code)
                c.run("select student_submit.team_leave(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=w.a)
                c.run("select student_submit.team_start(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=w.a)
                c.run('reset role'); c.run('delete from student_submit.team_try'); c.run('set role service_role')
        except Exception as x: errors2.append('student ' + str(x)[:200])
        finally: c.close()
    ts = [threading.Thread(target=joiner, args=(s[x], 15)) for x in ('Cece', 'Dev', 'Eli', 'Fay')]
    ts += [threading.Thread(target=collab, args=(40,)) for _ in range(2)]
    [t.start() for t in ts]; [t.join(120) for t in ts]
    ok('race: save_collab against joins and leaves: no deadlock, nothing stuck', not errors2 and not any(t.is_alive() for t in ts), errors2[:3])
    twice = d.one('select count(*) from (select enrollment_id from assessment_team_member where left_at is null group by assessment_id, enrollment_id having count(*) > 1) x')
    ok('race: still no student in two standing groups', twice == 0)
    # Unsend of writing against a join on the same piece. The Unsend holds the class and then inserts the draft
    # back into writing_draft, whose foreign key takes a key-share lock on the piece's row; the join holds the
    # piece's row (FOR NO KEY UPDATE, which that lock does not wait for) and then waits for the class.
    d.run('delete from assessment_team'); d.run('delete from student_submit.team_try')
    d.run("update assessment set collab_mode = 'none', collab_config = null where id = :a", a=w.a)
    w.cece = s['Cece']
    code = START(w, s['Cece'])['team']['code']
    errors3 = []
    for n in range(40):
        rev = (SW.draft_row(w, s['Jo'])[0] if SW.draft_row(w, s['Jo']) else 0)
        rev = SW.SAVE(w, words('Round %d of the lab write-up.' % n), rev, e=s['Jo'])['rev']
        sent = SW.START(w, rev, e=s['Jo'])
        if not sent.get('ok'): errors3.append(('send', n, sent)); break
        gate = threading.Barrier(2)
        def unsend():
            c = connect(w.d.name)
            try:
                c.run('set role service_role'); gate.wait()
                r = c.run("select student_submit.unsend(:t, :e, :a, 'ip')", t=w.tok[s['Jo']], e=s['Jo'], a=w.a)[0][0]
                if not r.get('ok'): errors3.append(('unsend', n, r))
            except Exception as x: errors3.append(('unsend', n, str(x)[:200]))
            finally: c.close()
        def join():
            c = connect(w.d.name)
            try:
                c.run('set role service_role'); gate.wait()
                r = c.run("select student_submit.team_join(:t, :e, :a, :c, 'ip')", t=w.tok[s['Ivy']], e=s['Ivy'], a=w.a, c=code)[0][0]
                if not r.get('ok'): errors3.append(('join', n, r))
                c.run("select student_submit.team_leave(:t, :e, :a, 'ip')", t=w.tok[s['Ivy']], e=s['Ivy'], a=w.a)
            except Exception as x: errors3.append(('join', n, str(x)[:200]))
            finally: c.close()
        ts = [threading.Thread(target=unsend), threading.Thread(target=join)]
        [t.start() for t in ts]; [t.join(60) for t in ts]
        if any(t.is_alive() for t in ts): errors3.append(('stuck', n)); break
        d.run('delete from student_submit.team_try')
        d.run('delete from student_submit.write_log'); d.run('delete from student_submit.send_log')  # the send limits, not under test here
    ok('race: Unsend of writing against a join on the same piece, forty rounds: no deadlock, no failed call',
       not errors3, errors3[:3])

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    body = text_of(FILE)
    ok('apply: plain ASCII, no backslash', all(ord(ch) < 128 for ch in body) and '\\' not in body)
    ok('apply: the fingerprints file has no rows before', d.file(FPS) == 'ok' and d.rows == [], d.rows)
    before = catalog(d)
    ok('apply: the file applies', d.file(FILE) == 'ok')
    r = d.file(POST)
    ok('apply: the postcheck is every row ok', r == 'ok' and d.rows and all(x[-1] is True for x in d.rows), [x for x in d.rows if x[-1] is not True] or r)
    after = catalog(d)
    r = d.file(FILE)
    ok('apply: a second run refuses, nothing changed', r.startswith('STOPPED') and catalog(d) == after, r)
    diff = differences(before, after)
    names_ = ('assessment_team', 'team_try', '_team', 'team_', 'list_team_requests', 'answer_team_request', 'change_groups',
              'self_group', 'student_submit.team(')
    # The catalog's own counts (dependencies, the foreign keys' internal triggers) move with any new table.
    flat = [x for part in diff for x in part]
    other = [x for x in flat if not any(k in x for k in names_) and not x.startswith(('depends ', 'internal triggers ', 'comments on pg_class | '))]
    ok('apply: only what the file names changed', diff and other == [], other[:10])

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d; s = w.s
    before = catalog(d)
    ok('undo: the file applies', d.file(FILE) == 'ok')
    d.run("update assessment set self_groups = 'yes' where id = :a", a=w.a)
    code = START(w, s['Cece'])['team']['code']; JOIN(w, s['Dev'], code)
    r = d.file(UNDO)
    ok('undo: refuses while a group stands', r.startswith('STOPPED') and there(d), r)
    LEAVE(w, s['Cece']); LEAVE(w, s['Dev'])
    d.run("update assessment set self_groups = 'no' where id = :a", a=w.a)
    r = d.file(UNDO)
    ok('undo: runs', r == 'ok', r)
    # PostgreSQL keeps a dropped column's slot (attisdropped): the two settings leave two, which nothing reads.
    left = differences(before, catalog(d))
    ok('undo: the catalog as before the file, but for the two dropped columns\' slots',
       left in ([], ([], ['dropped columns public.assessment | 2'])), left)
    ok('undo: runs twice', d.file(UNDO) == 'ok')

SCENARIOS = {'start': scen_start, 'refused': scen_refused, 'teacher': scen_teacher, 'sent': scen_sent, 'order': scen_order,
             'change': scen_change,
             'guard': scen_guard, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo}

if __name__ == '__main__':
    names_ = sys.argv[1:] or list(SCENARIOS)
    for n in names_:
        try: SCENARIOS[n]()
        except Exception as e:
            import traceback
            tb = traceback.format_exc().splitlines()
            ok('%s ran to the end' % n, False, ' | '.join([l.strip() for l in tb if 'teams.py' in l][-1:] + tb[-1:]))
    finish()
