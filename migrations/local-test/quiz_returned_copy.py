"""Students see what was last returned of a quiz: migrations/2026120505_quiz_returned_copy.sql (G7c of the Quiz Answers
Board build) on a database rebuilt from the repo, which has G1, 2026120503 and 2026120504 as live will have them
(scripts/db-rebuild.mjs --check; sections/2026-12-05-quiz-returned-copy.md). The world, the teacher's quizzes and the
student's calls are quiz_overrides.py's, quiz_returned.py's and quizzes_student.py's.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_returned_copy.py fingerprints   write the md5s the files carry
    PGPORT=<port> PGDATABASE=<db> python3 quiz_returned_copy.py                every scenario below
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  before    Without the file (the live bugs): Confirm again with the same marking hides a returned result; a review
            of an answer hides its note.
  held      A class that holds grades until Return: confirmed again with the same marking, or an answer reviewed,
            the result and its notes stay as returned and nothing waits; a note added, changed, removed or switched to
            Only Me, a changed marking and an undone Confirm each wait as a draft while the student sees what was last
            returned; put back, the draft ends; an Only Me note makes none; a grade changed keeps the returned quiz;
            Return sends it as it is; a question left out of the quiz with a note is archived, and nothing waits.
  atonce    A class that returns every save at once: a note and a new marking show at once; never a draft.
  race      On two connections, each order: Return and a note, Return and a review, Return and a Confirm, a Confirm
            and a score, a score and a note. The later one waits for the class's lock (a review takes none), none
            deadlocks, and what the student sees is what was last returned. Deleting the piece, or a withdrawn
            student, against a Confirm and a note: the deleter stalled partway by a held row (the third connection),
            and the other way round; none deadlocks.
  backfill  States made before the file (each live bug, a draft over a returned grade, a grade cleared since Return,
            never returned, at once, an open revision): the pre-check's counts; after it every student's quiz_result
            is the same, byte for byte; the rows the header says become to return; the revision still reads Sent; a
            Return then sends the quiz as it is.
  apply     the fingerprint check returns no rows, the pre-check only count rows; each guard stops with nothing
            changed; only the six functions change; only grade_return rows change; the md5s; a second run changes
            nothing; the post-check; plain ASCII, no backslash.
  undo      puts the six functions back at live's md5s, and grade_return and an open revision's grade mark as they
            were before the file; a second run, and a database without the file, change nothing; a changed function
            stops it; the file applies again.
  collations ICU en-US and C: the same md5s, post-check rows and held view.
"""
import json, os, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of, message
from catalog import catalog, differences, row_checksums, table_columns
from quizzes_student import T, A
import quiz_overrides as qo
import quiz_returned as qr
from quiz_overrides import piece, sent_try, NT, RV, md5, quiet, listed, put_list, tup, without_final
from quiz_notes_wait import notes, pause

FILE = '../2026120505_quiz_returned_copy.sql'
UNDO = 'quiz-returned-copy-undo.sql'
PRE = 'quiz-returned-copy-live-precheck.sql'
POST = 'quiz-returned-copy-live-postcheck.sql'
FPS = 'quiz-returned-copy-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
FUNCS = [x[0] for x in listed(text_of(FILE), 'replaces')]
RELIED = [x[0] for x in listed(text_of(FILE), 'relied')]
LIVE = {x[0]: x[1] for x in listed(text_of(FILE), 'replaces')}
COPY = 'public._grade_copy(uuid,uuid)'

def applied(d): return md5(d, COPY) != LIVE[COPY]
def world(tag, with_file=True, template=None):
    return qo.world('rc_' + tag, with_file, template, UNDO, FILE)

def confirmed(w, e=None, shows='right'):
    """A piece, e's try sent and confirmed with M1 and levels: (assessment, question ids, try)."""
    e = e or w.cece
    a, qq = piece(w, 'Copy', shows=shows)
    t = sent_try(w, a, qq, e=e)
    qr.levels(w, a, e, [3, 2, 4]); qr.confirm(w, a, [(t, qr.M1(qq))])
    return a, qq, [x['id'] for x in qq], t
def result0(w, a, e=None):
    """The first question's result as the student is sent it, or None while not returned."""
    r = qr.R(w, e=e, a=a)
    return r['questions'][0]['result'] if r.get('returned') else None
def settled(d):
    """Every grade with a confirmed try has its copy as its working copy."""
    return d.one('select count(*) from grade_return g join quiz_attempt t on t.enrollment_id = g.enrollment_id '
                 'and t.assessment_id = g.assessment_id and t.marked is not null '
                 'where g.working_copy is distinct from public._grade_copy(g.enrollment_id, g.assessment_id)') == 0
def revision_in(w, a, e):
    """An open revision request on e's grade with its revision in, as revision_start leaves one: its id."""
    w.d.run("insert into submission (course_id, assessment_id, enrollment_id, version, state, sent_by, sent_at) "
            "values (:c, :a, :e, 2, 'sent', 'student', now())", c=w.c, a=a, e=e)
    return w.d.one("insert into revision_request (course_id, assessment_id, enrollment_id, what_to_fix, grade_mark, revision_in_at, in_returned_at) "
                   "select :c, :a, :e, 'Fix it.', md5(coalesce(g.working_copy::text, '')), now(), g.returned_at from grade_return g "
                   "where g.enrollment_id = :e and g.assessment_id = :a returning id::text", c=w.c, a=a, e=e)
def revision_state(d, r): return d.one('select public._revision_state(:r)->>\'state\'', r=r)
def grade_rows(d):
    return d.all('select enrollment_id::text, assessment_id::text, is_draft, returned_at, working_copy, returned_copy, '
                 'previous_copy, updated_at, seen_at from grade_return order by 1, 2')

# == before: the live bugs ==
def scen_before():
    w = world('before', with_file=False); d = w.d
    a, qq, q, t = confirmed(w)
    NT(w, t, q[0], 'A note.'); pause(d); qr.give_back(w, a, w.cece)
    ok('before: returned, the result and the note show', result0(w, a) == 'wrong' and notes(w, a)[q[0]] == 'A note.')
    pause(d); RV(w, t, q[0], 'right')
    ok('before (finding 2): a review hides the note, with nothing to return', notes(w, a)[q[0]] is None and qr.gr(w, a, w.cece) == (False, True), notes(w, a))
    pause(d); qr.confirm(w, a, [(t, qr.M1(qq))])
    ok('before (finding 1): Confirm again with the same marking hides the result, with nothing to return',
       qr.R(w, a=a) == qr.NOT_RETURNED and qr.gr(w, a, w.cece) == (False, True), qr.R(w, a=a))
    d.close()

# == held ==
def scen_held():
    w = world('held'); d = w.d
    a, qq, q, t = confirmed(w)
    NT(w, t, q[0], 'Before.'); NT(w, t, q[2], qo.ONLY_ME, True)
    ok('held: confirmed, not returned: returned false', qr.R(w, a=a) == qr.NOT_RETURNED)
    qr.give_back(w, a, w.cece)
    shown = qr.R(w, a=a)
    ok('held: returned, the result and the note show', result0(w, a) == 'wrong' and notes(w, a)[q[0]] == 'Before.', shown)
    qr.confirm(w, a, [(t, qr.M1(qq))])
    ok('held: Confirm again with the same marking: the result as returned, nothing waits', qr.R(w, a=a) == shown and qr.gr(w, a, w.cece) == (False, True), qr.R(w, a=a))
    RV(w, t, q[0], 'right')
    ok('held: an answer reviewed: the note still shows, nothing waits', qr.R(w, a=a) == shown and qr.gr(w, a, w.cece) == (False, True))
    NT(w, t, q[0], 'Changed.')
    ok('held: a note changed waits as a draft; the student still reads the returned one',
       qr.gr(w, a, w.cece) == (True, True) and qr.R(w, a=a) == shown, notes(w, a))
    NT(w, t, q[0], 'Before.')
    ok('held: put back, the draft ends', qr.gr(w, a, w.cece) == (False, True) and qr.R(w, a=a) == shown)
    NT(w, t, q[3], 'Only me.', True)
    ok('held: an Only Me note makes no draft', qr.gr(w, a, w.cece) == (False, True))
    NT(w, t, q[3], 'Added.')
    ok('held: a note added waits', qr.gr(w, a, w.cece) == (True, True) and notes(w, a)[q[3]] is None)
    NT(w, t, q[3], 'Added.', True)
    ok('held: switched to Only Me before Return: put back', qr.gr(w, a, w.cece) == (False, True))
    NT(w, t, q[0], 'Before.', True)
    ok('held: a returned note switched to Only Me waits; the student still reads it', qr.gr(w, a, w.cece) == (True, True) and notes(w, a)[q[0]] == 'Before.')
    NT(w, t, q[0], 'Before.')
    NT(w, t, q[0], None)
    ok('held: a returned note removed waits; the student still reads it', qr.gr(w, a, w.cece) == (True, True) and notes(w, a)[q[0]] == 'Before.')
    qr.confirm(w, a, [(t, qr.M2(qq))])
    ok('held: a changed marking waits; the student still reads the returned one', result0(w, a) == 'wrong' and notes(w, a)[q[0]] == 'Before.')
    qr.give_back(w, a, w.cece)
    n = notes(w, a)
    ok('held: Return sends the quiz as it is: the new marking, the note gone, Only Me never', result0(w, a) == 'right'
       and n[q[0]] is None and n[q[3]] is None and qo.ONLY_ME not in json.dumps(qr.R(w, a=a)) and qr.gr(w, a, w.cece) == (False, True), n)
    g = d.one('select student_submit._returned_grade(:e, :a)', e=w.cece, a=a)
    # previous equal to grade: the student page (shared/student-view.js) shows Updated only when they differ.
    ok('held: the student page is sent no quiz in the grade, and no Updated for the quiz alone', 'quiz' not in json.dumps(g) and g['previous'] in (None, g['grade']), g)
    qr.levels(w, a, w.cece, [4, 4, 4])
    ok('held: a grade changed waits; the returned quiz still shows', qr.gr(w, a, w.cece) == (True, True) and result0(w, a) == 'right')
    ok('held: the returned copy keeps the quiz', 'quiz' in d.one('select returned_copy from grade_return where enrollment_id = :e and assessment_id = :a', e=w.cece, a=a))
    qr.give_back(w, a, w.cece)
    qr.confirm(w, a, [(t, None)])
    ok('held: an undone Confirm waits; the student still reads the returned result', qr.gr(w, a, w.cece) == (True, True) and result0(w, a) == 'right')
    qr.give_back(w, a, w.cece)
    ok('held: returned with no marking: returned false', qr.R(w, a=a) == qr.NOT_RETURNED)
    ok('held: every working copy is the copy', settled(d))
    a, qq, q, t = confirmed(w)
    NT(w, t, q[1], 'On the one left blank.'); qr.give_back(w, a, w.cece)
    p = qo.as_sent(T(d, 'list_quiz(:a)', a=a)); p['questions'] = [x for x in p['questions'] if x['id'] != q[1]]; qo.tsave(w, a, p)
    ok('held: a question with a note, left out of the quiz, is archived, not deleted',
       d.one('select archived_at is not null from quiz_question where id = :q', q=q[1]) is True)
    NT(w, t, q[2], 'Only me.', True)
    ok('held: so the copy keeps its note, and nothing waits', qr.gr(w, a, w.cece) == (False, True) and settled(d), qr.gr(w, a, w.cece))
    d.close()

# == atonce ==
def scen_atonce():
    w = world('atonce'); d = w.d
    qr.at_once(w)
    a, qq, q, t = confirmed(w)
    ok('atonce: returned with the marking', result0(w, a) == 'wrong')
    NT(w, t, q[0], 'First.')
    ok('atonce: a note shows at once', notes(w, a)[q[0]] == 'First.')
    qr.confirm(w, a, [(t, qr.M2(qq))])
    ok('atonce: a new marking shows at once', result0(w, a) == 'right')
    NT(w, t, q[0], 'First.', True)
    ok('atonce: Only Me hides it at once', notes(w, a)[q[0]] is None)
    ok('atonce: never a draft', qr.gr(w, a, w.cece) == (False, True))
    g = d.one('select student_submit._returned_grade(:e, :a)', e=w.cece, a=a)
    ok('atonce: a quiz change alone is no Updated on the student page', 'quiz' not in json.dumps(g), g)
    d.close()

# == race ==
def side(d, sql, **kw):
    """sql as teacher A on its own connection, its transaction left open: the connection."""
    c = d.other(); c.run('begin')
    c.run("select set_config('request.jwt.claim.sub', :u, true)", u=A); c.run('set local role authenticated')
    c.run('select ' + sql, **kw)
    return c
def in_thread(fn):
    box = {}
    def go():
        try: box['c'] = fn()
        except Exception as e: box['e'] = message(e)
    t = threading.Thread(target=go); t.start(); return t, box
def waiting(d, seconds=5, n=1):
    end = time.time() + seconds
    while time.time() < end:
        if d.one("select count(*) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'") >= n: return True
        time.sleep(0.05)
    return False
def race(d, first, then):
    """first, held open; then on another connection. (then waited, error or None)."""
    c1 = side(d, first[0], **first[1])
    t, box = in_thread(lambda: side(d, then[0], **then[1]))
    blocked = waiting(d, 1.5)
    c1.run('commit'); c1.close(); t.join(30)
    if 'c' in box: box['c'].run('commit'); box['c'].close()
    return blocked, box.get('e')
def stalled(d, hold, first, then):
    """first stalled by a row lock (hold) partway through, as a long one would be; then started; hold let go. Each
    one's error or None: (first's, then's)."""
    c0 = d.other(); c0.run('begin'); c0.run(hold[0], **hold[1])
    t1, b1 = in_thread(lambda: side(d, first[0], **first[1])); waiting(d, 3, 1)
    t2, b2 = in_thread(lambda: side(d, then[0], **then[1])); waiting(d, 3, 2)
    c0.run('commit'); c0.close()
    # Each committed as it finishes: either may be waiting on the other's open transaction.
    left, end = [(t1, b1), (t2, b2)], time.time() + 30
    while left and time.time() < end:
        for t, box in [x for x in left if not x[0].is_alive()]:
            if 'c' in box: box['c'].run('commit'); box['c'].close()
            left.remove((t, box))
        time.sleep(0.05)
    return b1.get('e'), b2.get('e')

def scen_race():
    w = world('race'); d = w.d
    a, qq, q, t = confirmed(w)
    NT(w, t, q[0], 'Returned.'); qr.give_back(w, a, w.cece)
    RET = ('return_grades(:a, cast(:e as uuid[]), null)', dict(a=a, e=[w.cece]))
    def note(n): return ('note_quiz_answer(:t, :q, :n, false, null)', dict(t=t, q=q[0], n=n))
    def mark(m): return ('confirm_quiz(:a, cast(:m as jsonb), null)', dict(a=a, m=json.dumps([{'attempt_id': t, 'marked': m}])))
    REVIEW = ('review_quiz_answer(:t, :q, :r, null, null)', dict(t=t, q=q[1], r='right'))
    SCORE = ('upsert_tag_score(:e, :a, :g, 4)', dict(e=w.cece, a=a, g=w.t[0]))
    def go(label, first, then, waits, draft, note0, res0):
        blocked, err = race(d, first, then)
        ok('race: %s: %s, no error' % (label, 'the second waits' if waits else 'neither waits'), blocked == waits and err is None, (blocked, err))
        ok('race: %s: the student reads what was last returned' % label,
           qr.gr(w, a, w.cece)[0] == draft and notes(w, a)[q[0]] == note0 and result0(w, a) == res0, (qr.gr(w, a, w.cece), notes(w, a), result0(w, a)))
        ok('race: %s: every working copy is the copy' % label, settled(d))
    NT(w, t, q[0], 'Draft.')
    go('Return, then a note', RET, note('During.'), True, True, 'Draft.', 'wrong')
    go('a note, then Return', note('Mine.'), RET, True, False, 'Mine.', 'wrong')
    go('Return, then a review', RET, REVIEW, False, False, 'Mine.', 'wrong')
    go('a review, then Return', REVIEW, RET, False, False, 'Mine.', 'wrong')
    go('a Confirm, then Return', mark(qr.M2(qq)), RET, True, False, 'Mine.', 'right')
    go('Return, then a Confirm', RET, mark(qr.M1(qq)), True, True, 'Mine.', 'right')
    go('a Confirm, then a score', mark(qr.M2(qq)), SCORE, True, True, 'Mine.', 'right')
    go('a score, then a note', SCORE, note('Mine.'), True, True, 'Mine.', 'right')
    qr.give_back(w, a, w.cece)
    ok('race: Return after them sends the grade as it is', qr.gr(w, a, w.cece) == (False, True) and result0(w, a) == 'right')
    # Deleting the piece, or a withdrawn student, takes the piece's or student's row and then the class's lock, as
    # Confirm and a note now do: stalled partway (holding the row, not yet the lock), neither deadlocks.
    def gone(label, errs, want):
        ok('race: %s: no deadlock' % label, not any('deadlock' in str(x) for x in errs), errs)
        ok('race: %s: %s' % (label, want[1]), want[0](errs), errs)
    def held(e, a): return ('select 1 from tag_score where enrollment_id = :e and assessment_id = :a for update', dict(e=e, a=a))
    def DEL(a): return ('delete_assessment(:a)', dict(a=a))
    for label, write in (('a Confirm', lambda a, qq, q, t: mark(qr.M2(qq))), ('a note', lambda a, qq, q, t: note('Late.'))):
        a, qq, q, t = confirmed(w); qr.give_back(w, a, w.cece)
        errs = stalled(d, held(w.cece, a), DEL(a), write(a, qq, q, t))
        gone('deleting the piece, then %s' % label, errs, (lambda x: x[0] is None and x[1] == 'not found'
             and d.one('select count(*) from assessment where id = :a', a=a) == 0, 'the piece goes; the other finds nothing'))
        a, qq, q, t = confirmed(w); qr.give_back(w, a, w.cece)
        blocked, err = race(d, write(a, qq, q, t), DEL(a))
        gone('%s, then deleting the piece' % label, (None, err), (lambda x: blocked and x[1] is None
             and d.one('select count(*) from assessment where id = :a', a=a) == 0, 'the delete waits, then the piece goes'))
    a, qq, q, t = confirmed(w); qr.give_back(w, a, w.cece)
    for e, label, write in ((w.dev, 'a Confirm', mark(qr.M2(qq))), (w.eli, 'a note', note('Later.'))):
        a2, _, _, _ = confirmed(w, e); T(d, 'withdraw_student(:e, null)', e=e)
        errs = stalled(d, held(e, a2), ('delete_withdrawn_student(:e, null)', dict(e=e)), write)
        gone('deleting a withdrawn student, then %s for another' % label, errs, (lambda x: x == (None, None)
             and d.one('select count(*) from enrollment where id = :e', e=e) == 0, 'both land'))
    ok('race: after them every working copy is the copy', settled(d))
    d.close()

# == backfill ==
def scen_backfill():
    w = world('backfill', with_file=False); d = w.d
    cases = {}
    # Each live bug, on its own student and piece.
    a, qq, q, t = confirmed(w, w.cece); NT(w, t, q[0], 'Kept.'); pause(d); qr.give_back(w, a, w.cece); pause(d)
    qr.confirm(w, a, [(t, qr.M1(qq))]); cases['confirmed again'] = (a, w.cece, (True, True))
    a, qq, q, t = confirmed(w, w.dev); NT(w, t, q[0], 'Old.'); pause(d); qr.give_back(w, a, w.dev); pause(d)
    RV(w, t, q[0], 'right'); NT(w, t, q[1], 'Late.'); cases['reviewed, a note since'] = (a, w.dev, (True, True))
    a, qq, q, t = confirmed(w, w.eli); NT(w, t, q[0], 'Kept.'); pause(d); qr.give_back(w, a, w.eli)
    cases['returned, nothing since'] = (a, w.eli, (False, True))
    rev = revision_in(w, a, w.eli)
    a, qq, q, t = confirmed(w, w.eli); NT(w, t, q[0], 'Kept.'); pause(d); qr.give_back(w, a, w.eli); pause(d)
    T(d, 'clear_score(:e, :a)', e=w.eli, a=a); cases['the grade cleared since'] = (a, w.eli, (True, True))
    a, qq, q, t = confirmed(w, w.cece); pause(d); qr.give_back(w, a, w.cece); pause(d); qr.levels(w, a, w.cece, [4, 4, 4])
    cases['a grade changed since'] = (a, w.cece, (True, True))
    a, qq, q, t = confirmed(w, w.dev); cases['never returned'] = (a, w.dev, (True, False))
    before = {k: qr.R(w, e=e, a=a) for k, (a, e, _) in cases.items()}
    r = d.file(PRE)
    got = dict(d.rows)
    ok('backfill: the pre-check counts the five, the two to return, the two drafts, the one cleared and the revision',
       got.get('count: grades with a confirmed try (each gets the quiz in its working copy)') == '5'
       and got.get('count: returned, held for Return, confirmed again or a note written since (each becomes to return)') == '2'
       and got.get('count: drafts held for Return whose returned copy gains the quiz') == '2'
       and got.get('count: of those drafts, grades cleared since Return (their quiz is read from the try)') == '1'
       and got.get('count: open revisions on these grades that read Sent (their grade mark moves with the copy, so each still does)') == '1', d.rows)
    ok('backfill: the revision reads Sent before', revision_state(d, rev) == 'sent')
    r = d.file(FILE); ok('backfill: the file applies', r == 'ok', r)
    for k, (a, e, state) in cases.items():
        ok('backfill: %s: quiz_result is the same' % k, qr.R(w, e=e, a=a) == before[k], (qr.R(w, e=e, a=a), before[k]))
        ok('backfill: %s: the row is %s' % (k, state), qr.gr(w, a, e) == state, qr.gr(w, a, e))
    ok('backfill: every working copy is the copy', settled(d))
    ok('backfill: the revision still reads Sent', revision_state(d, rev) == 'sent', revision_state(d, rev))
    a, e, _ = cases['the grade cleared since']
    ok('backfill: the grade cleared since keeps the quiz in its returned copy', 'quiz' in d.one(
       'select returned_copy from grade_return where enrollment_id = :e and assessment_id = :a', e=e, a=a))
    rows = grade_rows(d)
    r = d.file(FILE); ok('backfill: a second run changes no row', r == 'ok' and grade_rows(d) == rows, r)
    a, e, _ = cases['confirmed again']; qr.give_back(w, a, e)
    ok('backfill: Return then sends the result', result0(w, a, e) == 'wrong' and notes(w, a)[qr.R(w, e=e, a=a)['questions'][0]['id']] == 'Kept.')
    d.close()
    w = world('backfill_atonce', with_file=False); d = w.d
    qr.at_once(w)
    a, qq, q, t = confirmed(w); NT(w, t, q[0], 'Now.')
    before = qr.R(w, a=a)
    r = d.file(FILE); ok('backfill (at once): the file applies', r == 'ok', r)
    ok('backfill (at once): quiz_result is the same, nothing waits', qr.R(w, a=a) == before and qr.gr(w, a, w.cece) == (False, True), qr.R(w, a=a))
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    a, qq, q, t = confirmed(w); NT(w, t, q[0], 'Note.'); qr.give_back(w, a, w.cece)
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); ok('apply: the pre-check returns only count rows', r == 'ok' and d.rows and all(x[0].startswith('count: ') for x in d.rows), d.rows)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, sig, old, new):
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        assert old in defn, sig
        d.run(defn.replace(old, new, 1)); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    stops('a relied-on function changed', 'public._grade_return_settle(uuid,uuid)', 'return 0;', 'return  0;')
    stops('a patched function changed', 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)', '_out    jsonb;', '_out     jsonb;')
    ok('apply: after the stops the catalog is as it was', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = quiet(differences(cat0, catalog(d.c)))
    names = [s.split('.')[1].split('(')[0] for s in FUNCS]
    ok('apply: only the six functions change', gone and came and all(any(n + '(' in l for n in names) for l in gone + came), gone + came)
    rows1 = row_checksums(d.c, cols0)
    ok('apply: only grade_return rows change', [k for k in rows0 if rows1.get(k) != rows0[k] and k != 'public.fv_idempotency'] == ['public.grade_return'],
       [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok('apply: each md5 is the one the file and the post-check carry', all(md5(d, s) in text_of(FILE) and md5(d, s) in text_of(POST) for s in FUNCS), [md5(d, s) for s in FUNCS])
    cat1 = catalog(d.c); rows1 = row_checksums(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1 and row_checksums(d.c) == rows1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
    for f in FILES:
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    ok('apply: small enough to send whole', len(text_of(FILE).encode()) < 64000)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    a, qq, q, t = confirmed(w); NT(w, t, q[0], 'Note.'); pause(d); qr.give_back(w, a, w.cece); pause(d); qr.confirm(w, a, [(t, qr.M1(qq))])
    a2, qq2, q2, t2 = confirmed(w, w.dev); pause(d); qr.give_back(w, a2, w.dev)
    rev = revision_in(w, a2, w.dev)
    rows0 = grade_rows(d); mark0 = d.one('select grade_mark from revision_request where id = :r', r=rev)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    ok('undo: the file made one to return', qr.gr(w, a, w.cece) == (True, True))
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok("undo: the six functions are live's again, byte for byte", all(md5(d, s) == LIVE[s] for s in FUNCS), [md5(d, s) for s in FUNCS])
    ok('undo: grade_return is as it was before the file', grade_rows(d) == rows0, (grade_rows(d), rows0))
    ok("undo: the revision's grade mark is as it was", d.one('select grade_mark from revision_request where id = :r', r=rev) == mark0)
    ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and grade_rows(d) == rows0, r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    NT(w, t2, q2[0], 'After.')
    r = d.file(UNDO)
    ok('undo: a draft that waits only on the quiz is returned again, with no quiz in any copy',
       r == 'ok' and qr.gr(w, a2, w.dev) == (False, True)
       and d.one("select count(*) from grade_return where working_copy ? 'quiz' or returned_copy ? 'quiz' or previous_copy ? 'quiz'") == 0, r)
    r = d.file(FILE); ok('undo: and the file applies again', r == 'ok', r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % COPY)
    d.run(defn.replace('2026120505:', '2026120505: ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a changed function stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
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
        r = d.file(PRE); ok('collations %s: the pre-check returns only count rows' % tag, r == 'ok' and all(x[0].startswith('count: ') for x in d.rows), d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        a, qq, q, t = confirmed(w); NT(w, t, q[0], 'Returned.'); qr.give_back(w, a, w.cece); NT(w, t, q[0], 'Later.')
        ok('collations %s: a note changed after Return waits; the returned one shows' % tag, notes(w, a)[q[0]] == 'Returned.')
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and all(md5(d, s) == LIVE[s] for s in FUNCS), r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok', r)
        seen[tag] = ([md5(d, s) for s in FUNCS], post)
        d.close()
    ok('collations: the same md5s under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

# == The md5s the files carry ==
def scen_fingerprints():
    d = Db('rc_fp')
    try:
        text = open(os.path.join(HERE, FILE)).read()
        if md5(d, COPY) in text and md5(d, COPY) != LIVE[COPY]:
            r = d.file(UNDO)
            if r != 'ok': sys.exit('could not take the template back to before the file: ' + r)
        relied = {s: md5(d, s) for s in RELIED}
        before = {s: md5(d, s) for s in FUNCS}
        missing = [s for s, v in list(relied.items()) + list(before.items()) if v is None]
        if missing: sys.exit('not on the template: %s' % missing)
        text = put_list(text, 'relied', [tup(s, relied[s]) for s in RELIED])
        text = put_list(text, 'replaces', [tup(s, before[s], before[s]) for s in FUNCS])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in FUNCS}
        text = put_list(text, 'replaces', [tup(s, before[s], after[s]) for s in FUNCS])
        text = put_list(text, 'after', [tup(x[0], after[x[0]], *x[2:]) for x in listed(text, 'after')])
        open(os.path.join(HERE, FILE), 'w').write(text)
        live = list(relied.items()) + list(before.items())
        for fn, name, rows in ((FPS, 'live', live), (POST, 'postcheck', list(relied.items()) + list(after.items()))):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', [tup(s, before[s], after[s]) for s in FUNCS])
        t = put_list(t, 'undo-after', [tup(s, before[s]) for s in FUNCS])
        open(p, 'w').write(t)
        print('written: relied %d, replaced %d' % (len(relied), len(FUNCS)))
    finally:
        d.close()

SCENARIOS = {'before': scen_before, 'held': scen_held, 'atonce': scen_atonce, 'race': scen_race, 'backfill': scen_backfill,
             'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
