"""A quiz piece's dropped points and the students with an answer still to assess, in the class bundle:
migrations/2026120507_quiz_bundle_dropped.sql (A2 of the quiz card fixes) on a database rebuilt from the repo
(scripts/db-rebuild.mjs --check; sections/2026-12-05-quiz-bundle-dropped.md).

    PGPORT=<port> PGDATABASE=<db> python3 quiz_bundle_dropped.py              every scenario below
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only. A student's tries and answers are put in as the
owner (the file reads them; how they were sent does not matter to it).

  keys      quiz_dropped_points: null with none dropped, the dropped question's points, not an archived one's, back
            to null when put back; null on a piece with no quiz. quiz_assessing: a sent try's Text answer with no
            points (Cece); not one with points given (Dev), Doesn't Count, Change Points, Count As Right, a question
            given Full Points or dropped for everyone; still with a note alone; not a try not sent (Eli); not a student
            marked Not Submitted or Excused; never on a Complete/Incomplete piece; in the bundle's order; null when none.
  version   through the real functions (quizzes_student.py's world): a student's try started, answers saved and saved
            again, a try sent and a second try move nothing; the quiz saved twice unchanged moves nothing; points
            given, an override and Drop This Question move it; the same points or override again, or a note alone,
            do not; the student page and the bundle send the same dropped points.
  race      review_quiz_answer, mark_quiz_answer and set_quiz_question_for_everyone, each against note_quiz_answer (the
            class's lock, then its row) on the same answer, in both orders, while another session holds the class's
            lock: neither call dies. With review_quiz_answer as live has it, one dies with a deadlock (40P01).
  student_race  a student holding the quiz lock, then the real quiz_save twice and quiz_send, or a new try started,
            saved and sent, against confirm_quiz (the class's lock, then each student's quiz lock) and four teacher
            writers: both save. With the quiz_answer trigger firing on every save, as first written: 40P01.
  competency_race  update_assessment changing a piece's competencies (the class's lock through its row's trigger,
            then the competency rows, then the question's competency at commit) against a Save changing a question's
            points and against Drop This Question: both save. With save_quiz or set_quiz_question_for_everyone as
            live has it (the class's lock taken late, through the quiz_question trigger): 40P01. An Unassign that moves
            the due date past the quiz's Until day against a Save: both save; with _assessment_draft_guard as live has
            it (the class's lock, then the quiz's row): 40P01.
  apply     the fingerprint check returns no rows, the pre-check only count rows; each guard stops with the catalog
            unchanged; only the six functions and the six triggers change; no row changes; the md5s; a second run
            changes nothing; the post-check; plain ASCII.
  undo      puts the six functions back at live's md5s and drops the triggers, touching no row; a second run, and a
            database without the file, change nothing; each changed function stops it; the file applies again.
  collations ICU en-US and C: the same md5s, post-check rows and bundle keys.
"""
import json, os, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, text_of
from catalog import catalog, differences, row_checksums, table_columns
from quizzes_student import T, A, choice, textq, payload, tsave
import quizzes_student as qs
import quiz_returned as qr  # also Db.verify: the hashed-token sign-in the student's world needs

FILE = '../2026120507_quiz_bundle_dropped.sql'
UNDO = 'quiz-bundle-dropped-undo.sql'
PRE = 'quiz-bundle-dropped-live-precheck.sql'
POST = 'quiz-bundle-dropped-live-postcheck.sql'
FPS = 'quiz-bundle-dropped-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
BUNDLE = 'public.get_class_bundle(uuid,bigint)'
TOUCH = 'public._touch_course_sync_cursor_from_trigger()'
LIVE = '9f9e33b40a8761d6573f8c785bf58831'
AFTER = '34f907b4d3dc6f442f37e4f82267fd55'
REVIEW = 'public.review_quiz_answer(uuid,uuid,text,numeric,uuid)'
REVIEW_LIVE = '2ce2ba55fc43a4d312e5023b589a195b'
REVIEW_AFTER = '387dae89b22a94ae607f54ee8d18c96c'
PAGE = 'student_submit.page(text,uuid,text)'
PAGE_LIVE = 'b7a634670f440fb67b6470a2c94f8154'
PAGE_AFTER = '446c4bba14ce21ba775f453fa6b4ed34'
SAVE = 'public.save_quiz(uuid,jsonb,uuid)'
SAVE_LIVE = '120f34d32d38203d2259d8df0078afe4'
SAVE_AFTER = '450b803d67b609db84966c21a7af3fe7'
FOREVERY = 'public.set_quiz_question_for_everyone(uuid,text,uuid)'
FOREVERY_LIVE = 'c40080474dd74123ff4d3247142ab784'
FOREVERY_AFTER = 'bf5e7f9eff36a09e330e5fe3ff8fa3b8'
GUARD = 'public._assessment_draft_guard()'
GUARD_LIVE = '5d9bedb5d58db88a59471b836ce6991c'
GUARD_AFTER = '31eca49f234aab74ef77949c0eba75b5'
PATCHED = ((GUARD, GUARD_LIVE, GUARD_AFTER), (BUNDLE, LIVE, AFTER), (REVIEW, REVIEW_LIVE, REVIEW_AFTER), (PAGE, PAGE_LIVE, PAGE_AFTER),
           (SAVE, SAVE_LIVE, SAVE_AFTER), (FOREVERY, FOREVERY_LIVE, FOREVERY_AFTER))
TRIGGERS = ('course_sync_cursor_quiz_question_gradebook', 'course_sync_cursor_quiz_question_gone_gradebook',
            'course_sync_cursor_quiz_answer_gradebook', 'course_sync_cursor_quiz_review_gradebook',
            'course_sync_cursor_quiz_review_added_gradebook', 'course_sync_cursor_quiz_review_gone_gradebook')

def md5(d, sig): return d.one("select md5(pg_get_functiondef(to_regprocedure('%s')))" % sig)
def applied(d): return md5(d, BUNDLE) != LIVE
class W: pass

def world(tag, with_file=True, template=None):
    """Teacher A: Science 8 with Cece, Dev and Eli. pts: a 10-point quiz piece with four questions in order (a
    1-point choice, two 3-point Text questions, a 2-point choice); done: a Complete/Incomplete piece with one Text
    question; plain: a points piece with no quiz."""
    d = Db('qb_' + tag, template)
    w = W(); w.d = d
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test')", a=A)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    w.c = str(T(d, "create_course(p_name => 'Science 8', p_subjects => array['Science'], p_idempotency_key => gen_random_uuid())", A))
    def enrol(first):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())", A, c=w.c, f=first)['enrollment_id'])
    w.cece, w.dev, w.eli = enrol('Cece'), enrol('Dev'), enrol('Eli')
    def piece(title, mode, pts=None):
        return str(T(d, "create_assessment(:c, :t, p_score_mode => :m, p_max_points => cast(:p as numeric), p_is_draft => false)", A, c=w.c, t=title, m=mode, p=pts))
    w.pts = piece('Quiz', 'points', 10); w.done = piece('Journal', 'complete'); w.plain = piece('Lab', 'points', 20)
    if applied(d):  # migrations/baseline carries this file: take it back first, as the undo does
        r = d.file(UNDO); ok('(setup %s) the baseline has this file: its undo runs first' % tag, r == 'ok', r)
    ok('(setup %s) the template is as live has it, not this file' % tag, not applied(d), md5(d, BUNDLE))
    tsave(w, w.pts, payload([choice(), textq('Why?'), textq('How?'), choice('Which eats grass?', points=2)], shuffle_questions=False, shuffle_choices=False))
    tsave(w, w.done, payload([textq('What did your plant do?')], shuffle_questions=False, shuffle_choices=False))
    w.q = [str(x[0]) for x in d.all('select id from quiz_question where assessment_id = :a order by position', a=w.pts)]
    w.dq = str(d.one('select id from quiz_question where assessment_id = :a', a=w.done))
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def tried(w, e, a, answers, sent=True):
    """A try of e on a, with answers {question id: text}: its id."""
    t = str(w.d.one("insert into quiz_attempt (assessment_id, enrollment_id, try, question_order, started_at, sent_at) "
                    "values (:a, :e, 1, '{}'::jsonb, now(), case when :s then now() end) returning id", a=a, e=e, s=sent))
    for q, text in answers.items():
        w.d.run('insert into quiz_answer (attempt_id, question_id, assessment_id, answer) values (:t, :q, :a, cast(:v as jsonb))',
                t=t, q=q, a=a, v=json.dumps(text))
    return t
def bundle(w): return T(w.d, 'get_class_bundle(:c, null)', A, c=w.c)
def asm(w, a):
    b = bundle(w)
    g = b.get('gradebook', b)
    return [x for x in g['assessments'] if x['id'] == a][0]
def ix(w, e):
    b = bundle(w); g = b.get('gradebook', b)
    return [i for i, s in enumerate(g['students']) if str(s.get('enrollment_id') or s.get('id')) == e][0]
def version(w): return w.d.one('select coalesce((select version from course_sync_cursor where course_id = :c), 0)', c=w.c)
def FE(w, q, v): return T(w.d, 'set_quiz_question_for_everyone(:q, :v, null)', A, q=q, v=v)
def RV(w, t, q, reason, points=None): return T(w.d, 'review_quiz_answer(:t, :q, :r, cast(:p as numeric), null)', A, t=t, q=q, r=reason, p=points)
def NT(w, t, q, note): return T(w.d, 'note_quiz_answer(:t, :q, :n, false, null)', A, t=t, q=q, n=note)
def MK(w, t, q, points): return T(w.d, 'mark_quiz_answer(:t, :q, cast(:p as numeric), null, null)', A, t=t, q=q, p=points)

# == keys ==
def scen_keys():
    w = world('keys'); d = w.d
    ok('keys: nothing dropped, null', asm(w, w.pts)['quiz_dropped_points'] is None, asm(w, w.pts))
    ok('keys: a piece with no quiz has both null', asm(w, w.plain)['quiz_dropped_points'] is None and asm(w, w.plain)['quiz_assessing'] is None)
    FE(w, w.q[3], 'dropped')
    ok('keys: Question 4 dropped for everyone: 2', float(asm(w, w.pts)['quiz_dropped_points']) == 2, asm(w, w.pts))
    d.run('update quiz_question set archived_at = now(), position = null where id = :q', q=w.q[3])
    ok('keys: an archived question dropped is not taken off', asm(w, w.pts)['quiz_dropped_points'] is None)
    d.run('update quiz_question set archived_at = null, position = 4 where id = :q', q=w.q[3])
    FE(w, w.q[3], None)
    ok('keys: put back, null again', asm(w, w.pts)['quiz_dropped_points'] is None)
    ok('keys: no try, nobody to assess (null)', asm(w, w.pts)['quiz_assessing'] is None)
    tc = tried(w, w.cece, w.pts, {w.q[0]: 'Grass', w.q[1]: 'Because light.'})
    td = tried(w, w.dev, w.pts, {w.q[1]: 'Sun.', w.q[2]: 'Grow.'})
    tried(w, w.eli, w.pts, {w.q[1]: 'Not sent yet.'}, sent=False)
    ce, de = ix(w, w.cece), ix(w, w.dev)
    ok('keys: Cece and Dev each have a Text answer to assess, in the bundle\'s order; Eli has not sent',
       asm(w, w.pts)['quiz_assessing'] == sorted([ce, de]), asm(w, w.pts)['quiz_assessing'])
    MK(w, td, w.q[1], 2)
    ok('keys: Dev\'s other Text answer still waits', asm(w, w.pts)['quiz_assessing'] == sorted([ce, de]))
    RV(w, td, w.q[2], 'out')
    ok('keys: points given on one, Doesn\'t Count on the other: Dev is not waiting', asm(w, w.pts)['quiz_assessing'] == [ce])
    NT(w, tc, w.q[1], 'Say more.')
    ok('keys: a note alone does not assess it', asm(w, w.pts)['quiz_assessing'] == [ce])
    for reason, points in (('changed', 1), ('answer', 2), ('right', None)):
        RV(w, tc, w.q[1], reason, points)
        ok('keys: %s on Cece\'s answer assesses it' % reason, asm(w, w.pts)['quiz_assessing'] is None, asm(w, w.pts))
        RV(w, tc, w.q[1], None)
    ok('keys: taken off again, Cece waits', asm(w, w.pts)['quiz_assessing'] == [ce])
    for st in ('NS', 'EXC'):
        T(d, 'set_score_status(:e, :a, :s)', A, e=w.cece, a=w.pts, s=st)
        ok('keys: Cece marked %s on the piece: no Return gives her a grade, so she is not waiting' % st,
           asm(w, w.pts)['quiz_assessing'] is None, asm(w, w.pts))
    T(d, 'set_score_status(:e, :a, null)', A, e=w.cece, a=w.pts)
    ok('keys: the status taken off, Cece waits again', asm(w, w.pts)['quiz_assessing'] == [ce])
    for v in ('full_points', 'dropped'):
        FE(w, w.q[1], v)
        ok('keys: the Text question %s for everyone: nobody waits' % v, asm(w, w.pts)['quiz_assessing'] is None)
        FE(w, w.q[1], None)
    tried(w, w.cece, w.done, {w.dq: 'It grew.'})
    ok('keys: a Complete/Incomplete piece never waits', asm(w, w.done)['quiz_assessing'] is None, asm(w, w.done))
    d.close()

# == version ==
def sworld(tag):
    """quizzes_student.py's world (Science 8, its students signed in on their cards; a2: two tries, in order, a
    choice, a True or False and a Text question), as live has it, then this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('qb_' + tag, with_file=False)
    finally:
        qs.applied = keep
    if applied(w.d):
        r = w.d.file(UNDO); ok('(setup %s) the baseline has this file: its undo runs first' % tag, r == 'ok', r)
    r = w.d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def resave(w, a):
    """save_quiz with the quiz as it is, as the app sends it (the key's answer, tolerance and why)."""
    p = qs.as_sent(T(w.d, 'list_quiz(:a)', a=a))
    for x in p['questions']: x['key'] = {k: x['key'][k] for k in ('answer', 'tolerance', 'why')}
    return tsave(w, a, p)

def scen_version():
    """Through the real functions: what a student and a teacher do, and whether the class's version moves."""
    w = sworld('version'); d = w.d; a = w.a2; q = w.q2
    v0 = version(w)
    r = qs.Q(w, a=a); ok('version: Cece starts her first try', r.get('ok'), r)
    qs.SV(w, q[2], 'Because light.', a=a); qs.SV(w, q[2], 'Because of the light.', a=a)
    qs.SV(w, q[0], [w.qs2[0]['choices'][0]['id']], a=a)
    ok('version: a student\'s answers saved, and one saved again (given_points = null each time), move nothing',
       version(w) == v0, (v0, version(w)))
    r = qs.SD(w, a=a); ok('version: Cece sends', r.get('ok'), r)
    ok('version: a try sent moves nothing', version(w) == v0, (v0, version(w)))
    r = qs.Q(w, a=a, new_try=True); qs.SV(w, q[2], 'Second try.', a=a)
    ok('version: a second try started and saved moves nothing', version(w) == v0, (v0, version(w)))
    resave(w, a); v1 = version(w); resave(w, a)
    ok('version: the quiz saved twice with nothing changed (save_quiz sets points and kind again) moves nothing',
       version(w) == v1, (v1, version(w)))
    t = qr.try_id(d, a, w.cece, 1)
    MK(w, t, q[2], 2); v2 = version(w)
    ok('version: points given on a Text answer move it', v2 > v1, (v1, v2))
    MK(w, t, q[2], 2)
    ok('version: the same points given again move nothing', version(w) == v2, (v2, version(w)))
    RV(w, t, q[2], 'out'); v3 = version(w)
    ok('version: an override on one answer moves it', v3 > v2, (v2, v3))
    RV(w, t, q[2], 'out')
    ok('version: the same override again moves nothing', version(w) == v3, (v3, version(w)))
    NT(w, t, q[1], 'Look again.'); NT(w, t, q[1], '')
    ok('version: a note alone, added and taken off, moves nothing', version(w) == v3, (v3, version(w)))
    FE(w, q[0], 'dropped'); v4 = version(w)
    ok('version: Drop This Question moves it', v4 > v3, (v3, v4))
    b = T(d, 'get_class_bundle(:c, cast(:v as bigint))', A, c=w.c, v=v2)
    ok('version: the bundle read at the old version is read again, not not_modified', not b.get('not_modified'), list(b)[:3])
    page = qs.S(d, "student_submit.page(:t, :e, 'ip')", t=w.tok[w.cece], e=w.cece)
    row = [x for x in page['assessments'] if x['id'] == a][0]
    ok('version: the student page sends the dropped points, as the bundle does',
       float(row['quiz_dropped_points']) == 1 and float(asm(w, a)['quiz_dropped_points']) == 1, row.get('quiz_dropped_points'))
    ok('version: and none on a piece with none dropped',
       all(x.get('quiz_dropped_points') is None for x in page['assessments'] if x['id'] != a), page['assessments'])
    d.close()

# == student paths: no deadlock with the teacher's writes ==
def srace(w, student_first, teacher, student_then):
    """A student's session runs student_first (its quiz lock taken) and holds it; the teacher's call starts; once
    it waits or ends, the student runs student_then and commits: the SQLSTATE each ends with, '' when it saves."""
    d = w.d; out = {}
    s = d.other(); s.run("set deadlock_timeout = '100ms'"); s.run("set statement_timeout = '30s'"); s.run('set role service_role')
    tc = tconn(d); blocked = waits(d, tc)
    def call(sql, kw):
        try: tc.run('select ' + sql, **kw); out['teacher'] = ''
        except Exception as e: out['teacher'] = sqlstate(e)
    try:
        s.run('begin')
        for sql, kw in student_first: s.run('select ' + sql, **kw)
        th = threading.Thread(target=call, args=teacher); th.start()
        until(lambda: blocked() or not th.is_alive())
        for sql, kw in student_then:
            r = s.run('select ' + sql, **kw)[0][0]
            if not r.get('ok'): raise RuntimeError('refused: %s' % r)
        s.run('commit'); out['student'] = ''
    except Exception as e:
        out['student'] = sqlstate(e) or str(e)[:120]
        try: s.run('rollback')
        except Exception: pass
    th.join(40); s.close(); tc.close()
    return out

def scen_student_race():
    """confirm_quiz takes the class's lock, then each student's quiz lock; a student's save, send and new try take the
    quiz lock. With every teacher write that the triggers make take the class's lock, against a student holding the
    quiz lock: neither dies. A student path that took the class's lock after its quiz lock would deadlock here."""
    w = sworld('srace'); d = w.d; a = w.a2; q = w.q2
    for e in (w.cece, w.dev):
        qs.Q(w, e=e, a=a); qs.SV(w, q[2], 'First try.', e=e, a=a); qs.SD(w, e=e, a=a)
    qs.Q(w, e=w.cece, a=a, new_try=True)
    t1 = qr.try_id(d, a, w.cece, 1); td = qr.try_id(d, a, w.dev, 1)
    def sv(e, text): return ("student_submit.quiz_save(:t, :e, :a, :q, cast(:v as jsonb), 'ip')",
                             dict(t=w.tok[e], e=e, a=a, q=q[2], v=json.dumps(text)))
    def sd(e): return ("student_submit.quiz_send(:t, :e, :a, 'ip')", dict(t=w.tok[e], e=e, a=a))
    def start(e): return ("student_submit.quiz(:t, :e, :a, 'ip', true)", dict(t=w.tok[e], e=e, a=a))
    confirm = lambda: ('confirm_quiz(:a, cast(:m as jsonb), null)',
                       dict(a=a, m=json.dumps([{'attempt_id': t1, 'marked': None}, {'attempt_id': td, 'marked': None}])))
    teachers = {
        'confirm_quiz': confirm,
        'mark_quiz_answer': lambda: ('mark_quiz_answer(:t, :q, 1, null, null)', dict(t=t1, q=q[2])),
        'review_quiz_answer': lambda: ('review_quiz_answer(:t, :q, :r, null, null)', dict(t=t1, q=q[2], r='right')),
        'note_quiz_answer': lambda: ('note_quiz_answer(:t, :q, :n, false, null)', dict(t=t1, q=q[2], n='Say more.')),
        'set_quiz_question_for_everyone': lambda: ('set_quiz_question_for_everyone(:q, :v, null)', dict(q=q[0], v='full_points')),
    }
    # The student's session holds the quiz lock as quiz_save, quiz_send and quiz take it first, while the teacher's
    # call starts; then the real calls run on: Cece's save, a save again and a send; Dev's new try, a save and a send.
    def held(e): return ("pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(cast(:a as text) || ':' || cast(:e as text)))",
                         dict(a=a, e=e))
    plays = {
        'a save, a save again and a send': (w.cece, lambda: [held(w.cece)],
                                            lambda: [sv(w.cece, 'Held.'), sv(w.cece, 'Again.'), sd(w.cece)]),
        'a new try started, saved and sent': (w.dev, lambda: [held(w.dev)], lambda: [start(w.dev), sv(w.dev, 'Next.'), sd(w.dev)]),
    }
    for pname, (e, first, then) in plays.items():
        for tname, teacher in teachers.items():
            r = srace(w, first(), teacher(), then())
            ok('student race: %s against %s: both save' % (pname, tname), r == {'student': '', 'teacher': ''}, r)
            # Ready for the next pair: the student back on an open try, the teacher's marks taken off.
            T(d, "reopen_quiz(:a, :e, null)", A, a=a, e=e)
            if e == w.cece: qs.Q(w, e=e, a=a)
            d.run('update quiz_answer set given_points = null where attempt_id = :t', t=t1)
            d.run('delete from quiz_review'); d.run('update quiz_question set for_everyone = null')
    # The trigger as first written (no WHEN: it fired whenever given_points was in the SET list, as every save has it).
    d.run('drop trigger course_sync_cursor_quiz_answer_gradebook on public.quiz_answer')
    d.run("create trigger course_sync_cursor_quiz_answer_gradebook after update of given_points on public.quiz_answer "
          "for each row execute function public._touch_course_sync_cursor_from_trigger('gradebook', 'assessment')")
    e, first, then = plays['a save, a save again and a send']
    r = srace(w, first(), teachers['confirm_quiz'](), then())
    ok('student race: with the quiz_answer trigger firing on every save, one call dies with a deadlock', '40P01' in r.values(), r)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    t = tried(w, w.cece, w.pts, {w.q[1]: 'Because.'})
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only the two count rows (0 dropped, 1 to assess)', r == 'ok'
       and sorted(pre) == sorted([['count: quiz questions dropped for everyone', '0'], ['count: Text answers on a sent try still to assess', '1']]), pre)
    cat0 = catalog(d.c)
    for sig, old, new in ((BUNDLE, 'declare', 'declare '), (TOUCH, 'declare', 'declare '), (REVIEW, 'declare', 'declare '),
                          (PAGE, 'declare', 'declare '), (SAVE, 'declare', 'declare '), (FOREVERY, 'declare', 'declare '),
                          (GUARD, 'begin', 'begin ')):
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        d.run(defn.replace(old, new, 1)); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s changed, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    ok('apply: after the stops the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    rows0 = row_checksums(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = differences(cat0, catalog(d.c))
    names = ('get_class_bundle', 'review_quiz_answer', 'student_submit.page', 'save_quiz', 'set_quiz_question_for_everyone',
             '_assessment_draft_guard', 'depends pg_trigger ') + TRIGGERS
    ok('apply: only the six functions and the six triggers change', came and all(any(n in l for n in names) for l in gone + came), gone + came)
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes', all(rows1[k] == rows0[k] for k in rows0), [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok('apply: the md5s are the ones the file, the post-check and the undo carry',
       all(md5(d, sig) == after for sig, _, after in PATCHED)
       and all(after in text_of(f) for _, _, after in PATCHED for f in (FILE, POST, UNDO)),
       [md5(d, sig) for sig, _, _ in PATCHED])
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == 13 and all(x[1] == 'ok' for x in post), post)
    ok('apply: Cece\'s answer shows as to assess', asm(w, w.pts)['quiz_assessing'] == [ix(w, w.cece)])
    for f in FILES:
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    tried(w, w.cece, w.pts, {w.q[1]: 'Because.'}); FE(w, w.q[3], 'dropped')
    rows1 = row_checksums(d.c)
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok("undo: the six functions are live's again, byte for byte",
       all(md5(d, sig) == live for sig, live, _ in PATCHED), [md5(d, sig) for sig, _, _ in PATCHED])
    ok('undo: no row is touched', row_checksums(d.c) == rows1)
    ok('undo: the catalog is as before the file', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % BUNDLE)
    d.run(defn.replace('declare', 'declare ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a changed get_class_bundle stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.run(defn)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % REVIEW)
    d.run(defn.replace('declare', 'declare ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a changed review_quiz_answer stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.run(defn)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % PAGE)
    d.run(defn.replace('declare', 'declare ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a changed student_submit.page stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.run(defn)
    for sig, word in ((SAVE, 'declare'), (FOREVERY, 'declare'), (GUARD, 'begin')):
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        d.run(defn.replace(word, word + ' ', 1)); c1 = catalog(d.c)
        r = d.file(UNDO)
        ok('undo: a changed %s stops it, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    d.close()

# == collations ==
def scen_collations():
    seen_ = {}
    want = {'icu': ['i', 'en-US', 'en_US.UTF-8', 'en_US.UTF-8'], 'c': ['c', None, 'C', 'C']}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('collations: FV_ICU_DB and FV_C_DB name the two templates', False); return
        w = world('col_' + tag, with_file=False, template=db); d = w.d
        loc = d.all('select datlocprovider::text, datlocale, datcollate, datctype from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, want[tag]), loc == want[tag], loc)
        r = d.file(PRE); ok('collations %s: the pre-check returns only count rows' % tag, r == 'ok' and all(x[0].startswith('count: ') for x in d.rows), d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        tried(w, w.dev, w.pts, {w.q[1]: 'Sun.'}); tried(w, w.cece, w.pts, {w.q[2]: 'Grow.'}); FE(w, w.q[3], 'dropped')
        a = asm(w, w.pts)
        seen_[tag] = ([md5(d, sig) for sig, _, _ in PATCHED], post, a['quiz_assessing'], float(a['quiz_dropped_points']))
        d.close()
    ok('collations: the same md5, post-check rows and keys under ICU en-US and under C', seen_['icu'] == seen_['c'], seen_)

# == race ==
def tconn(d):
    """Another session, as teacher A: deadlocks found after 100 ms, not the default second."""
    c = d.other()
    c.run("set deadlock_timeout = '100ms'"); c.run("set statement_timeout = '30s'")
    c.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c.run('set role authenticated')
    return c
def waits(d, c):
    pid = c.run('select pg_backend_pid()')[0][0]
    return lambda: d.one("select wait_event_type = 'Lock' from pg_stat_activity where pid = :p", p=pid)
def until(cond):
    for _ in range(300):
        if cond(): return True
        time.sleep(0.02)
    return False
def race(w, first, second):
    """first, then second, each waiting on the class's lock while another session holds it (as a Return or a score
    save does), then the lock let go: the SQLSTATE each call ends with, '' when it saves."""
    d = w.d
    hold = d.other(); hold.run('begin'); hold.run('select public._grade_return_lock(cast(:c as uuid))', c=w.c)
    out = {}
    def call(name, c, sql, kw):
        try: c.run('select ' + sql, **kw); out[name] = ''
        except Exception as e: out[name] = sqlstate(e)
    threads = []
    for name, (sql, kw) in (('first', first), ('second', second)):
        c = tconn(d); blocked = waits(d, c)
        th = threading.Thread(target=call, args=(name, c, sql, kw)); th.start(); threads.append(th)
        ok('race: the %s call waits on the lock' % name, until(blocked))
    hold.run('commit'); hold.close()
    for th in threads: th.join(40)
    return out
def scen_race():
    """Each teacher write that the three triggers make take the class's lock, against note_quiz_answer, which takes
    the class's lock before its row (2026120505): in either order, neither call dies."""
    w = world('race', with_file=False)
    before = w.d.one("select pg_get_functiondef(to_regprocedure('%s'))" % REVIEW)
    r = w.d.file(FILE); ok('(setup race) the file applies', r == 'ok', r)
    t = tried(w, w.cece, w.pts, {w.q[1]: 'Because.', w.q[2]: 'Grow.'})
    note = ('note_quiz_answer(:t, :q, :n, false, null)', dict(t=t, q=w.q[1], n='Say more.'))
    others = {
        'review_quiz_answer': ('review_quiz_answer(:t, :q, :r, null, null)', dict(t=t, q=w.q[1], r='right')),
        'mark_quiz_answer': ('mark_quiz_answer(:t, :q, 2, null, null)', dict(t=t, q=w.q[1])),
        'set_quiz_question_for_everyone': ('set_quiz_question_for_everyone(:q, :v, null)', dict(q=w.q[1], v='full_points')),
    }
    for name, other in others.items():
        for label, pair in (('after', (note, other)), ('before', (other, note))):
            w.d.run('delete from quiz_review'); w.d.run('update quiz_answer set given_points = null')
            w.d.run('update quiz_question set for_everyone = null')
            r = race(w, *pair)
            ok('race: %s %s note_quiz_answer on the same answer: both save' % (name, label), r == {'first': '', 'second': ''}, r)
    w.d.run('delete from quiz_review'); w.d.run(before)
    r = race(w, note, others['review_quiz_answer'])
    ok('race: with review_quiz_answer as live has it, one call dies with a deadlock', '40P01' in r.values(), r)
    w.d.close()

# == competencies: update_assessment against a Save and Drop This Question ==
def held_race(w, hold, first, second):
    """Another session holds a lock (hold); first starts and waits, then second starts and waits; the lock goes.
    The SQLSTATE each teacher call ends with, '' when it saves."""
    d = w.d; out = {}
    h = d.other(); h.run('begin'); h.run('select ' + hold[0], **hold[1])
    def call(name, c, sql, kw):
        try: c.run('begin'); c.run('select ' + sql, **kw); c.run('commit'); out[name] = ''
        except Exception as e:
            out[name] = sqlstate(e)
            try: c.run('rollback')
            except Exception: pass
    threads = []
    for name, (sql, kw) in (('first', first), ('second', second)):
        c = tconn(d); blocked = waits(d, c)
        th = threading.Thread(target=call, args=(name, c, sql, kw)); th.start(); threads.append(th)
        ok('competency race: the %s call waits' % name, until(blocked))
    h.run('commit'); h.close()
    for th in threads: th.join(40)
    return out

def scen_competency_race():
    """update_assessment changing a piece's competencies takes the class's lock (its row's trigger), then removes the
    piece's competency rows, which updates a question's competency at commit. save_quiz holds the quiz and the
    piece's competencies, and Drop This Question its question: had either taken the class's lock after them (through
    the quiz_question trigger), each would deadlock with it. With the file each takes the class's lock first."""
    w = world('comprace', with_file=False); d = w.d
    live = {sig: d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig) for sig in (SAVE, FOREVERY)}
    live_guard = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % GUARD)
    r = d.file(FILE); ok('(setup comprace) the file applies', r == 'ok', r)
    subj = str(d.one('select id from subject where course_id = :c', c=w.c))
    sec = str(T(d, "upsert_section(null, :s, 'Questioning', p_idempotency_key => gen_random_uuid())", A, s=subj))
    tg = [str(T(d, "upsert_tag(null, :s, :l, p_idempotency_key => gen_random_uuid())", A, s=sec, l='Tag %d' % i)) for i in range(2)]
    def piece():
        a = str(T(d, "create_assessment(:c, 'Q', p_score_mode => 'points', p_max_points => 4, p_tag_ids => cast(:g as uuid[]), "
                     "p_is_draft => false)", A, c=w.c, g=tg))
        ids = [x['id'] for x in tsave(w, a, payload([textq('Why?', tag=tg[1]), textq('How?')]))['questions']]
        return a, ids
    retag = lambda a: ("update_assessment(cast(:a as uuid), '{}'::jsonb, cast(:g as uuid[]))", dict(a=a, g=tg[:1]))
    def save_race():
        a, ids = piece()
        p = payload([dict(textq('Why?', tag=tg[1]), id=ids[0]), dict(textq('How?'), id=ids[1], points=5)])
        p['updated_at'] = qs.last_read(d, a)
        # Question 2's row held: the Save stops there, after the quiz and the piece's competencies.
        return held_race(w, ('1 from quiz_question where id = cast(:q as uuid) for update', dict(q=ids[1])),
                         ('save_quiz(cast(:a as uuid), cast(:q as jsonb), null)', dict(a=a, q=json.dumps(p))), retag(a))
    def drop_race():
        a, ids = piece()
        # The piece's competency rows held: update_assessment stops there, holding the class's lock.
        return held_race(w, ('1 from assessment_tag where assessment_id = cast(:a as uuid) for key share', dict(a=a)),
                         retag(a), ("set_quiz_question_for_everyone(cast(:q as uuid), 'dropped', null)", dict(q=ids[0])))
    def unassign_race():
        # Due in two days, the quiz open until four; Unassigned with the due date moved to twelve (past the Until
        # day), against a plain Save of the quiz, while another session holds the class's lock.
        day = lambda n: d.one('select (current_date + %d)::text' % n)
        a = str(T(d, "create_assessment(:c, 'U', p_due_date => cast(:due as date), p_score_mode => 'points', p_max_points => 4, "
                     "p_is_draft => false)", A, c=w.c, due=day(2)))
        r = tsave(w, a, payload([textq('Why?')], after_due='until', accept_until=day(4)))
        p = payload([dict(textq('Why?'), id=r['questions'][0]['id'])], after_due='until', accept_until=day(4))
        p['updated_at'] = qs.last_read(d, a)
        return held_race(w, ('1 from course_sync_cursor where course_id = cast(:c as uuid) for update', dict(c=w.c)),
                         ('update_assessment(cast(:a as uuid), cast(:p as jsonb), null)',
                          dict(a=a, p=json.dumps({'is_draft': True, 'due_date': day(12)}))),
                         ('save_quiz(cast(:a as uuid), cast(:q as jsonb), null)', dict(a=a, q=json.dumps(p))))
    ok('competency race: a Save changing a question\'s points against update_assessment changing the competencies: both save',
       save_race() == {'first': '', 'second': ''})
    ok('competency race: an Unassign moving the due date past the quiz\'s Until day against a Save: both save',
       unassign_race() == {'first': '', 'second': ''})
    ok('competency race: Drop This Question against update_assessment removing its competency: both save',
       drop_race() == {'first': '', 'second': ''})
    d.run(live_guard)
    r = unassign_race()
    ok('competency race: with _assessment_draft_guard as live has it, one call dies with a deadlock', '40P01' in r.values(), r)
    for sig, defn in live.items(): d.run(defn)
    r = save_race(); ok('competency race: with save_quiz as live has it, one call dies with a deadlock', '40P01' in r.values(), r)
    r = drop_race()
    ok('competency race: with set_quiz_question_for_everyone as live has it, one call dies with a deadlock', '40P01' in r.values(), r)
    d.close()

SCENARIOS = {'race': scen_race, 'competency_race': scen_competency_race, 'student_race': scen_student_race, 'keys': scen_keys, 'version': scen_version, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    for name in (sys.argv[1:] or SCENARIOS):
        SCENARIOS[name]()
    finish()
