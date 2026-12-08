"""The last database pieces the quiz question types need: migrations/2026120805_quiz_types_finish.sql on a database
rebuilt from the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check;
sections/2026-12-08-quiz-types-finish.md).

    PGPORT=<port> PGDATABASE=<db> python3 quiz_types_finish.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 quiz_types_finish.py   every scenario below

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here. A
template that already carries the file (this branch's baseline does) is taken back by the undo first. Never against
gradebook-prod: a throwaway PostgreSQL 17 only. The world is quizzes_student.py's (Science 8 with Cece, Dev and Eli
signed in on their cards); the question shapes are quiz_types.py's. parity runs node on shared/calc.js.

  before    without the file, the three faults: a Unit Required question is sent with its unit; a question added
            under a passage after the try started is listed last; a sent Short Answer the key does not take is not in
            quiz_assessing; and a shuffled passage of four questions comes first in about 1 try in 70.
  unit      with the file: the quiz route sends a Unit Required question's body without the unit and with
            unit_hidden, Fractions kept; one with Unit Required and no Fractions is { unit_hidden } alone; Unit Not
            Required, a unit with no rules and a plain number are as before; nothing of the key in the reply; the
            answer typed with the unit is kept; the returned view (shows answers) is the same; a key changed to Unit
            Required hides it at the next read, and back shows it.
  passages  a try started, then a question added under its passage (placed before the passage's first) and one
            under none: listed under the passage, numbered 1 to 6, the try's own questions in their order, as
            quizKeepPassages lists the old reply; the reply is the same each time; quiz_result in the same order;
            a try with no passage and one whose passage is together are listed exactly as before the file.
  shuffle   _quiz_new_order 3000 times, a passage of four questions among four single ones, shuffled: the passage
            comes first about 1 time in 5 (each of the five blocks alike), its questions always together and in their
            order; without Shuffle Questions the order is the one before the file; the stored order of a try started
            before the file is untouched.
  ordering  (also) 3 items over 3,000 new tries: each of the five other orders about 1 time in 5 (drawn again, not
            moved by one, which made one order twice as likely); added whole, mixed again by the seed and #1 to #11.
  perf      get_class_bundle with six quizzes of 40 Short Answers and Numbers With a Unit sent by 30 students: before
            the file, with it and no draft, with every grade a draft, and with every grade a draft and nothing waiting.
  short     (every student is read: a draft, a returned grade, or none) quiz_assessing with a Short Answer: a sent answer the key does not take waits (named); one its Spelling
            takes, one counted as right, one given points, an override, the question dropped or given full points,
            Other Answers Wrong, Not Submitted, Excused, a try not sent, and a Complete/Incomplete piece do not; Count
            As Right and Stop Counting move it and the class's version; a Save that changes the Spelling moves both;
            a capital sigma under Ignore Capitals waits unless typed exactly as the key; a Text answer as before.
  number    quiz_assessing with a Number With a Unit (Unit Required, Missing Unit To Assess): the unit typed, a mixed
            number with it, a fraction with it, outside the tolerance and not a number do not wait; no unit, a number,
            a fraction or a decimal comma within the tolerance with no unit, and another unit wait; Missing Unit Wrong
            and Unit Not Required never wait; Count As Right moves it and the version; one counted with another unit
            does not take it; points given, Doesn't Count and Drop This Question take it out.
  version   the class's version: a key's answer, accepted answers or rules changed move it; Count As Right of an
            answer already counted, and a Save with nothing changed, do not; a student's save and send do not.
  parity    fv_private.quiz_spelled against shared/calc.js's quizSpelled on 32,000 strings and rules (accents, both
            I's, sigmas, every white space JavaScript knows, ligatures, cased scripts): the same text, or null only
            where a capital sigma is lowered; under ICU en-US and C. fv_private.quiz_number_waits against calc.js's
            quizNumberResult on 20,000 answers, bodies and keys (with and without the unit, other units, fractions,
            decimal commas, Within at its edge, answers counted as right, line breaks, sigmas): the same on every one,
            but where a capital sigma makes the server wait.
  race      set_quiz_accepted (the class's lock after the piece and quiz, before the key's row) against confirm_quiz,
            review_quiz_answer, mark_quiz_answer, note_quiz_answer, return_grades, set_quiz_accepted on another
            question and save_quiz changing a key, in both orders, while another session holds the class's lock: both
            save, no deadlock.
  apply     the pre-check gives only its count rows (one of each it counts); each guard stops with the catalog
            unchanged (a changed function, an edit's text missing, a function of a new name already there with
            another body); only the four functions, the eight new ones and the trigger change; no row changes; a
            second run; the post-check; the md5 lists of the file, undo, pre- and post-check agree; plain ASCII, no
            backslash.
  undo      the four functions back at live's md5s, the trigger and the eight new functions gone, no row changed; a
            Unit Required question shows its unit again; a second run; the file applies again.
  collations  ICU en-US and C give the same md5s, post-check rows, unit, passage order and quiz_assessing.
"""
import hashlib, json, os, re, subprocess, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, split, text_of
from catalog import catalog, differences, row_checksums
import quizzes_student as qs
import quiz_types as qt
import quiz_returned as qr
import quiz_bundle_dropped as qb
from quizzes_student import T, A, choice, textq, tf, num, payload, tsave, Q, SV, SD
from quiz_overrides import md5, put_list, tup, without_final, refused

FILE = '../2026120805_quiz_types_finish.sql'
UNDO = 'quiz-types-finish-undo.sql'
PRE = 'quiz-types-finish-live-precheck.sql'
POST = 'quiz-types-finish-live-postcheck.sql'
FILES = (FILE, UNDO, PRE, POST)
CHANGED = ['student_submit._quiz_questions(uuid,jsonb)', 'student_submit._quiz_new_order(uuid)',
           'public.get_class_bundle(uuid,bigint)', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)']
NEW = ['fv_private.quiz_unit_hidden(uuid)', 'fv_private.quiz_spelled(text,jsonb)',
       'fv_private.quiz_short_waits(jsonb,jsonb,jsonb,jsonb)', 'fv_private.quiz_on_paper(double precision)',
       'fv_private.quiz_number_unit(text)', 'fv_private.quiz_number_read(jsonb,jsonb)',
       'fv_private.quiz_number_waits(jsonb,jsonb,jsonb,numeric,jsonb,jsonb)', 'fv_private.quiz_key_touch()']
RELIED = ['public._touch_course_sync_cursor(uuid,text)', 'public._grade_return_lock_first(uuid)',
          'public._grade_return_lock(uuid)', 'public.save_quiz(uuid,jsonb,uuid)',
          'student_submit.quiz(text,uuid,uuid,text,boolean)', 'student_submit.quiz_result(text,uuid,uuid,text)']
TRIGGER = 'course_sync_cursor_quiz_key_gradebook'
SIGMA = chr(931); SMALL_SIGMA = chr(963)

def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def live_md5s(): return [x[1] for x in listed(text_of(FILE), 'replaces')]
def file_md5s(): return [x[1] for x in listed(text_of(FILE), 'after')]
def applied(d): return d.one("select to_regprocedure('fv_private.quiz_key_touch()') is not null")

def world(tag, with_file=True, template=None):
    """quizzes_student.py's world on the template, as live has it (the undo first if the template carries the file);
    then, if asked, this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('qf_' + tag, with_file=False, template=template)
    finally:
        qs.applied = keep
    d = w.d
    d.run('set search_path = public')
    if applied(d):
        r = d.file(UNDO); ok('(setup %s) the template has this file: its undo runs first' % tag, r == 'ok' and not applied(d), r)
    ok('(setup %s) the functions are live\'s' % tag, [md5(d, s) for s in CHANGED] == live_md5s())
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def by_id(r): return {x['id']: x for x in (r.get('questions') or [])}
def ids(r): return [x['id'] for x in r['questions']]
def asm(w, a): return qb.asm(w, a)
def ix(w, e): return qb.ix(w, e)
def version(w): return qb.version(w)
def keep_passages(items):
    """shared/quiz-try-rules.js's quizKeepPassages: each passage's questions together, where the first of them is."""
    of = lambda q: (q.get('passage') or {}).get('id')
    out = []
    for q in items:
        p = of(q)
        if not p: out.append(q)
        elif not any(of(x) == p for x in out): out.extend(x for x in items if of(x) == p)
    return out

# == Number With a Unit ==
def unit_q(required=True, fractions=True, unit='cups', missing='assess', rules=True):
    q = qt.unit()
    q['body'] = dict({'unit': unit}, **({'fractions': True} if fractions else {}))
    q['key'] = {'answer': 2.25}
    if rules: q['key']['rules'] = {'unit_required': required, 'missing_unit': missing}
    return q
def unit_piece(w, title='Units', **quiz):
    a = qt.fresh(w, title)
    qq = tsave(w, a, payload([unit_q(), unit_q(fractions=False, unit='cm'), unit_q(required=False, unit='m'),
                              unit_q(unit='kg', rules=False), num()],
                             **dict(dict(shuffle_questions=False, shuffle_choices=False), **quiz)))['questions']
    return a, qq

def scen_unit():
    w = world('unit'); d = w.d
    a, qq = unit_piece(w, shows='answers')
    r = Q(w, a=a); by = by_id(r)
    ok('unit: Unit Required with Fractions: no unit, unit_hidden, Fractions kept',
       by[qq[0]['id']]['body'] == {'fractions': True, 'unit_hidden': True}, by[qq[0]['id']]['body'])
    ok('unit: Unit Required with no Fractions: unit_hidden alone', by[qq[1]['id']]['body'] == {'unit_hidden': True}, by[qq[1]['id']]['body'])
    ok('unit: Unit Not Required: the unit as before', by[qq[2]['id']]['body'] == {'unit': 'm', 'fractions': True}, by[qq[2]['id']]['body'])
    ok('unit: a unit with no rules: as before', by[qq[3]['id']]['body'] == {'unit': 'kg', 'fractions': True}, by[qq[3]['id']]['body'])
    ok('unit: a plain number carries no body', by[qq[4]['id']]['body'] is None, by[qq[4]['id']])
    b = json.dumps(r)
    ok('unit: nothing of the key in the reply (the hidden units, rules, the right answer)',
       not any(x in b for x in ('cups', '"cm"', 'unit_required', 'missing_unit', 'rules', '2.25')), b[:400])
    s = SV(w, qq[0]['id'], '2 1/4 cups', a=a)
    ok('unit: the answer typed with its unit is kept', s.get('ok') and Q(w, a=a)['answers'][qq[0]['id']] == '2 1/4 cups', s)
    SV(w, qq[1]['id'], '3 cm', a=a)
    assert SD(w, a=a)['ok']
    qr.at_once(w, True)
    t = qr.try_id(d, a, w.cece)
    m = {'earned': 1, 'possible': 6, 'questions': {x['id']: {'earned': 0, 'result': 'wrong'} for x in qq}}
    m['questions'][qq[0]['id']] = {'earned': 1, 'result': 'right'}
    qr.confirm(w, a, [(t, m)]); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    rr = qr.R(w, a=a); by2 = by_id(rr)
    ok('unit: returned (shows answers): the same body, the key\'s number, the answer as typed',
       rr.get('returned') and by2[qq[0]['id']]['body'] == {'fractions': True, 'unit_hidden': True}
       and by2[qq[0]['id']]['answer'] == 2.25 and by2[qq[0]['id']]['your_answer'] == '2 1/4 cups', by2.get(qq[0]['id']))
    d.run("update quiz_key set rules = jsonb_set(rules, '{unit_required}', 'true') where question_id = :q", q=qq[2]['id'])
    ok('unit: Unit Required turned on: hidden at the next read', by_id(Q(w, a=a))[qq[2]['id']]['body'] == {'fractions': True, 'unit_hidden': True})
    d.run("update quiz_key set rules = jsonb_set(rules, '{unit_required}', 'false') where question_id = :q", q=qq[0]['id'])
    ok('unit: and off: shown again', by_id(Q(w, a=a))[qq[0]['id']]['body'] == {'unit': 'cups', 'fractions': True})
    d.close()

def scen_before():
    """Without the file: the unit is sent and the Short Answer is not counted (the passage and shuffle faults are shown
    in their own scenarios, before the file is applied there)."""
    w = world('before', with_file=False); d = w.d
    a, qq = unit_piece(w)
    ok('before: a Unit Required question is sent with its unit', by_id(Q(w, a=a))[qq[0]['id']]['body'] == {'unit': 'cups', 'fractions': True})
    s, sq = short_piece(w, 'Before')
    sent_try(w, w.cece, s, {sq[0]: 'nothing like it'})
    ok('before: a sent Short Answer the key does not take is not in quiz_assessing', waiting(w, s) == [], asm(w, s)['quiz_assessing'])
    d.close()

# == Passages ==
def passage_piece(w, title='Passage', shuffle=False):
    """A, P1, P2 (under the passage), B; not shuffled unless asked."""
    a = qt.fresh(w, title)
    p = qt.passage()
    r = tsave(w, a, payload([tf('A'), qt.under(tf('P1'), p), qt.under(tf('P2'), p), tf('B')], passages=[p],
                            shuffle_questions=shuffle, shuffle_choices=False))
    return a, p, r['questions']
def add_later(w, a):
    """The teacher adds P3 under the passage before P1, and C under none at the end."""
    p = qt.as_read(T(w.d, 'list_quiz(:a)', a=a))
    pid = p['passages'][0]['id']
    p['questions'].insert(1, qt.under(tf('P3'), {'id': pid}))
    p['questions'].append(tf('C'))
    return tsave(w, a, p)['questions']
def prompts(r): return [x['prompt'] for x in r['questions']]

def scen_passages():
    w = world('passages', with_file=False); d = w.d
    a, p, qq = passage_piece(w)
    Q(w, a=a)
    add_later(w, a)
    old = Q(w, a=a)
    ok('passages: before the file, the added passage question is listed last but one', prompts(old) == ['A', 'P1', 'P2', 'B', 'P3', 'C'], prompts(old))
    plain_a = qt.fresh(w, 'No Passage')
    tsave(w, plain_a, payload([tf('X'), tf('Y'), tf('Z')]))
    Q(w, a=plain_a, e=w.dev)
    plain_before = Q(w, a=plain_a, e=w.dev)
    together_a, _, _ = passage_piece(w, 'Together', shuffle=True)
    Q(w, a=together_a, e=w.dev)
    together_before = Q(w, a=together_a, e=w.dev)
    r = d.file(FILE); ok('(setup passages) the file applies', r == 'ok', r)
    new = Q(w, a=a)
    ok('passages: with the file, P3 comes under its passage: A, P1, P2, P3, B, C', prompts(new) == ['A', 'P1', 'P2', 'P3', 'B', 'C'], prompts(new))
    ok('passages: numbered 1 to 6 as listed', [x['number'] for x in new['questions']] == [1, 2, 3, 4, 5, 6])
    ok('passages: as quizKeepPassages lists the reply before the file', ids(new) == [x['id'] for x in keep_passages(old['questions'])])
    ok('passages: the try\'s own questions keep their order', [x for x in prompts(new) if x in ('A', 'P1', 'P2', 'B')] == ['A', 'P1', 'P2', 'B'])
    ok('passages: the same each time', Q(w, a=a) == new)
    ok('passages: a try with no passage is listed exactly as before', Q(w, a=plain_a, e=w.dev) == plain_before)
    ok('passages: a shuffled try whose passage is together is listed exactly as before', Q(w, a=together_a, e=w.dev) == together_before)
    assert SD(w, a=a)['ok']
    t = qr.try_id(d, a, w.cece)
    ok('passages: quiz_result\'s order is the same list', [x['id'] for x in d.one(
        'select student_submit._quiz_questions(:a, question_order) from quiz_attempt where id = :t', a=a, t=t)] == ids(new))
    d.close()

# == Shuffle ==
def block_firsts(d, a, qq, n):
    """How often the passage's block comes first in n new orders, and whether its questions were always together."""
    pq = [x['id'] for x in qq if x.get('passage_id')]
    first = together = 0
    for _ in range(n):
        o = d.one('select student_submit._quiz_new_order(:a)', a=a)['questions']
        at = [o.index(x) for x in pq]
        together += at == list(range(at[0], at[0] + len(pq)))
        first += at[0] == 0
    return first, together

def shuffle_piece(w, title, shuffle=True):
    a = qt.fresh(w, title)
    p = qt.passage()
    r = tsave(w, a, payload([tf('S1'), qt.under(tf('P1'), p), qt.under(tf('P2'), p), qt.under(tf('P3'), p),
                             qt.under(tf('P4'), p), tf('S2'), tf('S3'), tf('S4')], passages=[p],
                            shuffle_questions=shuffle, shuffle_choices=False))
    return a, r['questions']

def scen_shuffle():
    w = world('shuffle', with_file=False); d = w.d
    a, qq = shuffle_piece(w, 'Shuffled')
    still, sq = shuffle_piece(w, 'In Order', shuffle=False)
    before_first, _ = block_firsts(d, a, qq, 1500)
    ok('shuffle: before the file, the passage of four comes first rarely (expected 1 in 70): %d of 1500' % before_first, before_first < 60, before_first)
    in_order = d.one('select student_submit._quiz_new_order(:a)', a=still)['questions']
    Q(w, a=a)
    stored = d.one('select question_order from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.cece)
    r = d.file(FILE); ok('(setup shuffle) the file applies', r == 'ok', r)
    n = 3000
    first, together = block_firsts(d, a, qq, n)
    ok('shuffle: with the file the passage comes first about 1 time in 5: %d of %d' % (first, n), 0.16 * n < first < 0.24 * n, first)
    ok('shuffle: its questions always together and in their order', together == n, together)
    singles = {s: 0 for s in ('S1', 'S2', 'S3', 'S4')}
    byid = {x['id']: x['prompt'] for x in qq}
    for _ in range(n):
        top = byid[d.one('select student_submit._quiz_new_order(:a)', a=a)['questions'][0]]
        if top in singles: singles[top] += 1
    ok('shuffle: each single question comes first about 1 time in 5 too', all(0.16 * n < v < 0.24 * n for v in singles.values()), singles)
    ok('shuffle: without Shuffle Questions, the order before the file', d.one('select student_submit._quiz_new_order(:a)', a=still)['questions'] == in_order
       == [x['id'] for x in sq], in_order)
    ok('shuffle: the stored order of a try started before the file is untouched',
       d.one('select question_order from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.cece) == stored)
    d.close()

# == Ordering ==
def order_q(n):
    ch = [{'id': qs.u4(), 'text': 'Step %d' % (i + 1)} for i in range(n)]
    return {'kind': 'order', 'prompt': 'Put the %d steps in order.' % n, 'points': 1, 'tag_id': None, 'choices': ch,
            'key': {'answer': [c['id'] for c in ch], 'rules': {'score': 'steps'}}}
def order_piece(w, title='Ordering'):
    a = qt.fresh(w, title)
    r = tsave(w, a, payload([order_q(2), order_q(3), order_q(5)], shuffle_questions=False, shuffle_choices=False))
    return a, r['questions']
def keyed(q): return [c['id'] for c in q['choices']]
def mixed(seed, ids):
    """_quiz_questions' mix of items the try's order does not name: by md5(seed || id), as quizItemOrder."""
    return sorted(ids, key=lambda i: hashlib.md5((seed + i).encode()).hexdigest())

def scen_ordering():
    import collections
    w = world('ordering', with_file=False); d = w.d
    a, qq = order_piece(w)
    starts = [d.one('select student_submit._quiz_new_order(:a)', a=a)['choices'] for _ in range(300)]
    right = sum(o[qq[0]['id']] == keyed(qq[0]) for o in starts)
    ok('ordering: before the file, two items start in the right order about half the time: %d of 300' % right, 100 < right < 200, right)
    Q(w, a=a, e=w.eli)
    stored = d.one('select question_order from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.eli)
    r = d.file(FILE); ok('(setup ordering) the file applies', r == 'ok', r)
    for q in qq:
        n = len(q['choices'])
        seen = set(); bad = None
        for _ in range(600 if n == 3 else 300):
            got = d.one('select student_submit._quiz_new_order(:a)', a=a)['choices'][q['id']]
            if got == keyed(q) or sorted(got) != sorted(keyed(q)): bad = got; break
            seen.add(tuple(got))
        ok('ordering: %d items: a new try never starts in the right order, every item there' % n, bad is None, bad)
        if n == 2: ok('ordering: 2 items always start the wrong way round', seen == {tuple(reversed(keyed(q)))}, seen)
        if n == 3: ok('ordering: 3 items start in each of the other five orders', len(seen) == 5, len(seen))
    q3 = qq[1]; c = collections.Counter()
    for _ in range(3000):
        c[tuple(d.one('select student_submit._quiz_new_order(:a)', a=a)['choices'][q3['id']])] += 1
    ok('ordering: 3 items over 3,000 new tries: each of the five other orders 1 time in 5 (0.17 to 0.23)',
       len(c) == 5 and all(0.17 < v / 3000 < 0.23 for v in c.values()), sorted(v / 3000 for v in c.values()))
    # A question the try's order names none of, mixed by the seed: mixed again by the next seeds where the mix is
    # the right order, as quizTryChoices.
    for q in qq:
        ids = keyed(q); hit = 0; bad = None
        for k in range(400):
            seed = 's%d-%d' % (len(ids), k)
            got = [c['id'] for c in by_id({'questions': d.one('select student_submit._quiz_questions(:a, cast(:o as jsonb))', a=a,
                                                             o=json.dumps({'seed': seed, 'questions': []}))})[q['id']]['choices']]
            want = mixed(seed, ids)
            if want == ids:
                hit += 1
                for m in range(1, 12):
                    want = mixed(seed + '#%d' % m, ids)
                    if want != ids: break
                if want == ids: want = ids[1:] + ids[:1]
            if got != want: bad = (seed, got, want); break
        ok('ordering: %d items added whole: the seed\'s mix, mixed again by the next seed where it is the right order (%d of 400), as quizTryChoices'
           % (len(ids), hit), bad is None and (hit > 0 or len(ids) > 3), bad)  # 5 items: 1 seed in 120 is in order
    named = {'seed': 'x', 'questions': [q['id'] for q in qq], 'choices': {q['id']: keyed(q) for q in qq}}
    got = by_id({'questions': d.one('select student_submit._quiz_questions(:a, cast(:o as jsonb))', a=a, o=json.dumps(named))})
    ok('ordering: a try whose order names the items in the right order keeps it', all([c['id'] for c in got[q['id']]['choices']] == keyed(q) for q in qq))
    ok('ordering: the try started before the file keeps its stored order',
       d.one('select question_order from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.eli) == stored)
    d.close()

# == Short Answer in quiz_assessing ==
def short_q(others='assess', answers=('la bibliotheque', 'bibliotheque'), **rules):
    q = qt.short(answers=answers, others=others)
    q['key']['rules'].update(rules)
    return q
def short_piece(w, title, mode='proficiency', qs_=None):
    a = str(T(w.d, "create_assessment(:c, :t, p_score_mode => :m, p_max_points => case when :m = 'points' then 10 end, "
                   "p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", c=w.c, t=title, m=mode, g=list(w.t)))
    r = tsave(w, a, payload(qs_ or [short_q(), short_q(others='wrong'), textq()], shuffle_questions=False, shuffle_choices=False))
    return a, [x['id'] for x in r['questions']]
def sent_try(w, e, a, answers, sent=True, draft=True):
    """A try put in as the owner; with draft, the student's grade on the piece waits as a draft (as after Confirm in a
    class that holds grades until Return). quiz_assessing reads every student, draft or not."""
    t = qb.tried(w, e, a, answers, sent)
    if draft:
        w.d.run('insert into grade_return (enrollment_id, assessment_id, is_draft) values (:e, :a, true) '
                'on conflict (enrollment_id, assessment_id) do update set is_draft = true', e=e, a=a)
    return t
def waiting(w, a):
    got = asm(w, a)['quiz_assessing']
    return sorted(got or [])
def CR(w, q, answer, on=True):
    return T(w.d, 'set_quiz_accepted(:q, cast(:v as jsonb), :on, null)', q=q, v=json.dumps(answer), on=on)

def scen_short():
    w = world('short'); d = w.d
    a, q = short_piece(w, 'Short')
    ce, de, el = ix(w, w.cece), ix(w, w.dev), ix(w, w.eli)
    ok('short: no try, nobody', waiting(w, a) == [])
    tc = sent_try(w, w.cece, a, {q[0]: 'Biblioth' + chr(232) + 'que'})         # the key ignores capitals and spaces, not accents
    td = sent_try(w, w.dev, a, {q[0]: '  La   BIBLIOTHEQUE '})                  # taken: capitals and spaces
    sent_try(w, w.eli, a, {q[0]: 'something else'}, sent=False)                # not sent
    ok('short: Cece\'s answer the key does not take waits; Dev\'s, spelled as the key, does not; Eli has not sent',
       waiting(w, a) == [ce], asm(w, a)['quiz_assessing'])
    v0 = version(w)
    CR(w, q[0], 'Biblioth' + chr(232) + 'que')
    ok('short: Count As Right on Cece\'s answer: she no longer waits, and the class\'s version moved', waiting(w, a) == [] and version(w) > v0, (waiting(w, a), v0, version(w)))
    v1 = version(w)
    CR(w, q[0], 'Biblioth' + chr(232) + 'que', on=False)
    ok('short: Stop Counting: she waits again, and the version moved', waiting(w, a) == [ce] and version(w) > v1)
    p = qt.as_read(T(d, 'list_quiz(:a)', a=a))
    p['questions'][0]['key']['rules']['ignore_accents'] = True
    v2 = version(w); tsave(w, a, p)
    ok('short: a Save that turns on Ignore Accents: the key takes it, and the version moved', waiting(w, a) == [] and version(w) > v2)
    p['questions'][0]['key']['rules']['ignore_accents'] = False; tsave(w, a, p)
    ok('short: turned off again: she waits', waiting(w, a) == [ce])
    for label, fn, undo in (
            ('points given by hand', lambda: qb.MK(w, tc, q[0], 1), lambda: d.run('update quiz_answer set given_points = null where attempt_id = :t', t=tc)),
            ('Doesn\'t Count', lambda: qb.RV(w, tc, q[0], 'out'), lambda: qb.RV(w, tc, q[0], None)),
            ('Count As Right for her', lambda: qb.RV(w, tc, q[0], 'right'), lambda: qb.RV(w, tc, q[0], None)),
            ('Change Points', lambda: qb.RV(w, tc, q[0], 'changed', 1), lambda: qb.RV(w, tc, q[0], None)),
            ('dropped for everyone', lambda: qb.FE(w, q[0], 'dropped'), lambda: qb.FE(w, q[0], None)),
            ('Full Points for everyone', lambda: qb.FE(w, q[0], 'full_points'), lambda: qb.FE(w, q[0], None)),
            ('Not Submitted', lambda: qr.status(w, a, w.cece, 'NS'), lambda: qr.status(w, a, w.cece, None)),
            ('Excused', lambda: qr.status(w, a, w.cece, 'EXC'), lambda: qr.status(w, a, w.cece, None))):
        fn()
        ok('short: %s: she does not wait' % label, waiting(w, a) == [], asm(w, a)['quiz_assessing'])
        undo()
        ok('short: ... taken off, she waits again', waiting(w, a) == [ce])
    qb.NT(w, tc, q[0], 'Look again.')
    ok('short: a note alone does not assess it', waiting(w, a) == [ce])
    d.run("update grade_return set is_draft = false, returned_at = now() where enrollment_id = :e and assessment_id = :a", e=w.cece, a=a)
    ok('short: her grade returned (no draft): still named, as a later edit on this device makes it a draft the device '
       'reads as its own echo and never reloads', waiting(w, a) == [ce])
    d.run('delete from grade_return where enrollment_id = :e and assessment_id = :a', e=w.cece, a=a)
    ok('short: no grade row at all (a first grade typed by hand comes later): named', waiting(w, a) == [ce])
    d.run("insert into grade_return (enrollment_id, assessment_id, is_draft, returned_at) values (:e, :a, false, now())", e=w.cece, a=a)
    d.run("update grade_return set is_draft = true, returned_at = null where enrollment_id = :e and assessment_id = :a", e=w.cece, a=a)
    ok('short: a draft again: she waits', waiting(w, a) == [ce])
    # Other Answers Wrong: an answer the key does not take is wrong, never waiting.
    te = d.one('select id::text from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.eli)
    d.run('delete from quiz_answer where attempt_id = :t', t=te)
    d.run("insert into quiz_answer (attempt_id, question_id, assessment_id, answer) values (:t, :q, :a, '\"nope\"'::jsonb)",
          t=te, q=q[1], a=a)
    d.run('update quiz_attempt set sent_at = now() where id = :t', t=te)
    ok('short: Other Answers Wrong: Eli\'s answer the key does not take does not wait', waiting(w, a) == [ce], asm(w, a)['quiz_assessing'])
    # A Text answer waits as before.
    d.run("insert into quiz_answer (attempt_id, question_id, assessment_id, answer) values (:t, :q, :a, '\"Because.\"'::jsonb)",
          t=td, q=q[2], a=a)
    ok('short: Dev\'s Text answer waits, as before', waiting(w, a) == sorted([ce, de]))
    d.run('delete from grade_return where enrollment_id = :e and assessment_id = :a', e=w.dev, a=a)
    ok('short: a Text answer waits with no draft too, as 2026120507 has it', waiting(w, a) == sorted([ce, de]))
    # A capital sigma under Ignore Capitals: unsure, so it waits, unless typed exactly as the key is.
    # calc.js lowers 'Sa' with a capital sigma to 'sa' with a small one (not a word's end), so it takes Cece's answer;
    # the server cannot be sure of a capital sigma, so she is named: the safe side. Dev typed it exactly as the key.
    g, _ = short_piece(w, 'Greek', qs_=[short_q(answers=(SMALL_SIGMA + 'a',), ignore_spaces=False),
                                         short_q(answers=(SIGMA + 'A',), ignore_spaces=False)])
    gq = [x['id'] for x in T(d, 'list_quiz(:a)', a=g)['questions']]
    sent_try(w, w.cece, g, {gq[0]: SIGMA + 'a'})
    sent_try(w, w.dev, g, {gq[1]: SIGMA + 'A'})
    ok('short: a capital sigma under Ignore Capitals: Cece waits (unsure), Dev typed it exactly as the key: taken',
       waiting(w, g) == [ce], asm(w, g)['quiz_assessing'])
    c, cq = short_piece(w, 'Journal', mode='complete', qs_=[short_q()])
    sent_try(w, w.cece, c, {cq[0]: 'nothing like it'})
    ok('short: a Complete/Incomplete piece never waits', waiting(w, c) == [])
    d.close()

# == Number With a Unit in quiz_assessing ==
def scen_number():
    """quiz_assessing with a Number With a Unit, as calc.js's quizNumberResult waits: Unit Required, Missing Unit To
    Assess, the number right (within the tolerance), the unit not typed or another one."""
    w = world('number'); d = w.d
    a = qt.fresh(w, 'Units Waiting')
    q = [x['id'] for x in tsave(w, a, payload([
        dict(unit_q(), key={'answer': 2.25, 'tolerance': 0.05, 'rules': {'unit_required': True, 'missing_unit': 'assess'}}),
        dict(unit_q(), key={'answer': 2.25, 'rules': {'unit_required': True, 'missing_unit': 'wrong'}}),
        dict(unit_q(), key={'answer': 2.25, 'rules': {'unit_required': False, 'missing_unit': 'assess'}})],
        shuffle_questions=False, shuffle_choices=False))['questions']]
    ce = ix(w, w.cece)
    cases = [('2.25 cups', False, 'with the unit'), (' 2 1/4  Cups. ', False, 'a mixed number with the unit, capitals and a full stop'),
             ('2.25', True, 'no unit'), (2.25, True, 'a number with no unit'), ('9/4', True, 'a fraction, no unit'),
             ('2,3', True, 'within the tolerance (a decimal comma), no unit'), ('2.25 cup', True, 'another unit'),
             ('2.4', False, 'outside the tolerance (wrong, not waiting)'), ('two cups', False, 'not a number'),
             ('9/4 cups', False, 'a fraction with the unit')]
    for typed, want, label in cases:
        d.run('delete from quiz_attempt where assessment_id = :a', a=a)
        t = sent_try(w, w.cece, a, {q[0]: typed, q[1]: '2.25', q[2]: '2.25'})
        ok('number: %s: %s' % (label, 'waits' if want else 'does not wait'), waiting(w, a) == ([ce] if want else []), (typed, asm(w, a)['quiz_assessing']))
    d.run('delete from quiz_attempt where assessment_id = :a', a=a)
    t = sent_try(w, w.cece, a, {q[0]: '2.25'})
    ok('number: Missing Unit Wrong and Unit Not Required: those questions never wait; To Assess does', waiting(w, a) == [ce])
    v0 = version(w)
    CR(w, q[0], '2.25')
    ok('number: Count As Right on "2.25": she no longer waits, and the version moved', waiting(w, a) == [] and version(w) > v0)
    CR(w, q[0], '2.25', on=False)
    CR(w, q[0], '2.25 cup')
    ok('number: "2.25 cup" counted as right does not take "2.25" (another unit): she waits', waiting(w, a) == [ce])
    CR(w, q[0], '2.25 cup', on=False)
    for label, fn, undo in (
            ('points given by hand', lambda: qb.MK(w, t, q[0], 1), lambda: d.run('update quiz_answer set given_points = null where attempt_id = :t', t=t)),
            ('Doesn\'t Count', lambda: qb.RV(w, t, q[0], 'out'), lambda: qb.RV(w, t, q[0], None)),
            ('dropped for everyone', lambda: qb.FE(w, q[0], 'dropped'), lambda: qb.FE(w, q[0], None))):
        fn()
        ok('number: %s: she does not wait' % label, waiting(w, a) == [])
        undo()
    ok('number: ... and waits again', waiting(w, a) == [ce])
    d.run("update grade_return set is_draft = false, returned_at = now() where enrollment_id = :e and assessment_id = :a", e=w.cece, a=a)
    ok('number: her grade returned (no draft): still named', waiting(w, a) == [ce])
    d.run('delete from grade_return where enrollment_id = :e and assessment_id = :a', e=w.cece, a=a)
    ok('number: no grade row at all: named', waiting(w, a) == [ce])
    d.run("insert into grade_return (enrollment_id, assessment_id, is_draft) values (:e, :a, true)", e=w.cece, a=a)
    d.run("update grade_return set is_draft = true, returned_at = null where enrollment_id = :e and assessment_id = :a", e=w.cece, a=a)
    # Numbers no double holds, as Count As Right put in by hand could store them: the read never stops the bundle.
    d.run("update quiz_key set accepted = '[1e-400, 1e400, 5e-324]'::jsonb where question_id = :q", q=q[0])
    ok('number: answers counted as right of 1e-400, 1e400 and 5e-324 read without an error; she still waits',
       waiting(w, a) == [ce], asm(w, a)['quiz_assessing'])
    d.run("update quiz_key set answer = '0'::jsonb, accepted = '[1e-400]'::jsonb where question_id = :q", q=q[0])
    d.run("update quiz_answer set answer = '\"0\"'::jsonb where attempt_id = :t and question_id = :q", t=t, q=q[0])
    ok('number: 1e-400 counted as right reads as 0, as JavaScript reads it, and takes a typed 0 with no unit',
       waiting(w, a) == [], asm(w, a)['quiz_assessing'])
    d.close()

# == perf ==
def scen_perf():
    """get_class_bundle's time with six quizzes of 40 questions (Short Answers and Numbers With a Unit, Unit Required
    and Missing Unit To Assess) sent by 30 students, the review's case: before the file, with it and no grade a draft,
    and with it and every grade a draft (the most it reads). Medians of seven reads."""
    import random, time
    w = world('perf'); d = w.d
    studs = [w.cece, w.dev, w.eli]
    for i in range(27):
        studs.append(T(d, "create_student_and_enroll(:c, :n)", c=w.c, n='S%02d' % i)['enrollment_id'])
    random.seed(1)
    pieces = []
    for z in range(6):
        a = qt.fresh(w, 'Perf %d' % z)
        qs_ = []
        for k in range(40):
            m = k % 4
            if m == 0: qs_.append(qt.short(answers=['la bibliotheque', 'bibliotheque', 'library %d' % k]))
            elif m == 1: qs_.append(dict(unit_q(), key={'answer': 2.25, 'tolerance': 0.05, 'rules': {'unit_required': True, 'missing_unit': 'assess'}}))
            elif m == 2: qs_.append(qt.short(answers=['photosynthesis']))
            else: qs_.append(unit_q(required=False))
        r = tsave(w, a, payload(qs_, shuffle_questions=False, shuffle_choices=False))
        d.run("update quiz_key set accepted = '[\"2.3 cups\", 2.2, \"9/4 c\"]'::jsonb where question_id in "
              "(select id from quiz_question where assessment_id = :a and kind = 'number')", a=a)
        for e in studs:
            ans = {x['id']: random.choice(['La Bibliotheque', 'bibliothek', 'photosynthesis', 'Photo synthesis '])
                   if x['kind'] == 'short' else random.choice(['2.25', '2.25 cups', '2 1/4', '2,3 cup', '9/4 CUPS.', '7'])
                   for x in r['questions']}
            sent_try(w, e, a, ans, draft=False)
        pieces.append(a)
    d.run('analyze')
    def timed():
        ts = []
        for _ in range(7):
            t0 = time.perf_counter(); qb.bundle(w); ts.append(time.perf_counter() - t0)
        return sorted(ts)[3] * 1000
    with_file = timed()
    r = d.file(UNDO); ok('(setup perf) the undo runs', r == 'ok', r)
    before = timed()
    r = d.file(FILE); ok('(setup perf) the file applies again', r == 'ok', r)
    d.run('insert into grade_return (enrollment_id, assessment_id, is_draft) select e, a, true from unnest(cast(:e as uuid[])) e, '
          'unnest(cast(:a as uuid[])) a on conflict (enrollment_id, assessment_id) do update set is_draft = true', e=studs, a=pieces)
    drafts = timed()
    named = sum(len(x.get('quiz_assessing') or []) for x in qb.bundle(w).get('gradebook')['assessments'])
    # The most it reads: every grade a draft and no answer waiting, so every answer is read to the end.
    d.run("""update quiz_answer an set answer = case when q.kind = 'short' then '"bibliotheque"'::jsonb else '"2.25 cups"'::jsonb end
              from quiz_question q where q.id = an.question_id and q.assessment_id = any (cast(:a as uuid[]))""", a=pieces)
    d.run("update quiz_key set answer = '[\"bibliotheque\"]'::jsonb where question_id in (select id from quiz_question "
          "where assessment_id = any (cast(:a as uuid[])) and kind = 'short')", a=pieces)
    none_wait = timed()
    left = sum(len(x.get('quiz_assessing') or []) for x in qb.bundle(w).get('gradebook')['assessments'])
    print('perf: before the file %.1f ms; with it, answers waiting, no draft %.1f ms; every grade a draft %.1f ms (%d named); '
          'every grade a draft and nothing waiting %.1f ms' % (before, with_file, drafts, named, none_wait))
    ok('perf: with the file and answers waiting, under 40 ms (%.1f ms without drafts, %.1f ms with)' % (with_file, drafts),
       with_file < 40 and drafts < 40 and named > 0, (with_file, drafts, named))
    ok('perf: every grade a draft and every answer read to the end, under 150 ms (%.1f ms), nobody named' % none_wait,
       none_wait < 150 and left == 0, (none_wait, left))
    d.close()

# == version ==
def scen_version():
    w = world('version'); d = w.d
    a, q = short_piece(w, 'Version')
    sent_try(w, w.cece, a, {q[0]: 'Livre'})
    v0 = version(w)
    CR(w, q[0], 'Livre'); v1 = version(w)
    ok('version: Count As Right moves it', v1 > v0, (v0, v1))
    CR(w, q[0], 'Livre')
    ok('version: Count As Right of an answer already counted moves nothing', version(w) == v1)
    p = qt.as_read(T(d, 'list_quiz(:a)', a=a)); tsave(w, a, p)
    ok('version: a Save with nothing changed moves nothing', version(w) == v1, (v1, version(w)))
    p['questions'][0]['key']['answer'] = ['la bibliotheque']; tsave(w, a, p); v2 = version(w)
    ok('version: a Save that changes a key\'s answers moves it', v2 > v1, (v1, v2))
    p['questions'][1]['key']['rules']['ignore_caps'] = False; tsave(w, a, p); v3 = version(w)
    ok('version: a Save that changes a key\'s rules moves it', v3 > v2, (v2, v3))
    u = qt.fresh(w, 'Within')
    tsave(w, u, payload([dict(unit_q(), key={'answer': 2.25, 'tolerance': 0, 'rules': {'unit_required': True, 'missing_unit': 'assess'}})],
                        shuffle_questions=False, shuffle_choices=False))
    uq = qt.as_read(T(d, 'list_quiz(:a)', a=u)); uid = uq['questions'][0]['id']
    sent_try(w, w.cece, u, {uid: '2.3'})
    ok('version: 2.3 with no unit, Within 0: wrong, not waiting', waiting(w, u) == [])
    v4 = version(w); uq['questions'][0]['key']['tolerance'] = 0.1; tsave(w, u, uq)
    ok('version: Within changed to 0.1: the version moved and she waits', version(w) > v4 and waiting(w, u) == [ix(w, w.cece)])
    uq = qt.as_read(T(d, 'list_quiz(:a)', a=u)); v5 = version(w); tsave(w, u, uq)
    ok('version: the same Within saved again moves nothing', version(w) == v5)
    d.run("update quiz_answer set answer = '\"2.3 m\"'::jsonb where question_id = :q", q=uid)
    v6 = version(w); uq['questions'][0]['body']['unit'] = 'm'; tsave(w, u, uq)
    ok('version: the unit changed to m: the version moved, and 2.3 m no longer waits', version(w) > v6 and waiting(w, u) == [])
    uq = qt.as_read(T(d, 'list_quiz(:a)', a=u)); v7 = version(w); uq['questions'][0]['prompt'] = 'Reworded?'; tsave(w, u, uq)
    ok('version: the prompt reworded (its body unchanged) moves nothing', version(w) == v7, (v7, version(w)))
    v8 = version(w); uq = qt.as_read(T(d, 'list_quiz(:a)', a=u)); uq['questions'][0]['body'].pop('fractions', None); tsave(w, u, uq)
    ok('version: Fractions turned off moves it', version(w) > v8)
    b, bq = unit_piece(w, 'Student')
    v4 = version(w)
    Q(w, a=b); SV(w, bq[0]['id'], '2 cups', a=b); SV(w, bq[0]['id'], '2.25 cups', a=b); assert SD(w, a=b)['ok']
    ok('version: a student\'s saves and send move nothing', version(w) == v4, (v4, version(w)))
    d.close()

# == parity ==
CASES = os.path.join(HERE, 'quiz_spelled_cases.mjs')
NUMBER_CASES = os.path.join(HERE, 'quiz_number_cases.mjs')
def scen_parity():
    root = os.path.normpath(os.path.join(HERE, '..', '..'))
    out = subprocess.run(['node', CASES, root], capture_output=True, text=True)
    if out.returncode != 0:
        ok('parity: node built the cases from shared/calc.js', False, out.stderr[-300:]); return
    cases = out.stdout
    seen = {}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('parity: FV_ICU_DB and FV_C_DB name the two templates', False); return
        w = world('par_' + tag, template=db); d = w.d
        d.run('create temp table c (j jsonb)'); d.run('insert into c values (cast(:j as jsonb))', j=cases)
        row = d.all("""with x as (select e->>0 as s, e->1 as rules, e->>2 as want, fv_private.quiz_spelled(e->>0, e->1) as got
                                    from c, jsonb_array_elements(c.j) e)
                       select count(*), count(*) filter (where got is null),
                              count(*) filter (where got is not null and got collate "C" is distinct from want collate "C"),
                              count(*) filter (where got is null and (rules->>'ignore_caps') = 'true' and strpos(s, chr(931)) > 0)
                         from x""")[0]
        ok('parity %s: %d cases, none differs from quizSpelled' % (tag, row[0]), row[0] >= 32000 and row[2] == 0, row)
        ok('parity %s: null only where a capital sigma is lowered (%d)' % (tag, row[1]), row[1] == row[3] and row[1] > 0, row)
        seen[tag] = row
        d.close()
    ok('parity: the same counts under ICU en-US and C', seen.get('icu') == seen.get('c'), seen)
    out = subprocess.run(['node', NUMBER_CASES, root], capture_output=True, text=True)
    if out.returncode != 0:
        ok('parity: node built the number cases from shared/calc.js', False, out.stderr[-300:]); return
    seen = {}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        w = world('pan_' + tag, template=db); d = w.d
        d.run('create temp table c (j jsonb)'); d.run('insert into c values (cast(:j as jsonb))', j=out.stdout)
        row = d.all("""with x as (select e->0 as a, e->1 as b, e->2 as k, (e->>3)::boolean as want,
                                          fv_private.quiz_number_waits(e->0, e->1, e->2->'answer', (e->2->>'tolerance')::numeric, e->2->'accepted', e->2->'rules') as got
                                     from c, jsonb_array_elements(c.j) e)
                       select count(*), count(*) filter (where want), count(*) filter (where got <> want),
                              count(*) filter (where got and not want and strpos(a::text || b::text || k::text, chr(931)) > 0)
                         from x""")[0]
        ok('parity %s: %d Number With a Unit cases (%d waiting), quiz_number_waits as quizNumberResult on every one'
           % (tag, row[0], row[1]), row[0] >= 20000 and row[1] > 500 and row[2] == row[3], row)
        seen[tag] = row
        d.close()
    ok('parity: the same number counts under ICU en-US and C', seen.get('icu') == seen.get('c'), seen)

# == race ==
def scen_race():
    """set_quiz_accepted takes the class's lock after the piece and quiz and before the key's row; each other quiz
    writer takes it before its rows too. While another session holds the class's lock, each pair waits and then both
    save, in either order."""
    w = world('race'); d = w.d
    a, q = short_piece(w, 'Race')
    t = sent_try(w, w.cece, a, {q[0]: 'Livre', q[2]: 'Because.'})
    marked = {'earned': 0, 'possible': 5, 'questions': {q[0]: {'earned': 0, 'result': 'waiting'}, q[1]: {'earned': 0, 'result': 'wrong'},
                                                         q[2]: {'earned': 0, 'result': 'waiting'}}}
    accept = ('set_quiz_accepted(:q, cast(:v as jsonb), true, null)', dict(q=q[0], v=json.dumps('Livre')))
    p = qt.as_read(T(d, 'list_quiz(:a)', a=a))
    def changed_save():
        x = json.loads(json.dumps(p)); x['questions'][1]['key']['answer'] = ['livre']
        x['updated_at'] = qs.last_read(d, a)
        return ('save_quiz(:a, cast(:p as jsonb), null)', dict(a=a, p=json.dumps(x)))
    others = {
        'confirm_quiz': lambda: ('confirm_quiz(:a, cast(:m as jsonb), null)', dict(a=a, m=json.dumps([{'attempt_id': t, 'marked': marked}]))),
        'review_quiz_answer': lambda: ("review_quiz_answer(:t, :q, 'right', null, null)", dict(t=t, q=q[2])),
        'mark_quiz_answer': lambda: ('mark_quiz_answer(:t, :q, 2, null, null)', dict(t=t, q=q[2])),
        'note_quiz_answer': lambda: ("note_quiz_answer(:t, :q, 'Say more.', false, null)", dict(t=t, q=q[0])),
        'return_grades': lambda: ('return_grades(:a, cast(:e as uuid[]), null)', dict(a=a, e=[w.cece])),
        'set_quiz_accepted on another question': lambda: ('set_quiz_accepted(:q, cast(:v as jsonb), true, null)', dict(q=q[1], v=json.dumps('Livre'))),
        'save_quiz changing a key': changed_save,
    }
    for name, other in others.items():
        for label in ('after', 'before'):
            d.run('delete from quiz_review'); d.run('update quiz_answer set given_points = null')
            d.run('update quiz_key set accepted = null')
            pair = (accept, other()) if label == 'after' else (other(), accept)
            r = qb.race(w, *pair)
            ok('race: %s %s Count As Right: both save' % (name, label), r == {'first': '', 'second': ''}, r)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    a, qq = unit_piece(w)
    s, sq = short_piece(w, 'Pre')
    sent_try(w, w.cece, s, {sq[0]: SIGMA + 'x'})
    pa, _, _ = passage_piece(w)
    Q(w, a=pa); add_later(w, pa)
    r = d.file(PRE)
    want = [['count: Number With a Unit questions with Unit Required', '2'], ['count: passages', '1'],
            ['count: sent Short Answer answers with no points given and no override', '1'],
            ['count: Short Answer keys or answers with a capital sigma under Ignore Capitals', '1'],
            ['count: tries whose listed order moves a passage question', '1'], ['count: Ordering questions', '0'],
            ['count: sent Number With a Unit answers on Unit Required, Missing Unit To Assess questions', '0']]
    ok('apply: the pre-check gives only its count rows', r == 'ok' and sorted(d.rows) == sorted(want), (r, d.rows))
    for sig in CHANGED:
        defn = d.one("select pg_get_functiondef('%s'::regprocedure)" % sig)
        d.run(defn.replace('$function$\n', '$function$\n    -- changed\n', 1) if 'LANGUAGE sql' in defn
              else defn.replace('begin\n', 'begin\n    -- changed\n', 1))
        cat = catalog(d.c)
        r = d.file(FILE)
        ok('apply: a changed %s stops the file' % sig.split('(')[0], r.startswith('STOPPED') and 'is not the definition' in r, r)
        ok('apply: ... and nothing changed', catalog(d.c) == cat)
        d.run(defn)
    ok('apply: live\'s md5s again', [md5(d, s_) for s_ in CHANGED] == live_md5s())
    d.run("create function fv_private.quiz_spelled(p_text text, p_rules jsonb) returns text language sql as 'select p_text'")
    cat = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a quiz_spelled already there and not the file\'s stops it', r.startswith('STOPPED') and 'is there and is not' in r, r)
    ok('apply: ... and nothing changed', catalog(d.c) == cat)
    d.run('drop function fv_private.quiz_spelled(text,jsonb)')
    text = text_of(FILE).replace("sc.status in ('NS', 'EXC'))) w)$a$", "sc.status in ('NS',  'EXC'))) w)$a$", 1)
    cat = catalog(d.c)
    r = d.statements(split(text))
    ok('apply: an edit whose text is not found stops the file', r.startswith('STOPPED') and 'matches for the text to change' in r, r)
    ok('apply: ... and nothing changed', catalog(d.c) == cat)
    cat = catalog(d.c)
    rows = row_checksums(d.c)
    before = {s_: md5(d, s_) for s_ in RELIED}
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    ok('apply: every function at the header\'s md5s', [md5(d, s_) for s_ in CHANGED + NEW] == file_md5s())
    ok('apply: the functions it relies on are untouched', {s_: md5(d, s_) for s_ in RELIED} == before)
    # The dependency counts move with eight new functions and a trigger (pg_depend's rows for them): counted, not named.
    gone, came = [[l for l in side if not l.startswith(('depends pg_proc |', 'depends pg_trigger |'))]
                  for side in differences(cat, catalog(d.c))]
    names = ('student_submit._quiz_questions(', 'student_submit._quiz_new_order(', 'public.get_class_bundle(',
             'public.set_quiz_accepted(', 'fv_private.quiz_unit_hidden(', 'fv_private.quiz_spelled(',
             'fv_private.quiz_short_waits(', 'fv_private.quiz_key_touch(', 'fv_private.quiz_on_paper(',
             'fv_private.quiz_number_unit(', 'fv_private.quiz_number_read(', 'fv_private.quiz_number_waits(', TRIGGER,
             'course_sync_cursor_quiz_question_body_gradebook')
    ok('apply: only the four functions, the eight new ones and the two triggers changed',
       came and all(any(n in l for n in names) for l in gone + came),
       [l[:140] for l in gone + came if not any(n in l for n in names)])
    ok('apply: no row changed', row_checksums(d.c) == rows)
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and [md5(d, s_) for s_ in CHANGED + NEW] == file_md5s() and row_checksums(d.c) == rows, r)
    r = d.file(POST)
    ok('apply: the post-check is all ok', r == 'ok' and d.rows and all(x[1] == 'ok' for x in d.rows), d.rows)
    ok('apply: the file, undo, pre- and post-check carry the same md5s',
       [x[:2] for x in listed(text_of(PRE), 'precheck')[:4]] == [x[:2] for x in listed(text_of(FILE), 'replaces')] and
       [x[1] for x in listed(text_of(POST), 'postcheck')[:12]] == file_md5s() and
       listed(text_of(UNDO), 'undo') == listed(text_of(FILE), 'replaces') and
       [x[1] for x in listed(text_of(UNDO), 'undo-after')] == live_md5s() and
       [x[1] for x in listed(text_of(PRE), 'precheck')[4:]] == [x[1] for x in listed(text_of(POST), 'postcheck')[12:]] and
       listed(text_of(PRE), 'precheck')[4:] == listed(text_of(FILE), 'relied'))
    for f in FILES:
        t = text_of(f)
        ok('apply: %s is plain ASCII with no backslash' % f, all(ord(c) < 128 for c in t) and '\\' not in t)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo'); d = w.d
    a, qq = unit_piece(w)
    Q(w, a=a)
    s, sq = short_piece(w, 'Undo')
    sent_try(w, w.cece, s, {sq[0]: 'Livre'}); CR(w, sq[0], 'Livre')
    rows = row_checksums(d.c)
    r = d.file(UNDO)
    ok('undo: it runs', r == 'ok', r)
    ok('undo: the four functions back at live\'s md5s', [md5(d, s_) for s_ in CHANGED] == live_md5s())
    ok('undo: the eight new functions and the trigger gone',
       all(d.one("select to_regprocedure('%s') is null" % n) for n in NEW)
       and not d.one("select count(*) from pg_trigger where tgname = :n", n=TRIGGER))
    ok('undo: no row changed', row_checksums(d.c) == rows)
    ok('undo: a Unit Required question shows its unit again', by_id(Q(w, a=a))[qq[0]['id']]['body'] == {'unit': 'cups', 'fractions': True})
    r = d.file(UNDO)
    ok('undo: a second run changes nothing', r == 'ok' and [md5(d, s_) for s_ in CHANGED] == live_md5s() and row_checksums(d.c) == rows, r)
    r = d.file(FILE)
    ok('undo: the file applies again', r == 'ok' and [md5(d, s_) for s_ in CHANGED + NEW] == file_md5s(), r)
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
        pa, _, _ = passage_piece(w)
        Q(w, a=pa)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        a, qq = unit_piece(w)
        unit = by_id(Q(w, a=a))[qq[0]['id']]['body']
        add_later(w, pa)
        order = prompts(Q(w, a=pa))
        s, sq = short_piece(w, 'Collation')
        sent_try(w, w.cece, s, {sq[0]: 'Biblioth' + chr(232) + 'que'}); sent_try(w, w.dev, s, {sq[0]: ' LA  Bibliotheque'})
        seen[tag] = ([md5(d, s_) for s_ in CHANGED + NEW], post, unit, order, waiting(w, s) == [ix(w, w.cece)])
        d.close()
    ok('collations: the same md5s, post-check rows, unit, passage order and quiz_assessing under ICU en-US and C',
       seen['icu'] == seen['c'] and seen['icu'][4], seen)

# == fingerprints ==
def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
    try:
        before = {s_: md5(d, s_) for s_ in CHANGED + RELIED}
        if None in before.values(): sys.exit('not on the template: %s' % before)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s_, before[s_]) for s_ in RELIED])
        text = put_list(text, 'replaces', [tup(s_, before[s_], before[s_]) for s_ in CHANGED])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s_: md5(d, s_) for s_ in CHANGED + NEW + RELIED}
        if any(after[s_] != before[s_] for s_ in RELIED): sys.exit('the file changed a function it relies on')
        text = put_list(text, 'replaces', [tup(s_, before[s_], after[s_]) for s_ in CHANGED])
        text = put_list(text, 'new', [tup(s_, after[s_]) for s_ in NEW])
        text = put_list(text, 'after', [tup(s_, after[s_]) for s_ in CHANGED + NEW])
        open(path, 'w').write(text)
        for fn, name, rows in ((PRE, 'precheck', [(s_, before[s_]) for s_ in CHANGED + RELIED]),
                               (POST, 'postcheck', [(s_, after[s_]) for s_ in CHANGED + NEW + RELIED])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s_, v) for s_, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', [tup(s_, before[s_], after[s_]) for s_ in CHANGED])
        t = put_list(t, 'undo-after', [tup(s_, before[s_]) for s_ in CHANGED])
        open(p, 'w').write(t)
        print('written: %s' % ', '.join('%s %s -> %s' % (s_, before.get(s_, 'new'), after[s_]) for s_ in CHANGED + NEW))
    finally:
        d.close()

SCENARIOS = {'before': scen_before, 'unit': scen_unit, 'passages': scen_passages, 'shuffle': scen_shuffle, 'ordering': scen_ordering, 'short': scen_short, 'number': scen_number,
             'version': scen_version, 'perf': scen_perf, 'parity': scen_parity, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo,
             'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
