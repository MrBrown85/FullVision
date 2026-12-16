"""Take Back a returned grade: migrations/2026121701_take_back_return.sql and 2026121702_take_back_student_reads.sql on
a database rebuilt from the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check;
sections/2026-12-16-take-back-return.md). Never against gradebook-prod.

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 take_back_return.py fingerprints   write the md5 lists
    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 take_back_return.py [scenario ...]
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, as live's postgres
    FV_RACE_RUNS=<n>     rounds of the race (150)

PGDATABASE is only a template: every scenario runs on its own copy, with teachers A and B seeded by tests/db/seed.sql.

  cases    Every case of tests/fixtures/grade-state-cases.json, through the app's own functions.
  rule     A same-key retry; the history row; two students, one named; not_holding; a DIBELS piece; another teacher;
           a visitor; the Note for the Report; Opened; the counts; a piece deleted (kept), a student and a class deleted (gone); the 2-year cleanup.
  order    An older Return after a newer Take Back and the reverse, through each Return function; a late Return that
           arrives before a later-made Take Back; what a skipped student does not get; marks given on a returned piece;
           a class that returns every save at once skips nothing; the class switch made before a Take Back.
  reads    What the student page is sent: marks (a group's too), writing comments, the count, the revision and the
           reflection hidden, then shown on the next Return; marks with no grade still shown; revision_start and reply
           refused; an open revision cancelled, a finished one kept; a piece cleared and taken back, with Mark Up.
  repair   The nightly repair leaves a taken-back row.
  race     Take Back, update_course, Return Work and score saves on one class at once: no error, no deadlock.
  apply    The pre-check; guard stops; only the named things change; no row changes; a second run; the post-check.
  undo     Rows taken back go back to Returned, the catalog is as before, and the files apply again.
"""
import json, os, re, sys, threading, uuid
from step3_common import *

FILES = ['../2026121701_take_back_return.sql', '../2026121702_take_back_student_reads.sql']
UNDOS = ['take-back-student-reads-undo.sql', 'take-back-return-undo.sql']     # in the order they run
PRE, POST = 'take-back-return-live-precheck.sql', 'take-back-return-live-postcheck.sql'
SVC, BOTH = 'service_role', MAY
EDGE = 'service_role'
same = lambda s, may: (s, s, may)
REPLACES = [
    [('public._grade_return_one(uuid,uuid,timestamptz)', 'public._grade_return_one(uuid,uuid,timestamptz,timestamptz)', SVC),
     same('public._grade_return_apply(uuid,uuid,jsonb,jsonb)', SVC), same('public._grade_return_release()', SVC),
     ('public.return_grades(uuid,uuid[],uuid)', 'public.return_grades(uuid,uuid[],uuid,bigint)', BOTH),
     ('public.return_work(uuid,uuid[],uuid)', 'public.return_work(uuid,uuid[],uuid,bigint)', BOTH),
     ('public.return_for_revision(uuid,uuid,jsonb,uuid)', 'public.return_for_revision(uuid,uuid,jsonb,uuid,bigint)', BOTH),
     same('public.list_course_grade_returns(uuid)', BOTH), same('public.course_draft_count(uuid)', BOTH),
     same('public.fv_retention_cleanup()', SVC)],
    [same('student_submit.%s' % s, EDGE) for s in (
        'markup(text,uuid,uuid,text)', 'writing(text,uuid,uuid,text)', 'reply(text,uuid,uuid,jsonb,text)',
        'revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)', 'feedback(text,uuid,text)')]]
MAKES = [[('public.take_back_return(uuid,uuid[],uuid,bigint)', BOTH), ('fv_private.grade_return_take_back_gone()', '')], []]
RELIES = [['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'public.fv_owns_assessment(uuid)',
           'fv_private.change_time(bigint)', 'fv_private.class_settings_newer_since()', 'public._grade_copy(uuid,uuid)',
           'public._grade_return_holds(uuid)', 'public._grade_return_lock_first(uuid)', 'public._grade_return_lock(uuid)',
           'public._revision_settle(uuid,uuid,boolean)', 'public._markup_give(uuid,uuid)',
           'public._touch_course_sync_cursor(uuid,text)', 'public.update_course(uuid,jsonb,uuid,bigint)'],
          ['public._grade_return_lock_first(uuid)', 'public._revision_settle(uuid,uuid,boolean)']]

class TB:
    """What step3_common's Copy asks of a file under test: its name, whether it is applied, and its undo."""
    prefix = 'tb'; file = FILES[0]; undo = UNDOS[1]; NEW = 'public.take_back_return(uuid,uuid[],uuid,bigint)'
    def applied(self, d): return md5(d, self.NEW) != 'absent'
SPEC = TB()
def seeded_copy(tag, with_files=True):
    if md5_template() != 'absent': sys.exit('the template holds the files under test: rebuild it from before them')
    d = Copy(SPEC, tag)
    # The edge function's login, as live has it, where this server has the role.
    if d.one("select count(*) from pg_roles where rolname = 'fv_student_submit'"):
        for s, _, _ in REPLACES[1]: d.run('grant execute on function %s to fv_student_submit' % s)
    if with_files:
        for f in FILES:
            r = d.file(f); ok('(setup %s) %s applies' % (tag, f[3:13]), r == 'ok', r)
    return d
def md5_template():
    c = Db.__new__(Db); from card_codes_common import connect
    c.c = connect(); c.in_tx = False
    try: return md5(c, TB.NEW)
    finally: c.c.close()

# ── A class of its own, through the app's functions ──
class World:
    def __init__(self, d, mode='on_return', page=True):
        self.d = d
        self.course = d.T("create_course(p_name => 'Take Back', p_grading_system => 'both', p_idempotency_key => cast(:k as uuid))", k=u4())
        self.mode(page, mode)
        d.T("set_course_send_work(cast(:c as uuid), '{\"send_work\": true}', cast(:k as uuid))", c=self.course, k=u4())
        d.T("set_course_feedback_options(cast(:c as uuid), '{\"reflect_on_feedback\": true}', cast(:k as uuid))", c=self.course, k=u4())
        self.e = [json_of(d.T("create_student_and_enroll(cast(:c as uuid), cast(:n as text), 'Test', p_idempotency_key => cast(:k as uuid))",
                              c=self.course, n='Student %d' % i, k=u4()))['enrollment_id'] for i in range(3)]
        self.token = {}
        for i, e in enumerate(self.e):
            t = uuid.uuid4().hex * 2
            card = d.one("insert into student_card (enrollment_id, code_hmac, pw_hmac, key_id, seq, works_until) values (cast(:e as uuid), :h, :p, '0000000a', :s, current_date + 30) returning id",
                         e=e, h=t[::-1], p=uuid.uuid4().hex * 2, s=100 + i)
            ds = d.one("insert into student_submit.device_session (token_hash, expires_at) values (:t, now() + interval '1 day') returning id", t=t)
            d.run('insert into student_submit.device_session_enrollment (session_id, enrollment_id, card_id) values (cast(:s as uuid), cast(:e as uuid), cast(:c as uuid))', s=ds, e=e, c=card)
            self.token[e] = t
    def mode(self, page, returns, ago=None):
        self.d.T('update_course(cast(:c as uuid), cast(:p as jsonb), cast(:k as uuid), cast(:m as bigint))', c=self.course, k=u4(), m=ago,
                 p=json.dumps({'student_page_enabled': page, 'return_grades': returns}))
    def piece(self, work='points'):
        d = self.d; a = u4(); r = None
        if work == 'rubric':
            self.k = {n: u4() for n in ('r', 'c1', 'c2', 'k1', 'k2')}; r = self.k['r']
            self.rubric(self.k, 'Lab Report')
        d.run("""insert into assessment (id, course_id, title, score_mode, max_points, rubric_id, students_send, students_see_markup, date_assigned)
                 values (cast(:a as uuid), cast(:c as uuid), :t, :m, cast(:p as numeric), cast(:r as uuid), 'photos', true, current_date - 7)""", a=a, c=self.course, t=work + ' work',
              m=work if work in ('points', 'dibels') else 'proficiency', p=10 if work == 'points' else None, r=r)
        if work == 'competencies':
            subj, sect = u4(), u4(); self.t = {'t1': u4(), 't2': u4()}
            d.run("insert into subject (id, course_id, name) values (cast(:s as uuid), cast(:c as uuid), 'Science')", s=subj, c=self.course)
            d.run("insert into section (id, course_id, subject_id, name) values (cast(:x as uuid), cast(:c as uuid), cast(:s as uuid), 'Questioning')", x=sect, c=self.course, s=subj)
            for n, t in self.t.items():
                d.run("insert into tag (id, section_id, label, code) values (cast(:t as uuid), cast(:x as uuid), :n, :n)", t=t, x=sect, n=n)
                d.run("insert into assessment_tag (assessment_id, tag_id) values (cast(:a as uuid), cast(:t as uuid))", a=a, t=t)
        return a
    def rubric(self, k, name):
        d = self.d
        d.run("insert into rubric (id, course_id, name, style) values (cast(:r as uuid), cast(:c as uuid), :n, 'advanced')", r=k['r'], c=self.course, n=name)
        for i, (x, y) in enumerate((('c1', 'k1'), ('c2', 'k2'))):
            d.run("insert into criterion (id, rubric_id, name, display_order) values (cast(:x as uuid), cast(:r as uuid), :n, :i)", x=k[x], r=k['r'], n=x, i=i)
            d.run("insert into criterion_check (id, criterion_id, level, label) values (cast(:y as uuid), cast(:x as uuid), 3, :n)", y=k[y], x=k[x], n=y)
    def score(self, e, a, v, m=0):
        return self.d.T('upsert_score(cast(:e as uuid), cast(:a as uuid), cast(:v as numeric), cast(:m as smallint))', e=e, a=a, v=v, m=m)
    def call(self, fn, a, es, ago=None, key=None, uid=A):
        return json_of(self.d.T('%s(cast(:a as uuid), cast(:s as uuid[]), cast(:k as uuid), cast(:m as bigint))' % fn, uid, a=a,
                                s='{%s}' % ','.join(es), k=key or u4(), m=ago))
    def ret(self, a, es, **kw): return self.call('return_grades', a, es, **kw)
    def work(self, a, es, **kw): return self.call('return_work', a, es, **kw)
    def take(self, a, es, **kw): return self.call('take_back_return', a, es, **kw)
    def revise(self, a, e, ago=None, key=None):
        return json_of(self.d.T("return_for_revision(cast(:a as uuid), cast(:e as uuid), '{\"what_to_fix\": \"Label the axes\"}', cast(:k as uuid), cast(:m as bigint))",
                                a=a, e=e, k=key or u4(), m=ago))
    def row(self, e, a):
        r = self.d.all('select to_jsonb(g)::text from grade_return g where enrollment_id = cast(:e as uuid) and assessment_id = cast(:a as uuid)', e=e, a=a)
        return json.loads(r[0][0]) if r else None
    def state(self, e, a):
        g = self.row(e, a)
        return 'none' if not g else 'draft' if g['is_draft'] or g.get('taken_back_at') else 'returned' if g['returned_at'] else 'none'
    def given(self, e, a): return json_of(self.d.one('select student_submit._returned_grade(cast(:e as uuid), cast(:a as uuid))::text', e=e, a=a))
    def student(self, fn, e, a=None):
        args = 'cast(:t as text), cast(:e as uuid), ' + ('cast(:a as uuid), ' if a else '') + "'hash'"
        return json_of(self.d.service('student_submit.%s(%s)::text' % (fn, args), t=self.token[e], e=e, **({'a': a} if a else {})))
    def feedback(self, e, a): return next((x for x in self.student('feedback', e)['assessments'] if x['id'] == a), {})
    def page(self, e, a, marks=True, version=1, sent_by='student'):
        """A page of work handed in, with a mark waiting on it."""
        d = self.d; s, f = u4(), u4()
        d.run("""insert into submission (id, course_id, assessment_id, enrollment_id, version, state, intent, sent_by, sent_at)
                 values (cast(:s as uuid), cast(:c as uuid), cast(:a as uuid), cast(:e as uuid), :v, 'sent', 'new', :b, clock_timestamp())""", s=s, c=self.course, a=a, e=e, v=version, b=sent_by)
        d.run("""insert into submission_file (id, submission_id, page, path, thumb_path, bytes, thumb_bytes, declared_bytes, declared_thumb_bytes, width, height, sha256, rotation, added_by, link_dies_at)
                 values (cast(:f as uuid), cast(:s as uuid), 1, :p, :q, 1000, 100, 1000, 100, 800, 600, :h, 0, 'student', now() + interval '1 day')""",
              f=f, s=s, p='%s/%s/%s.jpg' % (self.course, s, f), q='%s/%s/%s-thumb.jpg' % (self.course, s, f), h='ab' * 32)
        if marks: self.mark(f, e, a)
        return s, f
    def mark(self, f, e, a, text='See me'):
        self.d.run("""insert into markup (file_id, course_id, assessment_id, enrollment_id, working, working_rev, working_at)
                      values (cast(:f as uuid), cast(:c as uuid), cast(:a as uuid), cast(:e as uuid), cast(:m as jsonb), 1, now())
                      on conflict (file_id) do update set working = excluded.working, working_rev = markup.working_rev + 1""",
                   f=f, c=self.course, a=a, e=e, m=json.dumps({'v': 1, 'marks': [{'type': 'note', 'text': text, 'x': 0.1, 'y': 0.1}]}))
    def given_marks(self, f): return self.d.one('select given is not null and given_rev = working_rev from markup where file_id = cast(:f as uuid)', f=f)
def json_of(v): return json.loads(v) if isinstance(v, str) and v[:1] in '{[' else v

# ── The shared cases ──
def scen_cases():
    d = seeded_copy('cases'); doc = json.load(open(os.path.join(HERE, '..', '..', 'tests', 'fixtures', 'grade-state-cases.json')))
    ok('cases: the file is format 1 and has the Take Back cases', doc['format'] == 1 and sum('Take Back' in c['name'] for c in doc['cases']) >= 12)
    w = World(d)
    for case in doc['cases']:
        w.mode(case['class']['student_page'], case['class']['return_grades'])
        a = w.piece(case['work']); who = {'s1': w.e[0], 's2': w.e[1]}; last = {}; n = 0
        ids = dict(getattr(w, 't', {}) if case['work'] == 'competencies' else w.k if case['work'] == 'rubric' else {})
        names = {v: k for k, v in ids.items()}
        sym = lambda g: g and dict(g, tags={names.get(i, i): v for i, v in g['tags'].items()}, criteria={names.get(i, i): v for i, v in g['criteria'].items()},
                                   checks=sorted(names.get(i, i) for i in g['checks']))
        for st in case['steps']:
            kind = st.get('do'); e = who[st.get('student', 's1')]; es = [who[x] for x in st.get('students', [])] or [e]
            T = lambda sql, **kw: d.T(sql, e=e, a=a, **kw)
            EA = 'cast(:e as uuid), cast(:a as uuid)'
            if kind == 'level': T('upsert_tag_score(%s, cast(:t as uuid), cast(:v as integer), cast(:m as smallint), :c)' % EA, t=ids[st['tag']], v=st['value'], m=st.get('modifier', 0), c=st.get('comment'))
            elif kind == 'criterion': T('upsert_rubric_score(%s, cast(:x as uuid), cast(:v as integer), cast(:m as smallint), :c, :b)' % EA, x=ids[st['criterion']], v=st['value'], m=st.get('modifier', 0), c=st.get('comment'), b=st.get('beyond'))
            elif kind == 'score': w.score(e, a, st['value'], st.get('modifier', 0))
            elif kind == 'tick': T('set_rubric_check(%s, cast(:x as uuid), :on)' % EA, x=ids[st['check']], on=st['on'])
            elif kind == 'comment': T('save_score_comment(%s, :t)' % EA, t=st['text'])
            elif kind == 'note': T('save_score_report_note(%s, :t, cast(:k as uuid))' % EA, t=st['text'], k=u4())
            elif kind == 'status': T('set_score_status(%s, :s)' % EA, s=st['status'])
            elif kind == 'clear': T('clear_score(%s)' % EA)
            elif kind == 'return': w.ret(a, es)
            elif kind == 'take_back':
                try: w.take(a, es)
                except Exception as x: ok('case: %s: Take Back' % case['name'], False, message(x))
            elif kind == 'seen':
                d.run("""insert into grade_return (enrollment_id, assessment_id, seen_at) values (cast(:e as uuid), cast(:a as uuid), clock_timestamp())
                         on conflict (enrollment_id, assessment_id) do update set seen_at = excluded.seen_at""", e=e, a=a)
            elif kind == 'class': w.mode(st['student_page'], st['return_grades'])
            elif kind == 'move_rubric':
                new = {n: u4() for n in ('r', 'c1', 'c2', 'k1', 'k2')}; w.rubric(new, 'Lab Report (copy)')
                d.run('update assessment set rubric_id = cast(:r as uuid) where id = cast(:a as uuid)', r=new['r'], a=a)
                d.T('move_rubric_scores(cast(:a as uuid), cast(:r as uuid), cast(:m as jsonb), cast(:k as jsonb), cast(:i as uuid))', a=a, r=new['r'], i=u4(),
                    m=json.dumps({ids['c1']: new['c1'], ids['c2']: new['c2']}), k=json.dumps({ids['k1']: new['k1'], ids['k2']: new['k2']}))
                for x, y in (('c1', 'c3'), ('c2', 'c4'), ('k1', 'k3'), ('k2', 'k4')): ids[y] = new[x]; names[new[x]] = y
            elif kind == 'delete':
                d._as('authenticated', A, 'delete from %s where id = cast(:i as uuid)' % {'criterion': 'criterion', 'tag': 'tag', 'check': 'criterion_check'}[st['what']], {'i': ids[st['id']]})
            elif kind: raise ValueError(kind)
            else:
                n += 1; want = dict(st['expect']); e = who[want.pop('for', 's1')]; g = w.given(e, a)
                got = {'state': w.state(e, a), 'student': sym(g['grade']), 'status': g['status'], 'previous': sym(g['previous']), 'updated': g['updated_at'] is not None}
                if 'returned_at' in want: got['returned_at'] = 'unchanged' if g['returned_at'] == last.get(e) else 'changed'
                last[e] = g['returned_at']
                ok('case: %s (check %d)' % (case['name'], n), got == want, {'got': got, 'want': want})
    d.close()

# ── The rule beyond the cases ──
def scen_rule():
    d = seeded_copy('rule'); w = World(d); a = w.piece(); e1, e2, e3 = w.e
    for e, v in ((e1, 7), (e2, 8)): w.score(e, a, v)
    w.ret(a, [e1, e2]); was = w.row(e1, a)
    d.run("update grade_return set seen_at = clock_timestamp() where enrollment_id = cast(:e as uuid) and assessment_id = cast(:a as uuid)", e=e1, a=a)
    k = u4(); v0 = d.one('select version from course_sync_cursor where course_id = cast(:c as uuid)', c=w.course)
    r = w.take(a, [e1, e3], key=k)
    ok('rule: the answer names who was taken back; one with nothing returned is not in it', r['taken_back'] == 1 and r['enrollment_ids'] == [e1] and r['skipped'] == [], r)
    ok('rule: other devices reload the class', d.one('select version from course_sync_cursor where course_id = cast(:c as uuid)', c=w.course) > v0)
    g = w.row(e1, a)
    ok('rule: the row: not returned, a draft, the copy they had kept as the Before, seen_at and the working copy as they were',
       g['returned_at'] is None and g['is_draft'] and g['previous_copy'] == was['working_copy'] and g['updated_at'] is None and g['seen_at'] and g['working_copy'] == was['working_copy']
       and g['taken_back_at'] == g['return_changed_at'] and g['taken_back_at'], g)
    ok('rule: the student not named keeps the grade', w.given(e2, a)['grade']['value'] == 8)
    h = [json.loads(x[0]) for x in d.all('select to_jsonb(h)::text from grade_return_take_back h')]
    ok('rule: one history row: who, when, what the student had', len(h) == 1 and h[0]['enrollment_id'] == e1 and h[0]['taken_back_by'] == A and h[0]['copy']['value'] == 7
       and h[0]['returned_at'] == was['returned_at'] and h[0]['seen_at'], h)
    r2 = w.take(a, [e1, e3], key=k)
    ok('rule: the same key again gives the same answer and writes nothing', r2 == r and d.one('select count(*) from grade_return_take_back') == 1, r2)
    r3 = w.take(a, [e1])
    ok('rule: a second Take Back with a new key changes nothing and is no error', r3['taken_back'] == 0 and d.one('select count(*) from grade_return_take_back') == 1, r3)
    ok('rule: list_course_grade_returns sends taken_back_at', d.T('list_course_grade_returns(cast(:c as uuid))::text', c=w.course).count('taken_back_at') == 1)
    ok('rule: course_draft_count counts it', d.T('course_draft_count(cast(:c as uuid))', c=w.course) == 1)
    d.T('clear_score(cast(:e as uuid), cast(:a as uuid))', e=e1, a=a)
    ok('rule: and still with the grade cleared', d.T('course_draft_count(cast(:c as uuid))', c=w.course) == 1 and not w.row(e1, a)['is_draft'] and 'taken_back_at' in d.T('list_course_grade_returns(cast(:c as uuid))::text', c=w.course))
    w.score(e1, a, 9); w.ret(a, [e1]); g = w.row(e1, a)
    ok('rule: returned again: Updated, the Before kept, no longer taken back, and not yet opened', g['taken_back_at'] is None and g['previous_copy']['value'] == 7 and g['updated_at'] and g['seen_at'] < g['returned_at'], g)
    # The Note for the Report: a held note stops counting, and the next Return prints the note as it stands.
    w.score(e2, a, 6); d.T('save_score_report_note(cast(:e as uuid), cast(:a as uuid), :t, cast(:k as uuid))', e=e2, a=a, t='New note', k=u4())
    held = w.row(e2, a)['held_note_at']; w.take(a, [e2]); g = w.row(e2, a)
    ok('rule: a held Note for the Report is left on the row and stops counting', held and g['held_note_at'] == held and g['returned_at'] is None
       and 'held_note' not in d.T('list_course_grade_returns(cast(:c as uuid))::text', c=w.course))
    dib = w.piece('dibels'); d.T("save_score_comment(cast(:e as uuid), cast(:a as uuid), 'x')", e=e1, a=dib)
    ok('rule: a DIBELS piece is left alone', w.take(dib, [e1])['taken_back'] == 0)
    x = refused(lambda: w.take(a, [e2], uid=B)); ok('rule: another teacher is refused', x and x[0] == 'P0002', x)
    x = refused(lambda: w.call('take_back_return', a, [e2], uid='')); ok('rule: no one signed in is refused', x is not None, x)
    x = refused(lambda: d.role('anon', "select take_back_return(cast(:a as uuid), '{}')", a=a)); ok('rule: a visitor may not run it (42501)', x and x[0] == '42501', x)
    ok('rule: the owner reads the history, another teacher none of it', d.T('count(*) from grade_return_take_back') == 2 and d.T('count(*) from grade_return_take_back', B) == 0)
    x = refused(lambda: d._as('authenticated', A, 'delete from grade_return_take_back', {})); ok('rule: and no one may change it', x and x[0] == '42501', x)
    b = World(d, 'on_save'); p = b.piece(); b.score(b.e[0], p, 5)
    x = refused(lambda: b.take(p, [b.e[0]])); ok('rule: a class on As Soon As I Save is refused: not_holding', x == ('P0001', 'not_holding') and b.state(b.e[0], p) == 'returned', x)
    b.mode(False, 'on_return'); x = refused(lambda: b.take(p, [b.e[0]])); ok('rule: and one with its Student Page off', x and x[1] == 'not_holding', x)
    d.run("update grade_return_take_back set created_at = now() - interval '3 years' where enrollment_id = cast(:e as uuid)", e=e2)
    r = json_of(d.one('select fv_retention_cleanup()::text')); ok('rule: the nightly cleanup deletes history after 2 years', r['take_back_purged'] == 1 and d.one('select count(*) from grade_return_take_back') == 1, r)
    w.score(e2, a, 4); w.ret(a, [e2]); w.take(a, [e2])
    d.run('delete from enrollment where id = cast(:e as uuid)', e=e2); ok("rule: a student's history goes with them", d.one('select count(*) from grade_return_take_back') == 1)
    d.run('delete from assessment where id = cast(:a as uuid)', a=a); ok('rule: a piece deleted for good keeps its history (as mark_audit), and its row goes', d.one('select count(*) from grade_return_take_back') == 1 and w.row(e1, a) is None)
    a = w.piece(); w.score(e1, a, 4); w.ret(a, [e1]); w.take(a, [e1]); n = d.one('select count(*) from grade_return_take_back')
    d.run('delete from course where id = cast(:c as uuid)', c=w.course); ok("rule: and a class's with it", n == 2 and d.one('select count(*) from grade_return_take_back') == 0)
    d.close()

# ── Two devices ──
def scen_order():
    d = seeded_copy('order'); w = World(d); e1, e2, e3 = w.e; OLD = 2 * HOUR; MID = HOUR
    def fresh(v=7):
        """Returned three hours ago; then a change waiting."""
        a = w.piece(); w.score(e1, a, v); w.ret(a, [e1], ago=3 * HOUR); return a
    for name, go in (('return_grades', lambda a, ago: w.ret(a, [e1], ago=ago)), ('return_work', lambda a, ago: w.work(a, [e1], ago=ago)),
                     ('return_for_revision', lambda a, ago: w.revise(a, e1, ago=ago))):
        a = fresh(); s, f = w.page(e1, a); r = w.take(a, [e1], ago=MID); r = go(a, OLD); g = w.row(e1, a)
        ok('order: %s made before a Take Back and arriving after it is skipped, not refused' % name, g['taken_back_at'] and g['returned_at'] is None
           and (r.get('skipped') or (r.get('returned') or {}).get('skipped')) == [e1], (r, g))
        ok('order: %s: the skipped student gets no marks, no revision settled or asked for' % name, not w.given_marks(f)
           and d.one("select count(*) from revision_request where assessment_id = cast(:a as uuid)", a=a) == 0)
        if name == 'return_for_revision': ok('order: and its answer says skipped', r['result'] == 'skipped', r)
        r = go(a, 0); g = w.row(e1, a)
        ok('order: %s made after the Take Back returns the piece, marks and all' % name, g['returned_at'] and not g['taken_back_at'] and w.given_marks(f), (r, g))
        a = fresh(); w.score(e1, a, 8); go(a, MID); r = w.take(a, [e1], ago=OLD)
        ok('order: a Take Back made before a newer %s is skipped' % name, r['skipped'] == [e1] and r['taken_back'] == 0 and w.row(e1, a)['returned_at'], r)
        a = fresh(); w.score(e1, a, 8); go(a, OLD); g = w.row(e1, a)
        ok('order: %s made two hours ago and arriving late: returned_at is the server\'s now, its own time kept apart' % name,
           d.one("select returned_at > now() - interval '1 minute' and return_changed_at between now() - interval '121 minutes' and now() - interval '119 minutes' from grade_return where enrollment_id = cast(:e as uuid) and assessment_id = cast(:a as uuid)", e=e1, a=a), g)
        r = w.take(a, [e1], ago=MID); ok('order: and a Take Back made an hour ago, arriving after it, stands', r['taken_back'] == 1 and w.row(e1, a)['taken_back_at'], r)
    # Opened: a late Return is not read as opened before it.
    a = w.piece(); w.score(e1, a, 7); w.ret(a, [e1], ago=3 * HOUR)
    d.run("update grade_return set seen_at = now() - interval '1 hour' where assessment_id = cast(:a as uuid)", a=a); w.score(e1, a, 8); w.ret(a, [e1], ago=OLD)
    g = w.row(e1, a); ok('order: a Return that arrives late is not read as already opened', g['seen_at'] < g['returned_at'], g)
    # Marks alone, on a grade already returned.
    a = fresh(); s, f = w.page(e1, a); r = w.work(a, [e1], ago=MID)
    ok('order: marks given on a grade already returned', r['returned'] == 0 and r['marks_given'] == 1 and w.given_marks(f), r)
    ok('order: an older Take Back does not beat them', w.take(a, [e1], ago=OLD)['skipped'] == [e1])
    # The released app sends no age: each call counts as made now.
    a = fresh(); w.take(a, [e1]); r = json_of(d.T("return_grades(cast(:a as uuid), cast(:s as uuid[]), cast(:k as uuid))", a=a, s='{%s}' % e1, k=u4()))
    ok('order: a Return with no age (the released app) is made now', r['returned'] == 1, r)
    # A class that returns every save at once: a save, then a Return for Revision made a minute after it, both late.
    b = World(d, 'on_save'); p = b.piece(); b.score(b.e[0], p, 5); r = b.revise(p, b.e[0], ago=OLD)
    ok('order: in a class that returns every save at once nothing is skipped (a save there is timed as it lands)', r['result'] == 'made', r)
    # Answer 10: the switch to As Soon As I Save.
    d.run("update course set setting_changed = '{}' where id = cast(:c as uuid)", c=w.course)
    d.run("update course set updated_at = now() - interval '5 hours' where id = cast(:c as uuid)", c=w.course)
    d.run("update fv_newer_wins_marker set applied_at = now() - interval '1 day' where name = 'course_settings'")
    a = fresh(); r = w.take(a, [e1], ago=MID)
    sc = json_of(d.one("select setting_changed::text from course where id = cast(:c as uuid)", c=w.course))
    ok('order: a Take Back dates the two settings, in update_course\'s own format', r['taken_back'] == 1 and set(sc) >= {'student_page_enabled', 'return_grades'} and all(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z', v) for v in sc.values()), sc)
    w.mode(True, 'on_save', ago=OLD); holds = lambda: d.one("select return_grades from course where id = cast(:c as uuid)", c=w.course)
    ok('order: a switch to As Soon As I Save made before it, arriving after, is left out, and the piece stays taken back', holds() == 'on_return' and w.row(e1, a)['taken_back_at'])
    w.take(a, [e1], ago=3 * HOUR); ok('order: an older Take Back does not move the settings\' times back', json_of(d.one("select setting_changed::text from course where id = cast(:c as uuid)", c=w.course)) ['return_grades'] == sc['return_grades'])
    w.score(e1, a, 9); w.mode(True, 'on_save', ago=60000); g = w.row(e1, a)
    ok('order: one made after it stands, and returns the piece with its Before', holds() == 'on_save' and g['returned_at'] and not g['taken_back_at'] and g['previous_copy']['value'] == 7, g)
    d.close()

# ── What the student is sent ──
def scen_reads():
    d = seeded_copy('reads'); w = World(d); e1, e2, e3 = w.e
    a = w.piece(); s, f = w.page(e1, a); s2, f2 = w.page(e2, a)
    d.run("""insert into submission_writing (submission_id, body, plain, chars) values (cast(:s as uuid), '{"v": 1, "blocks": [{"t": "p", "c": [{"x": "Hello"}]}]}', 'Hello', 5)""", s=s)
    d.run("""insert into writing_comments (submission_id, working, working_rev, working_at) values (cast(:s as uuid), '{"comments": [{"id": "c1", "start": 0, "end": 5, "text": "Good"}]}', 1, now())""", s=s)
    w.score(e1, a, 7); w.work(a, [e1, e2])
    d.run("""insert into feedback_reflection (course_id, assessment_id, enrollment_id, makes_sense, question, plan, plan_at, sent_at, answer, answered_at)
             values (cast(:c as uuid), cast(:a as uuid), cast(:e as uuid), 'yes', 'Why?', 'Label it', now(), now(), 'Because', now())""", c=w.course, a=a, e=e1)
    r = w.revise(a, e1); rid = r['request']['id']
    def sees():
        fb = w.feedback(e1, a)
        return {'files': len(w.student('markup', e1, a)['files']), 'comments': len(w.student('writing', e1, a)['sent'][0]['comments']), 'writing': len(w.student('writing', e1, a)['sent']),
                'count': fb.get('marks') is not None, 'revision': (fb.get('revision') or {}).get('state'), 'reflection': (fb.get('reflection') or {}).get('answer'),
                'plan': (w.student('feedback', e1)['last_plan'] or {}).get('plan'), 'grade': (w.given(e1, a)['grade'] or {}).get('value')}
    had = sees(); ok('reads: before: marks, comments, the count, the revision, the reflection and the grade', had == {'files': 1, 'comments': 1, 'writing': 1, 'count': True, 'revision': 'open', 'reflection': 'Because', 'plan': 'Label it', 'grade': 7}, had)
    w.take(a, [e1]); got = sees()
    ok('reads: taken back: none of it, and the student\'s own writing still theirs', got == {'files': 0, 'comments': 0, 'writing': 1, 'count': False, 'revision': None, 'reflection': None, 'plan': None, 'grade': None}, got)
    ok('reads: the open revision is cancelled; nothing deleted; the marks and the page stay', d.one('select state from revision_request where id = cast(:r as uuid)', r=rid) == 'cancelled'
       and w.given_marks(f) and d.one('select count(*) from submission where id = cast(:s as uuid)', s=s) == 1 and d.one('select count(*) from feedback_reflection where assessment_id = cast(:a as uuid)', a=a) == 1)
    ok('reads: marks given to a student with no grade still show', len(w.student('markup', e2, a)['files']) == 1 and w.feedback(e2, a).get('marks') is not None)
    T = dict(t=w.token[e1], e=e1, a=a)
    r = json_of(d.service("student_submit.reply(:t, cast(:e as uuid), cast(:a as uuid), '{\"sense_now\": \"yes\"}', 'hash')::text", **T)); ok('reads: a reply is refused: not_returned', r.get('error') == 'not_returned', r)
    r = json_of(d.service("student_submit.reflect(:t, cast(:e as uuid), cast(:a as uuid), '{\"makes_sense\": \"yes\", \"plan\": \"Label it\"}', 'hash')::text", **T)); ok('reads: a new reflection is refused: not_returned', r.get('error') == 'not_returned', r)
    pages = json.dumps([{'page': 1, 'width': 800, 'height': 600, 'bytes': 1000, 'thumb_bytes': 100, 'sha256': 'ab' * 32}])
    start = lambda: json_of(d.service("student_submit.revision_start(:t, cast(:e as uuid), cast(:a as uuid), cast(:p as jsonb), null, gen_random_uuid(), 'hash')::text", p=pages, **T))
    r = start(); ok('reads: revision_start is refused: not_returned', r.get('error') == 'not_returned', r)
    w.ret(a, [e1]) ; got = sees()
    ok('reads: the next Return shows it all again (the cancelled revision stays cancelled)', got == dict(had, revision=None), got)
    # A pair: what a student sees of the group's marks follows their own row.
    p = w.piece(); d.run("update assessment set group_work = 'group', collab_mode = 'pairs', collab_config = cast(:c as jsonb) where id = cast(:a as uuid)", a=p, c=json.dumps({'pairs': [[e1, e2]]}))
    w.page(e1, p); w.page(e2, p); w.score(e1, p, 7); w.score(e2, p, 7); w.work(p, [e1, e2]); n = lambda e: len(w.student('markup', e, p)['files'])
    both = (n(e1), n(e2)); w.take(p, [e1]); ok("reads: a pair: the one taken back sees no marks, the partner's included; the partner still sees both", both == (2, 2) and (n(e1), n(e2)) == (0, 2) and w.feedback(e1, p) == {}, (both, n(e1), n(e2)))
    # A finished revision: kept done, hidden, and shown again.
    w.revise(a, e1); d.run("update submission set sent_at = sent_at - interval '1 minute' where id = cast(:s as uuid)", s=s); w.page(e1, a, marks=False, version=2)
    w.score(e1, a, 9); w.work(a, [e1]); st = d.one("select state from revision_request where assessment_id = cast(:a as uuid) order by created_at desc limit 1", a=a)
    had2 = w.feedback(e1, a).get('revision'); w.take(a, [e1])
    ok('reads: a finished revision stays done and is not sent while taken back, its first grade included', st == 'done' and had2 and had2['first_grade'] and w.feedback(e1, a) == {}
       and d.one("select count(*) from revision_request where assessment_id = cast(:a as uuid) and state = 'done'", a=a) == 1, (st, had2))
    w.ret(a, [e1]); ok('reads: and is sent again on the next Return', (w.feedback(e1, a).get('revision') or {}).get('first_grade') == had2['first_grade'])
    # Cleared and taken back, with Mark Up: no grade, and Return Work still reaches the student.
    for order in ('clear then take back', 'take back then clear'):
        a = w.piece(); s, f = w.page(e1, a); w.score(e1, a, 7); w.work(a, [e1])
        steps = [lambda: d.T('clear_score(cast(:e as uuid), cast(:a as uuid))', e=e1, a=a), lambda: w.take(a, [e1])]
        for x in (steps if order[0] == 'c' else steps[::-1]): x()
        w.mark(f, e1, a, 'Second look')
        ok('reads: %s: no grade, no marks' % order, w.given(e1, a)['grade'] is None and w.student('markup', e1, a)['files'] == [])
        r = w.work(a, [e1]); m = w.student('markup', e1, a)['files']
        ok('reads: %s: Return Work gives the marks as they stand, and no grade' % order, r['returned'] == 1 and r['marks_given'] == 1 and len(m) == 1 and 'Second look' in json.dumps(m) and w.given(e1, a)['grade'] is None, (r, m))
        w.take(a, [e1]); T['a'] = a
        r = w.revise(a, e1); x = start(); ok('reads: %s: a Return for Revision on it makes a request the student can start' % order, r['result'] == 'made' and x.get('ok') is True, (r, x))
    d.close()

def scen_repair():
    d = seeded_copy('repair'); w = World(d); e1, e2, _ = w.e; a = w.piece()
    for e in (e1, e2): w.score(e, a, 7)
    w.ret(a, [e1, e2]); w.take(a, [e1, e2]); d.T('clear_score(cast(:e as uuid), cast(:a as uuid))', e=e2, a=a)
    was = (w.row(e1, a), w.row(e2, a)); d.run('select _grade_return_repair_class(cast(:c as uuid))', c=w.course)
    ok('repair: the nightly repair leaves taken-back rows as they are', (w.row(e1, a), w.row(e2, a)) == was)
    d.run('set session_replication_role = replica'); d.run('update score set value = 9 where enrollment_id = cast(:e as uuid) and assessment_id = cast(:a as uuid)', e=e1, a=a); d.run('set session_replication_role = origin')
    d.run('select _grade_return_repair_class(cast(:c as uuid))', c=w.course); g = w.row(e1, a)
    ok('repair: a grade written behind the triggers is caught up, still taken back, the Before kept', g['working_copy']['value'] == 9 and g['taken_back_at'] and g['previous_copy']['value'] == 7, g)
    d.close()

def scen_race():
    runs = int(os.environ.get('FV_RACE_RUNS', '150')); d = seeded_copy('race'); w = World(d); e1, e2, _ = w.e; a = w.piece(); w.page(e1, a)
    for e in (e1, e2): w.score(e, a, 5)
    def session():
        x = World.__new__(World); x.d = Copy.__new__(Copy); from card_codes_common import connect
        x.d.name = d.name; x.d.c = connect(d.name); x.d.in_tx = False; x.d.run('set search_path = public'); x.d.run("set lock_timeout = '20s'"); x.course = w.course; return x
    s = [session() for _ in range(5)]; bad = []
    for i in range(runs):
        w.work(a, [e1, e2]); gate = threading.Barrier(5)
        jobs = [lambda: s[0].take(a, [e1, e2]), lambda: s[1].d.T('update_course(cast(:c as uuid), cast(:p as jsonb), cast(:k as uuid), cast(:m as bigint))', c=w.course, p=json.dumps({'color': '#%06d' % i, 'return_grades': 'on_return'}), k=u4(), m=3),
                lambda: s[2].work(a, [e1, e2]), lambda: s[3].score(e1, a, 1 + i % 9), lambda: s[4].score(e2, a, 1 + (i + 3) % 9)]
        def go(j):
            gate.wait()
            try: j()
            except Exception as x: bad.append((i, sqlstate(x), message(x)))
        ts = [threading.Thread(target=go, args=(j,)) for j in jobs]; [t.start() for t in ts]; [t.join() for t in ts]
        for e in (e1, e2):
            g = w.row(e, a)
            if (g['returned_at'] is None) != bool(g['taken_back_at']) or g['working_copy'] != json_of(d.one('select _grade_copy(cast(:e as uuid), cast(:a as uuid))::text', e=e, a=a)): bad.append((i, 'row', g))
    ok('race: Take Back, update_course, Return Work and two score saves at once, %d rounds: no error, every row whole' % runs, bad == [], bad[:3])
    ok('race: PostgreSQL counted no deadlock', d.one('select deadlocks from pg_stat_database where datname = :n', n=d.name) == 0)
    # The same race with the switch off and on again: whoever is second finds a class that does not hold, or nothing to take back.
    other = []
    for i in range(runs // 3):
        w.mode(True, 'on_return'); w.score(e1, a, 2 + i % 7); w.ret(a, [e1]); gate = threading.Barrier(2); out = [None, None]
        def go2(n, j):
            gate.wait()
            try: out[n] = j()
            except Exception as x: out[n] = message(x)
        ts = [threading.Thread(target=go2, args=(0, lambda: s[0].take(a, [e1]))), threading.Thread(target=go2, args=(1, lambda: s[1].mode(True, 'on_save')))]
        [t.start() for t in ts]; [t.join() for t in ts]; g = w.row(e1, a)
        if not (out[0] == 'not_holding' or isinstance(out[0], dict)) or out[1] or not g['returned_at'] or g['taken_back_at']: other.append((i, out, g))
    ok('race: a switch to As Soon As I Save against a Take Back, %d rounds: either order, and the piece ends returned' % (runs // 3), other == [], other[:2])
    for x in s: x.d.c.close()
    d.close()

# ── The files themselves ──
def after_rows(d, n):
    return [tup(new, md5(d, new), old if old != new else '', may) for old, new, may in REPLACES[n]] + [tup(s, md5(d, s), '', may) for s, may in MAKES[n]]
def scen_fingerprints():
    d = Copy(SPEC, 'fp', template_only=True)
    try:
        post, stops = [], []
        for n, f in enumerate(FILES):
            p = os.path.join(HERE, f); text = open(p).read()
            old = {o: md5(d, o) for o, _, _ in REPLACES[n]}; relies = {s: md5(d, s) for s in RELIES[n]}
            if 'absent' in list(old.values()) + list(relies.values()): sys.exit('the template lacks a function: %s' % [k for k, v in {**old, **relies}.items() if v == 'absent'])
            defs = ''.join(('drop function if exists %s;\n' % new if old_ != new else '') + d.one('select pg_get_functiondef(to_regprocedure(:s))', s=old_).rstrip('\n') + ';\n'
                           + ('revoke all on function %s from public, anon, authenticated, service_role;\ngrant execute on function %s to %s;\n' % (old_, old_, may) if old_ != new else '') + '\n' for old_, new, may in REPLACES[n])
            text = put_list(text, 'relies', [tup(s, relies[s]) for s in RELIES[n]])
            text = put_list(text, 'replaces', [tup(o, old[o], new, '-') for o, new, _ in REPLACES[n]])
            r = d.statements(split(without_final(text)))
            if r != 'ok': sys.exit('%s without its last check did not apply: %s' % (f, r))
            d.run('set search_path = public')
            text = put_list(text, 'replaces', [tup(o, old[o], new, md5(d, new)) for o, new, _ in REPLACES[n]]); rows = after_rows(d, n)
            open(p, 'w').write(put_list(text, 'after', rows)); post += rows
            u = os.path.join(HERE, UNDOS[1 - n]); t = put_block(open(u).read(), 'OLD-FUNCTIONS-BEGIN', 'OLD-FUNCTIONS-END', defs)
            t = put_list(t, 'undo', [tup(o, old[o], new, md5(d, new)) for o, new, _ in REPLACES[n]]); open(u, 'w').write(t)
            stops += [tup(s, relies[s]) for s in RELIES[n]] + [tup(o, old[o]) for o in old]
            print('written:', f, {new: md5(d, new) for _, new, _ in REPLACES[n]})
        for fn, name, rows in ((PRE, 'precheck', sorted(set(stops))), (POST, 'postcheck', post)):
            p = os.path.join(HERE, fn); t = put_list(open(p).read(), name, rows); open(p, 'w').write(t)
    finally: d.close()

NAMED = ('return_changed_at', 'taken_back_at', 'grade_return_take_back', 'take_back_return') + tuple('.%s(' % re.split(r'[.(]', r[0])[1] for n in REPLACES for r in n)
def scen_apply():
    d = seeded_copy('apply', with_files=False)
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    c0 = catalog(d.c); r = d.file(FILES[1]); ok('apply: the second file stops without the first, nothing changed', 'is not applied' in r and catalog(d.c) == c0, r)
    for sig, f in (('public.return_work(uuid,uuid[],uuid)', 0), ('fv_private.change_time(bigint)', 0), ('student_submit.reply(text,uuid,uuid,jsonb,text)', 1)):
        if f: d.file(FILES[0])
        defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=sig); d.run(defn.replace('AS $function$', 'AS $function$\n-- changed\n' if 'LANGUAGE sql' in defn else 'AS $function$\n-- changed', 1))
        c1 = catalog(d.c); r = d.file(FILES[f]); ok('apply: the guard stops on a changed %s, nothing changed' % sig, r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r); d.run(defn)
        if f: d.file(UNDOS[1])
    ok('apply: (the copy is as it was)', quiet(differences(c0, catalog(d.c))) == ([], []), quiet(differences(c0, catalog(d.c))))
    c0 = catalog(d.c); cols = table_columns(d.c); rows0 = row_checksums(d.c, cols)
    for f in FILES: r = d.file(f); ok('apply: %s applies' % f[3:13], r == 'ok', r)
    c1 = catalog(d.c); gone, came = quiet(differences(c0, c1)); odd = [l for l in gone + came if not any(n in l for n in NAMED)]
    ok('apply: only what the files name changes', gone and came and not odd, odd[:6])
    rows1 = row_checksums(d.c, cols); ok('apply: no existing row changes', all(rows1[t] == rows0[t] for t in rows0), [t for t in rows0 if rows1[t] != rows0[t]])
    ok('apply: the new columns are empty', d.one('select count(*) from grade_return where taken_back_at is not null or return_changed_at is not null') == 0)
    for f in FILES: r = d.file(f); ok('apply: a second run of %s changes nothing' % f[3:13], r == 'ok' and catalog(d.c) == c1, r)
    r = d.file(POST); ok('apply: the post-check says ok on every row', r == 'ok' and len(d.rows) >= 18 and all(x[1] == 'ok' for x in d.rows), d.rows)
    for f in FILES + UNDOS + [PRE, POST]:
        t = text_of(f); ok('apply: %s is plain ASCII, no backslash, under 64 KB' % f, all(ord(ch) < 128 for ch in t) and '\\' not in t and len(t.encode()) < 64000, len(t.encode()))
    d.close()

def scen_undo():
    d = seeded_copy('undo', with_files=False); w = World(d); e1, e2, e3 = w.e; c0 = catalog(d.c); a = w.piece()
    for u in UNDOS: r = d.file(u); ok('undo: %s changes nothing on a database without the files' % u, r == 'ok' and catalog(d.c) == c0, r)
    for f in FILES: d.file(f)
    for e in w.e: w.score(e, a, 7)
    s, f1 = w.page(e1, a); w.work(a, w.e); was = {e: w.row(e, a) for e in w.e}
    w.take(a, w.e); w.score(e2, a, 9); d.T('clear_score(cast(:e as uuid), cast(:a as uuid))', e=e3, a=a); w.mark(f1, e1, a, 'Later')
    for u in UNDOS: r = d.file(u); ok('undo: %s runs' % u, r == 'ok', r)
    g = {e: w.row(e, a) for e in w.e}; keep = ('is_draft', 'returned_at', 'returned_copy', 'previous_copy', 'updated_at')
    ok('undo: a grade taken back and not changed is Returned as it was', all(g[e1][k] == was[e1][k] for k in keep), g[e1])
    ok('undo: one changed or cleared since is a draft over the returned copy', all(g[e]['is_draft'] and g[e]['returned_at'] == was[e]['returned_at'] and g[e]['returned_copy']['value'] == 7 for e in (e2, e3)), (g[e2], g[e3]))
    ok('undo: marks made since are not given by it', not w.given_marks(f1))
    ok('undo: the catalog is as before the files', quiet(differences(c0, catalog(d.c))) == ([], []), quiet(differences(c0, catalog(d.c))))
    r = json_of(d.T("return_grades(cast(:a as uuid), cast(:s as uuid[]), cast(:k as uuid))", a=a, s='{%s}' % e2, k=u4())); ok("undo: the released app's Return works after it", r['returned'] == 1, r)
    for u in UNDOS: r = d.file(u); ok('undo: a second run of %s changes nothing' % u, r == 'ok', r)
    for f in FILES: r = d.file(f); ok('undo: %s applies again after it' % f[3:13], r == 'ok', r)
    r = d.file(POST); ok('undo: and the post-check is ok', r == 'ok' and all(x[1] == 'ok' for x in d.rows), d.rows)
    d.close()

SCENARIOS = {'cases': scen_cases, 'rule': scen_rule, 'order': scen_order, 'reads': scen_reads, 'repair': scen_repair, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo}
if __name__ == '__main__':
    if sys.argv[1:] == ['fingerprints']: scen_fingerprints(); sys.exit()
    try:
        for n in sys.argv[1:] or SCENARIOS: SCENARIOS[n]()
    finally: drop_seeded()
    finish()
