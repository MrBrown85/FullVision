"""Quiz overrides: migrations/2026120501_quiz_overrides.sql (G1 of the Quiz Answers Board build) on a database
rebuilt from the repo and proved equal to live (scripts/db-rebuild.mjs --check;
sections/2026-12-05-quiz-overrides.md). The contract is quizzes-contract.md, "G1, the overrides". The world, the
teacher's quizzes and the student's calls are quizzes_student.py's and quiz_returned.py's.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_overrides.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 quiz_overrides.py                every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 quiz_overrides.py review note    or some
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  review    review_quiz_answer on every kind (choice, true or false, number, text) and on a blank answer (a row with
            no quiz_answer): changed and answer with points 0 to the question's, right and out with none, Back to
            the Key (the row goes, or keeps its note); refused: a bad reason, points out of range or with right or
            out, an unsent try, a withdrawn student, another teacher's try, another quiz's question, no sign-in, a
            visitor; the idempotency key replays; quiz_answer is untouched; list_quiz_tries carries reviews.
  note      note_quiz_answer: For the Student by default, Only Me, trimmed, 1000 characters, an empty note removes it
            and keeps a reason, a null switch refused, on a blank answer, an unsent try refused, the key replays.
  everyone  set_quiz_question_for_everyone: full_points, dropped, back to null; a bad value refused; list_quiz
            carries it; a save of the quiz as the app sends it keeps it; another teacher's question refused; the
            student's quiz never carries it.
  accepted  set_quiz_accepted: a single-answer choice (one id), a multiple choice (sorted; the same set in any order
            once), true or false, a number (3 and 3.0 once); text refused; bad answers refused; Stop Counting; null
            when none; 50 at most; list_quiz's key carries it; a save of the quiz keeps it; a replay answers the list
            as it is now and fv_idempotency holds only saved; no student route but a returned view carries it.
  confirm   confirm_quiz takes out with earned 0, refuses out with points, and takes every marking it took before.
  result    quiz_result: nothing before the return; returned, with Which Were Right: each question's For the Student
            note, never an Only Me one, no accepted; with the Answers: accepted for a question in the marking only;
            Grade Only: no questions; out passes through; another try's note is not sent; an Only Me marker, and the
            teacher's note on a Text answer (quiz_answer.note, mark_quiz_answer), are in no student reply at any stage.
  cascade   a removed question with reviews only on blank answers is deleted with them; one with answers is archived
            with them; a withdrawn student's reviews stay but cannot be written; a deleted student's go.
  released  what the app in teachers' browsers sends still works the same: mark_quiz_answer on Text (and still
            refuses other kinds), a save of the quiz built from list_quiz as it builds it, list_quiz_tries' answers.
  apply     each guard stops with the catalog unchanged; only what the header names changes; no row changes; the
            header's md5s; a second run changes nothing; the fingerprints, pre-check and post-check files; plain
            ASCII, no backslash, size.
  undo      PART 0 puts the four back at live's md5s and drops the new four, keeping every row; PART 1 alone stops
            until PART 0 has run; the full removal refuses while anything is kept, then leaves the catalog and every
            row as before; a second run; the file applied again after it.
  collations On ICU en-US and on C: pre-check, apply, second run, post-check, a sorted choice answer, undo, apply
            again; the same md5s and post-check rows under both.
"""
import json, os, re, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of, message, sqlstate
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs
import quiz_returned as qr
from quizzes_student import T, S, SV, SD, Q, choice, tf, num, textq, payload, tsave, A, B, MARK_NOTE

FILE = '../2026120501_quiz_overrides.sql'
UNDO = 'quiz-overrides-undo.sql'
PRE = 'quiz-overrides-live-precheck.sql'
POST = 'quiz-overrides-live-postcheck.sql'
FPS = 'quiz-overrides-live-fingerprints.sql'

RELIED = ['public.fv_owns_assessment(uuid)', 'public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)',
          'public.list_quiz(uuid)', 'public.save_quiz(uuid,jsonb,uuid)', 'public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)',
          'public._grade_return_holds(uuid)', 'student_submit._session_class(text,uuid)', 'student_submit._quiz_window(uuid,uuid)',
          'student_submit._quiz_questions(uuid,jsonb)', 'student_submit._returned_grade(uuid,uuid)']
PATCHED = ['fv_private.quiz_json(uuid)', 'public.list_quiz_tries(uuid)', 'public.confirm_quiz(uuid,jsonb,uuid)',
           'student_submit.quiz_result(text,uuid,uuid,text)']
NEW = ['public.review_quiz_answer(uuid,uuid,text,numeric,uuid)', 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)',
       'public.set_quiz_question_for_everyone(uuid,text,uuid)', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)']
ONLY_ME = 'ZQX-ONLY-ME-MARKER'

def md5(d, sig): return d.one('select md5(pg_get_functiondef(to_regprocedure(:s)))', s=sig)
def applied(d): return d.one("select to_regprocedure('public.review_quiz_answer(uuid,uuid,text,numeric,uuid)') is not null")
def obj(v): return json.loads(v) if isinstance(v, str) else v
def q(s): return "'" + s.replace("'", "''") + "'"
def tup(*v): return '(' + ', '.join(q(x) for x in v) + ')'
def without_final(text):
    a = text.index('do $final$'); b = text.index('$final$;', a + 12) + len('$final$;')
    return text[:a] + text[b:]
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def put_list(text, name, rows):
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN %s[^\n]*\n)(.*?)([ \t]*-- FINGERPRINTS-END)' % re.escape(name), re.S)
    m = pat.search(text)
    if not m: sys.exit('no list %s' % name)
    indent = re.match(r'[ \t]*', m.group(3)).group(0)
    return text[:m.start(2)] + ',\n'.join(indent + r for r in rows) + '\n' + text[m.start(3):]
def part(text, n):
    a = text.index('-- PART %d begins' % n); b = text.index('-- PART %d ends' % n)
    return text[a:b]
def refused(fn):
    """(sqlstate, message, detail) of a call that must fail, or None if it did not."""
    try:
        fn(); return None
    except Exception as e:
        a = e.args[0] if e.args and isinstance(e.args[0], dict) else {}
        return (a.get('C'), a.get('M'), a.get('D'))
def quiet(diff):
    return tuple([l for l in side if not l.startswith(('depends', 'dropped columns'))] for side in diff)

# == The md5 lists the files carry ==
def scen_fingerprints():
    d = Db('qo_fp')
    try:
        if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
        relied = {s: md5(d, s) for s in RELIED}
        before = {s: md5(d, s) for s in PATCHED}
        missing = [s for s, v in list(relied.items()) + list(before.items()) if v is None]
        if missing: sys.exit('not on the template: %s' % missing)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s, relied[s]) for s in RELIED])
        text = put_list(text, 'replaces', [tup(s, before[s], before[s]) for s in PATCHED])
        text = put_list(text, 'new', [tup(s, '-') for s in NEW])
        text = put_list(text, 'after', [tup(s, '-') for s in PATCHED + NEW])
        # The new ones are missing on the template, so '-' passes the guard; the patched ones match before.
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in PATCHED + NEW}
        text = put_list(text, 'replaces', [tup(s, before[s], after[s]) for s in PATCHED])
        text = put_list(text, 'new', [tup(s, after[s]) for s in NEW])
        text = put_list(text, 'after', [tup(s, after[s]) for s in PATCHED + NEW])
        open(path, 'w').write(text)
        live = list(relied.items()) + list(before.items())
        for fn, name, rows in ((FPS, 'live', live), (PRE, 'precheck', live),
                               (POST, 'postcheck', list(relied.items()) + [(s, after[s]) for s in PATCHED + NEW])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo-replaced', [tup(s, before[s], after[s]) for s in PATCHED])
        t = put_list(t, 'undo-after', [tup(s, before[s]) for s in PATCHED])
        open(p, 'w').write(t)
        print('written: relied %d, patched %d, new %d' % (len(relied), len(before), len(NEW)))
    finally:
        d.close()

# == The template as live had it before a quiz file ==
# Each quiz file's undo, newest first. An undo changes nothing on a database without its file.
UNDOS = ['quiz-returned-copy-undo.sql', 'quiz-own-total-copy-undo.sql', 'quiz-notes-wait-undo.sql', UNDO]
def rewind(d, undo, tag):
    """The template as live had it before the file whose undo is `undo`: that undo and each later file's, newest first."""
    for u in UNDOS[:UNDOS.index(undo) + 1]:
        r = d.file(u); ok('(setup %s) %s runs' % (tag, u), r == 'ok', r)

# == The world ==
def world(tag, with_file=True, template=None, undo=UNDO, file=FILE):
    """quiz_returned.py's world (quizzes_student.py's: Science 8 with Cece, Dev, Eli, Wes withdrawn; Bravo 10 of
    teacher B) on the template as live had it before `file` (rewind); then `file`."""
    keep = qr.applied
    qr.applied = lambda d: False
    try:
        w = qr.world('qo_' + tag, with_file=False, template=template)
    finally:
        qr.applied = keep
    rewind(w.d, undo, tag)
    if with_file:
        r = w.d.file(file); ok('(setup %s) %s applies' % (tag, file), r == 'ok', r)
    return w

def as_sent(r):
    """A list_quiz answer back into the payload the app sends: the key's answer, tolerance and why only, as
    teacher/quiz-builder.js builds it (a key's accepted is never sent back)."""
    p = qs.as_sent(r)
    for x in p['questions']: x['key'] = {k: x['key'][k] for k in ('answer', 'tolerance', 'why')}
    return p
def settings(w, a, **kw):
    p = as_sent(T(w.d, 'list_quiz(:a)', a=a)); p.update(kw); return tsave(w, a, p)

def piece(w, title, **quiz):
    """A piece with the five kinds in order (choice, true or false, number, text, multiple choice), not shuffled."""
    quiz.setdefault('shuffle_questions', False); quiz.setdefault('shuffle_choices', False)
    return qr.new_piece(w, title, **quiz)
def sent_try(w, a, qq, e=None, blank_tf=True):
    """e answers every question but the True or False one (left blank), then sends: the try's id."""
    e = e or w.cece
    qr.answer_all(w, a, qq, e=e)
    return qr.try_id(w.d, a, e)
def RV(w, t, qid, reason, points=None, key=None, uid=A):
    return T(w.d, 'review_quiz_answer(:t, :q, :r, cast(:p as numeric), cast(:k as uuid))', uid, t=t, q=qid, r=reason, p=points, k=key)
def NT(w, t, qid, note, only_me=False, key=None, uid=A):
    return T(w.d, 'note_quiz_answer(:t, :q, :n, :o, cast(:k as uuid))', uid, t=t, q=qid, n=note, o=only_me, k=key)
def FE(w, qid, value, key=None, uid=A):
    return T(w.d, 'set_quiz_question_for_everyone(:q, :v, cast(:k as uuid))', uid, q=qid, v=value, k=key)
def AC(w, qid, answer, accept=True, key=None, uid=A):
    return T(w.d, 'set_quiz_accepted(:q, cast(:a as jsonb), :c, cast(:k as uuid))', uid, q=qid,
             a=None if answer is None else json.dumps(answer), c=accept, k=key)
def reviews(w, a, e=None):
    e = e or w.cece
    st = [s for s in T(w.d, 'list_quiz_tries(:a)', a=a)['students'] if s['enrollment_id'] == e][0]
    return {tr['try']: {v['question_id']: v for v in tr['reviews']} for tr in st['tries']}
def row(w, t, qid):
    r = w.d.all('select reason, points, note, note_only_me from quiz_review where attempt_id = :t and question_id = :q', t=t, q=qid)
    return tuple(r[0]) if r else None
def answer_rows(w, t): return w.d.all('select to_jsonb(x)::text from quiz_answer x where attempt_id = :t order by 1', t=t)
def key_of(w, a): return {x['id']: x['key'] for x in T(w.d, 'list_quiz(:a)', a=a)['questions']}
def num_eq(x, y):
    try: return float(x) == float(y)
    except Exception: return False

# == review ==
def scen_review():
    w = world('review'); d = w.d
    a, qq = piece(w, 'Review')
    t = sent_try(w, a, qq)
    before_answers = answer_rows(w, t)
    ch, tfq, nq, tx, mc = [x['id'] for x in qq]
    ok('review: the True or False question has no answer row (blank)', d.one('select count(*) from quiz_answer where attempt_id = :t and question_id = :q', t=t, q=tfq) == 0)
    for qid, label in ((ch, 'choice'), (tfq, 'true or false (blank)'), (nq, 'number'), (tx, 'text'), (mc, 'multiple choice')):
        pts = [x for x in qq if x['id'] == qid][0]['points']
        r = RV(w, t, qid, 'changed', pts / 2)
        ok('review %s: changed with half points is kept' % label, r['review']['reason'] == 'changed' and num_eq(r['review']['points'], pts / 2)
           and row(w, t, qid)[:2] == ('changed', r['review']['points']), r)
        r = RV(w, t, qid, 'answer', 0)
        ok('review %s: answer with 0 is kept' % label, row(w, t, qid)[0] == 'answer' and num_eq(row(w, t, qid)[1], 0), row(w, t, qid))
        r = RV(w, t, qid, 'right')
        ok('review %s: right keeps no points' % label, row(w, t, qid)[:2] == ('right', None) and r['review']['points'] is None, r)
        r = RV(w, t, qid, 'out')
        ok('review %s: out keeps no points' % label, row(w, t, qid)[:2] == ('out', None), r)
        r = RV(w, t, qid, None)
        ok('review %s: Back to the Key takes the row away' % label, row(w, t, qid) is None and r == {'review': None}, r)
        r = RV(w, t, qid, 'changed', pts)
        ok('review %s: the question\'s full points are allowed' % label, num_eq(row(w, t, qid)[1], pts), r)
    pts = qq[0]['points']
    for args, label, code in (((ch, 'changed', pts + 0.5), 'more than the question', 'bad_points'),
                              ((ch, 'changed', -1), 'below 0', 'bad_points'),
                              ((ch, 'changed', None), 'changed without points', 'bad_points'),
                              ((ch, 'answer', None), 'answer without points', 'bad_points'),
                              ((ch, 'right', 1), 'right with points', 'bad_points'),
                              ((ch, 'out', 0), 'out with points', 'bad_points'),
                              ((ch, 'wrong', None), 'a made-up reason', 'bad_reason'),
                              ((ch, '', None), 'an empty reason', 'bad_reason')):
        keep = row(w, t, ch)
        e = refused(lambda: RV(w, t, *args))
        ok('review refuses %s (22023 %s), nothing changed' % (label, code), e and e[0] == '22023' and e[1] == code and row(w, t, ch) == keep, e)
    # An unsent try: Dev opens the quiz and answers, does not send.
    r = Q(w, e=w.dev, a=a); assert r['ok'], r
    SV(w, qq[0]['id'], [qq[0]['choices'][0]['id']], e=w.dev, a=a)
    open_t = d.one('select id::text from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.dev)
    e = refused(lambda: RV(w, open_t, ch, 'right'))
    ok('review refuses an unsent try (not_sent)', e and e[1] == 'not_sent', e)
    # Eli sends, then is withdrawn.
    te = sent_try(w, a, qq, e=w.eli)
    d.run('update enrollment set withdrawn_at = now() where id = :e', e=w.eli)
    e = refused(lambda: RV(w, te, ch, 'right'))
    ok('review refuses a withdrawn student\'s try (not found)', e and e[0] == 'P0002', e)
    d.run('update enrollment set withdrawn_at = null where id = :e', e=w.eli)
    e = refused(lambda: RV(w, t, ch, 'right', uid=B))
    ok('review refuses another teacher (not found, nothing changed)', e and e[0] == 'P0002' and row(w, t, ch)[0] == 'changed', e)
    other, oq = piece(w, 'Other')
    e = refused(lambda: RV(w, t, oq[0]['id'], 'right'))
    ok('review refuses another quiz\'s question (not found)', e and e[0] == 'P0002', e)
    e = refused(lambda: RV(w, t, ch, 'right', uid=''))
    ok('review refuses no sign-in (PT401)', e and e[0] == 'PT401', e)
    e = refused(lambda: d.role('anon', "select public.review_quiz_answer(:t, :q, 'right', null, null)", t=t, q=ch))
    ok('review: a visitor may not run it (42501)', e and e[0] == '42501', e)
    k = qs.u4()
    r1 = RV(w, t, nq, 'changed', 1, key=k)
    r2 = RV(w, t, nq, 'out', None, key=k)
    ok('review: the same key again answers the first reply and changes nothing', r1 == r2 and row(w, t, nq)[0] == 'changed', (r1, r2))
    ok('review: quiz_answer is untouched by every review', answer_rows(w, t) == before_answers and len(before_answers) == 4)
    rv = reviews(w, a)[1]
    ok('review: list_quiz_tries carries each review on its try, keys exactly question_id, reason, points, note, note_only_me, updated_at',
       set(rv) == {ch, tfq, nq, tx, mc} and all(set(v) == {'question_id', 'reason', 'points', 'note', 'note_only_me', 'updated_at'} for v in rv.values())
       and rv[tfq]['reason'] == 'changed', rv)
    ok('review: a student with no review has an empty list on each try',
       all(tr['reviews'] == [] for s in T(d, 'list_quiz_tries(:a)', a=a)['students'] if s['enrollment_id'] == w.eli for tr in s['tries']))
    d.close()

# == note ==
def scen_note():
    w = world('note'); d = w.d
    a, qq = piece(w, 'Notes')
    t = sent_try(w, a, qq)
    ch, tfq, nq, tx, mc = [x['id'] for x in qq]
    r = NT(w, t, ch, '  Look at the axis.  ')
    ok('note: For the Student by default, trimmed', row(w, t, ch) == (None, None, 'Look at the axis.', False) and r['review']['note_only_me'] is False, r)
    r = NT(w, t, ch, 'Only for me.', True)
    ok('note: Only Me', row(w, t, ch) == (None, None, 'Only for me.', True), r)
    r = NT(w, t, tfq, 'You left this blank.')
    ok('note: on a blank answer', row(w, t, tfq)[2] == 'You left this blank.', r)
    RV(w, t, nq, 'out'); NT(w, t, nq, 'Not counted: the question was unclear.')
    r = NT(w, t, nq, '   ')
    ok('note: an empty note removes it and keeps the reason', row(w, t, nq) == ('out', None, None, False), r)
    r = NT(w, t, ch, None)
    ok('note: none removes the row when there is no reason', row(w, t, ch) is None and r == {'review': None}, r)
    RV(w, t, tx, 'changed', 2); NT(w, t, tx, 'Good reasoning.', True)
    RV(w, t, tx, None)
    ok('note: Back to the Key keeps the note and its switch', row(w, t, tx) == (None, None, 'Good reasoning.', True), row(w, t, tx))
    e = refused(lambda: NT(w, t, mc, 'x' * 1001))
    ok('note: 1001 characters refused (bad_note)', e and e[1] == 'bad_note' and row(w, t, mc) is None, e)
    r = NT(w, t, mc, 'y' * 1000)
    ok('note: 1000 characters kept', len(row(w, t, mc)[2]) == 1000)
    e = refused(lambda: T(d, 'note_quiz_answer(:t, :q, :n, null, null)', t=t, q=mc, n='z'))
    ok('note: a null switch refused (bad_note)', e and e[1] == 'bad_note', e)
    r = Q(w, e=w.dev, a=a); SV(w, qq[0]['id'], [qq[0]['choices'][0]['id']], e=w.dev, a=a)
    open_t = d.one('select id::text from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.dev)
    e = refused(lambda: NT(w, open_t, ch, 'Too soon.'))
    ok('note: an unsent try refused (not_sent)', e and e[1] == 'not_sent', e)
    e = refused(lambda: NT(w, t, ch, 'Not mine.', uid=B))
    ok('note: another teacher refused (not found)', e and e[0] == 'P0002', e)
    k = qs.u4()
    r1 = NT(w, t, ch, 'First.', key=k); r2 = NT(w, t, ch, 'Second.', key=k)
    ok('note: the same key again answers the first reply and changes nothing', r1 == r2 and row(w, t, ch)[2] == 'First.', (r1, r2))
    d.close()

# == everyone ==
def scen_everyone():
    w = world('everyone'); d = w.d
    a, qq = piece(w, 'Everyone')
    ch = qq[0]['id']
    r = FE(w, ch, 'full_points')
    ok('everyone: full_points kept and answered', r == {'question': {'id': ch, 'for_everyone': 'full_points'}}
       and d.one('select for_everyone from quiz_question where id = :q', q=ch) == 'full_points', r)
    FE(w, ch, 'dropped')
    lq = T(d, 'list_quiz(:a)', a=a)
    ok('everyone: list_quiz carries for_everyone on each question', [x['for_everyone'] for x in lq['questions']] == ['dropped', None, None, None, None], lq['questions'][0])
    p = as_sent(lq); p['questions'][0]['prompt'] = 'Which is a producer, really?'
    tsave(w, a, p)
    ok('everyone: a save of the quiz as the app sends it keeps dropped',
       d.one('select for_everyone from quiz_question where id = :q', q=ch) == 'dropped')
    FE(w, ch, None)
    ok('everyone: none puts it back to the key', d.one('select for_everyone from quiz_question where id = :q', q=ch) is None)
    for v in ('drop', 'full', '', 'DROPPED'):
        e = refused(lambda: FE(w, ch, v))
        ok('everyone: %r refused (bad_value)' % v, e and e[1] == 'bad_value', e)
    e = refused(lambda: FE(w, ch, 'dropped', uid=B))
    ok('everyone: another teacher refused (not found, nothing changed)', e and e[0] == 'P0002'
       and d.one('select for_everyone from quiz_question where id = :q', q=ch) is None, e)
    e = refused(lambda: FE(w, w.qb[0], 'dropped'))
    ok('everyone: teacher B\'s question refused for A (not found)', e and e[0] == 'P0002', e)
    k = qs.u4()
    r1 = FE(w, ch, 'dropped', key=k); r2 = FE(w, ch, 'full_points', key=k)
    ok('everyone: the same key again answers the first reply and changes nothing', r1 == r2
       and d.one('select for_everyone from quiz_question where id = :q', q=ch) == 'dropped', (r1, r2))
    r = Q(w, e=w.dev, a=a)
    ok('everyone: the student\'s quiz carries no for_everyone', 'for_everyone' not in json.dumps(r) and r['ok'], r)
    d.close()

# == accepted ==
def scen_accepted():
    w = world('accepted'); d = w.d
    a, qq = piece(w, 'Accepted')
    ch, tfq, nq, tx, mc = qq
    c = [x['id'] for x in ch['choices']]; m = [x['id'] for x in mc['choices']]
    r = AC(w, ch['id'], [c[1]])
    ok('accepted: a single-answer choice takes one id', r['accepted'] == [[c[1]]], r)
    e = refused(lambda: AC(w, ch['id'], [c[1], c[2]]))
    ok('accepted: two ids on a single-answer choice refused (bad_answer)', e and e[1] == 'bad_answer', e)
    srt = sorted([m[1], m[3]])
    AC(w, mc['id'], [m[3], m[1]]); r = AC(w, mc['id'], [m[1], m[3]])
    ok('accepted: a multiple choice set is kept sorted, and the same set in another order once', r['accepted'] == [srt], r)
    r = AC(w, tfq['id'], False)
    ok('accepted: true or false', r['accepted'] == [False], r)
    AC(w, nq['id'], 3); r = AC(w, nq['id'], 3.0)
    ok('accepted: a number, 3 and 3.0 once', len(r['accepted']) == 1 and num_eq(r['accepted'][0], 3), r)
    AC(w, nq['id'], 3.5)
    e = refused(lambda: AC(w, tx['id'], 'anything'))
    ok('accepted: text refused (not_offered)', e and e[1] == 'not_offered', e)
    for qid, ans, label in ((ch['id'], [qs.u4()], 'an id not a choice'), (ch['id'], [], 'no ids'), (ch['id'], c[1], 'a bare id'),
                            (mc['id'], [m[0], m[0]], 'an id twice'), (tfq['id'], 'true', 'a string for true or false'),
                            (nq['id'], '3', 'a string for a number'), (nq['id'], 2e12, 'a number past 10^12'), (ch['id'], None, 'none')):
        keep = d.one('select accepted::text from quiz_key where question_id = :q', q=qid)
        e = refused(lambda: AC(w, qid, ans))
        ok('accepted: %s refused (bad_answer), nothing changed' % label, e and e[1] == 'bad_answer'
           and d.one('select accepted::text from quiz_key where question_id = :q', q=qid) == keep, e)
    e = refused(lambda: T(d, 'set_quiz_accepted(:q, cast(:a as jsonb), null, null)', q=ch['id'], a=json.dumps([c[1]])))
    ok('accepted: a null accept refused (bad_answer)', e and e[1] == 'bad_answer', e)
    r = AC(w, nq['id'], 3, False)
    ok('accepted: Stop Counting takes one out', len(r['accepted']) == 1 and num_eq(r['accepted'][0], 3.5), r)
    r = AC(w, nq['id'], 3.5, False)
    ok('accepted: none left is null', r['accepted'] is None and d.one('select accepted from quiz_key where question_id = :q', q=nq['id']) is None, r)
    r = AC(w, nq['id'], 99, False)
    ok('accepted: Stop Counting an answer not there changes nothing', r['accepted'] is None, r)
    for i in range(49): AC(w, nq['id'], i)
    AC(w, nq['id'], 49)
    e = refused(lambda: AC(w, nq['id'], 50))
    ok('accepted: 50 at most (too_many)', e and e[1] == 'too_many' and d.one('select jsonb_array_length(accepted) from quiz_key where question_id = :q', q=nq['id']) == 50, e)
    r = AC(w, nq['id'], 49)
    ok('accepted: one already there is fine at 50', len(r['accepted']) == 50)
    k = key_of(w, a)
    ok('accepted: list_quiz\'s key carries accepted (and answer, tolerance, why)', k[ch['id']]['accepted'] == [[c[1]]]
       and set(k[ch['id']]) == {'answer', 'tolerance', 'why', 'accepted'} and k[tx['id']]['accepted'] is None, k[ch['id']])
    p = as_sent(T(d, 'list_quiz(:a)', a=a))
    tsave(w, a, p)
    ok('accepted: a save of the quiz as the app sends it keeps accepted', key_of(w, a)[ch['id']]['accepted'] == [[c[1]]])
    e = refused(lambda: AC(w, ch['id'], [c[2]], uid=B))
    ok('accepted: another teacher refused (not found)', e and e[0] == 'P0002', e)
    key = qs.u4()
    r1 = AC(w, tfq['id'], True, key=key); r2 = AC(w, tfq['id'], True, False, key=key)
    ok('accepted: the same key again answers the list as it is now and changes nothing', r1 == r2 and r1['accepted'] == [False, True], (r1, r2))
    ok('accepted: fv_idempotency holds only saved for it, never the key',
       d.all("select result::text from fv_idempotency where endpoint = 'set_quiz_accepted'") == [['{"saved": true}']])
    # The student's side, while answering and after: only a returned view with the Answers carries it.
    r = Q(w, e=w.cece, a=a)
    ok('accepted: the student\'s quiz carries no accepted', 'accepted' not in json.dumps(r) and c[1] not in json.dumps(r.get('answers')), r)
    ok('accepted: the quiz list carries no accepted', 'accepted' not in json.dumps(qr.L(w)))
    d.close()

# == confirm ==
def scen_confirm():
    w = world('confirm'); d = w.d
    a, qq = piece(w, 'Confirm')
    t = sent_try(w, a, qq)
    base = qr.M1(qq)
    out = json.loads(json.dumps(base)); out['questions'][qq[0]['id']] = {'earned': 0, 'result': 'out'}; out['possible'] = 8; out['earned'] = 4.5
    r = qr.confirm(w, a, [(t, out)])
    ok('confirm: a marking with out (earned 0) is taken', r['confirmed'][0]['attempt_id'] == t
       and d.one('select marked #>> :p from quiz_attempt where id = :t', p=['questions', qq[0]['id'], 'result'], t=t) == 'out', r)
    bad = json.loads(json.dumps(out)); bad['questions'][qq[0]['id']] = {'earned': 1, 'result': 'out'}
    e = refused(lambda: qr.confirm(w, a, [(t, bad)]))
    ok('confirm: out with points refused (bad_marks), with its words', e and e[1] == 'bad_marks' and 'out with earned 0' in (e[2] or ''), e)
    bad['questions'][qq[0]['id']] = {'earned': 0, 'result': 'dropped'}
    e = refused(lambda: qr.confirm(w, a, [(t, bad)]))
    ok('confirm: a made-up result still refused', e and e[1] == 'bad_marks', e)
    r = qr.confirm(w, a, [(t, base)])
    ok('confirm: a marking as the released app sends it is taken as before', r['confirmed'][0]['attempt_id'] == t)
    r = qr.confirm(w, a, [(t, None)])
    ok('confirm: Undo (marked null) as before', d.one('select marked from quiz_attempt where id = :t', t=t) is None)
    d.close()

# == result ==
def scen_result():
    w = world('result'); d = w.d
    a, qq = piece(w, 'Returned', shows='right')
    ch, tfq, nq, tx, mc = [x['id'] for x in qq]
    t = sent_try(w, a, qq)
    NT(w, t, ch, 'Check the graph again.')
    NT(w, t, nq, ONLY_ME, True)
    NT(w, t, tfq, 'You left this one blank.')
    RV(w, t, tx, 'out')
    # The teacher's own note on a Text answer (quiz_answer.note, mark_quiz_answer) is never a student's to read.
    T(d, 'mark_quiz_answer(:t, :q, 0, :n, null)', t=t, q=tx, n=MARK_NOTE)
    AC(w, ch, [qq[0]['choices'][1]['id']])
    marking = qr.M1(qq); marking['questions'][tx] = {'earned': 0, 'result': 'out'}
    seen = []
    r = qr.R(w, a=a); seen.append(r)
    ok('result: before the return, returned false and nothing else', r == qr.NOT_RETURNED, r)
    qr.levels(w, a, w.cece, [3, 2, 4]); qr.confirm(w, a, [(t, marking)])
    r = qr.R(w, a=a); seen.append(r)
    ok('result: confirmed, not returned: returned false', r == qr.NOT_RETURNED, r)
    qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a); seen.append(r)
    by = {x['id']: x for x in r['questions']}
    ok('result (right): each question carries note, the For the Student one or null', by[ch]['note'] == 'Check the graph again.'
       and by[tfq]['note'] == 'You left this one blank.' and by[mc]['note'] is None, by[ch])
    ok('result (right): an Only Me note is not sent', by[nq]['note'] is None and ONLY_ME not in json.dumps(r), by[nq])
    ok('result (right): out passes through from the marking', by[tx]['result'] == 'out', by[tx])
    ok('result (right): no accepted, no answer, no why', all('accepted' not in x and 'answer' not in x and 'why' not in x for x in r['questions']))
    ok('result (right): each question has exactly the keys it had, and note', all(set(x) == qr.K_RIGHT | {'note'} for x in r['questions']),
       [sorted(x) for x in r['questions']][:1])
    settings(w, a, shows='answers')
    r = qr.R(w, a=a); seen.append(r)
    by = {x['id']: x for x in r['questions']}
    ok('result (answers): accepted with the key\'s answer', by[ch]['accepted'] == [[qq[0]['choices'][1]['id']]] and by[nq]['accepted'] is None, by[ch])
    ok('result (answers): each question has exactly the keys it had, note and accepted',
       all(set(x) == qr.K_ANSWERS | {'note', 'accepted'} for x in r['questions']), [sorted(x) for x in r['questions']][:1])
    # A question added after the return was never marked: its key and accepted stay home.
    p = as_sent(T(d, 'list_quiz(:a)', a=a))
    p['questions'].append(tf('Added later.', answer=False))
    tsave(w, a, p)
    added = [x['id'] for x in T(d, 'list_quiz(:a)', a=a)['questions'] if x['prompt'] == 'Added later.'][0]
    AC(w, added, True)
    r = qr.R(w, a=a); seen.append(r)
    one = [x for x in r['questions'] if x['id'] == added][0]
    ok('result (answers): a question not in the marking carries no accepted and no answer', one['accepted'] is None and one['answer'] is None, one)
    settings(w, a, shows='grade')
    r = qr.R(w, a=a); seen.append(r)
    ok('result (grade): no questions, so no note', 'questions' not in r and 'note' not in json.dumps(r), r)
    settings(w, a, shows='answers')
    # Another student's notes never reach Cece; Dev's own view says returned false.
    td = sent_try(w, a, qq, e=w.dev)
    NT(w, td, ch, 'For Dev only.')
    r = qr.R(w, a=a); seen.append(r)
    ok('result: another student\'s note is not in her view', 'For Dev only.' not in json.dumps(r))
    r = qr.R(w, e=w.dev, a=a); seen.append(r)
    ok('result: Dev, not returned, gets returned false', r == qr.NOT_RETURNED, r)
    # Every student route at every stage: the Only Me marker is in no reply.
    for e in (w.cece, w.dev):
        seen.append(Q(w, e=e, a=a)); seen.append(qr.L(w, e=e))
    ok('result: the Only Me marker is in no student reply at any stage', all(ONLY_ME not in json.dumps(x) for x in seen))
    ok('result: the note on the answer (quiz_answer.note) is in no student reply at any stage',
       len(seen) > 8 and all(MARK_NOTE not in json.dumps(x) for x in seen)
       and d.one('select note from quiz_answer where attempt_id = :t and question_id = :q', t=t, q=tx) == MARK_NOTE)
    ok('result: quiz_result is still stable', d.one("select provolatile from pg_proc where oid = to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)')") == 's')
    d.close()

# == cascade ==
def scen_cascade():
    w = world('cascade'); d = w.d
    a, qq = piece(w, 'Cascade')
    ch, tfq, nq, tx, mc = [x['id'] for x in qq]
    t = sent_try(w, a, qq)
    # A sixth question no one answered: a review on Cece's blank answer only.
    p = as_sent(T(d, 'list_quiz(:a)', a=a)); p['questions'].append(tf('Nobody answered.', answer=True)); tsave(w, a, p)
    q6 = [x['id'] for x in T(d, 'list_quiz(:a)', a=a)['questions'] if x['prompt'] == 'Nobody answered.'][0]
    RV(w, t, q6, 'right'); RV(w, t, ch, 'out'); NT(w, t, ch, 'Kept.')
    p = as_sent(T(d, 'list_quiz(:a)', a=a))
    p['questions'] = [x for x in p['questions'] if x['id'] not in (q6, ch)]
    tsave(w, a, p)
    ok('cascade: a removed question with no answer is deleted, its reviews with it',
       d.one('select count(*) from quiz_question where id = :q', q=q6) == 0 and row(w, t, q6) is None)
    ok('cascade: a removed question with answers is archived and keeps its review',
       d.one('select archived_at is not null from quiz_question where id = :q', q=ch) and row(w, t, ch) == ('out', None, 'Kept.', False))
    RV(w, t, nq, 'changed', 1)
    d.run('delete from enrollment where id = :e', e=w.cece)
    ok('cascade: a deleted student\'s reviews go with the try', d.one('select count(*) from quiz_review where attempt_id = :t', t=t) == 0)
    d.close()

# == released ==
def scen_released():
    w = world('released'); d = w.d
    a, qq = piece(w, 'Released')
    t = sent_try(w, a, qq)
    r = T(d, 'mark_quiz_answer(:t, :q, 2, null, null)', t=t, q=qq[3]['id'])
    ok('released: mark_quiz_answer gives a Text answer its points as before', num_eq(r['answer']['given_points'], 2), r)
    e = refused(lambda: T(d, 'mark_quiz_answer(:t, :q, 1, null, null)', t=t, q=qq[0]['id']))
    ok('released: mark_quiz_answer still refuses a Choice answer (not_text)', e and e[1] == 'not_text', e)
    lq = T(d, 'list_quiz(:a)', a=a)
    # The app builds each save from named fields (teacher/quiz-builder.js _payload): no accepted, no for_everyone.
    p = {k: lq['quiz'][k] for k in qs.SETTINGS}
    p['questions'] = [dict({'id': x['id'], 'kind': x['kind'], 'prompt': x['prompt'], 'multiple': x['multiple'], 'points': x['points'],
                            'tag_id': x['tag_id'], 'key': {'answer': x['key']['answer'], 'tolerance': x['key']['tolerance'], 'why': x['key']['why']}},
                           **({'choices': x['choices']} if x['choices'] else {})) for x in lq['questions']]
    r = tsave(w, a, p)
    ok('released: a save of the quiz built as the app builds it is taken', len(r['questions']) == 5)
    st = T(d, 'list_quiz_tries(:a)', a=a)['students']
    ans = [s for s in st if s['enrollment_id'] == w.cece][0]['tries'][0]['answers']
    ok('released: list_quiz_tries\' answers have exactly the keys they had',
       all(set(x) == {'question_id', 'answer', 'saved_at', 'given_points', 'note'} for x in ans), ans[:1])
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    a, qq = piece(w, 'Apply')
    t = sent_try(w, a, qq)
    qr.levels(w, a, w.cece, [3, 2, 4]); qr.confirm(w, a, [(t, qr.M1(qq))]); qr.give_back(w, a, w.cece)
    view_before = qr.R(w, a=a)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only count rows', r == 'ok' and pre and all(x[0].startswith('count: ') for x in pre), pre)
    r = d.file(FPS)
    ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, setup, undo_sql):
        d.run(setup)
        c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(undo_sql)
    defn = d.one("select pg_get_functiondef(to_regprocedure('public.fv_owns_assessment(uuid)'))")
    stops('a relied-on function changed', defn.replace('select exists', 'select  exists'), defn)
    defn = d.one("select pg_get_functiondef(to_regprocedure('public.list_quiz_tries(uuid)'))")
    stops('a patched function changed', defn.replace("'tries', coalesce((", "'tries',  coalesce(("), defn)
    stops('a new name taken with other arguments', 'create function public.set_quiz_accepted(uuid) returns int language sql as $$ select 1 $$',
          'drop function public.set_quiz_accepted(uuid)')
    stops('a column added to quiz_key', 'alter table public.quiz_key add column extra int', 'alter table public.quiz_key drop column extra')
    stops('a quiz_review of another shape', 'create table public.quiz_review (attempt_id uuid)', 'drop table public.quiz_review')
    ok('apply: after the stops the catalog is as it was (but for dropped-column slots)', quiet(differences(cat0, catalog(d.c))) == ([], []),
       quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    cat1 = catalog(d.c)
    gone, came = quiet(differences(cat0, cat1))
    names = ('quiz_review', 'for_everyone', 'accepted', 'quiz_json', 'list_quiz_tries', 'confirm_quiz', 'quiz_result',
             'review_quiz_answer', 'note_quiz_answer', 'set_quiz_question_for_everyone', 'set_quiz_accepted', 'comments on',
             # quiz_review's two foreign keys add the internal triggers on quiz_attempt and quiz_question.
             'internal triggers quiz_attempt', 'internal triggers quiz_question')
    ok('apply: only what the header names changes', all(any(n in l for n in names) for l in gone + came), [l for l in gone + came if not any(n in l for n in names)])
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes (every table, its old columns)', all(rows1[k] == rows0[k] for k in rows0 if k != 'public.fv_idempotency'),
       [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok('apply: the returned view is the same but for a null note and accepted on each question',
       qr.R(w, a=a) == dict(view_before, questions=[dict(x, note=None, accepted=None) for x in view_before['questions']]))
    hdr = {n: m for n, m in listed(text_of(FILE), 'after')}
    ok("apply: every function is the header's md5", all(md5(d, s) == hdr[s] for s in PATCHED + NEW), {s: md5(d, s) for s in PATCHED + NEW})
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
    raw = text_of(FILE)
    ok('apply: plain ASCII, no backslash', all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    # Files to 146 KB have been applied whole (2026111101); this one is sent whole in one apply_migration.
    ok('apply: small enough to send whole (under 64 KB)', len(raw.encode()) < 64000, len(raw.encode()))
    for f in (UNDO, PRE, POST, FPS):
        t_ = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in t_) and '\\' not in t_)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    a, qq = piece(w, 'Undo')
    t = sent_try(w, a, qq)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: PART 1 on a database without the file changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(UNDO)
    ok('undo: the whole file on a database without the file changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    before = {s: md5(d, s) for s in PATCHED}
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    RV(w, t, qq[0]['id'], 'out'); NT(w, t, qq[1]['id'], 'Blank.'); FE(w, qq[2]['id'], 'dropped'); AC(w, qq[0]['id'], [qq[0]['choices'][2]['id']])
    kept = row_checksums(d.c, {'public.quiz_review': ['attempt_id', 'question_id', 'reason', 'points', 'note', 'note_only_me'],
                               'public.quiz_key': ['question_id', 'accepted'], 'public.quiz_question': ['id', 'for_everyone']})
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: PART 1 alone stops until PART 0 has run', r.startswith('STOPPED') and 'PART 0' in r, r)
    r = d.statements(split(part(text_of(UNDO), 0)))
    ok('undo: PART 0 runs', r == 'ok', r)
    ok('undo: PART 0 puts the four back at live\'s md5s', all(md5(d, s) == before[s] for s in PATCHED), {s: md5(d, s) for s in PATCHED})
    ok('undo: PART 0 drops the four new functions', all(md5(d, s) is None for s in NEW))
    ok('undo: PART 0 keeps every row teachers saved', row_checksums(d.c, {'public.quiz_review': ['attempt_id', 'question_id', 'reason', 'points', 'note', 'note_only_me'],
                                                                          'public.quiz_key': ['question_id', 'accepted'], 'public.quiz_question': ['id', 'for_everyone']}) == kept)
    r = d.statements(split(part(text_of(UNDO), 0)))
    ok('undo: PART 0 a second time changes nothing', r == 'ok' and all(md5(d, s) == before[s] for s in PATCHED), r)
    for clear, label in (('delete from public.quiz_review', 'a review'), ('update public.quiz_key set accepted = null', 'an accepted answer'),
                         ('update public.quiz_question set for_everyone = null', 'a dropped question')):
        r = d.statements(split(part(text_of(UNDO), 1)))
        ok('undo: the full removal refuses while %s is kept' % label, r.startswith('STOPPED') and 'Nothing was changed' in r, r)
        d.run(clear)
    r = d.statements(split(part(text_of(UNDO), 1)))
    ok('undo: then the full removal runs', r == 'ok', r)
    ok('undo: the catalog is as before the file (but for dropped-column slots)', quiet(differences(cat0, catalog(d.c))) == ([], []),
       quiet(differences(cat0, catalog(d.c))))
    rows1 = row_checksums(d.c)
    ok('undo: every row as before the file', all(rows1.get(k) == rows0[k] for k in rows0 if k != 'public.fv_idempotency'),
       [k for k in rows0 if rows1.get(k) != rows0[k]])
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and quiet(differences(cat0, catalog(d.c))) == ([], []), r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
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
        fp = {s: md5(d, s) for s in PATCHED + NEW + RELIED}
        a, qq = piece(w, 'Collations')
        mc = qq[4]; ids = [x['id'] for x in mc['choices']]
        r = AC(w, mc['id'], [ids[3], ids[0], ids[2]])
        stored = r['accepted'][0]
        ok('collations %s: a choice answer is sorted byte by byte' % tag, stored == sorted(ids[i] for i in (0, 2, 3)), stored)
        AC(w, mc['id'], [ids[3], ids[0], ids[2]], False)
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and not applied(d), r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok' and applied(d), r)
        seen[tag] = (fp, post)
        d.close()
    ok('collations: the fingerprints are the same under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

SCENARIOS = {'review': scen_review, 'note': scen_note, 'everyone': scen_everyone, 'accepted': scen_accepted, 'confirm': scen_confirm,
             'result': scen_result, 'cascade': scen_cascade, 'released': scen_released, 'apply': scen_apply, 'undo': scen_undo,
             'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
