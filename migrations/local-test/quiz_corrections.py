"""Corrections: migrations/2026120802_quiz_corrections.sql (H3 of the Quiz Answers Board build) on a database rebuilt
from the repo (scripts/db-rebuild.mjs --check; sections/2026-12-08-quiz-corrections.md).

    PGPORT=<port> PGDATABASE=<db> python3 quiz_corrections.py              every scenario below
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only. The template is as live has it (2026120801 applied); a
template that already carries this file is taken back by its undo first.

  off       Corrections off (every quiz live has): quiz_result answers exactly as before the file for every stage of a
            returned quiz (shows answers, right and grade, a draft waiting, Writes Later's wait); list_quiz_tries only
            gains fixes: [] on each try; save_quiz with no corrections in it saves as before and keeps the setting.
  save      save_quiz takes corrections none, half, all or null, and keeps it when left out; anything else is refused
            (bad_quiz) with nothing written; list_quiz says it.
  result    Corrections on, returned: corrections {back, sent: false}; can_fix on each Not Right answer that is not Text,
            and on no other; no question carries answer, why or accepted (no key marker anywhere), with shows answers;
            nothing to fix (all right): the key as before; shows grade: nothing new; a draft waiting: the returned copy's
            marking decides; Writes Later's wait wins.
  fix       quiz_fix: sends; then the result has sent, each fix, no can_fix and the key; list_quiz_tries has them; the
            same call again answers the first sent_at and writes nothing; why trimmed, empty is none; refused:
            not_fixable (a right answer, a Text one, one not on the quiz, one named twice, before the return, with
            Corrections off or shows grade, a question removed), bad_answer (each kind's shape), bad_fixes (the list's
            shape, What Went Wrong over 500); not_found for another class's piece; a session that is not hers; too_many at
            the write limit. A try reopened, sent, confirmed and returned again may be fixed again. Removing the question
            takes its fix; a teacher cannot read or write the table.
  rule      the server offers a fix by calc.js's rule: not an answer the teacher decided for the student (Change
            Points, Count As Right, Doesn't Count, Points for This Answer at full), a 0-point question, a Short Answer
            given points by hand, or a question with Full Points or Dropped for everyone; Points for This Answer below
            full and a Short Answer the key marks are offered; quiz_fix refuses what is not offered; a quiz whose only
            Not Right answer is worth nothing holds no answer back.
  close     close_quiz_fixes (Show Answers to Everyone): sets fixes_closed_at once; the same call and the same key answer
            the first time; refused for another teacher, a piece with no quiz, a quiz with Corrections off, no sign-in
            and a visitor; then nothing
            can be fixed, every right answer is given, corrections says closed, the fixes sent before still listed and
            kept; a save does not touch it, nor Corrections turned off and on again.
  race      quiz_fix against confirm_quiz, save_quiz, mark_quiz_answer, review_quiz_answer, note_quiz_answer,
            set_quiz_write_later, update_assessment (a new due date and title), reopen_quiz and close_quiz_fixes, in both orders, while another
            session holds the student's quiz lock, the quiz row or the class's lock: every call ends, none with a
            deadlock. Written with the class's lock taken after the student's quiz lock, quiz_fix deadlocks with
            confirm_quiz (40P01).
  apply     the fingerprint check and the pre-check return no rows; each guard stops with the catalog unchanged; only
            the column, the table, quiz_fix and the three patched functions change; no row changes; the md5s; a second
            run changes nothing; the post-check; plain ASCII.
  undo      puts the three functions back at live's md5s, drops quiz_fix and the column; a second run, and a database
            without the file, change nothing; a changed function stops it; the file applies again.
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

FILE = '../2026120802_quiz_corrections.sql'
UNDO = 'quiz-corrections-undo.sql'
PRE = 'quiz-corrections-live-precheck.sql'
POST = 'quiz-corrections-live-postcheck.sql'
FPS = 'quiz-corrections-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
FIX = 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)'
PATCHED = ('public.save_quiz(uuid,jsonb,uuid)', 'public.list_quiz_tries(uuid)', 'student_submit.quiz_result(text,uuid,uuid,text)')

def md5(d, sig): return d.one("select coalesce(md5(pg_get_functiondef(to_regprocedure('%s'))), 'absent')" % sig)
def applied(d): return d.one("select to_regclass('public.quiz_fix') is not null")
def cat_same(a, b):
    """The catalog as it was, but for the place a dropped column keeps in pg_attribute (PostgreSQL never frees it)."""
    gone, came = differences(a, b)
    return [l for l in gone + came if not l.startswith('dropped columns public.quiz ')] == []
def refusal(fn):
    try: fn()
    except Exception as e: return sqlstate(e)
    return None

def world(tag, with_file=True, template=None):
    """quizzes_student.py's world (Science 8, its students signed in on their cards: Cece, Dev, Eli; Wes withdrawn),
    as live has it, then this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('qc_' + tag, with_file=False, template=template)
    finally:
        qs.applied = keep
    d = w.d
    if applied(d):
        r = d.file(UNDO); ok('(setup %s) the template has this file: its undo runs first' % tag, r == 'ok' and not applied(d), r)
    w.live = {sig: md5(d, sig) for sig in PATCHED}
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def FX(w, fixes, e=None, a=None, tok=None):
    """Send Fixes, as the edge function calls it."""
    e = e or w.cece
    return S(w.d, "student_submit.quiz_fix(:t, :e, :a, cast(:f as jsonb), 'ip')", t=tok or w.tok.get(e), e=e, a=a, f=json.dumps(fixes))
def sent_back(w, a):
    """The quiz as the app read it, ready to save again (quizzes_student.as_sent, the key as the app sends it)."""
    p = qs.as_sent(T(w.d, 'list_quiz(:a)', a=a))
    for x in p['questions']: x['key'] = {k: x['key'][k] for k in ('answer', 'tolerance', 'why')}
    return p
def corrections(w, a, back):
    """Quiz Settings, Corrections: none, half or all, or None for off (save_quiz as the app sends it)."""
    p = sent_back(w, a); p['corrections'] = back; return tsave(w, a, p)
def returned(w, title, back='half', shows='answers', e=None, marking=None, **quiz):
    """A piece of the five kinds (quiz_returned.new_piece), answered by e (Cece) as answer_all does, confirmed as M1
    (the choice and the number Not Right, the True or False left out of the marking, the Text partly, the two choices
    right), the levels written and returned to her."""
    d = w.d; e = e or w.cece
    a, qs_ = qr.new_piece(w, title, shows=shows, **quiz)
    if back is not None: corrections(w, a, back)
    qr.answer_all(w, a, qs_, e=e)
    t = qr.try_id(d, a, e)
    qr.confirm(w, a, [(t, (marking or qr.M1)(qs_))]); qr.levels(w, a, e, [3, 2, 2]); qr.give_back(w, a, e)
    return a, qs_, t
def by_id(r): return {x['id']: x for x in r.get('questions', [])}
def keyless(r): return all('answer' not in x and 'why' not in x and 'accepted' not in x for x in r.get('questions', []))
def fixes_of(d, t): return d.all('select question_id::text, answer, why from quiz_fix where attempt_id = :t order by question_id', t=t)
ALL_RIGHT = lambda qs_: qr.marking(qs_, 9, [(1, 'right'), (1, 'right'), (2, 'right'), (3, 'right'), (2, 'right')])

# == off: with Corrections off nothing a student or the teacher reads changes ==
def scen_off():
    """Live's quiz_result and list_quiz_tries, kept beside the file's under other names, answer the same on each stage."""
    w = world('off', with_file=False); d = w.d
    live = {sig: d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig) for sig in PATCHED[1:]}
    r = d.file(FILE); ok('off: the file applies', r == 'ok', r)
    d.run(live['public.list_quiz_tries(uuid)'].replace('public.list_quiz_tries(', 'public.list_quiz_tries_live(', 1))
    d.run('grant execute on function public.list_quiz_tries_live(uuid) to authenticated')
    d.run(live['student_submit.quiz_result(text,uuid,uuid,text)'].replace('student_submit.quiz_result(', 'student_submit.quiz_result_live(', 1))
    d.run('grant execute on function student_submit.quiz_result_live(text,uuid,uuid,text) to service_role')
    a, qs_ = qr.new_piece(w, 'Off', add_total=True)
    n = [0]
    def same(stage, e=None):
        e = e or w.cece
        new = qr.R(w, a=a, e=e)
        old = S(d, "student_submit.quiz_result_live(:t, :e, :a, 'ip')", t=w.tok[e], e=e, a=a)
        ok('off: %s: quiz_result answers as live\'s' % stage, new == old, (old, new))
        nt = T(d, 'list_quiz_tries(:a)', a=a); ot = T(d, 'list_quiz_tries_live(:a)', a=a)
        fixes = [x.pop('fixes', 'none') for s in nt['students'] for x in s['tries']]
        ok('off: %s: list_quiz_tries answers as live\'s, with fixes [] on each try' % stage, nt == ot and all(f == [] for f in fixes), (ot, nt))
        n[0] += 1
    same('nothing sent')
    qr.answer_all(w, a, qs_)
    t = qr.try_id(d, a, w.cece)
    T(d, 'note_quiz_answer(:t, :q, :n, false, null)', t=t, q=qs_[3]['id'], n=qr.MARK_NOTE)
    same('sent, not returned')
    qr.confirm(w, a, [(t, qr.M1(qs_))]); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    same('returned, shows answers')
    qr.confirm(w, a, [(t, qr.M2(qs_))]); same('a draft waiting')
    d.run("update quiz set shows = 'right' where assessment_id = :a", a=a); same('shows right')
    d.run("update quiz set shows = 'grade' where assessment_id = :a", a=a); same('shows grade')
    d.run("update quiz set shows = 'answers' where assessment_id = :a", a=a)
    d.run("insert into quiz_write_later (assessment_id, enrollment_id, course_id, write_on) values (:a, :e, :c, current_date + 3)", a=a, e=w.dev, c=w.c)
    same('waiting on Dev (Writes Later)')
    same('Dev, who has not sent it', e=w.dev)
    ok('off: the stages compared', n[0] == 8)
    ok('off: Corrections are off on every quiz', d.one('select count(*) from quiz where corrections is not null') == 0)
    p = sent_back(w, a); p['questions'][0]['prompt'] = 'Which one is a producer?'
    r = tsave(w, a, p)
    ok('off: a save with no corrections in it (the app teachers run now) saves as before, Corrections off',
       r['quiz']['corrections'] is None and r['questions'][0]['prompt'] == 'Which one is a producer?', r['quiz'])
    d.close()

# == save ==
def scen_save():
    w = world('save'); d = w.d; a = w.a2
    for back in ('half', 'none', 'all', None):
        r = corrections(w, a, back)
        ok('save: corrections %s is saved and list_quiz says it' % back, r['quiz']['corrections'] == back
           and T(d, 'list_quiz(:a)', a=a)['quiz']['corrections'] == back, r['quiz'])
    corrections(w, a, 'all')
    p = sent_back(w, a); p['tries'] = 1; r = tsave(w, a, p)
    ok('save: a save with no corrections keeps the setting (All)', r['quiz']['corrections'] == 'all' and r['quiz']['tries'] == 1, r['quiz'])
    at = qs.last_read(d, a)
    for bad in ('some', 'Half', 1, True, ['half'], {'back': 'half'}):
        p = sent_back(w, a); p['corrections'] = bad
        ok('save: corrections %r is refused, nothing written' % (bad,), refusal(lambda: tsave(w, a, p)) == '22023'
           and qs.last_read(d, a) == at and d.one('select corrections from quiz where assessment_id = :a', a=a) == 'all')
    d.close()

# == result ==
def scen_result():
    w = world('result'); d = w.d
    a, qs_, t = returned(w, 'Fix Me', back='half', add_total=True)
    r = qr.R(w, a=a); q = by_id(r)
    ok('result: returned with corrections half, not sent', r['returned'] and r['corrections'] == {'back': 'half', 'sent': False, 'closed': False}, r.get('corrections'))
    ok('result: can_fix on the choice and the number marked Not Right, on no other',
       [x['id'] for x in r['questions'] if x['can_fix']] == [x['id'] for x in r['questions'] if x['id'] in (qs_[0]['id'], qs_[2]['id'])]
       and q[qs_[0]['id']]['can_fix'] and q[qs_[2]['id']]['can_fix'] and not q[qs_[3]['id']]['can_fix']
       and not q[qs_[1]['id']]['can_fix'] and not q[qs_[4]['id']]['can_fix'], [(x['kind'], x.get('result'), x['can_fix']) for x in r['questions']])
    ok('result: each question says fix null', all(x['fix'] is None for x in r['questions']))
    ok('result: no question carries the right answer, why or the accepted answers', keyless(r), r['questions'][0])
    qr.no_marker('result: the reply before fixes', r)
    ok('result: the results, notes and total are as before', all('result' in x and 'note' in x for x in r['questions'])
       and r['total']['possible'] == 9)
    d.run("update quiz set shows = 'right' where assessment_id = :a", a=a)
    r = qr.R(w, a=a)
    ok('result: shows right: corrections and can_fix, no key either way', r['corrections']['sent'] is False and keyless(r)
       and sum(1 for x in r['questions'] if x['can_fix']) == 2, r.get('corrections'))
    d.run("update quiz set shows = 'grade' where assessment_id = :a", a=a)
    r = qr.R(w, a=a)
    ok('result: shows grade: nothing new (no corrections, no questions)', 'corrections' not in r and 'questions' not in r, r)
    d.run("update quiz set shows = 'answers' where assessment_id = :a", a=a)
    qr.confirm(w, a, [(t, ALL_RIGHT(qs_))])
    r = qr.R(w, a=a)
    ok('result: a draft waiting: the returned copy\'s marking decides (still two to fix, no key)',
       sum(1 for x in r['questions'] if x['can_fix']) == 2 and keyless(r), [x.get('result') for x in r['questions']])
    qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a)
    ok('result: returned all right: nothing to fix, the key as before', r['corrections'] == {'back': 'half', 'sent': False, 'closed': False}
       and not any(x['can_fix'] for x in r['questions']) and all('answer' in x for x in r['questions']), r['questions'][0])
    b, qb, tb = returned(w, 'Fix Later', back='all')
    d.run("insert into quiz_write_later (assessment_id, enrollment_id, course_id, write_on) values (:a, :e, :c, current_date + 3)", a=b, e=w.dev, c=w.c)
    r = qr.R(w, a=b)
    ok('result: Writes Later\'s wait wins: her own answers only, no corrections', r.get('wait') is True and 'corrections' not in r
       and all('can_fix' not in x for x in r['questions']), r)
    r = FX(w, [{'question_id': qb[0]['id'], 'answer': [qb[0]['choices'][0]['id']]}], a=b)
    ok('result: and no fix is taken while it waits', r == {'ok': False, 'error': 'not_fixable'}, r)
    d.close()

# == fix ==
def scen_fix():
    w = world('fix'); d = w.d
    a, qs_, t = returned(w, 'Fix Me', back='half')
    c0, n0 = qs_[0], qs_[2]
    r = FX(w, [{'question_id': qs_[4]['id'], 'answer': [qs_[4]['choices'][0]['id']]}], a=a)
    ok('fix: a right answer is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    r = FX(w, [{'question_id': qs_[3]['id'], 'answer': 'Light.'}], a=a)
    ok('fix: a Text answer is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    r = FX(w, [{'question_id': qs_[1]['id'], 'answer': False}], a=a)
    ok('fix: one not in the marking is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    r = FX(w, [{'question_id': w.q[0], 'answer': [w.qs[0]['choices'][0]['id']]}], a=a)
    ok('fix: another quiz\'s question is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    r = FX(w, [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']]}, {'question_id': c0['id'], 'answer': [c0['choices'][2]['id']]}], a=a)
    ok('fix: a question named twice is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    for label, ans in (('a choice that is not one of its choices', [n0['id']]), ('two choices on a one-answer question',
                       [c0['choices'][0]['id'], c0['choices'][2]['id']]), ('a word', 'Grass'), ('no choice', []), ('null', None)):
        r = FX(w, [{'question_id': c0['id'], 'answer': ans}], a=a)
        ok('fix: %s is bad_answer with its question' % label, r == {'ok': False, 'error': 'bad_answer', 'question_id': c0['id']}, r)
    for label, ans in (('a word', 'three'), ('a choice', [c0['choices'][0]['id']]), ('too big', 1e13)):
        r = FX(w, [{'question_id': n0['id'], 'answer': ans}], a=a)
        ok('fix: a number answer %s is bad_answer' % label, r == {'ok': False, 'error': 'bad_answer', 'question_id': n0['id']}, r)
    for label, fx in (('an empty list', []), ('not a list', {'question_id': c0['id']}), ('an extra key', [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']], 'x': 1}]),
                      ('no answer', [{'question_id': c0['id']}]), ('a bad id', [{'question_id': 'nope', 'answer': True}]),
                      ('why a number', [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']], 'why': 3}]),
                      ('why over 500', [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']], 'why': 'x' * 501}])):
        r = FX(w, fx, a=a)
        ok('fix: %s is bad_fixes' % label, r == {'ok': False, 'error': 'bad_fixes'}, r)
    ok('fix: nothing written by any refusal', d.one('select count(*) from quiz_fix') == 0)
    r = FX(w, [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']]}], a=a, e=w.dev)
    ok('fix: Dev, who did not send it, has nothing returned: not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    r = FX(w, [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']]}], a=w.soc)
    ok('fix: another class\'s piece is not_found', r == {'ok': False, 'error': 'not_found'}, r)
    r = FX(w, [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']]}], a=a, tok=w.tok[w.dev])
    ok('fix: a session that is not hers is refused', r['ok'] is False and r['error'] != 'not_fixable', r)
    pick = [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']], 'why': '  I picked the one that ' + chr(160) + ' looked right. '},
            {'question_id': n0['id'], 'answer': 3.4, 'why': '   '}]
    r = FX(w, pick, a=a)
    ok('fix: Send Fixes answers ok and when', r['ok'] is True and set(r) == {'ok', 'sent_at'}, r)
    at = r['sent_at']
    rows = fixes_of(d, t)
    ok('fix: both fixes kept with the returned try; why trimmed, an empty one none',
       sorted(rows) == sorted([[c0['id'], [c0['choices'][0]['id']], 'I picked the one that ' + chr(160) + ' looked right.'], [n0['id'], 3.4, None]]), rows)
    r = FX(w, [{'question_id': c0['id'], 'answer': [c0['choices'][2]['id']]}], a=a)
    ok('fix: the same call again answers the first sent_at and writes nothing', r == {'ok': True, 'sent_at': at} and fixes_of(d, t) == rows, r)
    r = qr.R(w, a=a); q = by_id(r)
    ok('fix: the result says sent, each fix, no can_fix, and the key now', r['corrections'] == {'back': 'half', 'sent': True, 'closed': False}
       and q[c0['id']]['fix'] == {'answer': [c0['choices'][0]['id']], 'why': 'I picked the one that ' + chr(160) + ' looked right.'}
       and q[n0['id']]['fix'] == {'answer': 3.4, 'why': None} and q[qs_[4]['id']]['fix'] is None
       and not any(x['can_fix'] for x in r['questions']) and all('answer' in x and 'why' in x for x in r['questions']), r['questions'][0])
    tries = T(d, 'list_quiz_tries(:a)', a=a)
    mine = [x for s in tries['students'] if s['enrollment_id'] == w.cece for x in s['tries']][0]
    ok('fix: list_quiz_tries gives the teacher the fixes', sorted((f['question_id'], f['why']) for f in mine['fixes'])
       == sorted([(c0['id'], 'I picked the one that ' + chr(160) + ' looked right.'), (n0['id'], None)])
       and all(f['sent_at'] for f in mine['fixes']), mine['fixes'])
    ok('fix: a teacher cannot read the table', refusal(lambda: d.role('authenticated', 'select * from quiz_fix', A)) == '42501')
    ok('fix: nor write it', refusal(lambda: d.role('authenticated', "insert into quiz_fix (attempt_id, question_id, assessment_id, answer) values (cast(:t as uuid), cast(:q as uuid), cast(:a as uuid), 'true')", A, t=t, q=c0['id'], a=a)) == '42501')
    ok('fix: nor a visitor run quiz_fix', refusal(lambda: d.role('anon', "select student_submit.quiz_fix('x', cast(:e as uuid), cast(:a as uuid), '[]', 'ip')", e=w.cece, a=a)) == '42501')
    ok('fix: nor a teacher', refusal(lambda: d.role('authenticated', "select student_submit.quiz_fix('x', cast(:e as uuid), cast(:a as uuid), '[]', 'ip')", A, e=w.cece, a=a)) == '42501')
    # Corrections off after the fixes: nothing about them is shown, the key as before.
    corrections(w, a, None)
    r = qr.R(w, a=a)
    ok('fix: Corrections off again: no corrections, the key as before', 'corrections' not in r and all('answer' in x for x in r['questions']), r['questions'][0])
    corrections(w, a, 'half')
    # A new try: reopened, sent, confirmed and returned again: it may be fixed again.
    T(d, 'reopen_quiz(:a, :e, null)', a=a, e=w.cece)
    r = FX(w, [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']]}], a=a)
    ok('fix: reopened, she can answer again: not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    Q(w, a=a); SV(w, c0['id'], [c0['choices'][2]['id']], a=a); SD(w, a=a)
    t2 = qr.try_id(d, a, w.cece)
    qr.confirm(w, a, [(t2, qr.M1(qs_))]); qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a)
    ok('fix: the new try returned: two to fix again, no key', r['corrections']['sent'] is False and keyless(r)
       and sum(1 for x in r['questions'] if x['can_fix']) == 2, r.get('corrections'))
    r = FX(w, [{'question_id': c0['id'], 'answer': [c0['choices'][0]['id']]}], a=a)
    ok('fix: fixed on the new try', r['ok'] and fixes_of(d, t2) == [[c0['id'], [c0['choices'][0]['id']], None]] and fixes_of(d, t) == rows, r)
    # Shows grade, and Corrections off, refuse.
    b, qb, tb = returned(w, 'Grade Only', back='half', shows='grade')
    r = FX(w, [{'question_id': qb[0]['id'], 'answer': [qb[0]['choices'][0]['id']]}], a=b)
    ok('fix: shows grade is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    c, qc, tc = returned(w, 'No Corrections', back=None)
    r = FX(w, [{'question_id': qc[0]['id'], 'answer': [qc[0]['choices'][0]['id']]}], a=c)
    ok('fix: Corrections off is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    # The True or False, and a question removed from the quiz.
    e, qe, te = returned(w, 'Removed', back='all', marking=lambda q: qr.marking(q, 4, [(0, 'wrong'), (0, 'wrong'), (0, 'wrong'), (2, 'partly'), (2, 'right')]))
    r = FX(w, [{'question_id': qe[1]['id'], 'answer': 'yes'}], a=e)
    ok('fix: a True or False answer must be true or false', r == {'ok': False, 'error': 'bad_answer', 'question_id': qe[1]['id']}, r)
    p = sent_back(w, e); p['questions'] = [x for x in p['questions'] if x['id'] != qe[0]['id']]
    tsave(w, e, p)
    r = FX(w, [{'question_id': qe[0]['id'], 'answer': [qe[0]['choices'][0]['id']]}], a=e)
    ok('fix: a question taken off the quiz is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    r = FX(w, [{'question_id': qe[1]['id'], 'answer': False}, {'question_id': qe[2]['id'], 'answer': 3.5}], a=e)
    ok('fix: the True or False and the number fixed', r['ok'] and len(fixes_of(d, te)) == 2, r)
    # The write limit quiz_save and quiz_send share.
    f, qf, tf_ = returned(w, 'Limit', back='half', e=w.eli)
    card = d.one("select id from student_card where enrollment_id = :e and stopped_at is null", e=w.eli)
    d.run("insert into student_submit.write_log (card_id, kind) select :k, 'quiz' from generate_series(1, 600)", k=card)
    r = FX(w, [{'question_id': qf[0]['id'], 'answer': [qf[0]['choices'][0]['id']]}], a=f, e=w.eli)
    ok('fix: at the write limit: too_many, nothing written', r['ok'] is False and r['error'] == 'too_many' and fixes_of(d, tf_) == [], r)
    d.close()

# == rule: the server offers a fix only where calc.js would count one ==
def scen_rule():
    w = world('rule'); d = w.d
    short = {'kind': 'short', 'prompt': 'Height is measured in?', 'points': 1, 'tag_id': None,
             'key': {'answer': ['cm'], 'rules': {'ignore_caps': True, 'ignore_spaces': True, 'ignore_accents': False, 'others': 'assess'}}}
    a = str(T(d, "create_assessment(:c, 'Rule', p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", c=w.c, g=list(w.t)))
    extra = [choice('Worth nothing?', points=0), choice('Doesn\'t count for her?'), choice('Full for this answer?', points=2),
             choice('Part for this answer?', points=2)]
    r = tsave(w, a, payload([choice(), choice('Which eats plants?', texts=('Deer', 'Hawk')), qs.num(), dict(short), dict(short, prompt='Mass is measured in?')]
                            + extra, shows='answers', corrections='half', shuffle_questions=False, shuffle_choices=False))
    q = r['questions']
    Q(w, a=a)
    SV(w, q[0]['id'], [q[0]['choices'][1]['id']], a=a); SV(w, q[1]['id'], [q[1]['choices'][1]['id']], a=a)
    SV(w, q[2]['id'], 3.0, a=a); SV(w, q[3]['id'], 'inch', a=a); SV(w, q[4]['id'], 'gram', a=a)
    for x in q[5:]: SV(w, x['id'], [x['choices'][1]['id']], a=a)
    SD(w, a=a)
    t = qr.try_id(d, a, w.cece)
    T(d, "review_quiz_answer(cast(:t as uuid), cast(:q as uuid), 'changed', 0, null)", t=t, q=q[0]['id'])
    T(d, 'mark_quiz_answer(cast(:t as uuid), cast(:q as uuid), 0, null, null)', t=t, q=q[3]['id'])
    T(d, "set_quiz_question_for_everyone(cast(:q as uuid), 'full_points', null)", q=q[1]['id'])
    T(d, "review_quiz_answer(cast(:t as uuid), cast(:q as uuid), 'out', null, null)", t=t, q=q[6]['id'])
    T(d, "review_quiz_answer(cast(:t as uuid), cast(:q as uuid), 'answer', 2, null)", t=t, q=q[7]['id'])
    T(d, "review_quiz_answer(cast(:t as uuid), cast(:q as uuid), 'answer', 0.5, null)", t=t, q=q[8]['id'])
    marked = {'earned': 0, 'possible': 11, 'questions': {x['id']: {'earned': 0, 'result': 'wrong'} for x in q}}
    qr.confirm(w, a, [(t, marked)]); qr.levels(w, a, w.cece, [2, 2, 2]); qr.give_back(w, a, w.cece)
    v = by_id(qr.R(w, a=a))
    ok('rule: Change Points for her, a Short Answer given points by hand, Full Points for everyone: not offered',
       not v[q[0]['id']]['can_fix'] and not v[q[3]['id']]['can_fix'] and not v[q[1]['id']]['can_fix'], {k: x['can_fix'] for k, x in v.items()})
    ok('rule: the number and the Short Answer the key marks: offered', v[q[2]['id']]['can_fix'] and v[q[4]['id']]['can_fix'])
    ok('rule: a 0-point question, Doesn\'t Count for her, Points for This Answer at full: not offered',
       not v[q[5]['id']]['can_fix'] and not v[q[6]['id']]['can_fix'] and not v[q[7]['id']]['can_fix'])
    ok('rule: Points for This Answer below full: offered (a right fix earns back part of what is missing)', v[q[8]['id']]['can_fix'])
    for x in q[5:8]:
        r = FX(w, [{'question_id': x['id'], 'answer': [x['choices'][0]['id']]}], a=a)
        ok('rule: a fix of "%s" is not_fixable' % x['prompt'], r == {'ok': False, 'error': 'not_fixable'}, r)
    for x, ans in ((q[0], [q[0]['choices'][0]['id']]), (q[3], 'cm'), (q[1], [q[1]['choices'][0]['id']])):
        r = FX(w, [{'question_id': x['id'], 'answer': ans}], a=a)
        ok('rule: a fix of "%s" is not_fixable' % x['prompt'], r == {'ok': False, 'error': 'not_fixable'}, r)
    T(d, "review_quiz_answer(cast(:t as uuid), cast(:q as uuid), 'right', null, null)", t=t, q=q[2]['id'])
    ok('rule: Count As Right for her takes the number off too', not by_id(qr.R(w, a=a))[q[2]['id']]['can_fix'])
    r = FX(w, [{'question_id': q[4]['id'], 'answer': 'g'}], a=a)
    ok('rule: the Short Answer the key marks is fixed', r['ok'] and fixes_of(d, t) == [[q[4]['id'], 'g', None]], r)
    # A quiz whose only Not Right answer is worth nothing: nothing to fix, so the key is not held back.
    z = str(T(d, "create_assessment(:c, 'Zero', p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", c=w.c, g=list(w.t)))
    rz = tsave(w, z, payload([choice('Free?', points=0), choice(why='Because ' + qr.MARK_WHY)], shows='answers', corrections='half',
                             shuffle_questions=False, shuffle_choices=False))
    qz = rz['questions']
    Q(w, a=z); SV(w, qz[0]['id'], [qz[0]['choices'][1]['id']], a=z); SV(w, qz[1]['id'], [qz[1]['choices'][0]['id']], a=z); SD(w, a=z)
    tz = qr.try_id(d, z, w.cece)
    qr.confirm(w, z, [(tz, {'earned': 1, 'possible': 1, 'questions': {qz[0]['id']: {'earned': 0, 'result': 'wrong'},
                                                                         qz[1]['id']: {'earned': 1, 'result': 'right'}}})])
    qr.levels(w, z, w.cece, [3, 3, 3]); qr.give_back(w, z, w.cece)
    rr = qr.R(w, a=z)
    ok('rule: only a 0-point question Not Right: nothing offered, and every right answer shown',
       not any(x['can_fix'] for x in rr['questions']) and all('answer' in x for x in rr['questions']), rr['questions'])
    d.close()

# == close: Show Answers to Everyone ==
def close(w, a, key=None, uid=A):
    return T(w.d, 'close_quiz_fixes(:a, cast(:k as uuid))', uid, a=a, k=key)
def scen_close():
    w = world('close'); d = w.d
    a, qs_, t = returned(w, 'Close', back='half')
    dev_a = a
    FX(w, [{'question_id': qs_[0]['id'], 'answer': [qs_[0]['choices'][0]['id']]}], a=a)
    sent = fixes_of(d, t)
    qr.answer_all(w, a, qs_, e=w.dev); td = qr.try_id(d, a, w.dev)
    qr.confirm(w, a, [(td, qr.M1(qs_))]); qr.levels(w, a, w.dev, [3, 2, 2]); qr.give_back(w, a, w.dev)
    r = qr.R(w, a=a, e=w.dev)
    ok('close: before, Dev has two to fix and no key', sum(1 for x in r['questions'] if x['can_fix']) == 2 and keyless(r))
    ok('close: refused for another teacher', refusal(lambda: close(w, a, uid=B)) == 'P0002')
    ok('close: refused on a piece with no quiz', refusal(lambda: close(w, w.plain)) == 'P0002')
    ok('close: refused on a quiz with Corrections off', refusal(lambda: close(w, w.a2)) == '22023'
       and d.one('select fixes_closed_at from quiz where assessment_id = :a', a=w.a2) is None)
    ok('close: refused with no sign-in', refusal(lambda: T(d, 'close_quiz_fixes(:a, null)', '', a=a)) is not None)
    ok('close: refused to a visitor', refusal(lambda: d.role('anon', 'select close_quiz_fixes(cast(:a as uuid), null)', a=a)) == '42501')
    k = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    first = close(w, a, key=k)
    at = d.one('select fixes_closed_at::text from quiz where assessment_id = :a', a=a)
    ok('close: it answers when, and keeps it', first['fixes_closed_at'] is not None and at is not None, first)
    ok('close: the same call again answers the first time', close(w, a) == first and close(w, a, key=k) == first
       and d.one('select fixes_closed_at::text from quiz where assessment_id = :a', a=a) == at)
    r = qr.R(w, a=a, e=w.dev)
    ok('close: Dev now has nothing to fix, every right answer, and corrections says closed',
       r['corrections'] == {'back': 'half', 'sent': False, 'closed': True} and not any(x['can_fix'] for x in r['questions'])
       and all('answer' in x for x in r['questions']), r.get('corrections'))
    r = FX(w, [{'question_id': qs_[0]['id'], 'answer': [qs_[0]['choices'][0]['id']]}], a=a, e=w.dev)
    ok('close: his Send Fixes is not_fixable', r == {'ok': False, 'error': 'not_fixable'}, r)
    ok('close: Cece\'s fix sent before is kept and listed', fixes_of(d, t) == sent and any(
        f for s_ in T(d, 'list_quiz_tries(:a)', a=a)['students'] for x in s_['tries'] for f in x['fixes']))
    ok('close: list_quiz says when', T(d, 'list_quiz(:a)', a=a)['quiz']['fixes_closed_at'] is not None)
    corrections(w, a, 'all')
    ok('close: a save of the quiz keeps it', d.one('select fixes_closed_at::text from quiz where assessment_id = :a', a=a) == at)
    corrections(w, a, None); corrections(w, a, 'half')
    ok('close: Corrections off and on again does not reopen fixing (a student may have seen the answers)',
       d.one('select fixes_closed_at::text from quiz where assessment_id = :a', a=a) == at
       and not any(x['can_fix'] for x in qr.R(w, a=a, e=w.dev)['questions']))
    d.close()

# == race ==
def tconn(d, who='teacher'):
    c = d.other()
    c.run("set deadlock_timeout = '100ms'"); c.run("set statement_timeout = '30s'")
    if who == 'teacher':
        c.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c.run('set role authenticated')
    else:
        c.run('set role service_role')
    return c
def until(cond):
    for _ in range(300):
        if cond(): return True
        time.sleep(0.02)
    return False
def held_race(w, hold, first, second):
    """Another session holds a lock (hold); first starts, then second; the lock goes. Each call's end: '' when it
    commits (a student's refusal is an answer, not an error), else its SQLSTATE."""
    d = w.d; out = {}
    h = d.other(); h.run('begin'); h.run('select ' + hold[0], **hold[1])
    def call(name, c, sql, kw):
        try:
            c.run('begin'); r = c.run('select ' + sql, **kw); c.run('commit'); out[name] = ''; out[name + '_r'] = r[0][0] if r else None
        except Exception as e:
            out[name] = sqlstate(e)
            try: c.run('rollback')
            except Exception: pass
    threads = []
    for name, (who, sql, kw) in (('first', first), ('second', second)):
        c = tconn(d, who); pid = c.run('select pg_backend_pid()')[0][0]
        th = threading.Thread(target=call, args=(name, c, sql, kw)); th.start(); threads.append(th)
        ok('race: the %s call waits or is done' % name,
           until(lambda: name in out or d.one("select wait_event_type = 'Lock' from pg_stat_activity where pid = :p", p=pid)))
    h.run('commit'); h.close()
    for th in threads: th.join(40)
    return out

def scen_race():
    w = world('race'); d = w.d
    n = [0]
    def fresh():
        n[0] += 1
        a, qs_, t = returned(w, 'Race %d' % n[0], back='half')
        return a, qs_, t
    def fix(a, qs_):
        return ('student', "student_submit.quiz_fix(:t, cast(:e as uuid), cast(:a as uuid), cast(:f as jsonb), 'ip')",
                dict(t=w.tok[w.cece], e=w.cece, a=a, f=json.dumps([{'question_id': qs_[0]['id'], 'answer': [qs_[0]['choices'][0]['id']]}])))
    def teacher(name, a, qs_, t):
        if name == 'confirm_quiz':
            return ('teacher', 'confirm_quiz(cast(:a as uuid), cast(:m as jsonb), null)', dict(a=a, m=json.dumps([{'attempt_id': t, 'marked': qr.M2(qs_)}])))
        if name == 'save_quiz':
            p = sent_back(w, a); p['updated_at'] = qs.last_read(d, a); p['questions'][0]['points'] = 2
            return ('teacher', 'save_quiz(cast(:a as uuid), cast(:q as jsonb), null)', dict(a=a, q=json.dumps(p)))
        if name == 'mark_quiz_answer':
            return ('teacher', 'mark_quiz_answer(cast(:t as uuid), cast(:q as uuid), 1, null, null)', dict(t=t, q=qs_[3]['id']))
        if name == 'review_quiz_answer':
            return ('teacher', "review_quiz_answer(cast(:t as uuid), cast(:q as uuid), 'right', null, null)", dict(t=t, q=qs_[2]['id']))
        if name == 'note_quiz_answer':
            return ('teacher', 'note_quiz_answer(cast(:t as uuid), cast(:q as uuid), :n, false, null)', dict(t=t, q=qs_[0]['id'], n='Look again.'))
        if name == 'set_quiz_write_later':
            return ('teacher', 'set_quiz_write_later(cast(:a as uuid), cast(:e as uuid), current_date + 2, null)', dict(a=a, e=w.dev))
        if name == 'update_assessment':
            # A new due date: the piece's row, then (its trigger) the quiz's, as an Unassign takes them; an Unassign
            # itself is refused on a piece students have sent.
            return ('teacher', "update_assessment(cast(:a as uuid), jsonb_build_object('due_date', (current_date + 5)::text, 'title', 'Moved'), null)", dict(a=a))
        if name == 'reopen_quiz':
            return ('teacher', 'reopen_quiz(cast(:a as uuid), cast(:e as uuid), null)', dict(a=a, e=w.cece))
        if name == 'close_quiz_fixes':
            return ('teacher', 'close_quiz_fixes(cast(:a as uuid), null)', dict(a=a))
    names = ('confirm_quiz', 'save_quiz', 'mark_quiz_answer', 'review_quiz_answer', 'note_quiz_answer', 'set_quiz_write_later',
             'update_assessment', 'reopen_quiz', 'close_quiz_fixes')
    def holds(a):
        return {
            'the student\'s quiz lock': ("pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(cast(:a as text) || ':' || cast(:e as text)))", dict(a=a, e=w.cece)),
            'the quiz row': ('1 from quiz where assessment_id = cast(:a as uuid) for update', dict(a=a)),
            'the class\'s lock': ('1 from course_sync_cursor where course_id = cast(:c as uuid) for update', dict(c=w.c)),
        }
    for name in names:
        for hold_name in ('the student\'s quiz lock', 'the quiz row', 'the class\'s lock'):
            for order in ('quiz_fix first', 'quiz_fix second'):
                a, qs_, t = fresh()
                mine, other = fix(a, qs_), teacher(name, a, qs_, t)
                pair = (mine, other) if order == 'quiz_fix first' else (other, mine)
                r = held_race(w, holds(a)[hold_name], *pair)
                fx_r = r.get('first_r' if order == 'quiz_fix first' else 'second_r')
                ok('race: quiz_fix and %s, %s held, %s: both end, no deadlock' % (name, hold_name, order),
                   r.get('first') == '' and r.get('second') == '' and isinstance(fx_r, dict)
                   and (fx_r.get('ok') is True or fx_r.get('error') in ('not_fixable', 'not_found')), r)
                if isinstance(fx_r, dict) and fx_r.get('ok'):
                    ok('race: quiz_fix and %s, %s held, %s: the fix is kept' % (name, hold_name, order), len(fixes_of(d, t)) == 1)
    # Written with the class's lock taken after the student's quiz lock, it deadlocks with confirm_quiz (the class's
    # lock, then the student's).
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % FIX)
    bad = defn.replace("    perform pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(p_assessment_id::text || ':' || p_enrollment_id::text));\n",
                       "    perform pg_advisory_xact_lock(hashtext('fv.quiz'), hashtext(p_assessment_id::text || ':' || p_enrollment_id::text));\n"
                       "    perform _grade_return_lock_first((_s->>'course_id')::uuid);\n", 1)
    ok('race: the mutant differs', bad != defn)
    d.run(bad)
    a, qs_, t = fresh()
    r = held_race(w, holds(a)['the student\'s quiz lock'], fix(a, qs_), teacher('confirm_quiz', a, qs_, t))
    ok('race: with the class\'s lock taken after the student\'s, quiz_fix and confirm_quiz deadlock (40P01)', '40P01' in r.values(), r)
    d.run(defn)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], d.rows)
    cat0 = catalog(d.c)
    for sig in PATCHED + ('student_submit._session_class(text,uuid)', 'student_submit._quiz_questions(uuid,jsonb)',
                          'student_submit._write_limit(uuid,text,integer)', 'public._grade_copy(uuid,uuid)',
                          'fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)'):
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        word = 'declare' if 'declare' in defn else ('begin' if 'begin' in defn else 'select')
        d.run(defn.replace(word, word + ' ', 1)); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s changed, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    d.run('create function student_submit.quiz_fix(int) returns int language sql as $$ select 1 $$'); c1 = catalog(d.c)
    r = d.file(FILE); ok('apply: the guard stops on another quiz_fix, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.run('drop function student_submit.quiz_fix(int)')
    d.run('alter table quiz add column fixes_closed_at date'); c1 = catalog(d.c)
    r = d.file(FILE); ok('apply: the guard stops on a fixes_closed_at column that is not a timestamptz, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.run('alter table quiz drop column fixes_closed_at')
    d.run('alter table quiz add column corrections int'); c1 = catalog(d.c)
    r = d.file(FILE); ok('apply: the guard stops on a corrections column that is not text, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.run('alter table quiz drop column corrections')
    ok('apply: after the stops the catalog is as it was (a dropped column keeps its place)', cat_same(cat0, catalog(d.c)), differences(cat0, catalog(d.c)))
    rows0 = row_checksums(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = differences(cat0, catalog(d.c))
    names = ('save_quiz', 'list_quiz_tries', 'quiz_result', 'quiz_fix', 'corrections', 'close_quiz_fixes', 'fixes_closed_at', 'depends ',
             'internal triggers quiz_attempt ', 'internal triggers quiz_question ', 'comments on pg_class ', 'comments on pg_attribute ')
    ok('apply: only the column, the table (its keys, index and comment), quiz_fix and the three functions change',
       came and all(any(x in l for x in names) or l.startswith('dropped columns public.quiz ') for l in gone + came),
       [l for l in gone + came if not any(x in l for x in names)])
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes', all(rows1[k] == rows0[k] for k in rows0), [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok('apply: every quiz has Corrections off', d.one('select count(*) from quiz where corrections is not null') == 0
       and d.one('select count(*) from quiz') > 0)
    after = {sig: md5(d, sig) for sig in PATCHED + (FIX,)}
    ok('apply: every md5 the file leaves is in the post-check and the undo',
       all(m in text_of(POST) for m in after.values()) and all(after[s] in text_of(UNDO) for s in PATCHED), after)
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == 14 and all(x[1] == 'ok' for x in post), post)
    for f in FILES:
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    a, qs_, t = returned(w, 'Undo', back='half')
    FX(w, [{'question_id': qs_[0]['id'], 'answer': [qs_[0]['choices'][0]['id']]}], a=a)
    ok('undo: a fix is there to drop', len(fixes_of(d, t)) == 1)
    rows1 = row_checksums(d.c, cols0)
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok("undo: the three functions are live's again, byte for byte", all(md5(d, sig) == w.live[sig] for sig in w.live), {s: md5(d, s) for s in w.live})
    rows2 = row_checksums(d.c, cols0)
    ok('undo: no other row is touched', rows2 == rows1, [k for k in rows1 if rows2.get(k) != rows1[k]])
    ok('undo: the catalog is as before the file (a dropped column keeps its place)', cat_same(cat0, catalog(d.c)), differences(cat0, catalog(d.c)))
    cat2 = catalog(d.c)
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and catalog(d.c) == cat2, r)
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
        a, qs_, t = returned(w, 'Collate', back='half')
        before = qr.R(w, a=a)
        sent = FX(w, [{'question_id': qs_[0]['id'], 'answer': [qs_[0]['choices'][0]['id']], 'why': 'Pick again.'}], a=a)
        after = qr.R(w, a=a)
        seen[tag] = ([md5(d, s) for s in PATCHED + (FIX,)], post,
                     [(x['kind'], x.get('result'), x['can_fix']) for x in before['questions']] == [(x['kind'], x.get('result'), x['can_fix']) for x in before['questions']],
                     sorted((x['kind'], x.get('result'), x['can_fix'], bool(x.get('fix'))) for x in before['questions']),
                     sorted((x['kind'], x.get('result'), x['can_fix'], bool(x.get('fix'))) for x in after['questions']),
                     sent['ok'], keyless(before), keyless(after))
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok', r)
        r = d.file(FILE); ok('collations %s: and the file applies again' % tag, r == 'ok', r)
        d.close()
    ok('collations: the same md5s, post-check rows and answers under ICU en-US and under C', seen['icu'] == seen['c'], seen)

SCENARIOS = {'off': scen_off, 'save': scen_save, 'result': scen_result, 'fix': scen_fix, 'rule': scen_rule, 'close': scen_close,
             'race': scen_race,
             'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    for name in (sys.argv[1:] or SCENARIOS):
        SCENARIOS[name]()
    finish()
