"""Until End of Term (after_due 'term'): migrations/2026120204_late_until_end_of_term.sql on a database rebuilt from
the repo and proved equal to it (scripts/db-rebuild.mjs --check) (sections/2026-12-01-late-until-term.md).

    PGPORT=<port> PGDATABASE=<db> python3 late_until_term.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 late_until_term.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 late_until_term.py window race     or some

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here,
taken back to before the file by its undo when the template already has it (migrations/baseline/ is kept as live
will be after the apply). Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  rule      public._term_last_day: the term that holds the day, its first and last day counted in; nothing in a gap,
            before the first term or after the last; the lowest number of two that overlap; no terms, a list that is
            not a list, and terms written wrong, all answered without an error.
  before    without the file 'term' is refused three ways (set_assessment_student_work, save_quiz, the table's check).
  window    the student page, through its own routes (work, send_start): a piece set to term is open up to and
            including its term's last day and closed the day after; it follows the due date into another term, and
            the term's dates when they change; with no due date, a due date in no term, or a class with no terms it
            is Keep Accepting; work sent after the due date is marked late; a send on a closed piece is refused with
            the day it closed. Pieces set to keep, until and stop answer exactly as before the file.
  quiz      save_quiz takes term (and refuses a last day with it); the quiz's window follows its piece's term, read
            through quiz_list and quiz; a quiz's own setting, not its piece's, decides.
  teacher   set_assessment_student_work: term is stored with no day, from any other choice and back; a word that is
            not a choice is refused; another teacher's piece is not found; the same key twice answers once; the
            teacher's list (list_course_submissions) says term.
  triggers  the three triggers of 2026120201 leave term alone when a due date moves, on a piece and on its quiz, and
            still turn Until a day before the due date into Keep Accepting.
  released  everything the released app sends is taken as before: keep, until with a day, stop, on a piece and a quiz.
  race      the file applied while a save is open waits for it and then applies; two teachers' saves of the same
            piece (term, and a due date move) in both orders, three times each: the second waits, both finish, no
            deadlock; the same for a quiz.
  roles     no client role can call the new function; the four patched functions keep exactly the grants they had.
  apply     only what the header names changes in the catalog; a second run changes nothing; each guard stops with
            the catalog unchanged; the precheck before and the postcheck after; plain ASCII, no backslash.
  undo      PART 0 alone, exactly as the file holds it (its own begin and commit): committed, term is refused again
            and a piece already set still closes with its term. The whole file:
            pieces and quizzes set to term become Until their term's last day, or Keep Accepting with none; the
            catalog and every function are byte for byte as before the file; it runs twice; the file applies again.
"""
import datetime, json, os, re, sys, threading, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import student_writing  # gives Db.verify the hashed device token of 2026112401
from student_writing import sign_in, put_list, md5, without_last_check, tup, q
from card_codes_common import Db, ok, finish, nid, split, text_of, sqlstate, message, connect, bare, KEY_ID
from catalog import catalog, differences

FILE = '../2026120204_late_until_end_of_term.sql'
UNDO = 'late-until-term-undo.sql'
PRE = 'late-until-term-live-precheck.sql'
POST = 'late-until-term-live-postcheck.sql'
A = '11111111-1111-1111-1111-111111111111'; B = '22222222-2222-2222-2222-222222222222'
RELIED = ['public._fv_date(text)']
PATCHED = ['public.set_assessment_student_work(uuid,jsonb,uuid)', 'public.save_quiz(uuid,jsonb,uuid)',
           'student_submit._work_window(uuid)', 'student_submit._quiz_window(uuid,uuid)']
NEW = ['public._term_last_day(jsonb,date)']
BUCKET = 'student-photos'

def T(d, sql, uid=A, **kw): return d.teacher(sql, uid, **kw)
def S(d, sql, **kw): return d.service(sql, **kw)
def J(x): return json.dumps(x)
def applied(d): return d.one("select to_regprocedure('public._term_last_day(jsonb,date)') is not null")
def err(fn):
    try: fn()
    except Exception as e: return (sqlstate(e), message(e))
    return None
def day(base, n): return (base + datetime.timedelta(days=n)).isoformat()
def terms(*spans):
    """Reporting terms as the app stores them: (first day, last day) each, numbered 1, 2, ..."""
    return [{'ordinal': i + 1, 'label': 'Term %d' % (i + 1), 'starts_on': a, 'ends_on': b} for i, (a, b) in enumerate(spans)]

class W: pass

def world(tag, with_file=True):
    """Teacher A: Socials 10 (student page and Send Work on; Cece and Dev with cards), two terms: Term 1 from 60
    days ago to 10 days from now, Term 2 the 70 days after. Teacher B: Bravo 10, no terms, one piece."""
    d = Db('lut_' + tag)
    w = W(); w.d = d
    if applied(d):
        r = d.file(UNDO)
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: %s' % r)
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k)", k=KEY_ID)
    d.run("insert into storage.buckets (id, name) values (:b, :b) on conflict do nothing", b=BUCKET)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Social Studies'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def enrol(c, first, uid=A):
        return str(T(d, "create_student_and_enroll(:c, :f, 'Tester', p_date_of_birth => date '2012-05-15', p_idempotency_key => gen_random_uuid())",
                     uid, c=c, f=first)['enrollment_id'])
    w.c = course('Socials 10'); w.cb = course('Bravo 10', B)
    d.run("update course set student_page_enabled = true, send_work = true where id = any (:ids)", ids=[w.c, w.cb])
    w.today = d.one('select (now() at time zone public._fv_timezone(timezone))::date from course where id = :c', c=w.c)
    w.t1 = (day(w.today, -60), day(w.today, 10)); w.t2 = (day(w.today, 11), day(w.today, 80))
    set_terms(w, terms(w.t1, w.t2))
    w.cece, w.dev = (enrol(w.c, n) for n in ('Cece', 'Dev'))
    w.tok = {}
    for e in (w.cece, w.dev):
        code, _pw, _row = d.make(e, w.c, A)
        w.tok[e] = sign_in(d, code)
    def piece(title, due, c=None, uid=A, sends='photos'):
        a = str(T(d, "create_assessment(:c, :t, p_due_date => cast(:due as date))", uid, c=c or w.c, t=title, due=due))
        d.run('update assessment set students_send = :s where id = :a', s=sends, a=a)
        return a
    w.piece = piece
    w.a = piece('2.1 Causes of the First World War', day(w.today, -5))
    w.ab = piece('Bravo Piece', day(w.today, -5), c=w.cb, uid=B)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def set_terms(w, t, c=None, uid=A):
    T(w.d, 'update_course(:c, cast(:p as jsonb))', uid, c=c or w.c, p=J({'reporting_terms': t}))
def set_work(w, a, patch, uid=A, key=None):
    return T(w.d, 'set_assessment_student_work(:a, cast(:p as jsonb), cast(:k as uuid))', uid, a=a, p=J(patch), k=key or nid())
def force(w, a, after, until=None):
    """Straight on the table, for a world without the file's function."""
    w.d.run('update assessment set after_due = :x, accept_until = cast(:u as date) where id = :a', x=after, u=until, a=a)
def move_due(w, a, due, uid=A):
    T(w.d, 'update_assessment(:a, cast(:p as jsonb))', uid, a=a, p=J({'due_date': due}))
def row(d, a): return tuple(d.all('select after_due, accept_until::text from assessment where id = :a', a=a)[0])
def qrow(d, a): return tuple(d.all('select after_due, accept_until::text, updated_at::text from quiz where assessment_id = :a', a=a)[0])
def WORK(w, e=None):
    e = e or w.cece
    r = S(w.d, "student_submit.work(:t, :e, 'ip')", t=w.tok[e], e=e)
    return {x['id']: x for x in r['assessments']}
def seen(w, a, e=None):
    """What the student's page is told about one piece: (open, closes_on, late_now)."""
    x = WORK(w, e).get(a)
    return (x['open'], x['closes_on'], x['late_now']) if x else None
def START(w, a, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.send_start(:t, :e, :a, :p::text::jsonb, null, null, :q, 'ip')", t=w.tok[e], e=e, a=a,
             p=J([{'width': 1500, 'height': 2000}]), q=nid())
def FINISH(w, sub, files, e=None):
    e = e or w.cece
    for f in files:
        for p in (f['path'], f['thumb_path']):
            w.d.run("insert into storage.objects (bucket_id, name, metadata) values (:b, :n, jsonb_build_object('size', 300000, 'mimetype', 'image/jpeg'))",
                    b=BUCKET, n=p)
    return S(w.d, "student_submit.send_finish(:t, :e, :s, :f::text::jsonb, 'ip')", t=w.tok[e], e=e, s=sub,
             f=J([{'file_id': f['file_id'], 'sha256': 'a' * 64} for f in files]))
def quiz(after_due='term', accept_until=None):
    return {'shuffle_questions': False, 'shuffle_choices': False, 'tries': 1, 'counts': 'best', 'shows': 'answers',
            'add_total': False, 'after_due': after_due, 'accept_until': accept_until, 'questions': [
                {'kind': 'true_false', 'prompt': 'Canada entered the war in 1914.', 'points': 1, 'tag_id': None, 'key': {'answer': True}}]}
def save_quiz(w, a, qz, uid=A):
    up = w.d.one("select to_jsonb(updated_at) #>> '{}' from quiz where assessment_id = :a", a=a)
    return T(w.d, 'save_quiz(:a, cast(:q as jsonb), null)', uid, a=a, q=J(dict(qz, updated_at=up)))
def QUIZZES(w, e=None):
    e = e or w.cece
    r = S(w.d, "student_submit.quiz_list(:t, :e, 'ip')", t=w.tok[e], e=e)
    return {x['assessment_id']: x for x in r['quizzes']}
def QUIZ(w, a, e=None):
    e = e or w.cece
    return S(w.d, "student_submit.quiz(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a)

# == rule ==
def s_rule():
    w = world('rule'); d = w.d
    two = terms(('2026-09-08', '2026-11-13'), ('2026-11-16', '2027-01-29'))
    def last(t, on): return d.one('select public._term_last_day(cast(:t as jsonb), cast(:o as date))::text', t=None if t is None else J(t), o=on)
    for on, want, why in (('2026-10-01', '2026-11-13', 'a day inside Term 1'), ('2026-09-08', '2026-11-13', 'Term 1\'s first day'),
                          ('2026-11-13', '2026-11-13', 'Term 1\'s last day'), ('2026-11-16', '2027-01-29', 'Term 2\'s first day'),
                          ('2027-01-29', '2027-01-29', 'Term 2\'s last day'), ('2026-11-14', None, 'a day in the gap between them'),
                          ('2026-09-07', None, 'the day before the first term'), ('2027-01-30', None, 'the day after the last'),
                          (None, None, 'no day')):
        ok('rule: %s: %s' % (why, want), last(two, on) == want, last(two, on))
    over = [{'ordinal': 2, 'label': 'Year', 'starts_on': '2026-09-08', 'ends_on': '2027-06-25'},
            {'ordinal': 1, 'label': 'Term 1', 'starts_on': '2026-09-08', 'ends_on': '2026-11-13'}]
    ok('rule: two terms hold the day: the lower number, whatever their order in the list', last(over, '2026-10-01') == '2026-11-13'
       and last(list(reversed(over)), '2026-10-01') == '2026-11-13', last(over, '2026-10-01'))
    ok('rule: past the lower one, the other', last(over, '2026-12-01') == '2027-06-25', last(over, '2026-12-01'))
    for t, why in ((None, 'no terms (null)'), ([], 'an empty list'), ({'ordinal': 1}, 'an object, not a list'), ('terms', 'a word'),
                   (['Term 1', 7, None], 'a list of things that are not terms'),
                   ([{'ordinal': 1, 'label': 'x', 'starts_on': '2026-13-45', 'ends_on': 'soon'}], 'dates that are not dates'),
                   ([{'ordinal': 1, 'label': 'x', 'starts_on': '2026-09-08'}], 'a term with no last day'),
                   ([{'ordinal': 1, 'label': 'x', 'starts_on': '2026-11-13', 'ends_on': '2026-09-08'}], 'a term that ends before it starts')):
        e = err(lambda: last(t, '2026-10-01'))
        ok('rule: %s: nothing, and no error' % why, e is None and last(t, '2026-10-01') is None, e)
    odd = [{'ordinal': 'first', 'label': 'x', 'starts_on': '2026-09-08', 'ends_on': '2026-11-13'},
           {'ordinal': 3, 'label': 'y', 'starts_on': '2026-09-08', 'ends_on': '2026-12-18'}]
    ok('rule: a number that is not a number sorts last, without an error', last(odd, '2026-10-01') == '2026-12-18', last(odd, '2026-10-01'))
    d.close()

# == before ==
def s_before():
    w = world('before', with_file=False); d = w.d
    e = err(lambda: set_work(w, w.a, {'after_due': 'term'}))
    ok('before: set_assessment_student_work refuses term', e == ('22023', 'after_due must be keep, until or stop'), e)
    e = err(lambda: save_quiz(w, w.a, quiz()))
    ok('before: save_quiz refuses term', e is not None and e[1] == 'bad_quiz', e)
    e = err(lambda: force(w, w.a, 'term'))
    ok('before: the table\'s check refuses term', e is not None and e[0] == '23514', e)
    d.close()

# == window ==
def s_window():
    w0 = world('window0', with_file=False); w = world('window'); d = w.d
    # The three old choices answer the student page exactly as before the file, on every kind of day.
    kinds = [('keep', None, -5), ('keep', None, 5), ('keep', None, None), ('until', 3, -5), ('until', -1, -5), ('until', 0, -5),
             ('stop', None, -5), ('stop', None, 0), ('stop', None, 5), ('stop', None, None)]
    def old(x):
        made = {}
        for after, until, due in kinds:
            a = x.piece('%s %s %s' % (after, until, due), None if due is None else day(x.today, due))
            force(x, a, after, None if until is None else day(x.today, until))
            made[(after, until, due)] = a
        return {k: seen(x, a) for k, a in made.items()}
    was = old(w0); now = old(w)
    ok('window: keep, until and stop answer as before the file (%d pieces)' % len(kinds), was == now and len(now) == len(kinds),
       [(k, was[k], now[k]) for k in kinds if was[k] != now[k]])
    w0.d.close()
    # Until End of Term.
    set_work(w, w.a, {'after_due': 'term'})
    ok('window: due 5 days ago, Term 1 ends in 10: open, closes on Term 1\'s last day, late now', seen(w, w.a) == (True, w.t1[1], True), seen(w, w.a))
    r = START(w, w.a)
    ok('window: a send is taken', r.get('ok') is True, r)
    f = FINISH(w, r['submission_id'], r['files'])
    late = d.one('select is_late from submission where id = :s', s=r['submission_id'])
    ok('window: and marked late (it is after the due date)', f.get('ok') is True and late is True, (f, late))
    set_terms(w, terms((w.t1[0], day(w.today, 0)), w.t2))
    ok('window: Term 1 changed to end today: still open, closes today', seen(w, w.a, w.dev) == (True, day(w.today, 0), True), seen(w, w.a, w.dev))
    set_terms(w, terms((w.t1[0], day(w.today, -1)), w.t2))
    ok('window: Term 1 changed to end yesterday: closed, on yesterday', seen(w, w.a, w.dev) == (False, day(w.today, -1), True), seen(w, w.a, w.dev))
    r = START(w, w.a, w.dev)
    ok('window: a send is refused, with the day it closed', r == {'ok': False, 'error': 'work_closed', 'closed_on': day(w.today, -1)}, r)
    ok('window: nothing was stored on the piece: still term, no day', row(d, w.a) == ('term', None), row(d, w.a))
    set_terms(w, terms((w.t1[0], day(w.today, -6)), (day(w.today, -5), w.t2[1])))
    ok('window: the terms changed so Term 2 holds the due date: open again, until Term 2\'s last day', seen(w, w.a, w.dev) == (True, w.t2[1], True), seen(w, w.a, w.dev))
    set_terms(w, terms(w.t1, w.t2))
    move_due(w, w.a, day(w.today, 20))
    ok('window: the due date moved into Term 2: closes on Term 2\'s last day, not late', seen(w, w.a, w.dev) == (True, w.t2[1], False), seen(w, w.a, w.dev))
    ok('window: and the piece is still term', row(d, w.a) == ('term', None), row(d, w.a))
    move_due(w, w.a, day(w.today, -90))
    ok('window: a due date before every term: Keep Accepting (open, no closing day)', seen(w, w.a, w.dev) == (True, None, True), seen(w, w.a, w.dev))
    move_due(w, w.a, '')
    ok('window: no due date: Keep Accepting', seen(w, w.a, w.dev) == (True, None, False), seen(w, w.a, w.dev))
    move_due(w, w.a, day(w.today, -5))
    set_terms(w, terms((day(w.today, -60), day(w.today, -30)), (day(w.today, 5), day(w.today, 80))))
    ok('window: a due date in the gap between two terms: Keep Accepting', seen(w, w.a, w.dev) == (True, None, True), seen(w, w.a, w.dev))
    set_terms(w, [])
    ok('window: the class\'s terms removed: Keep Accepting', seen(w, w.a, w.dev) == (True, None, True), seen(w, w.a, w.dev))
    set_terms(w, None)
    ok('window: reporting_terms null: Keep Accepting', seen(w, w.a, w.dev) == (True, None, True), seen(w, w.a, w.dev))
    # The class's own day decides, not the server's: a class a day ahead (Pacific/Kiritimati) or behind (Pacific/Pago_Pago).
    for tz in ('Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/Vancouver'):
        d.run('update course set timezone = :z where id = :c', z=tz, c=w.c)
        here = d.one('select (now() at time zone public._fv_timezone(timezone))::date from course where id = :c', c=w.c)
        move_due(w, w.a, day(here, -5))
        set_terms(w, terms((day(here, -60), day(here, 0))))
        open_today = seen(w, w.a, w.dev)
        set_terms(w, terms((day(here, -60), day(here, -1))))
        shut = seen(w, w.a, w.dev)
        ok('window: in %s the term\'s last day is the class\'s own day' % tz, open_today == (True, day(here, 0), True) and shut == (False, day(here, -1), True),
           (open_today, shut))
    d.close()

# == quiz ==
def s_quiz():
    w = world('quiz'); d = w.d
    qa = w.piece('Chapter 1 Quiz', day(w.today, -5), sends='nothing')
    save_quiz(w, qa, quiz())
    ok('quiz: save_quiz stores term with no day', qrow(d, qa)[:2] == ('term', None), qrow(d, qa))
    e = err(lambda: save_quiz(w, qa, quiz(accept_until=day(w.today, 3))))
    ok('quiz: a last day with term is refused', e is not None and e[1] == 'bad_quiz', e)
    e = err(lambda: save_quiz(w, qa, quiz(after_due='forever')))
    ok('quiz: a word that is not a choice is refused', e is not None and e[1] == 'bad_quiz', e)
    one = QUIZ(w, qa)
    ok('quiz: open while Term 1 runs, closing on its last day', QUIZZES(w)[qa]['closed'] is False and one['quiz']['closed'] is False
       and one['quiz']['closes_on'] == w.t1[1], (QUIZZES(w)[qa], one.get('quiz')))
    set_terms(w, terms((w.t1[0], day(w.today, -1)), w.t2))
    one = QUIZ(w, qa, w.dev)
    ok('quiz: Term 1 changed to end yesterday: closed, on yesterday', QUIZZES(w, w.dev)[qa]['closed'] is True and one.get('quiz', one).get('closed', True) is True,
       (QUIZZES(w, w.dev)[qa], one))
    move_due(w, qa, day(w.today, 20))
    ok('quiz: its piece\'s due date moved into Term 2: open again', QUIZZES(w, w.dev)[qa]['closed'] is False, QUIZZES(w, w.dev)[qa])
    ok('quiz: and the quiz is still term', qrow(d, qa)[:2] == ('term', None), qrow(d, qa))
    move_due(w, qa, '')
    ok('quiz: no due date: it stays open', QUIZZES(w, w.dev)[qa]['closed'] is False, QUIZZES(w, w.dev)[qa])
    # The quiz's own setting decides, not its piece's.
    move_due(w, qa, day(w.today, -70))
    set_terms(w, terms((day(w.today, -80), day(w.today, -1))))
    set_work(w, qa, {'after_due': 'keep'})
    ok('quiz: closed by its own term though its piece says keep', QUIZZES(w, w.dev)[qa]['closed'] is True, QUIZZES(w, w.dev)[qa])
    save_quiz(w, qa, quiz(after_due='keep')); set_work(w, qa, {'after_due': 'term'})
    ok('quiz: open by its own keep though its piece says term', QUIZZES(w, w.dev)[qa]['closed'] is False, QUIZZES(w, w.dev)[qa])
    d.close()

# == teacher ==
def s_teacher():
    w = world('teacher'); d = w.d
    r = set_work(w, w.a, {'after_due': 'term'})
    ok('teacher: term is stored with no day, and the reply says so', row(d, w.a) == ('term', None) and r['after_due'] == 'term' and r['accept_until'] is None, r)
    set_work(w, w.a, {'after_due': 'until', 'accept_until': day(w.today, 3)})
    r = set_work(w, w.a, {'after_due': 'term'})
    ok('teacher: from Until a day: the day is dropped', row(d, w.a) == ('term', None), row(d, w.a))
    r = set_work(w, w.a, {'after_due': 'term', 'accept_until': day(w.today, 3)})
    ok('teacher: a day sent with term is not kept (as with keep and stop)', row(d, w.a) == ('term', None), row(d, w.a))
    r = set_work(w, w.a, {'students_send': 'photos_files'})
    ok('teacher: another setting saved alone leaves term', row(d, w.a) == ('term', None) and r['after_due'] == 'term', r)
    for back, patch in (('keep', {'after_due': 'keep'}), ('stop', {'after_due': 'stop'}), ('until', {'after_due': 'until', 'accept_until': day(w.today, 3)})):
        set_work(w, w.a, {'after_due': 'term'}); set_work(w, w.a, patch)
        ok('teacher: from term to %s' % back, row(d, w.a)[0] == back, row(d, w.a))
    e = err(lambda: set_work(w, w.a, {'after_due': 'forever'}))
    ok('teacher: a word that is not a choice is refused', e == ('22023', 'after_due must be keep, until, stop or term'), e)
    set_work(w, w.a, {'after_due': 'term'})
    e = err(lambda: set_work(w, w.a, {'after_due': 'until'}))
    ok('teacher: until with no day is still refused', e == ('22023', 'after_due until needs accept_until'), e)
    e = err(lambda: set_work(w, w.ab, {'after_due': 'term'}))
    ok('teacher: another teacher\'s piece is not found', e is not None and e[0] == 'P0002' and row(d, w.ab) == ('keep', None), e)
    key = nid()
    one = set_work(w, w.a, {'after_due': 'term'}, key=key); set_work(w, w.a, {'after_due': 'stop'})
    two = set_work(w, w.a, {'after_due': 'term'}, key=key)
    ok('teacher: the same key twice answers once and writes once', one == two and row(d, w.a) == ('stop', None), (two, row(d, w.a)))
    set_work(w, w.a, {'after_due': 'term'})
    lst = {x['id']: x for x in T(d, 'list_course_submissions(:c)', c=w.c)['assessments']}
    ok('teacher: the teacher\'s list says term', lst[w.a]['after_due'] == 'term' and lst[w.a]['accept_until'] is None, lst[w.a])
    nodue = w.piece('No Due Date', None); set_work(w, nodue, {'after_due': 'term'})
    ok('teacher: term on a piece with no due date is stored', row(d, nodue) == ('term', None), row(d, nodue))
    dup = str(T(d, 'duplicate_assessment(:a, gen_random_uuid())', a=w.a))
    ok('teacher: a copy starts at Keep Accepting, as before the file', row(d, dup) == ('keep', None), row(d, dup))
    d.close()

# == triggers ==
def s_triggers():
    w = world('triggers'); d = w.d
    qa = w.piece('Chapter 1 Quiz', day(w.today, -5), sends='nothing')
    save_quiz(w, qa, quiz()); set_work(w, w.a, {'after_due': 'term'})
    up = qrow(d, qa)[2]
    for due in (day(w.today, 30), day(w.today, 200), day(w.today, -200), ''):
        move_due(w, w.a, due); move_due(w, qa, due)
        ok('triggers: a due date moved to %s leaves term on the piece and its quiz' % (due or 'nothing'),
           row(d, w.a) == ('term', None) and qrow(d, qa)[:2] == ('term', None), (row(d, w.a), qrow(d, qa)))
    ok('triggers: quiz.updated_at is left alone', qrow(d, qa)[2] == up, (up, qrow(d, qa)[2]))
    move_due(w, w.a, day(w.today, -5)); set_work(w, w.a, {'after_due': 'until', 'accept_until': day(w.today, 2)})
    move_due(w, w.a, day(w.today, 30))
    ok('triggers: Until a day before a moved due date is still made Keep Accepting (2026120201)', row(d, w.a) == ('keep', None), row(d, w.a))
    d.run("insert into assessment (id, course_id, title, due_date, after_due) select gen_random_uuid(), course_id, 'Inserted', due_date, 'term' "
          "from assessment where id = :a", a=w.a)
    ok('triggers: an insert with term is kept as term', d.all("select after_due, accept_until from assessment where title = 'Inserted'") == [['term', None]])
    e = err(lambda: force(w, w.a, 'term', '2027-01-01'))
    ok('triggers: a last day cannot be stored with term (the accept_until check)', e is not None and e[0] == '23514', e)
    d.close()

# == released ==
def s_released():
    w = world('released'); d = w.d
    for patch, want in (({'after_due': 'keep'}, ('keep', None)), ({'after_due': 'until', 'accept_until': day(w.today, 3)}, ('until', day(w.today, 3))),
                        ({'after_due': 'stop'}, ('stop', None)), ({'accept_until': day(w.today, 9)}, ('stop', None)),
                        ({'students_send': 'photos', 'group_work': 'each', 'students_see_markup': False}, ('stop', None)),
                        ({'after_due': 'until', 'accept_until': day(w.today, 9)}, ('until', day(w.today, 9))),
                        ({'accept_until': day(w.today, 12)}, ('until', day(w.today, 12)))):
        r = set_work(w, w.a, patch)
        ok('released: the app\'s %s is taken as before' % J(patch), row(d, w.a) == want and r['after_due'] == want[0], (row(d, w.a), r))
    e = err(lambda: set_work(w, w.a, {'after_due': 'until', 'accept_until': day(w.today, -9)}))
    ok('released: a last day before the due date is refused with the same words', e == ('22023', 'accept_until is before the due date'), e)
    qa = w.piece('Chapter 1 Quiz', day(w.today, -5), sends='nothing')
    for after, until in (('stop', None), ('keep', None), ('until', day(w.today, 3))):
        save_quiz(w, qa, quiz(after, until))
        ok('released: the app\'s quiz with %s is saved as before' % after, qrow(d, qa)[:2] == (after, until), qrow(d, qa))
    d.close()

# == race ==
def as_teacher(d, uid=A):
    c = connect(d.name)
    c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid); c.run('set role authenticated')
    return c

def s_race():
    # 1. The file applied while a teacher's save is open: it waits, then applies; the save stands.
    for what in ('piece', 'quiz'):
        w = world('race_' + what, with_file=False); d = w.d
        qa = w.piece('Chapter 1 Quiz', day(w.today, -5), sends='nothing')
        save_quiz(w, qa, quiz('keep'))
        up = d.one("select to_jsonb(updated_at) #>> '{}' from quiz where assessment_id = :a", a=qa)
        c1 = as_teacher(d); c1.run('begin')
        if what == 'piece':
            c1.run('select set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())', a=w.a, p=J({'after_due': 'stop'}))
        else:
            c1.run('select save_quiz(:a, cast(:q as jsonb), null)', a=qa, q=J(dict(quiz('stop'), updated_at=up)))
        out = {}
        def apply():
            other = Db.__new__(Db); other.c = connect(d.name); other.rows = []; other.in_tx = False
            out['file'] = other.statements(split(text_of(FILE))); other.c.close()
        th = threading.Thread(target=apply); th.start(); time.sleep(1.0)
        waited = 'file' not in out
        c1.run('commit'); th.join(30); c1.close()
        ok('race: the file waits for an open save of a %s, then applies' % what, waited and out.get('file') == 'ok', out)
        ok('race: and that save stands', (row(d, w.a) if what == 'piece' else qrow(d, qa)[:2]) == ('stop', None))
        # A save held open longer than the lock timeout: the file stops with nothing changed.
        if what == 'piece':
            r = d.file(UNDO); cat = catalog(d.c)
            c1 = as_teacher(d); c1.run('begin')
            c1.run('select set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())', a=w.a, p=J({'after_due': 'keep'}))
            other = Db.__new__(Db); other.c = connect(d.name); other.rows = []; other.in_tx = False
            r = other.statements(split(text_of(FILE))); other.c.close()
            c1.run('commit'); c1.close()
            gone, came = differences(cat, catalog(d.c))
            ok('race: a save held open past five seconds stops the file (lock timeout) with the catalog unchanged',
               r.startswith('STOPPED') and 'lock timeout' in r and not gone and not came, r)
        d.close()
    # 2. Two saves of the same piece, and of the same quiz, both orders, three times each.
    w = world('race'); d = w.d
    qa = w.piece('Chapter 1 Quiz', day(w.today, -5), sends='nothing')
    for rnd in range(3):
        for first in ('term', 'move'):
            for what in ('piece', 'quiz'):
                a = w.a if what == 'piece' else qa
                move_due(w, a, day(w.today, -5))
                if what == 'piece': set_work(w, a, {'after_due': 'until', 'accept_until': day(w.today, 2)})
                else: save_quiz(w, a, quiz('until', day(w.today, 2)))
                up = d.one("select to_jsonb(updated_at) #>> '{}' from quiz where assessment_id = :a", a=qa)
                sql = {'move': ('select update_assessment(:a, cast(:p as jsonb))', {'a': a, 'p': J({'due_date': day(w.today, 30 + rnd)})}),
                       'term': ('select set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())', {'a': a, 'p': J({'after_due': 'term'})})
                               if what == 'piece' else
                               ('select save_quiz(:a, cast(:q as jsonb), null)', {'a': a, 'q': J(dict(quiz(), updated_at=up))})}
                second = 'move' if first == 'term' else 'term'
                c1 = as_teacher(d); c2 = as_teacher(d); out = {}
                c1.run("set lock_timeout = '20s'"); c2.run("set lock_timeout = '20s'")
                c1.run('begin'); c1.run(sql[first][0], **sql[first][1])
                def later():
                    try:
                        c2.run('begin'); c2.run(sql[second][0], **sql[second][1]); c2.run('commit'); out['two'] = 'ok'
                    except Exception as e: out['two'] = (sqlstate(e), message(e))
                th = threading.Thread(target=later); th.start(); time.sleep(0.5)
                waited = 'two' not in out
                c1.run('commit'); th.join(30)
                # A quiz's builder and a due date move touch different rows until the trigger runs: either may go first.
                ok('race %d (%s, %s first): both finish, no deadlock' % (rnd, what, first), out.get('two') == 'ok' and (waited or what == 'quiz'), (waited, out))
                got = row(d, a) if what == 'piece' else qrow(d, a)[:2]
                ok('race %d (%s, %s first): it ends term' % (rnd, what, first), got == ('term', None), got)
                c1.close(); c2.close()
    d.close()

# == roles ==
def acl(d, sig): return d.one('select coalesce(proacl::text, \'\') from pg_proc where oid = to_regprocedure(:s)', s=sig)
def s_roles():
    w0 = world('roles0', with_file=False); before = {s: acl(w0.d, s) for s in PATCHED}; w0.d.close()
    w = world('roles'); d = w.d
    for role in ('anon', 'authenticated', 'service_role'):
        ok('roles: %s cannot call public._term_last_day' % role,
           not d.one("select has_function_privilege(:r, 'public._term_last_day(jsonb,date)', 'execute')", r=role))
    for s in PATCHED:
        ok('roles: %s keeps the grants it had' % s, acl(d, s) == before[s], (before[s], acl(d, s)))
    e = err(lambda: T(d, "_term_last_day('[]'::jsonb, current_date)"))
    ok('roles: a signed-in teacher calling it is refused', e is not None and e[0] == '42501', e)
    e = err(lambda: S(d, "public._term_last_day('[]'::jsonb, current_date)"))
    ok('roles: the edge functions\' key calling it is refused', e is not None and e[0] == '42501', e)
    # Supabase grants a new function in public to authenticated and service_role by default; the stand-in roles
    # here are given the same default first, so the revoke is what is tested (the gap 2026120202 closed).
    d.file(UNDO)
    d.run('alter default privileges in schema public grant execute on functions to authenticated, service_role')
    r = d.file(FILE)
    ok('roles: with Supabase\'s default grants in place the file still applies', r == 'ok', r)
    for role in ('anon', 'authenticated', 'service_role'):
        ok('roles: and %s still cannot call public._term_last_day' % role,
           not d.one("select has_function_privilege(:r, 'public._term_last_day(jsonb,date)', 'execute')", r=role))
    d.close()

# == apply ==
# The last: how many functions the public schema holds (one more).
EXPECTED = re.compile(r'_term_last_day|set_assessment_student_work|save_quiz|_work_window|_quiz_window|assessment_after_due_check|quiz_after_due_check'
                      r'|^depends pg_proc \| pg_namespace \| n \| \d+$')
def s_apply():
    w = world('apply', with_file=False); d = w.d
    r = d.file(PRE)
    ok('apply: the precheck, before the file: only the count rows', r == 'ok' and d.rows and all(x[0].startswith('count: ') for x in d.rows), d.rows)
    print('     precheck rows:', d.rows)
    r = d.file(POST)
    ok('apply: the postcheck, before the file, stops or is not all ok', r != 'ok' or not all(x[1] for x in d.rows), (r, d.rows))
    before = catalog(d.c)
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    after = catalog(d.c)
    gone, came = differences(before, after)
    stray = [l for l in gone + came if not EXPECTED.search(l)]
    ok('apply: only what the header names changes (%d lines gone, %d came)' % (len(gone), len(came)), stray == [] and gone and came, stray[:20])
    if os.environ.get('SHOW'): print('\n'.join(['  - ' + l[:200] for l in gone] + ['  + ' + l[:200] for l in came]))
    r = d.file(FILE)
    ok('apply: a second run applies', r == 'ok', r)
    ok('apply: and changes nothing', differences(after, catalog(d.c)) == ([], []), differences(after, catalog(d.c)))
    rows = d.file(POST) == 'ok' and d.rows
    ok('apply: the postcheck is ok on every row (%d)' % len(rows or []), rows and all(x[1] is True for x in rows), rows)
    r = d.file(PRE)
    ok('apply: the precheck, after the file, names what changed', r == 'ok' and any(not x[0].startswith('count: ') for x in d.rows), d.rows)
    d.close()
    for name, sql, why in (
        ('a patched function that is not the one tested',
         "create or replace function student_submit._work_window(p_assessment_id uuid) returns jsonb language sql stable as $f$ select '{}'::jsonb $f$", 'written against'),
        ('a relied-on function that is not the one tested',
         "create or replace function public._fv_date(p text) returns date language sql immutable as $f$ select null::date $f$", 'tested against'),
        ('the new function already there with another body',
         "create function public._term_last_day(p_terms jsonb, p_on date) returns date language sql as $f$ select p_on $f$", 'already exists'),
        ('a function of the new name with other arguments',
         "create function public._term_last_day(p_on date) returns date language sql as $f$ select p_on $f$", 'other arguments'),
        ('the piece\'s check not as live has it',
         "alter table public.assessment drop constraint assessment_after_due_check, add constraint assessment_after_due_check check (after_due in ('keep', 'until', 'stop', 'never'))",
         'assessment_after_due_check'),
        ('the quiz\'s check gone', "alter table public.quiz drop constraint quiz_after_due_check", 'quiz_after_due_check'),
        ('the check that keeps a day only with until not as live has it',
         "alter table public.assessment drop constraint assessment_accept_until_check", 'assessment_accept_until_check'),
    ):
        g = world('guard', with_file=False)
        g.d.run(sql)
        cat = catalog(g.d.c)
        r = g.d.file(FILE)
        ok('apply: %s stops the file' % name, r.startswith('STOPPED') and 'Nothing was changed' in r and why in r, r)
        ok('apply: %s: and the catalog is unchanged' % name, differences(cat, catalog(g.d.c)) == ([], []))
        g.d.close()
    for f in (FILE, UNDO, PRE, POST):
        raw = open(os.path.join(HERE, f), 'rb').read()
        ok('apply: %s is plain ASCII with no backslash' % f, all(b < 128 for b in raw) and b'\\' not in raw)
    ok('apply: %d bytes' % len(text_of(FILE)), True)

# == undo ==
def part0(): return text_of(UNDO).split('-- PART 0 begins')[1].split('-- PART 0 ends')[0]
def all_md5(d):
    return dict(d.all("select p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
                      "where n.nspname in ('public', 'student_submit', 'fv_private') and p.prokind <> 'a'"))
def s_undo():
    w = world('undo', with_file=False); d = w.d
    before = catalog(d.c); md5s = all_md5(d)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    inside = w.a; outside = w.piece('Before Every Term', day(w.today, -90)); nodue = w.piece('No Due Date', None)
    kept = w.piece('Keeps Its Own', day(w.today, -5)); set_work(w, kept, {'after_due': 'stop'})
    for a in (inside, outside, nodue): set_work(w, a, {'after_due': 'term'})
    qa = w.piece('Chapter 1 Quiz', day(w.today, -5), sends='nothing'); save_quiz(w, qa, quiz())
    qb = w.piece('Old Quiz', day(w.today, -90), sends='nothing'); save_quiz(w, qb, quiz())
    up = qrow(d, qa)[2]
    # PART 0 as it stands in the file, with nothing added: it is a transaction of its own (begin to commit).
    sts = split(part0())
    ok('undo: PART 0 opens and commits its own transaction', [bare(s).lower() for s in (sts[0], sts[-1])] == ['begin', 'commit'], (sts[0][:40], sts[-1][:40]))
    r = d.statements(sts)
    ok('undo: PART 0 runs alone', r == 'ok', r)
    other = d.other()
    seen_md5 = [other.run('select md5(pg_get_functiondef(to_regprocedure(:s)))', s=s)[0][0] for s in PATCHED]
    idle = other.run("select count(*) from pg_stat_activity where datname = current_database() and state like 'idle in transaction%'")[0][0]
    other.close()
    was = [md5s[d.one('select cast(to_regprocedure(:s) as text)', s=s)] for s in PATCHED]
    ok('undo: run alone it is committed: another connection sees the two saves as before the file and the two windows as the file left them',
       seen_md5[:2] == was[:2] and seen_md5[2] != was[2] and seen_md5[3] != was[3] and idle == 0, (seen_md5, was, idle))
    e = err(lambda: set_work(w, kept, {'after_due': 'term'}))
    ok('undo: after PART 0 a piece cannot be set to term', e == ('22023', 'after_due must be keep, until or stop'), e)
    e = err(lambda: save_quiz(w, qa, quiz()))
    ok('undo: after PART 0 a quiz cannot be saved with term', e is not None and e[1] == 'bad_quiz', e)
    ok('undo: after PART 0 a piece already set still closes with its term', seen(w, inside) == (True, w.t1[1], True), seen(w, inside))
    ok('undo: after PART 0 the two validators are byte for byte as before the file',
       all(md5(d, s) == md5s[d.one('select cast(to_regprocedure(:s) as text)', s=s)] for s in PATCHED[:2]))
    ok('undo: PART 0 again changes nothing', d.statements(split(part0())) == 'ok')
    r = d.file(UNDO)
    ok('undo: the whole file runs', r == 'ok', r)
    ok('undo: a piece whose term held its due date is Until that term\'s last day', row(d, inside) == ('until', w.t1[1]), row(d, inside))
    ok('undo: a piece due outside every term is Keep Accepting', row(d, outside) == ('keep', None), row(d, outside))
    ok('undo: a piece with no due date is Keep Accepting', row(d, nodue) == ('keep', None), row(d, nodue))
    ok('undo: a piece that was not term is untouched', row(d, kept) == ('stop', None), row(d, kept))
    ok('undo: the quizzes the same, their updated_at left alone', qrow(d, qa) == ('until', w.t1[1], up) and qrow(d, qb)[:2] == ('keep', None), (qrow(d, qa), qrow(d, qb)))
    ok('undo: the student page reads the piece as it did the moment before', seen(w, inside) == (True, w.t1[1], True), seen(w, inside))
    after = catalog(d.c)
    diff = differences(before, after)
    ok('undo: the catalog is exactly as before the file', diff == ([], []), (diff[0][:5], diff[1][:5]))
    md5after = all_md5(d)
    ok('undo: every function byte for byte as before (%d)' % len(md5s), md5s == md5after, sorted(set(md5s.items()) ^ set(md5after.items()))[:10])
    r = d.file(UNDO)
    ok('undo: a second run changes nothing', r == 'ok' and differences(after, catalog(d.c)) == ([], []), r)
    r = d.file(FILE)
    ok('undo: the file applies again after it', r == 'ok', r)
    d.close()

# == The md5 lists the files carry ==
def fill(path, lists):
    text = open(path).read()
    for name, rows_ in lists.items():
        text = put_list(text, name, rows_)
    open(path, 'w').write(text)
    return text

def s_fingerprints():
    w = world('fp', with_file=False); d = w.d
    before = {s: md5(d, s) for s in RELIED + PATCHED}
    missing = [s for s, v in before.items() if v is None]
    if missing: sys.exit('not on the template: %s' % missing)
    p = os.path.join(HERE, FILE)
    t = fill(p, {'relied': [tup(s, before[s]) for s in RELIED], 'replaces': [tup(s, before[s], '-') for s in PATCHED],
                 'new': [tup(s, '-') for s in NEW], 'patched': [tup(s, '-') for s in PATCHED], 'check': [tup('-', '-')]})
    r = d.statements(split(without_last_check(t)))
    if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
    after = {s: md5(d, s) for s in PATCHED + NEW}
    fill(p, {'replaces': [tup(s, before[s], after[s]) for s in PATCHED], 'new': [tup(s, after[s]) for s in NEW],
             'patched': [tup(s, after[s]) for s in PATCHED], 'check': [tup(s, after[s]) for s in NEW + PATCHED]})
    fill(os.path.join(HERE, PRE), {'live': [tup(s, before[s]) for s in RELIED + PATCHED]})
    post = dict((s, after[s]) for s in NEW + PATCHED)
    post.update((s, before[s]) for s in RELIED)
    fill(os.path.join(HERE, POST), {'postcheck': [tup(s, v) for s, v in post.items()]})
    # The undo takes back the file's edits, copied whole (twice: PART 0 and the full removal), and knows both md5s.
    m = text_of(FILE)
    a = m.index('  _edits text[][] := array['); b = m.index('  _fn   text;', a)
    up = os.path.join(HERE, UNDO); u = open(up).read()
    u = re.sub(r'(  -- EDITS-BEGIN\n)(.*?)(  -- EDITS-END)', lambda x: x.group(1) + m[a:b] + x.group(3), u, flags=re.S)
    open(up, 'w').write(u)
    fill(up, {'replaces': [tup(s, before[s], after[s]) for s in PATCHED]})
    print('wrote the lists: %d relied, %d patched, %d new' % (len(RELIED), len(PATCHED), len(NEW)))
    for s in PATCHED + NEW: print('  %s  %s -> %s' % (s, before.get(s, 'absent'), after[s]))
    d.close()

SCENARIOS = {'rule': s_rule, 'before': s_before, 'window': s_window, 'quiz': s_quiz, 'teacher': s_teacher, 'triggers': s_triggers,
             'released': s_released, 'race': s_race, 'roles': s_roles, 'apply': s_apply, 'undo': s_undo}
if __name__ == '__main__':
    if sys.argv[1:] == ['fingerprints']:
        s_fingerprints(); sys.exit(0)
    for name in (sys.argv[1:] or SCENARIOS):
        try:
            SCENARIOS[name]()
        except SystemExit:
            raise
        except Exception:
            import traceback
            tb = traceback.format_exc().strip().splitlines()
            ok('%s: ran to the end' % name, False, ' | '.join([tb[-1]] + [l for l in tb if 'late_until_term.py' in l][-2:]))
    finish()
