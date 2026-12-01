"""The App Icon Count's server: migrations/2026113002_app_icon_push.sql on a database rebuilt from the repo and
proved equal to live (scripts/db-rebuild.mjs --check; README.md, "The App Icon Count").

    PGPORT=<port> PGDATABASE=<db> python3 badge_push.py fingerprints   write the md5 list the file carries
    PGPORT=<port> PGDATABASE=<db> python3 badge_push.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 badge_push.py cases kinds    or some

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  cases     PARITY. Every case of tests/fixtures/grade-state-cases.json, in a class of its own with the student
            page and Send Work on, both students' work handed in: after every step, public._push_class_to_grade
            and the app's own GraderWork.classWorkCounts(cid).tograde (badge_push_counts.mjs: shared/*.js, signed
            in, loading the class through its own calls from this database) give the same number.
  kinds     PARITY. One teacher with a class using every kind of work (handed in, on paper, graded by each kind of
            score and feedback, a draft, returned, Missing and Excused with and without work, a Draft piece, a
            piece that takes nothing, DIBELS, revisions open, sent and being graded, pairs and groups graded
            together and separately, One per Group sends with members Missing or withdrawn, a withdrawn student)
            and classes with Send Work off, the student page off, archived and deleted: each class's number the
            same both ways, and fv_teacher_to_grade the sum over the classes that count.
  student   _device_new_count: to_do from student_submit.page, bulletins' new from student_submit.bulletins and
            returned work not seen, over a device holding two cards; a seen piece and a seen bulletin drop out;
            a paused class, a stopped card and an expired session count nothing.
  access    the table: no client role or login reads or writes it; save and delete for the teacher (idempotent,
            another teacher's phone, a student's endpoint, a bad endpoint, bad keys, the cap); push_subscribe and
            push_unsubscribe for a live session only (signed out, the cap, a teacher's endpoint); Sign Out and a
            deleted teacher take the rows with them; who may run each function.
  due       the sender: a rise is due, a fall is kept and not sent, 15 minutes between pushes, a claim keeps two
            runs from sending twice, sent, gone and failed, 48 failures forget a phone, the Vault secrets and the
            address, the hourly check fails while a phone waits more than 30 minutes.
  apply     a second run changes nothing; each guard stops with nothing changed; the undo leaves the catalog as
            before the file; plain ASCII, no backslash.
"""
import hashlib, json, os, re, secrets, subprocess, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import card_codes_common as ccc
from card_codes_common import Db, ok, finish, nid, message, sqlstate, code_tag, key_id, pw_tag, FAKE_KEY, KEY_ID
from catalog import catalog, differences

FILE = '../2026113002_app_icon_push.sql'
UNDO = 'app-icon-push-undo.sql'
A = '11111111-1111-1111-1111-111111111111'; B = '22222222-2222-2222-2222-222222222222'
NEW = ['public._push_endpoint_ok(text)', 'public._push_cell_graded(uuid,uuid,uuid,text)', 'public._push_class_to_grade(uuid,uuid)',
       'public.fv_teacher_to_grade(uuid)', 'student_submit._device_new_count(uuid)',
       'public.save_push_subscription(text,text,text,uuid)', 'public.delete_push_subscription(text,uuid)',
       'student_submit.push_subscribe(text,text,text,text,text)', 'student_submit.push_unsubscribe(text,text,text)',
       'fv_private.badge_push_call()', 'fv_private.badge_push_check()', 'fv_private.badge_push_due(integer)',
       'fv_private.badge_push_done(jsonb)']
URL = 'https://novsfeqjhbleyyaztmlh.supabase.co/functions/v1/badge-push?forceFunctionRegion=ca-central-1'
KEY87 = 'B' + 'x' * 86; AUTH22 = 'a' * 22

# == 2026112401: the edge function hashes a device's token; verify_card is given the hash of a token it made ==
def _verify(self, code, birthday=None, number=None, password=None, token=None, ip='ip-1', add=False, key=FAKE_KEY):
    new = hashlib.sha256(secrets.token_hex(32).encode()).hexdigest()
    r = self.service('student_submit.verify_card(:h, :k, :b, :n, :p, :t, :i, :a, :s)', h=code_tag(code, key), k=key_id(key),
                     b=birthday, n=number, p=None if password is None else pw_tag(code, password, key), t=token, i=ip, a=add, s=new)
    if isinstance(r, dict) and r.get('ok'):
        r = dict(r, session_token=new if r.get('new_session') else token)
    return r
ccc.Db.verify = _verify

def T(d, sql, uid=A, **kw): return d.teacher(sql, uid, **kw)
def S(d, sql, **kw): return d.service(sql, **kw)
def J(x): return json.dumps(x)
def ep(n, host='fcm.googleapis.com'): return 'https://%s/fcm/send/%s' % (host, n)
def err(fn):
    try:
        fn(); return None
    except Exception as e:
        return (message(e), sqlstate(e))

def without_last_check(text):
    a = text.index('do $lastcheck$'); b = text.index('$lastcheck$;', a + 15) + len('$lastcheck$;')
    return text[:a] + text[b:]

# == The world ==
class W: pass

def base(tag):
    """A copy of the template with the logins live has, two teachers, the card key: no file yet."""
    d = Db('bp_' + tag)
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for role in ('fv_student_submit', 'fv_badge_push'):
        r = d.one('select count(*) from pg_roles where rolname = :r', r=role)
        if role == 'fv_student_submit' and not r:
            d.run('create role fv_student_submit login noinherit')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    return d

def world(tag):
    d = base(tag)
    r = d.file(FILE)
    if r != 'ok': sys.exit('the file does not apply on %s: %s' % (tag, r))
    return d

def course(d, name, uid=A, on=True):
    c = str(T(d, "create_course(p_name => :n, p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    if on: d.run("update course set student_page_enabled = true, send_work = true, return_grades = 'on_return' where id = :c", c=c)
    return c

def enrol(d, c, first, uid=A):
    return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                 uid, c=c, f=first)['enrollment_id'])

def structure(d, c):
    """Two competencies and an Advanced Rubric with two criteria and a checkbox on each, under the names the
    grade-state cases use."""
    k = {n: nid() for n in ('subj', 'sect', 't1', 't2', 'r1', 'c1', 'c2', 'k1', 'k2')}
    d.run("insert into subject (id, course_id, name) values (:s, :c, 'Science')", s=k['subj'], c=c)
    d.run("insert into section (id, course_id, subject_id, name) values (:x, :c, :s, 'Questioning')", x=k['sect'], c=c, s=k['subj'])
    d.run("insert into tag (id, section_id, label, code) values (:t1, :x, 'Ask questions', 'Q1'), (:t2, :x, 'Plan a fair test', 'Q2')",
          t1=k['t1'], t2=k['t2'], x=k['sect'])
    d.run("insert into rubric (id, course_id, name, style) values (:r, :c, 'Lab Report', 'advanced')", r=k['r1'], c=c)
    d.run("insert into criterion (id, rubric_id, name, display_order) values (:c1, :r, 'Method', 0), (:c2, :r, 'Conclusion', 1)",
          c1=k['c1'], c2=k['c2'], r=k['r1'])
    d.run("insert into criterion_check (id, criterion_id, level, label) values (:k1, :c1, 3, 'Lists every step'), (:k2, :c2, 3, 'Answers the question')",
          k1=k['k1'], c1=k['c1'], k2=k['k2'], c2=k['c2'])
    return k

def piece(d, c, k, work, title=None, sends='photos', **cols):
    a = nid()
    d.run("""insert into assessment (id, course_id, title, score_mode, max_points, rubric_id, students_send)
             values (:a, :c, :t, :m, :p, :r, :s)""",
          a=a, c=c, t=title or (work.capitalize() + ' work'),
          m=work if work in ('points', 'dibels', 'complete') else 'proficiency',
          p=10 if work == 'points' else None, r=k['r1'] if work == 'rubric' else None, s=sends)
    if work == 'competencies':
        d.run('insert into assessment_tag (assessment_id, tag_id) values (:a, :t1), (:a, :t2)', a=a, t1=k['t1'], t2=k['t2'])
    for col, v in cols.items():
        d.run('update assessment set %s = :v where id = :a' % col, v=J(v) if isinstance(v, (dict, list)) else v, a=a)
    return a

def hand_in(d, a, enrollments, uid=A):
    return T(d, 'mark_handed_in_paper(:a, :e::uuid[], gen_random_uuid())', uid, a=a, e='{%s}' % ','.join(enrollments))

def do(d, step, e, a, K, c, STUDENT):
    kind = step['do']
    if kind == 'level':
        T(d, 'upsert_tag_score(:e, :a, :t, :v, :m::smallint, :c)', e=e, a=a, t=K[step['tag']], v=step['value'],
          m=step.get('modifier', 0), c=step.get('comment'))
    elif kind == 'criterion':
        T(d, 'upsert_rubric_score(:e, :a, :x, :v, :m::smallint, :c, :b)', e=e, a=a, x=K[step['criterion']], v=step['value'],
          m=step.get('modifier', 0), c=step.get('comment'), b=step.get('beyond'))
    elif kind == 'score':
        T(d, 'upsert_score(:e, :a, :v, :m::smallint)', e=e, a=a, v=step['value'], m=step.get('modifier', 0))
    elif kind == 'tick':
        T(d, 'set_rubric_check(:e, :a, :k, :on)', e=e, a=a, k=K[step['check']], on=step['on'])
    elif kind == 'comment':
        T(d, 'save_score_comment(:e, :a, :t)', e=e, a=a, t=step['text'])
    elif kind == 'note':
        T(d, 'save_score_report_note(:e, :a, :t, gen_random_uuid())', e=e, a=a, t=step['text'])
    elif kind == 'status':
        T(d, 'set_score_status(:e, :a, :s)', e=e, a=a, s=step['status'])
    elif kind == 'clear':
        T(d, 'clear_score(:e, :a)', e=e, a=a)
    elif kind == 'return':
        who = [STUDENT[x] for x in step['students']] if 'students' in step else [e]
        T(d, 'return_grades(:a, :ids::uuid[], gen_random_uuid())', a=a, ids='{%s}' % ','.join(who))
    elif kind == 'seen':
        d.run("""insert into grade_return (enrollment_id, assessment_id, seen_at) values (:e, :a, clock_timestamp())
                 on conflict (enrollment_id, assessment_id) do update set seen_at = excluded.seen_at""", e=e, a=a)
    elif kind == 'class':
        T(d, 'update_course(:c, :p::jsonb)', c=c, p=J({'student_page_enabled': step['student_page'], 'return_grades': step['return_grades']}))
    elif kind == 'move_rubric':
        for n in ('r2', 'c3', 'c4', 'k3', 'k4'): K[n] = nid()
        d.run("insert into rubric (id, course_id, name, style) values (:r, :c, 'Lab Report (copy)', 'advanced')", r=K['r2'], c=c)
        d.run("insert into criterion (id, rubric_id, name, display_order) values (:a, :r, 'Method', 0), (:b, :r, 'Conclusion', 1)", a=K['c3'], b=K['c4'], r=K['r2'])
        d.run("insert into criterion_check (id, criterion_id, level, label) values (:a, :x, 3, 'Lists every step'), (:b, :y, 3, 'Answers the question')",
              a=K['k3'], x=K['c3'], b=K['k4'], y=K['c4'])
        d.run('update assessment set rubric_id = :r where id = :a', r=K['r2'], a=a)
        T(d, 'move_rubric_scores(:a, :r, :m::jsonb, :k::jsonb, gen_random_uuid())', a=a, r=K['r2'],
          m=J({K['c1']: K['c3'], K['c2']: K['c4']}), k=J({K['k1']: K['k3'], K['k2']: K['k4']}))
    elif kind == 'delete':
        table = {'criterion': 'criterion', 'tag': 'tag', 'check': 'criterion_check'}[step['what']]
        d.run('delete from %s where id = :i' % table, i=K[step['id']])
    else:
        raise ValueError(kind)

def db_url(d):
    return 'postgresql://%s@%s:%s/%s' % (os.environ.get('PGUSER', 'postgres'), os.environ.get('PGHOST', '127.0.0.1'),
                                         os.environ.get('PGPORT', '5432'), d.name)

def app_counts(d, teacher, courses):
    """The app's own To Grade for each class (badge_push_counts.mjs)."""
    node = os.environ.get('NODE', 'node')
    r = subprocess.run([node, os.path.join(HERE, 'badge_push_counts.mjs')], input=J({'url': db_url(d), 'teacher': teacher, 'courses': courses}),
                       capture_output=True, text=True, timeout=600)
    if r.returncode != 0: sys.exit('badge_push_counts.mjs failed: ' + r.stderr[-1500:])
    return json.loads(r.stdout)

def server_count(d, c): return d.one('select public._push_class_to_grade(:c)', c=c)

# == cases ==
def scen_cases():
    d = world('cases')
    doc = json.load(open(os.path.join(HERE, '..', '..', 'tests', 'fixtures', 'grade-state-cases.json')))
    ok('cases: the file is format 1 and has cases', doc.get('format') == 1 and len(doc['cases']) >= 40, len(doc['cases']))
    checks_done = 0; nonzero = 0; rpcs = set()
    for n, case in enumerate(doc['cases']):
        c = course(d, 'Case %d' % n)
        d.run('update course set student_page_enabled = :s, return_grades = :r where id = :c',
              s=case['class']['student_page'], r=case['class']['return_grades'], c=c)
        K = structure(d, c)
        s1, s2 = enrol(d, c, 'Ada'), enrol(d, c, 'Ben')
        STUDENT = {'s1': s1, 's2': s2}
        a = piece(d, c, K, case['work'])
        hand_in(d, a, [s1, s2])
        checks = 0
        for step in case['steps']:
            if 'do' in step:
                do(d, step, STUDENT[step.get('student', 's1')], a, K, c, STUDENT); continue
            checks += 1
            server = server_count(d, c)
            got = app_counts(d, A, [c])
            rpcs |= set(got['rpcs'])
            app = got['counts'].get(c)
            ok('cases: %s (check %d): the same To Grade as the app' % (case['name'], checks), app == server, {'server': server, 'app': app})
            checks_done += 1; nonzero += 1 if server else 0
    ok('cases: some checks have work to grade and some have none', 0 < nonzero < checks_done, (nonzero, checks_done))
    ok('cases: the app loaded each class through its own calls',
       {'get_class_bundle', 'list_course_grade_returns', 'list_course_submissions_since', 'list_course_feedback'} <= rpcs, sorted(rpcs))
    d.close()

# == kinds ==
def every_kind(d, name, returns):
    """A class using every kind of work. returns: the class's Return Grades (on_return: a grade waits as a
    draft; on_save: it is returned at once, so a score or feedback is what keeps work out of To Grade)."""
    c = course(d, name)
    d.run('update course set return_grades = :r where id = :c', r=returns, c=c)
    K = structure(d, c)
    st = [enrol(d, c, n) for n in ('Ada', 'Ben', 'Cal', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo')]
    gone = enrol(d, c, 'Kit')
    s = st
    # 1. Individual work handed in, graded by each kind of score and feedback.
    p = piece(d, c, K, 'competencies', 'Each kind')
    hand_in(d, p, s[:10] + [gone])
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', e=s[0], a=p, t=K['t1'])                       # a level
    T(d, 'upsert_tag_score(:e, :a, :t, 0, 0::smallint, :c)', e=s[1], a=p, t=K['t1'], c='Look again at step 2')   # a comment, no level
    T(d, 'save_score_comment(:e, :a, :t)', e=s[2], a=p, t='Good start')                  # the Overall Comment
    T(d, 'save_score_report_note(:e, :a, :t, gen_random_uuid())', e=s[3], a=p, t='For the report')   # not feedback
    T(d, 'set_score_status(:e, :a, :s)', e=s[4], a=p, s='NS')                            # Missing, work in: still To Grade
    T(d, 'set_score_status(:e, :a, :s)', e=s[5], a=p, s='LATE')                          # Late: To Grade
    T(d, 'upsert_tag_score(:e, :a, :t, 2)', e=s[6], a=p, t=K['t2'])
    T(d, 'return_grades(:a, :ids::uuid[], gen_random_uuid())', a=p, ids='{%s}' % s[6])  # returned
    T(d, 'withdraw_student(:e, gen_random_uuid())', e=gone)                              # withdrawn, work in: not counted
    # 2. Rubric: a checkbox alone, a criterion's own line, a Went Beyond note.
    r = piece(d, c, K, 'rubric', 'Rubric work')
    hand_in(d, r, s[:5])
    T(d, 'set_rubric_check(:e, :a, :k, true)', e=s[0], a=r, k=K['k1'])
    T(d, 'upsert_rubric_score(:e, :a, :x, 0, 0::smallint, null, :b)', e=s[1], a=r, x=K['c1'], b='Went past it')
    d.run("insert into rubric_score (enrollment_id, assessment_id, criterion_id, course_id, value, own_comment) values (:e, :a, :x, :c, null, 'Yours')",
          e=s[2], a=r, x=K['c2'], c=c)
    # 3. Points: a 0 is a score. Complete/Incomplete: Incomplete is a 0.
    pt = piece(d, c, K, 'points', 'Points work')
    hand_in(d, pt, s[:3])
    T(d, 'upsert_score(:e, :a, 0)', e=s[0], a=pt)
    cp = piece(d, c, K, 'complete', 'Complete work')
    hand_in(d, cp, s[:3])
    T(d, 'upsert_score(:e, :a, 0)', e=s[1], a=cp)
    # 4. A Draft piece, a piece that takes nothing, DIBELS: work in, never To Grade.
    dr = piece(d, c, K, 'competencies', 'Draft piece', is_draft=True)
    hand_in(d, dr, s[:4])
    nothing = piece(d, c, K, 'competencies', 'Takes nothing', sends='nothing')
    hand_in(d, nothing, s[:4])
    db = piece(d, c, K, 'dibels', 'Benchmark')
    hand_in(d, db, s[:4])
    # 5. Excused with nothing in, Missing with nothing in: never To Grade.
    ex = piece(d, c, K, 'competencies', 'Excused')
    T(d, 'set_score_status(:e, :a, :s)', e=s[0], a=ex, s='EXC')
    T(d, 'set_score_status(:e, :a, :s)', e=s[1], a=ex, s='NS')
    hand_in(d, ex, [s[2]])
    # 6. A draft grade (When I Return Them): To Return, not To Grade.
    dg = piece(d, c, K, 'competencies', 'Drafted')
    hand_in(d, dg, s[:3])
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', e=s[0], a=dg, t=K['t1'])
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', e=s[1], a=dg, t=K['t1'])
    T(d, 'set_score_status(:e, :a, :s)', e=s[1], a=dg, s='EXC')                          # a draft under Excused
    # 7. Pairs, One per Group: one member sends for the pair.
    pairs = [[s[0], s[1]], [s[2], s[3]], [s[4], gone], [s[5], s[6]], [s[7], s[8]]]
    og = piece(d, c, K, 'competencies', 'Pairs one per group', group_work='group', collab_mode='pairs',
               collab_config={'pairs': pairs, 'gradedSeparately': [s[3]]})
    hand_in(d, og, [s[0], s[2], s[4], s[5]])
    T(d, 'set_score_status(:e, :a, :s)', e=s[6], a=og, s='NS')                          # a member Missing: left out
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', e=s[7], a=og, t=K['t1'])                     # graded; partner's work not in
    # 8. Groups, each sends their own, graded together and separately.
    groups = [[s[0], s[1], s[2]], [s[3], s[4], s[5]], [s[6], s[6]]]
    gg = piece(d, c, K, 'competencies', 'Groups each sends', collab_mode='groups',
               collab_config={'groups': groups, 'gradedSeparately': [s[5]]})
    hand_in(d, gg, [s[0], s[1], s[4], s[5], s[6], s[9]])
    # 9. Groups, One per Group, a group of strings and nulls, an empty list.
    weird = piece(d, c, K, 'competencies', 'Odd groups', group_work='group', collab_mode='groups',
                  collab_config={'groups': [[s[8], None, 5, s[9]], []]})
    hand_in(d, weird, [s[9]])
    # 10. Revisions: open, sent (To Grade), sent and being graded (To Return), Missing on a sent one.
    rv = piece(d, c, K, 'competencies', 'Revised')
    hand_in(d, rv, s[:5])
    for e in s[:5]:
        T(d, 'upsert_tag_score(:e, :a, :t, 2)', e=e, a=rv, t=K['t1'])
    T(d, 'return_grades(:a, :ids::uuid[], gen_random_uuid())', a=rv, ids='{%s}' % ','.join(s[:5]))
    for e in s[:4]:
        T(d, 'return_for_revision(:a, :e, :r::jsonb, gen_random_uuid())', a=rv, e=e, r=J({'what_to_fix': 'Show your steps'}))
    for e in s[1:4]:   # a revision handed in: version 2
        d.run("insert into submission (course_id, assessment_id, enrollment_id, version, state, sent_by, sent_at) values (:c, :a, :e, 2, 'sent', 'student', now())",
              c=c, a=rv, e=e)
        # As revision_finish leaves the request (the grade's mark and its returned date when the revision came in).
        d.run("""update revision_request r set revision_in_at = now(),
                     grade_mark = (select md5(coalesce(g.working_copy::text, '')) from (select 1) one
                                     left join grade_return g on g.enrollment_id = r.enrollment_id and g.assessment_id = r.assessment_id),
                     in_returned_at = (select g.returned_at from grade_return g where g.enrollment_id = r.enrollment_id and g.assessment_id = r.assessment_id)
                 where r.assessment_id = :a and r.enrollment_id = :e""", a=rv, e=e)
    T(d, 'upsert_tag_score(:e, :a, :t, 4)', e=s[2], a=rv, t=K['t1'])                     # grading the revision
    T(d, 'set_score_status(:e, :a, :s)', e=s[3], a=rv, s='NS')
    return c

def scen_kinds():
    d = world('kinds')
    c = every_kind(d, 'Every Kind 8', 'on_return')
    c2 = every_kind(d, 'Every Kind 9', 'on_save')
    # Other classes: Send Work off, the student page off, archived, deleted, and teacher B's.
    off = course(d, 'Send Work Off')
    d.run('update course set send_work = false where id = :c', c=off)
    po = course(d, 'Page Off')
    d.run('update course set student_page_enabled = false where id = :c', c=po)
    ar = course(d, 'Archived')
    dl = course(d, 'Deleted')
    for cc in (off, po, ar, dl):
        KK = structure(d, cc); e = enrol(d, cc, 'Zed'); a = piece(d, cc, KK, 'competencies'); hand_in(d, a, [e])
    T(d, 'archive_course(:c, true)', c=ar)
    d.run('update course set deleted_at = now() where id = :c', c=dl)
    cb = course(d, 'Bravo 10', B)
    KB = structure(d, cb); eb = enrol(d, cb, 'Bea', B); ab = piece(d, cb, KB, 'competencies'); hand_in(d, ab, [eb], B)

    mine = [c, c2, off, po, ar]
    app = app_counts(d, A, mine)
    got = app['counts']
    for cc, mode in ((c, 'When I Return Them'), (c2, 'As Soon As I Save')):
        titles = dict(d.all('select id, title from assessment where course_id = :c', c=cc))
        for aid, n in sorted(app['pieces'][cc].items(), key=lambda x: titles[x[0]]):
            mine_n = d.one('select public._push_class_to_grade(:c, :a)', c=cc, a=aid)
            ok('kinds: %s, %s: the same To Grade as the app (%s)' % (mode, titles[aid], n), mine_n == n, {'server': mine_n, 'app': n})
        ok('kinds: %s: every piece but the benchmark is compared' % mode, len(app['pieces'][cc]) == len(titles) - 1)
    server = {x: server_count(d, x) for x in mine}
    for x, name in zip(mine, ('every kind, When I Return Them', 'every kind, As Soon As I Save', 'Send Work off', 'the student page off', 'archived')):
        ok('kinds: %s: the same To Grade as the app' % name, got.get(x) == server[x], {'server': server[x], 'app': got.get(x)})
    ok('kinds: the class has work to grade on several pieces', server[c] >= 10, server[c])
    ok('kinds: Send Work off and the student page off count nothing', server[off] == 0 and server[po] == 0, (server[off], server[po]))
    total = d.one('select public.fv_teacher_to_grade(:t)', t=A)
    ok('kinds: fv_teacher_to_grade is the sum over the classes that count (not archived, not deleted)',
       total == server[c] + server[c2] + server[off] + server[po], (total, server))
    ok('kinds: an archived class with work to grade is left out of the sum', server[ar] == 1 and total == server[c] + server[c2], (server[ar], total))
    ok('kinds: teacher B has only their own', d.one('select public.fv_teacher_to_grade(:t)', t=B) == 1)
    d.close()

# == student ==
def sign_in(d, code):
    r = d.verify(code, birthday='2012-05-15'); assert r['ok'], r
    return r['session_token']

def scen_student():
    d = world('student')
    c1 = course(d, 'Science 8'); c2 = course(d, 'Art 8')
    K1 = structure(d, c1); K2 = structure(d, c2)
    e1 = enrol(d, c1, 'Ada'); e2 = enrol(d, c2, 'Ada')
    code1, _p, _r = d.make(e1, c1, A)
    code2, _p, _r = d.make(e2, c2, A)
    tok = sign_in(d, code1)
    r = d.verify(code2, birthday='2012-05-15', token=tok, add=True); assert r['ok'], r
    sess = d.one('select id from student_submit.device_session where token_hash = :t', t=tok)
    def count(): return d.one('select student_submit._device_new_count(:s)', s=sess)
    def page_to_do():
        r = S(d, "student_submit.page(:t, :e, 'ip')", t=tok, e=e1)
        return sum(x['to_do'] for x in r['classes'])
    def bulletins_new():
        r = S(d, "student_submit.bulletins(:t, :e, 'ip')", t=tok, e=e1)
        return sum(x['count'] for x in r['new'])
    ok('student: nothing posted, nothing new', count() == 0, count())
    a1 = piece(d, c1, K1, 'competencies', 'Lab 1'); a2 = piece(d, c1, K1, 'competencies', 'Lab 2'); a3 = piece(d, c2, K2, 'competencies', 'Sketch')
    ok('student: three pieces posted: to_do 3, as the page says', count() == 3 and page_to_do() == 3, (count(), page_to_do()))
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', e=e1, a=a1, t=K1['t1'])
    T(d, 'return_grades(:a, :ids::uuid[], gen_random_uuid())', a=a1, ids='{%s}' % e1)
    ok('student: one returned and not seen: still 3 (to_do 2, returned 1)', count() == 3 and page_to_do() == 2, (count(), page_to_do()))
    S(d, "student_submit.seen(:t, :e, :a::uuid[], 'ip')", t=tok, e=e1, a='{%s}' % a1)
    ok('student: seen: 2', count() == 2, count())
    T(d, 'upsert_tag_score(:e, :a, :t, 4)', e=e1, a=a1, t=K1['t1'])
    T(d, 'return_grades(:a, :ids::uuid[], gen_random_uuid())', a=a1, ids='{%s}' % e1)
    ok('student: returned again with a new grade: new again (3)', count() == 3, count())
    S(d, "student_submit.seen(:t, :e, :a::uuid[], 'ip')", t=tok, e=e1, a='{%s}' % a1)
    T(d, 'set_score_status(:e, :a, :s)', e=e1, a=a2, s='EXC')
    ok('student: Excused: off to_do (1)', count() == 1 and page_to_do() == 1, (count(), page_to_do()))
    b = T(d, "post_bulletin(:c, :b::jsonb, null, gen_random_uuid())", c=c1, b=J({'kind': 'announcement', 'body': 'Field trip Friday'}))
    ok('student: a bulletin: 2, as bulletins says', count() == 2 and bulletins_new() == 1, (count(), bulletins_new(), b))
    bid = d.one('select id from bulletin where course_id = :c', c=c1)
    S(d, "student_submit.bulletin_seen(:t, :e, :b::uuid[], 'ip')", t=tok, e=e1, b='{%s}' % bid)
    ok('student: the bulletin seen: 1', count() == 1 and bulletins_new() == 0, count())
    d.run('update enrollment set page_paused_at = now() where id = :e', e=e2)
    ok('student: the class paused for this student counts nothing (0)', count() == 0, count())
    d.run('update enrollment set page_paused_at = null where id = :e', e=e2)
    d.run('update student_card set stopped_at = now() where enrollment_id = :e', e=e2)
    ok('student: a stopped card counts nothing (0)', count() == 0, count())
    d.close()

# == access ==
def scen_access():
    d = world('access')
    c = course(d, 'Science 8'); K = structure(d, c); e = enrol(d, c, 'Ada')
    a = piece(d, c, K, 'competencies'); hand_in(d, a, [e])
    key = nid()
    r = T(d, 'save_push_subscription(:p, :k, :x, :i)', p=ep('a1'), k=KEY87, x=AUTH22, i=key)
    ok('access: a teacher keeps a phone', r == {'ok': True}, r)
    row = d.all('select teacher_id, device_session_id, last_count, last_pushed_at from push_subscription where endpoint = :p', p=ep('a1'))
    ok('access: the row is the teacher\'s, its number as now (1)', row == [[A, None, 1, None]], row)
    d.run('delete from push_subscription')
    r = T(d, 'save_push_subscription(:p, :k, :x, :i)', p=ep('a1'), k=KEY87, x=AUTH22, i=key)
    ok('access: the same key again replays and writes nothing', r == {'ok': True} and d.one('select count(*) from push_subscription') == 0, r)
    T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('a1'), k=KEY87, x=AUTH22)
    r = T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('a1'), k='C' + 'y' * 86, x=AUTH22)
    ok('access: the same phone again replaces its keys', d.all('select count(*), min(p256dh) from push_subscription') == [[1, 'C' + 'y' * 86]])
    for host in ('fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-by3p.notify.windows.com', 'api.push.apple.com'):
        r = T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('h-' + host, host), k=KEY87, x=AUTH22)
        ok('access: %s is a push service' % host, r == {'ok': True}, r)
    for bad in ('http://fcm.googleapis.com/x', 'https://evil.example.com/x', 'https://fcm.googleapis.com.evil.com/x',
                'https://127.0.0.1/x', 'https://fcm.googleapis.com/', 'https://fcm.googleapis.com/a b', 'https://x.notify.windows.com.evil/x',
                'https://fcm.googleapis.com/' + 'a' * 1100, None):
        r = T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=bad, k=KEY87, x=AUTH22)
        ok('access: %r is refused as not_supported' % (bad or 'no endpoint')[:60], r == {'ok': False, 'error': 'not_supported'}, r)
    for k, x in ((KEY87[:-1], AUTH22), (KEY87, AUTH22 + 'a'), (KEY87.replace('x', '+', 1), AUTH22), (None, AUTH22)):
        r = err(lambda: T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('k'), k=k, x=x))
        ok('access: bad keys stop with 22023', r and r[1] == '22023', r)
    r = err(lambda: T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', '', p=ep('z'), k=KEY87, x=AUTH22))
    ok('access: signed out: PT401', r and r[1] == 'PT401', r)
    # Another teacher's phone, and the cap.
    r = T(d, 'delete_push_subscription(:p, gen_random_uuid())', B, p=ep('a1'))
    ok('access: B cannot forget A\'s phone', r == {'ok': True, 'deleted': 0} and d.one('select count(*) from push_subscription where endpoint = :p', p=ep('a1')) == 1, r)
    r = T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', B, p=ep('a1'), k=KEY87, x=AUTH22)
    ok('access: the same phone signed in as B is B\'s now (A signed out there)', r == {'ok': True}
       and d.one('select teacher_id from push_subscription where endpoint = :p', p=ep('a1')) == B, r)
    for i in range(30):
        r = T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('cap%d' % i), k=KEY87, x=AUTH22)
    ok('access: at most 20 phones a teacher', r == {'ok': False, 'error': 'too_many'} and d.one('select count(*) from push_subscription where teacher_id = :a', a=A) == 20, r)
    r = T(d, 'delete_push_subscription(:p, gen_random_uuid())', p=ep('cap0'))
    ok('access: A forgets a phone', r == {'ok': True, 'deleted': 1}, r)
    # The student side.
    code, _p, _r = d.make(e, c, A)
    tok = sign_in(d, code)
    def sub(endpoint, t=None): return S(d, "student_submit.push_subscribe(:t, :p, :k, :x, 'ip')", t=t or tok, p=endpoint, k=KEY87, x=AUTH22)
    r = sub(ep('s1'))
    ok('access: a signed-in student keeps a phone, its number as now', r == {'ok': True}
       and d.all('select teacher_id is null, device_session_id is not null, last_count from push_subscription where endpoint = :p', p=ep('s1')) == [[True, True, 1]], r)
    ok('access: a token that is not a session: signed_out', sub(ep('s9'), 'f' * 64) == {'ok': False, 'error': 'signed_out'})
    ok('access: a student cannot take a teacher\'s phone', sub(ep('a1')) == {'ok': False, 'error': 'not_supported'})
    r = T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('s1'), k=KEY87, x=AUTH22)
    ok('access: a teacher cannot take a student\'s phone', r == {'ok': False, 'error': 'not_supported'}, r)
    for i in range(5): r = sub(ep('sc%d' % i))
    ok('access: at most 4 phones a session', r == {'ok': False, 'error': 'too_many'}, r)
    r = S(d, "student_submit.push_unsubscribe(:t, :p, 'ip')", t=tok, p=ep('sc0'))
    ok('access: a student forgets a phone', r == {'ok': True} and d.one('select count(*) from push_subscription where endpoint = :p', p=ep('sc0')) == 0, r)
    S(d, "student_submit.done(:t, 'ip')", t=tok)
    ok('access: Sign Out takes the session\'s phones with it', d.one('select count(*) from push_subscription where device_session_id is not null') == 0)
    ok('access: push_unsubscribe signed out says so', S(d, "student_submit.push_unsubscribe(:t, :p, 'ip')", t=tok, p=ep('s1')) == {'ok': False, 'error': 'signed_out'})
    d.run('delete from teacher where id = :b', b=B)
    ok('access: a teacher\'s rows go with the teacher', d.one('select count(*) from push_subscription where teacher_id = :b', b=B) == 0)
    # Who can reach what.
    for role in ('anon', 'authenticated', 'service_role', 'fv_badge_push', 'fv_student_submit'):
        r = err(lambda: d.role(role, 'select count(*) from public.push_subscription', A if role == 'authenticated' else None))
        ok('access: %s cannot read the table' % role, r is not None and r[1] == '42501', r)
    runs = {'anon': [], 'authenticated': ['public.save_push_subscription(text,text,text,uuid)', 'public.delete_push_subscription(text,uuid)'],
            'service_role': ['public.save_push_subscription(text,text,text,uuid)', 'public.delete_push_subscription(text,uuid)',
                             'student_submit.push_subscribe(text,text,text,text,text)', 'student_submit.push_unsubscribe(text,text,text)'],
            'fv_student_submit': ['student_submit.push_subscribe(text,text,text,text,text)', 'student_submit.push_unsubscribe(text,text,text)'],
            'fv_badge_push': ['fv_private.badge_push_due(integer)', 'fv_private.badge_push_done(jsonb)']}
    for role, allowed in runs.items():
        may = sorted(f for f in NEW if d.one('select has_function_privilege(:r, to_regprocedure(:f), \'execute\')', r=role, f=f))
        ok('access: %s may run only %s' % (role, ', '.join(allowed) or 'none of them'), may == sorted(allowed), may)
    r = err(lambda: d.role('fv_badge_push', "select fv_private.badge_push_due(10)"))
    ok('access: fv_badge_push runs badge_push_due', r is None, r)
    r = err(lambda: d.role('fv_badge_push', "select public.fv_teacher_to_grade('%s')" % A))
    ok('access: fv_badge_push cannot ask a teacher\'s number', r is not None and r[1] == '42501', r)
    r = err(lambda: d.role('authenticated', "select public.fv_teacher_to_grade('%s')" % A, A))
    ok('access: a teacher cannot call fv_teacher_to_grade through the API', r is not None and r[1] == '42501', r)
    d.close()

# == due ==
def scen_due():
    d = world('due')
    c = course(d, 'Science 8'); K = structure(d, c)
    st = [enrol(d, c, n) for n in ('Ada', 'Ben', 'Cal', 'Dee')]
    a = piece(d, c, K, 'competencies')
    T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('t1'), k=KEY87, x=AUTH22)
    pid = d.one('select id from push_subscription')
    def call(): return d.one('select fv_private.badge_push_call()')
    def due(n=50): return d.role('fv_badge_push', 'select fv_private.badge_push_due(%d)' % n)[0][0]['due']
    def done(res): return d.role('fv_badge_push', "select fv_private.badge_push_done('%s'::jsonb)" % J(res))[0][0]
    def row(): return d.all('select last_count, due_count, due_since is not null, claimed_at is not null, failures from push_subscription where id = :i', i=pid)
    ok('due: nothing in: nothing due, nothing posted', call() is None and due() == [], row())
    hand_in(d, a, st[:2])
    r = err(call)
    ok('due: two in: due, and without the Vault secrets the call fails so cron shows it', r is not None and 'Vault secrets' in r[0], r)
    d.run("insert into vault.decrypted_secrets values ('fv_badge_push_url', 'https://example.com/x'), ('fv_badge_push_secret', :s)", s='ab' * 32)
    r = err(call)
    ok('due: another address is refused', r is not None and 'not this project' in r[0], r)
    d.run("update vault.decrypted_secrets set decrypted_secret = :u where name = 'fv_badge_push_url'", u=URL)
    d.run("update vault.decrypted_secrets set decrypted_secret = 'short' where name = 'fv_badge_push_secret'")
    r = err(call)
    ok('due: a secret that is not 64 hex characters is refused', r is not None and '64 lower-case hex' in r[0], r)
    d.run("update vault.decrypted_secrets set decrypted_secret = :s where name = 'fv_badge_push_secret'", s='ab' * 32)
    ok('due: with them the call posts (pg_net\'s request id)', call() == 0, row())
    ok('due: the row: last 0, due 2', row() == [[0, 2, True, False, 0]], row())
    got = due()
    ok('due: badge-push is given the phone, its keys, the number and the kind, nothing else',
       got == [{'id': pid, 'endpoint': ep('t1'), 'p256dh': KEY87, 'auth': AUTH22, 'count': 2, 'kind': 'teacher'}], got)
    ok('due: claimed: a second run gets nothing', due() == [])
    call()
    ok('due: a call while it is claimed leaves it alone', row() == [[0, 2, True, True, 0]], row())
    r = done([{'id': pid, 'count': 2, 'outcome': 'sent'}])
    ok('due: sent: 2 kept as the last, nothing due', r['sent'] == 1 and row() == [[2, None, False, False, 0]], (r, row()))
    hand_in(d, a, [st[2]])
    call()
    ok('due: a rise within 15 minutes of a push waits (not due, but seen waiting)', row() == [[2, None, True, False, 0]] and due() == [], row())
    d.run("update push_subscription set last_pushed_at = now() - interval '16 minutes'")
    call()
    ok('due: after 15 minutes it is due with the number now (3)', row()[0][:2] == [2, 3], row())
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', e=st[0], a=a, t=K['t1'])
    T(d, 'upsert_tag_score(:e, :a, :t, 3)', e=st[1], a=a, t=K['t1'])
    call()
    ok('due: it fell to 1 before it was sent: 1 kept, nothing sent', row() == [[1, None, False, False, 0]] and due() == [], row())
    hand_in(d, a, [st[3]])
    d.run("update push_subscription set last_pushed_at = now() - interval '16 minutes'")
    call(); got = due()
    r = done([{'id': pid, 'count': 2, 'outcome': 'failed'}])
    ok('due: failed: tried again later, still seen waiting', r['failed'] == 1 and row() == [[1, None, True, False, 1]], row())
    ok('due: the hourly check passes while it has waited under 30 minutes', d.one('select fv_private.badge_push_check()') == 0)
    d.run("update push_subscription set due_since = now() - interval '31 minutes'")
    r = err(lambda: d.one('select fv_private.badge_push_check()'))
    ok('due: waited more than 30 minutes: the hourly check fails, so cron shows it', r is not None and 'badge push: 1 phone' in r[0], r)
    d.run("update push_subscription set failures = 47, last_pushed_at = now() - interval '16 minutes'")
    call(); due()
    done([{'id': pid, 'count': 2, 'outcome': 'failed'}])
    ok('due: the 48th failure in a row forgets the phone', d.one('select count(*) from push_subscription') == 0)
    T(d, 'save_push_subscription(:p, :k, :x, gen_random_uuid())', p=ep('t2'), k=KEY87, x=AUTH22)
    pid2 = d.one('select id from push_subscription')
    d.run("update push_subscription set last_count = 0")
    call(); due()
    done([{'id': pid2, 'count': 2, 'outcome': 'gone'}])
    ok('due: gone (404 or 410): the row is deleted', d.one('select count(*) from push_subscription') == 0)
    for bad in ([{'id': 'x', 'count': 1, 'outcome': 'sent'}], [{'id': pid, 'count': -1, 'outcome': 'sent'}], [{'id': pid, 'count': 1.5, 'outcome': 'sent'}],
                [{'id': pid, 'count': 1, 'outcome': 'maybe'}], {'id': pid}, [1]):
        r = err(lambda: done(bad))
        ok('due: a result of the wrong shape stops with 22023: %s' % J(bad)[:50], r is not None and r[1] == '22023', r)
    r = err(lambda: due(0))
    ok('due: a limit of 0 stops with 22023', r is not None and r[1] == '22023', r)
    # A student's phone: an expired session is not counted or checked.
    code, _p, _r = d.make(st[0], c, A)
    tok = sign_in(d, code)
    S(d, "student_submit.push_subscribe(:t, :p, :k, :x, 'ip')", t=tok, p=ep('s1'), k=KEY87, x=AUTH22)
    sid = d.one('select id from push_subscription where device_session_id is not null')
    piece(d, c, K, 'competencies', 'Posted later')
    call(); got = due()
    ok('due: a student\'s rise is due with kind student', [(g['kind'], g['count']) for g in got] == [('student', 2)], got)
    done([{'id': sid, 'count': 2, 'outcome': 'sent'}])
    piece(d, c, K, 'competencies', 'Posted again')
    d.run("update push_subscription set last_pushed_at = now() - interval '1 hour', due_since = now() - interval '1 hour'")
    d.run("update student_submit.device_session set expires_at = now() - interval '1 minute'")
    call()
    ok('due: an expired session is not counted, sent or checked', due() == [] and d.one('select fv_private.badge_push_check()') == 0)
    d.close()

# == apply ==
def scen_apply():
    d = base('apply')
    before = catalog(d.c)
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    once = catalog(d.c)
    r = d.file(FILE)
    diff = differences(once, catalog(d.c))
    ok('apply: a second run applies and changes nothing', r == 'ok' and not any(diff), (r, diff))
    r = d.file(UNDO)
    ok('apply: the undo runs', r == 'ok', r)
    diff = differences(before, catalog(d.c))
    ok('apply: after the undo the catalog is as before the file', not any(diff), diff)
    ok('apply: the jobs and the login are gone', d.one("select count(*) from cron.job where jobname like 'fv_badge_push%'") == 0
       and d.one("select count(*) from pg_roles where rolname = 'fv_badge_push'") == 0)
    # Each guard stops with nothing changed.
    d.run("create or replace function student_submit._listed(p_assessment public.assessment, p_today date) returns boolean language sql immutable parallel safe set search_path to '' as $$ select true $$")
    r = d.file(FILE)
    ok('apply: a relied-on function not as tested stops it', r.startswith('STOPPED') and 'not the definition' in r
       and d.one("select to_regclass('public.push_subscription')") is None, r)
    d.close()
    d = base('apply2')
    d.run("select cron.schedule('fv_badge_push', '* * * * *', 'select 1')")
    r = d.file(FILE)
    ok('apply: a job of that name running something else stops it', r.startswith('STOPPED') and 'runs something else' in r
       and d.one("select to_regclass('public.push_subscription')") is None, r)
    d.close()
    text = open(os.path.join(HERE, FILE)).read()
    ok('apply: the file is plain ASCII with no backslash', all(ord(ch) < 128 for ch in text) and '\\' not in text)
    utext = open(os.path.join(HERE, UNDO)).read()
    ok('apply: the undo is plain ASCII with no backslash', all(ord(ch) < 128 for ch in utext) and '\\' not in utext)

# == fingerprints ==
def write_fingerprints():
    d = base('fp')
    text = open(os.path.join(HERE, FILE)).read()
    r = d.statements(ccc.split(without_last_check(text)))
    if r != 'ok': sys.exit('the file does not apply: ' + r)
    rows = []
    for f in NEW:
        m = d.one('select md5(pg_get_functiondef(to_regprocedure(:f)))', f=f)
        runs = re.search(r"\('%s', '[0-9a-z]+', '(\w+)'\)" % re.escape(f), text).group(1)
        rows.append("('%s', '%s', '%s')" % (f, m, runs))
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN final\n)(.*?)([ \t]*-- FINGERPRINTS-END)', re.S)
    def put(mm):
        indent = re.match(r'[ \t]*', mm.group(3)).group(0)
        return mm.group(1) + ',\n'.join(indent + x for x in rows) + '\n' + mm.group(3)
    open(os.path.join(HERE, FILE), 'w').write(pat.sub(put, text, count=1))
    print('wrote %d fingerprints' % len(rows))
    d.close()

SCENARIOS = {'cases': scen_cases, 'kinds': scen_kinds, 'student': scen_student, 'access': scen_access, 'due': scen_due, 'apply': scen_apply}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        write_fingerprints(); sys.exit(0)
    for name in args or list(SCENARIOS):
        SCENARIOS[name]()
    finish()
