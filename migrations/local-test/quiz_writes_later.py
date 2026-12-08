"""Writes Later: migrations/2026120801_quiz_writes_later.sql (H2 of the Quiz Answers Board build) on a database rebuilt
from the repo (scripts/db-rebuild.mjs --check; sections/2026-12-08-quiz-writes-later.md).

    PGPORT=<port> PGDATABASE=<db> python3 quiz_writes_later.py              every scenario below
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only. The template is as live has it: with 2026120507 and
2026120702 applied; a template that already carries this file is taken back by its undo first.

  same      with no day, the one-student window answers exactly as live's two-argument window, key by key, for Keep
            Accepting, No, Until and Until End of Term, with and without a due date, a due date past and to come.
  window    a student with a day: closed before it (opens_on, writes_on), opens on it, and from it the class's own rule
            with that day as the due date (No closes after it; an Until day before it reads as Keep Accepting; one
            after it still closes then; Until End of Term at the end of the term that holds it); the class is as before.
            quiz, quiz_list, quiz_save and quiz_send each follow it; a try cannot start, save or send before the day.
            Missing or Excused on the piece wins: the class's window, no day in the list.
  set       set_quiz_write_later: sets, moves the day, takes it off; a day before the class's today is refused; the same again changes and moves nothing; the same
            key answers the first reply; each change moves the class's version; the bundle's quiz_later; refused for
            another teacher's piece, a piece with no quiz, a student withdrawn or in another class, a day out of range,
            and with no sign-in; a teacher cannot read or write the table; an enrollment deleted takes its row.
  wait      quiz_result while a classmate still has to write it: returned, wait, the student's own answers and nothing
            of right or wrong, no note, no key marker; not when the classmate has sent, is Missing or Excused, is
            withdrawn, or can no longer write it; not on a quiz that shows the grade only; never for the student's own
            day; the total with Add a Total.
  tries     the answers wait until the classmate is done writing: no try left, the window closed, or a confirmed try;
            not their first try sent with one left, and again for a reopened try not sent, confirmed or not; unlimited tries
            wait until confirmed.
  race      set_quiz_write_later against save_quiz (the quiz, then the class), an Unassign (the piece, then the class),
            confirm_quiz and note_quiz_answer, each in both orders while another session holds the class's lock: all
            save. A student holding the quiz lock while the day is set: both save. Written with the quiz taken after
            the class's lock, it deadlocks with save_quiz (40P01).
  apply     the fingerprint check and the pre-check return no rows; each guard stops with the catalog unchanged; only
            the table, the two new functions, the six patched ones and the two-argument window change; no row
            changes; the md5s; a second run changes nothing; the post-check; plain ASCII.
  undo      puts the six functions and the two-argument window back at live's md5s and drops the rest; a second run, and
            a database without the file, change nothing; a changed function stops it; the file applies again.
  collations ICU en-US and C: the same md5s, post-check rows and answers.
"""
import json, os, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, sqlstate, text_of, message
from catalog import catalog, differences, row_checksums, table_columns
from quizzes_student import T, S, A, B, choice, tf, textq, payload, tsave, Q, SV, SD
import quizzes_student as qs
import quiz_returned as qr  # also Db.verify: the hashed-token sign-in the student's world needs

FILE = '../2026120801_quiz_writes_later.sql'
UNDO = 'quiz-writes-later-undo.sql'
PRE = 'quiz-writes-later-live-precheck.sql'
POST = 'quiz-writes-later-live-postcheck.sql'
FPS = 'quiz-writes-later-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
WIN2 = 'student_submit._quiz_window(uuid,uuid)'
WIN3 = 'student_submit._quiz_window(uuid,uuid,uuid)'
SETL = 'public.set_quiz_write_later(uuid,uuid,date,uuid)'
PATCHED = ('public.get_class_bundle(uuid,bigint)', 'student_submit.quiz(text,uuid,uuid,text,boolean)',
           'student_submit.quiz_list(text,uuid,text)', 'student_submit.quiz_result(text,uuid,uuid,text)',
           'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'student_submit.quiz_send(text,uuid,uuid,text)')

def md5(d, sig): return d.one("select coalesce(md5(pg_get_functiondef(to_regprocedure('%s'))), 'absent')" % sig)
def applied(d): return d.one("select to_regclass('public.quiz_write_later') is not null")
def refusal(fn):
    try: fn()
    except Exception as e: return sqlstate(e)
    return None
class W: pass

def world(tag, with_file=True, template=None):
    """quizzes_student.py's world (Science 8, its students signed in on their cards: Cece, Dev, Eli; Wes withdrawn),
    as live has it, then this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('wl_' + tag, with_file=False, template=template)
    finally:
        qs.applied = keep
    d = w.d
    if applied(d):
        r = d.file(UNDO); ok('(setup %s) the template has this file: its undo runs first' % tag, r == 'ok' and not applied(d), r)
    w.live = {sig: md5(d, sig) for sig in PATCHED + (WIN2,)}
    w.win2 = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % WIN2)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def today(w, n=0):
    """The class's day, n days on, as the window reads it (the class's own zone)."""
    return w.d.one("select ((now() at time zone public._fv_timezone(c.timezone))::date + %d)::text from course c where c.id = :c" % n, c=w.c)
def setting(w, a, after, due=None, until=None):
    """The piece's due date and its quiz's After Due Date, written as the owner (the triggers still run)."""
    w.d.run('update assessment set due_date = cast(:d as date) where id = :a', a=a, d=due)
    w.d.run('update quiz set after_due = :x, accept_until = cast(:u as date) where assessment_id = :a', a=a, x=after, u=until)
def later(w, a, e, day, key=None, uid=A):
    return T(w.d, 'set_quiz_write_later(:a, :e, cast(:dy as date), cast(:k as uuid))', uid, a=a, e=e, dy=day, k=key)
def past(w, a, e, day):
    """A day already passed, as a row set before it passed: written as the owner (set_quiz_write_later refuses it)."""
    w.d.run('insert into quiz_write_later (assessment_id, enrollment_id, course_id, write_on) values (:a, :e, :c, cast(:dy as date)) '
            'on conflict (assessment_id, enrollment_id) do update set write_on = excluded.write_on', a=a, e=e, c=w.c, dy=day)
def window(w, a, e):
    return w.d.one('select student_submit._quiz_window(:a, :c, :e)', a=a, c=w.c, e=e)
def L(w, e, a):
    r = qr.L(w, e=e)
    return [x for x in r['quizzes'] if x['assessment_id'] == a][0]
def version(w): return w.d.one('select coalesce((select version from course_sync_cursor where course_id = :c), 0)', c=w.c)
def asm(w, a):
    b = T(w.d, 'get_class_bundle(:c, null)', c=w.c)
    g = b.get('gradebook', b)
    return [x for x in g['assessments'] if x['id'] == a][0], g
def ix(g, e): return [i for i, s in enumerate(g['students']) if str(s.get('enrollment_id') or s.get('id')) == e][0]

# == same: no day, the window is live's ==
def scen_same():
    w = world('same'); d = w.d; a = w.a2
    d.run(w.win2.replace('student_submit._quiz_window(', 'student_submit._quiz_window_live(', 1))
    cases = [('keep', None, None), ('keep', today(w, -3), None), ('stop', None, None), ('stop', today(w, -1), None),
             ('stop', today(w, 0), None), ('stop', today(w, 2), None), ('until', today(w, -3), today(w, -1)),
             ('until', today(w, -3), today(w, 0)), ('until', None, today(w, 4)), ('term', today(w, -3), None),
             ('term', None, None)]
    for after, due, until in cases:
        setting(w, a, after, due, until)
        old = d.one('select student_submit._quiz_window_live(:a, :c)', a=a, c=w.c)
        new = window(w, a, w.cece)
        ok('same: %s, due %s, until %s: as live\'s, with no day' % (after, due, until),
           {k: v for k, v in new.items() if k not in ('opens_on', 'writes_on')} == old
           and new['opens_on'] is None and new['writes_on'] is None, (old, new))
    ok('same: a piece that is not this class\'s is no window', d.one('select student_submit._quiz_window(:a, :c, :e)', a=w.soc, c=w.c, e=w.cece) is None)
    d.close()

# == window: a student with a day ==
def scen_window():
    w = world('window'); d = w.d; a = w.a2; q = w.q2
    setting(w, a, 'stop', today(w, -2))
    ok('window: the class is closed (No, due two days ago)', not window(w, a, w.cece)['open'])
    later(w, a, w.dev, today(w, 2))
    x = window(w, a, w.dev)
    ok('window: Dev, two days on: closed, opens_on and writes_on his day, closes on it',
       not x['open'] and x['opens_on'] == today(w, 2) and x['writes_on'] == today(w, 2) and x['closes_on'] == today(w, 2), x)
    r = Q(w, e=w.dev, a=a)
    ok('window: quiz before his day: no try, cannot answer, the info says the day',
       r['ok'] and r['try'] is None and not r['can_answer'] and r['quiz']['opens_on'] == today(w, 2)
       and r['quiz']['writes_on'] == today(w, 2) and r['quiz']['closed'], r)
    ok('window: no try was made', d.one('select count(*) from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.dev) == 0)
    r = Q(w, e=w.dev, a=a, new_try=True)
    ok('window: Try Again before his day is refused as closed', r == {'ok': False, 'error': 'quiz_closed'}, r)
    l = L(w, w.dev, a)
    ok('window: the list says it opens on his day and he cannot answer yet',
       l['opens_on'] == today(w, 2) and l['writes_on'] == today(w, 2) and not l['can_answer'] and l['closed'], l)
    l = L(w, w.cece, a)
    ok('window: Cece\'s entry has no day', l['opens_on'] is None and l['writes_on'] is None and l['closed'], l)
    later(w, a, w.dev, today(w, 0))
    r = Q(w, e=w.dev, a=a)
    ok('window: on his day it opens: a try starts', r['ok'] and r['can_answer'] and r['try']['number'] == 1
       and r['quiz']['opens_on'] is None and r['quiz']['writes_on'] == today(w, 0), r)
    r = SV(w, q[1], True, e=w.dev, a=a); ok('window: he saves an answer', r['ok'], r)
    r = Q(w, e=w.cece, a=a); ok('window: Cece is still closed', r['ok'] and not r['can_answer'], r)
    later(w, a, w.dev, today(w, 3))
    r = SV(w, q[1], False, e=w.dev, a=a)
    ok('window: his day moved on: his open try cannot save before it', r == {'ok': False, 'error': 'quiz_closed'}, r)
    r = SD(w, e=w.dev, a=a); ok('window: nor send', r == {'ok': False, 'error': 'quiz_closed'}, r)
    later(w, a, w.dev, today(w, 0))
    r = SD(w, e=w.dev, a=a); ok('window: back on today, he sends', r['ok'], r)
    past(w, a, w.eli, today(w, -1))
    ok('window: No, his day yesterday: closed, closes_on that day', not window(w, a, w.eli)['open']
       and window(w, a, w.eli)['closes_on'] == today(w, -1) and window(w, a, w.eli)['opens_on'] is None)
    setting(w, a, 'until', today(w, -3), today(w, -1))
    x = window(w, a, w.dev)
    ok('window: Until yesterday, his day today: Until before his day reads as Keep Accepting', x['open'] and x['closes_on'] is None, x)
    past(w, a, w.dev, today(w, -2))
    x = window(w, a, w.dev)
    ok('window: Until yesterday, his day two days back: it still closes on the Until day', not x['open'] and x['closes_on'] == today(w, -1), x)
    ok('window: the class: closed on its Until day', not window(w, a, w.cece)['open'])
    setting(w, a, 'keep', today(w, -3))
    later(w, a, w.dev, today(w, 1))
    ok('window: Keep Accepting, his day tomorrow: closed until then', not window(w, a, w.dev)['open'] and window(w, a, w.dev)['opens_on'] == today(w, 1))
    ok('window: Keep Accepting: the class open', window(w, a, w.cece)['open'])
    terms = json.dumps([{'ordinal': 1, 'label': 'Term 1', 'starts_on': today(w, -60), 'ends_on': today(w, -10)},
                        {'ordinal': 2, 'label': 'Term 2', 'starts_on': today(w, -9), 'ends_on': today(w, 30)}])
    d.run('update course set reporting_terms = cast(:t as jsonb) where id = :c', t=terms, c=w.c)
    setting(w, a, 'term', today(w, -20))
    lt = d.one('select public._term_last_day(reporting_terms, cast(:d as date))::text from course where id = :c', d=today(w, -20), c=w.c)
    if lt:
        later(w, a, w.dev, today(w, 0))
        x = window(w, a, w.dev)
        ok('window: Until End of Term: the class closed with its term, he writes to the end of the term that holds his day',
           not window(w, a, w.cece)['open'] and x['open'] and x['closes_on'] == today(w, 30), (lt, x))
    else:
        ok('window: the course\'s terms read (reporting_terms)', False, terms)
    setting(w, a, 'stop', today(w, -2))
    later(w, a, w.eli, today(w, 0))
    ok('window: Eli, his day today: open', window(w, a, w.eli)['open'])
    for st in ('NS', 'EXC'):
        qr.status(w, a, w.eli, st)
        x = window(w, a, w.eli)
        ok('window: Eli marked %s with his day today: the status wins, the class\'s window (closed), no day' % st,
           not x['open'] and x['writes_on'] is None and x['opens_on'] is None, x)
        l = L(w, w.eli, a)
        ok('window: and the list says no day for him (%s)' % st, l['writes_on'] is None and l['opens_on'] is None, l)
    qr.status(w, a, w.eli, None)
    ok('window: the status taken off: his day again', window(w, a, w.eli)['open'])
    later(w, a, w.dev, None)
    ok('window: his day taken off: the class\'s window again', window(w, a, w.dev)['writes_on'] is None)
    d.close()

# == set ==
def scen_set():
    w = world('set'); d = w.d; a = w.a2
    v0 = version(w)
    r = later(w, a, w.dev, today(w, 2))
    ok('set: a day set answers it', r == {'write_on': today(w, 2)}, r)
    v1 = version(w); ok('set: it moves the class\'s version', v1 > v0, (v0, v1))
    later(w, a, w.dev, today(w, 2))
    ok('set: the same day again moves nothing', version(w) == v1)
    k = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    later(w, a, w.dev, today(w, 3), key=k); v2 = version(w)
    r = later(w, a, w.dev, today(w, 9), key=k)
    ok('set: the same key again answers the first reply and changes nothing',
       r == {'write_on': today(w, 3)} and d.one('select write_on::text from quiz_write_later where enrollment_id = :e', e=w.dev) == today(w, 3)
       and version(w) == v2, r)
    b, g = asm(w, a)
    ok('set: the bundle says Dev and his day', b['quiz_later'] == [[ix(g, w.dev), today(w, 3)]], b.get('quiz_later'))
    later(w, a, w.cece, today(w, 1))
    b, g = asm(w, a)
    ok('set: two students, in the bundle\'s order', b['quiz_later'] == sorted([[ix(g, w.dev), today(w, 3)], [ix(g, w.cece), today(w, 1)]]), b.get('quiz_later'))
    b2, _ = asm(w, w.a)
    ok('set: another piece has none', b2['quiz_later'] is None, b2.get('quiz_later'))
    v3 = version(w); r = later(w, a, w.cece, None)
    ok('set: taken off answers null and moves the version', r == {'write_on': None} and version(w) > v3, r)
    v4 = version(w); later(w, a, w.cece, None)
    ok('set: taken off again moves nothing', version(w) == v4)
    ok('set: refused for another teacher\'s piece', refusal(lambda: later(w, w.ab, w.bea, today(w, 1), uid=B)) is None
       and refusal(lambda: later(w, a, w.dev, today(w, 1), uid=B)) == 'P0002')
    ok('set: refused on a piece with no quiz', refusal(lambda: later(w, w.plain, w.dev, today(w, 1))) == 'P0002')
    ok('set: refused for a withdrawn student', refusal(lambda: later(w, a, w.wes, today(w, 1))) == 'P0002')
    ok('set: refused for a student of another class', refusal(lambda: later(w, a, w.cece2, today(w, 1))) == 'P0002')
    ok('set: refused for a day before the class\'s today; today is taken',
       refusal(lambda: later(w, a, w.eli, today(w, -1))) == '22023' and later(w, a, w.eli, today(w, 0)) == {'write_on': today(w, 0)})
    later(w, a, w.eli, None)
    ok('set: refused for a day out of range', refusal(lambda: later(w, a, w.dev, '1999-12-31')) == '22023'
       and refusal(lambda: later(w, a, w.dev, '2101-01-01')) == '22023')
    ok('set: refused with no sign-in', refusal(lambda: T(d, "set_quiz_write_later(:a, :e, current_date, null)", '', a=a, e=w.dev)) is not None)
    ok('set: refused to a visitor', refusal(lambda: d.role('anon', "select set_quiz_write_later(cast(:a as uuid), cast(:e as uuid), current_date, null)", a=a, e=w.dev)) == '42501')
    ok('set: a teacher cannot read the table', refusal(lambda: d.role('authenticated', 'select * from quiz_write_later', A)) == '42501')
    ok('set: nor write it', refusal(lambda: d.role('authenticated', "insert into quiz_write_later values (cast(:a as uuid), cast(:e as uuid), cast(:c as uuid), current_date)", A, a=a, e=w.dev, c=w.c)) == '42501')
    d.run('delete from enrollment where id = :e', e=w.dev)
    ok('set: an enrollment deleted takes its day', d.one('select count(*) from quiz_write_later where enrollment_id = :e', e=w.dev) == 0
       and d.one('select count(*) from quiz_write_later') == 1)
    d.close()

# == wait ==
def scen_wait():
    w = world('wait'); d = w.d
    a, qs_ = qr.new_piece(w, 'Wait', add_total=True)
    qr.answer_all(w, a, qs_)
    t = qr.try_id(d, a, w.cece)
    T(d, 'note_quiz_answer(:t, :q, :n, false, null)', t=t, q=qs_[3]['id'], n=qr.MARK_NOTE)
    qr.confirm(w, a, [(t, qr.M1(qs_))]); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a)
    ok('wait: with no classmate to wait for, the result is as before', r['returned'] and 'wait' not in r and all('result' in x for x in r['questions']), r)
    later(w, a, w.dev, today(w, 2))
    r = qr.R(w, a=a)
    keys = set(k for x in r.get('questions', []) for k in x)
    ok('wait: Dev writes in two days: returned, wait, the total, and her own answers only',
       r['returned'] and r.get('wait') is True and r['shows'] == 'answers' and r['total']['possible'] == 9
       and keys == {'id', 'number', 'kind', 'prompt', 'points', 'multiple', 'choices', 'body', 'passage', 'your_answer'}
       and any(isinstance(x['your_answer'], str) and x['your_answer'].startswith('Plants need light') for x in r['questions']), r)
    qr.no_marker('wait: the reply', r)
    later(w, a, w.dev, today(w, 0))
    ok('wait: his day today, not sent: still waiting', qr.R(w, a=a).get('wait') is True)
    for st in ('NS', 'EXC'):
        qr.status(w, a, w.dev, st)
        ok('wait: Dev marked %s: no wait' % st, 'wait' not in qr.R(w, a=a))
    qr.status(w, a, w.dev, None)
    d.run('update enrollment set withdrawn_at = now() where id = :e', e=w.dev)
    ok('wait: Dev withdrawn: no wait', 'wait' not in qr.R(w, a=a))
    d.run('update enrollment set withdrawn_at = null where id = :e', e=w.dev)
    setting(w, a, 'stop', today(w, -3))
    past(w, a, w.dev, today(w, -1))
    ok('wait: No, his day yesterday and nothing sent: he can no longer write it, no wait', 'wait' not in qr.R(w, a=a))
    later(w, a, w.dev, today(w, 0))
    ok('wait: his day today again: waiting', qr.R(w, a=a).get('wait') is True)
    qr.answer_all(w, a, qs_, e=w.dev)
    ok('wait: Dev sends: no wait', 'wait' not in qr.R(w, a=a) and all('result' in x for x in qr.R(w, a=a)['questions']))
    later(w, a, w.eli, today(w, 1)); past(w, a, w.cece, today(w, -1))
    ok('wait: Cece\'s own day is no wait; Eli\'s is', qr.R(w, a=a).get('wait') is True)
    later(w, a, w.eli, None)
    ok('wait: Eli\'s day taken off: no wait', 'wait' not in qr.R(w, a=a))
    later(w, a, w.eli, today(w, 1))
    d.run("update quiz set shows = 'grade' where assessment_id = :a", a=a)
    r = qr.R(w, a=a)
    ok('wait: a quiz that shows the grade only is as before', r['returned'] and 'wait' not in r and 'questions' not in r, r)
    d.run("update quiz set shows = 'right' where assessment_id = :a", a=a)
    r = qr.R(w, a=a)
    ok('wait: shows right: wait too', r.get('wait') is True and r['shows'] == 'right', r)
    d.close()

def scen_tries():
    """Done writing is no try left, the window closed, or a confirmed try: not the first try sent."""
    w = world('tries'); d = w.d
    a, qs_ = qr.new_piece(w, 'Two Tries Wait', tries=2, after_due='stop')
    qr.answer_all(w, a, qs_)
    setting(w, a, 'stop', today(w, -2))
    t = qr.try_id(d, a, w.cece)
    qr.confirm(w, a, [(t, qr.M1(qs_))]); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    later(w, a, w.dev, today(w, 0))
    ok('tries: Dev writes today, nothing sent: waiting', qr.R(w, a=a).get('wait') is True)
    qr.answer_all(w, a, qs_, e=w.dev)
    r = Q(w, e=w.dev, a=a)
    ok('tries: Dev sent his first try and has one left: still waiting', r['can_try_again'] and r['quiz']['tries_left'] == 1
       and qr.R(w, a=a).get('wait') is True, r)
    r = Q(w, e=w.dev, a=a, new_try=True)
    ok('tries: his second try open, not sent: still waiting', r['can_answer'] and qr.R(w, a=a).get('wait') is True, r)
    for x in qs_[:1]: SV(w, x['id'], [x['choices'][0]['id']], e=w.dev, a=a)
    SD(w, e=w.dev, a=a)
    r = qr.R(w, a=a)
    ok('tries: his second try sent, no try left: no wait', 'wait' not in r and all('result' in q for q in r['questions']), r)
    T(d, 'reopen_quiz(:a, :e, null)', a=a, e=w.dev)
    ok('tries: reopened for him, a try not sent: waiting again', qr.R(w, a=a).get('wait') is True)
    td = qr.try_id(d, a, w.dev)
    qr.confirm(w, a, [(td, qr.M2(qs_))])
    ok('tries: his try confirmed with a reopened try open: he can still answer, so still waiting', qr.R(w, a=a).get('wait') is True)
    qs.Q(w, e=w.dev, a=a)
    for x in qs_[:1]: SV(w, x['id'], [x['choices'][1]['id']], e=w.dev, a=a)
    SD(w, e=w.dev, a=a)
    ok('tries: the reopened try sent, his earlier try confirmed: done, no wait', 'wait' not in qr.R(w, a=a))
    b, qb = qr.new_piece(w, 'Unlimited Wait', tries=0)
    qr.answer_all(w, b, qb)
    setting(w, b, 'stop', today(w, -2))  # closed to the class, so Cece's quiz comes back
    tb = qr.try_id(d, b, w.cece)
    qr.confirm(w, b, [(tb, qr.M1(qb))]); qr.levels(w, b, w.cece, [3, 2, 2]); qr.give_back(w, b, w.cece)
    later(w, b, w.eli, today(w, 0))
    qr.answer_all(w, b, qb, e=w.eli)
    ok('tries: unlimited tries, Eli sent one and may try again: waiting', qr.R(w, a=b).get('wait') is True)
    qr.confirm(w, b, [(qr.try_id(d, b, w.eli), qr.M2(qb))])
    ok('tries: unlimited, his try confirmed: no wait', 'wait' not in qr.R(w, a=b))
    d.close()

# == race ==
def tconn(d):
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
        ok('race: the %s call waits' % name, until(blocked))
    h.run('commit'); h.close()
    for th in threads: th.join(40)
    return out

def scen_race():
    w = world('race'); d = w.d; a = w.a2
    setl = lambda day: ('set_quiz_write_later(cast(:a as uuid), cast(:e as uuid), cast(:d as date), null)', dict(a=a, e=w.dev, d=today(w, day)))
    def save():
        p = qs.as_sent(T(d, 'list_quiz(:a)', a=a))
        for x in p['questions']: x['key'] = {k: x['key'][k] for k in ('answer', 'tolerance', 'why')}
        p['updated_at'] = qs.last_read(d, a)
        p['questions'][0]['points'] = p['questions'][0]['points'] + 1
        return ('save_quiz(cast(:a as uuid), cast(:q as jsonb), null)', dict(a=a, q=json.dumps(p)))
    cls = ('1 from course_sync_cursor where course_id = cast(:c as uuid) for update', dict(c=w.c))
    for e in (w.cece,):
        Q(w, e=e, a=a); SV(w, w.q2[2], 'First try.', e=e, a=a); SD(w, e=e, a=a)
    t = qr.try_id(d, a, w.cece)
    others = {
        'save_quiz': save,
        'an Unassign': lambda: ('update_assessment(cast(:a as uuid), cast(:p as jsonb), null)', dict(a=w.a2u, p=json.dumps({'is_draft': True}))),
        'confirm_quiz': lambda: ('confirm_quiz(cast(:a as uuid), cast(:m as jsonb), null)', dict(a=a, m=json.dumps([{'attempt_id': t, 'marked': None}]))),
        'note_quiz_answer': lambda: ('note_quiz_answer(cast(:t as uuid), cast(:q as uuid), :n, false, null)', dict(t=t, q=w.q2[2], n='Say more.')),
    }
    n = 1
    for name, other in others.items():
        for label in ('after', 'before'):
            if name == 'an Unassign':
                w.a2u = str(T(d, "create_assessment(:c, 'U', p_score_mode => 'points', p_max_points => 4, p_is_draft => false)", c=w.c))
                tsave(w, w.a2u, payload([textq('Why?')]))
                mine = ('set_quiz_write_later(cast(:a as uuid), cast(:e as uuid), cast(:d as date), null)', dict(a=w.a2u, e=w.dev, d=today(w, n)))
            else:
                mine = setl(n)
            n += 1
            pair = (mine, other()) if label == 'before' else (other(), mine)
            r = held_race(w, cls, *pair)
            ok('race: set_quiz_write_later %s %s, the class\'s lock held: both save' % (label, name), r == {'first': '', 'second': ''}, r)
    # A student holding the quiz lock (as quiz_save, quiz_send and quiz take it) while the day is set: both save.
    s = d.other(); s.run('set role service_role'); s.run('begin')
    s.run("select pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(cast(:a as text) || ':' || cast(:e as text)))", a=a, e=w.eli)
    r1 = S(d, 'now()') is not None
    r = s.run("select student_submit.quiz(:t, :e, :a, 'ip', false)", t=w.tok[w.eli], e=w.eli, a=a)[0][0]
    tc = tconn(d)
    try:
        tc.run('select set_quiz_write_later(cast(:a as uuid), cast(:e as uuid), current_date + 5, null)', a=a, e=w.eli); out = ''
    except Exception as e: out = sqlstate(e)
    s.run('commit'); s.close(); tc.close()
    ok('race: a student holding the quiz lock and opening the quiz while the day is set: both answer', r1 and r['ok'] and out == '', (r, out))
    # Written with the quiz taken after the class's lock: against save_quiz (the quiz, then the class) it deadlocks.
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % SETL)
    bad = defn.replace("    perform 1 from quiz where assessment_id = p_assessment_id for key share;\n", '')
    bad = bad.replace("    perform _grade_return_lock_first(_c);\n",
                      "    perform _grade_return_lock_first(_c);\n    perform 1 from quiz where assessment_id = p_assessment_id for key share;\n")
    d.run(bad)
    r = held_race(w, cls, setl(20), save())
    ok('race: with the quiz taken after the class\'s lock, one call dies with a deadlock against save_quiz', '40P01' in r.values(), r)
    d.run(defn)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], d.rows)
    cat0 = catalog(d.c)
    for sig in PATCHED + (WIN2, 'public._grade_return_lock_first(uuid)', 'public.fv_owns_assessment(uuid)'):
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        word = 'begin' if 'begin' in defn and 'declare' not in defn else ('declare' if 'declare' in defn else 'select')
        d.run(defn.replace(word, word + ' ', 1)); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s changed, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    ok('apply: after the stops the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    rows0 = row_checksums(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = differences(cat0, catalog(d.c))
    # The table's three foreign keys add internal triggers on the tables they name, and the table has its comment.
    names = ('get_class_bundle', 'student_submit.quiz', '_quiz_window', 'set_quiz_write_later', 'quiz_write_later',
             'depends ', 'internal triggers assessment ', 'internal triggers enrollment ', 'internal triggers quiz ',
             'comments on pg_class ')
    ok('apply: only the table (its keys and comment), the window, set_quiz_write_later and the six functions change',
       came and all(any(n in l for n in names) for l in gone + came), [l for l in gone + came if not any(n in l for n in names)])
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes', all(rows1[k] == rows0[k] for k in rows0), [k for k in rows0 if rows1.get(k) != rows0[k]])
    after = {sig: md5(d, sig) for sig in PATCHED + (WIN3, SETL)}
    ok('apply: every md5 the file leaves is in the post-check and the undo',
       all(m in text_of(POST) for m in after.values()) and all(after[s] in text_of(UNDO) for s in PATCHED), after)
    ok('apply: the two-argument window is gone', md5(d, WIN2) == 'absent')
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == 16 and all(x[1] == 'ok' for x in post), post)
    for f in FILES:
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    later(w, w.a2, w.dev, today(w, 1))
    rows1 = {k: v for k, v in row_checksums(d.c).items() if 'quiz_write_later' not in k and 'course_sync_cursor' not in k and 'fv_idempotency' not in k}
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok("undo: the six functions and the two-argument window are live's again, byte for byte",
       all(md5(d, sig) == w.live[sig] for sig in w.live), {s: md5(d, s) for s in w.live})
    rows2 = {k: v for k, v in row_checksums(d.c).items() if k in rows1}
    ok('undo: no other row is touched', rows2 == rows1)
    ok('undo: the catalog is as before the file', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    for sig in PATCHED:
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        word = 'declare' if 'declare' in defn else 'begin'
        d.run(defn.replace(word, word + ' ', 1)); c1 = catalog(d.c)
        r = d.file(UNDO)
        ok('undo: a changed %s stops it, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    d.close()

# == collations ==
def scen_collations():
    seen = {}
    want = {'icu': ['i', 'en-US', 'en_US.UTF-8', 'en_US.UTF-8'], 'c': ['c', None, 'C', 'C']}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('collations: FV_ICU_DB and FV_C_DB name the two templates', False); return
        w = world('col_' + tag, with_file=False, template=db); d = w.d
        loc = d.all('select datlocprovider::text, datlocale, datcollate, datctype from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, want[tag]), loc == want[tag], loc)
        r = d.file(PRE); ok('collations %s: the pre-check returns no rows' % tag, r == 'ok' and d.rows == [], d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        later(w, w.a2, w.dev, today(w, 2)); later(w, w.a2, w.cece, today(w, 0))
        b, g = asm(w, w.a2)
        seen[tag] = ([md5(d, s) for s in PATCHED + (WIN3, SETL)], post, b['quiz_later'],
                     {k: v for k, v in window(w, w.a2, w.dev).items() if k != 'tries'})
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok', r)
        r = d.file(FILE); ok('collations %s: and the file applies again' % tag, r == 'ok', r)
        d.close()
    ok('collations: the same md5s, post-check rows and answers under ICU en-US and under C',
       seen['icu'][0] == seen['c'][0] and seen['icu'][1] == seen['c'][1]
       and len(seen['icu'][2]) == len(seen['c'][2]) == 2, seen)

SCENARIOS = {'same': scen_same, 'window': scen_window, 'set': scen_set, 'wait': scen_wait, 'tries': scen_tries, 'race': scen_race,
             'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    for name in (sys.argv[1:] or SCENARIOS):
        SCENARIOS[name]()
    finish()
