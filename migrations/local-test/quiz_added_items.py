"""An item added during a try takes a fair place, and one trim rule for every typed answer:
migrations/2026120702_quiz_added_items.sql on a database rebuilt from the repo and proved equal to the baseline
(scripts/db-rebuild.mjs --check; sections/2026-12-07-quiz-added-items.md). The rules:
docs/decisions/2026-12-07-quiz-added-items-and-trim.md.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_added_items.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 quiz_added_items.py                every scenario below
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser (quizzes_student.py's world makes it so)

The database named by PGDATABASE is only a template, at the baseline (as live has it): every scenario runs on its own
copy, made and dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only. The world is
quizzes_student.py's (Science 8 with Cece, Dev and Eli signed in); the quizzes are quiz_types.py's shapes.

  before   without the file, the bug: an item added to an ordering question after the students started shows last
           for every one of them, where the key has it; a Text answer keeps a no-break space at its ends.
  places   with the file: with nothing added each try sees its own order exactly, choice, matching and ordering; an
           item added to an ordering question, two added to a matching one, keep the named ones in the try's order,
           land at the same place every time the try opens; over 2,000
           seeds an added item lands at each place about as often (each of five places 330 to 470 times), and two
           added items at each pair of places; a question added whole is in md5(seed || id) order, as before; a
           choice added to a choice question still comes last, as before; an order with no seed (before 2026120506)
           is drawn from the order itself, the same each time; the returned view has the same order as the quiz.
  trim     with the file: a Text answer is trimmed of ASCII white space and the no-break spaces 160 and 8239, keeps
           them inside, is bad_answer when nothing else is left, and is 5,000 characters at most after trimming; a
           short answer is trimmed as before.
  apply    the pre-check gives only its count rows (one open try counted); each guard stops with the catalog
           unchanged; only the two functions change; no row changes; a second run; the post-check; the md5 lists of
           the file, undo, pre- and post-check agree; plain ASCII, no backslash.
  undo     both functions back at live's md5s, no row changed; the added item shows last again; a second run; the
           file applies again.
"""
import hashlib, json, os, re, sys, uuid
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of
from catalog import catalog, differences, row_checksums
import quizzes_student as qs
import quiz_types as qt
from quizzes_student import T, S, Q, SV, payload, choice, textq, tsave, u4
from quiz_overrides import md5, put_list, tup, without_final, refused

FILE = '../2026120702_quiz_added_items.sql'
UNDO = 'quiz-added-items-undo.sql'
PRE = 'quiz-added-items-live-precheck.sql'
POST = 'quiz-added-items-live-postcheck.sql'
CHANGED = ['student_submit._quiz_questions(uuid,jsonb)', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)']
RELIED = ['student_submit._quiz_new_order(uuid)', 'student_submit.quiz(text,uuid,uuid,text,boolean)',
          'student_submit.quiz_result(text,uuid,uuid,text)']

def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def live_md5s(): return [x[1] for x in listed(text_of(FILE), 'replaces')]
def file_md5s(): return [x[1] for x in listed(text_of(FILE), 'after')]
def applied(d): return md5(d, CHANGED[0]) == file_md5s()[0]

def world(tag, with_file=True):
    """quizzes_student.py's world on the template as it is (live's functions); then, if asked, this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('qa_' + tag, with_file=False)
    finally:
        qs.applied = keep
    d = w.d
    d.run('set search_path = public')
    ok('(setup %s) the template has live\'s functions, not this file\'s' % tag, [md5(d, s) for s in CHANGED] == live_md5s())
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == The pieces ==
STEPS = ('Arrest', 'Charge laid', 'Trial', 'Sentencing')
def ordering(): return qt.order()
def piece(w, title, questions, **kw):
    a = qt.fresh(w, title)
    return a, tsave(w, a, payload(questions, **dict(dict(shuffle_questions=False, shuffle_choices=False), **kw)))['questions']
def add_items(w, a, qid, texts):
    """The teacher adds items (matches or steps) to one question, at the end, as the Quiz Creator would: an ordering's
    key is its items in order, so each added step is the last; a matching's added matches are extra (no item names
    them). The new ids."""
    p = qt.as_read(T(w.d, 'list_quiz(:a)', a=a))
    q = [x for x in p['questions'] if x['id'] == qid][0]
    new = [{'id': u4(), 'text': t} for t in texts]
    q['choices'] = q['choices'] + new
    if q['kind'] == 'order': q['key']['answer'] = [c['id'] for c in q['choices']]
    tsave(w, a, p)
    return [c['id'] for c in new]
def shown(w, a, qid, e):
    r = Q(w, e=e, a=a)
    assert r['ok'], r
    return [c['id'] for c in [x for x in r['questions'] if x['id'] == qid][0]['choices']]
def try_order(d, a, e, qid):
    return d.one("select question_order->'choices'->:q from quiz_attempt where assessment_id = :a and enrollment_id = :e and sent_at is null",
                 a=a, e=e, q=qid)
def view(d, a, order):
    """_quiz_questions for one order, as the owner: {question id: [choice ids]}."""
    r = d.one('select student_submit._quiz_questions(:a, cast(:o as jsonb))', a=a, o=json.dumps(order))
    r = json.loads(r) if isinstance(r, str) else r
    return {x['id']: [c['id'] for c in (x['choices'] or [])] for x in r}
def h(seed, i): return hashlib.md5((seed + i).encode()).hexdigest()

# == before ==
def scen_before():
    w = world('before', with_file=False); d = w.d
    a, qq = piece(w, 'Before', [ordering()])
    oq = qq[0]['id']
    for e in (w.cece, w.dev, w.eli): Q(w, e=e, a=a)
    new = add_items(w, a, oq, ['Appeal'])[0]
    ok('before: an added step shows last for every student who had started, where the key has it',
       all(shown(w, a, oq, e)[-1] == new for e in (w.cece, w.dev, w.eli)))
    t = qs.textq()
    a2, qq2 = piece(w, 'Before Text', [t])
    Q(w, a=a2)
    SV(w, qq2[0]['id'], '\u00a0Plants grow toward light.\u202f', a=a2)
    ok('before: a Text answer keeps a no-break space at its ends',
       d.one("select answer #>> '{}' from quiz_answer where question_id = :q", q=qq2[0]['id']) == '\u00a0Plants grow toward light.\u202f')
    d.close()

# == places ==
def scen_places():
    w = world('places'); d = w.d
    a, qq = piece(w, 'Places', [ordering(), qt.match(), choice(texts=('Grass', 'Hawk', 'Fox', 'Owl'))])
    oq, mq, cq = (x['id'] for x in qq)
    starters = (w.cece, w.dev, w.eli)
    first = {e: {q: shown(w, a, q, e) for q in (oq, mq, cq)} for e in starters}
    ok('places: with nothing added each try sees its own order exactly',
       all(first[e][q] == try_order(d, a, e, q) for e in starters for q in (oq, mq, cq)), first)
    new_step = add_items(w, a, oq, ['Appeal'])[0]
    new_matches = add_items(w, a, mq, ['Makes proteins', 'Stores waste'])
    new_choice = add_items(w, a, cq, ['Mouse'])[0]
    for e in starters:
        o1, o2 = shown(w, a, oq, e), shown(w, a, oq, e)
        ok('places: the added step is in the ordering, at the same place each time it opens', new_step in o1 and o1 == o2, (o1, o2))
        ok('places: the steps the try named keep its order', [x for x in o1 if x != new_step] == first[e][oq], (o1, first[e][oq]))
        m1 = shown(w, a, mq, e)
        ok('places: the matches the try named keep its order, and both added are in',
           [x for x in m1 if x not in new_matches] == first[e][mq] and set(new_matches) <= set(m1) and m1 == shown(w, a, mq, e), m1)
        ok('places: a choice added to a choice question still comes last, as before', shown(w, a, cq, e) == first[e][cq] + [new_choice])
    # Over many tries: _quiz_questions alone, on orders as _quiz_new_order makes them.
    ids = [c for c in T(d, 'list_quiz(:a)', a=a)['questions'][0]['choices']]
    ids = [c['id'] for c in ids]
    old = ids[:4]
    at = [0] * 5
    pairs = {}
    for n in range(2000):
        seed = str(uuid.UUID(int=n * 7919 + 1, version=4))
        named = sorted(old, key=lambda x: h('n' + seed, x))       # a uniform shuffle of the four, for the try
        got = view(d, a, {'seed': seed, 'questions': [oq], 'choices': {oq: named}})[oq]
        at[got.index(new_step)] += 1
        if [x for x in got if x != new_step] != named: at = None; break
    ok('places: over 2,000 tries the added step lands at each of the five places about as often (330 to 470 each): %s' % at,
       at is not None and all(330 <= x <= 470 for x in at), at)
    m_ids = [c['id'] for c in T(d, 'list_quiz(:a)', a=a)['questions'][1]['choices']]
    m_old = [x for x in m_ids if x not in new_matches]
    for n in range(1200):
        seed = str(uuid.UUID(int=n * 104729 + 3, version=4))
        named = sorted(m_old, key=lambda x: h('m' + seed, x))
        got = view(d, a, {'seed': seed, 'questions': [mq], 'choices': {mq: named}})[mq]
        k = tuple(sorted(got.index(x) for x in new_matches))
        pairs[k] = pairs.get(k, 0) + 1
    ok('places: two added matches land at each pair of the six places (all 15 pairs, 40 to 130 times each of 1,200)',
       len(pairs) == 15 and all(40 <= v <= 130 for v in pairs.values()), pairs)
    seed = str(uuid.uuid4())
    whole = view(d, a, {'seed': seed, 'questions': [cq], 'choices': {cq: shown(w, a, cq, w.cece)}})
    ok('places: a question added whole is mixed by md5(seed || id), as before',
       whole[oq] == sorted(ids, key=lambda x: h(seed, x)) and whole[mq] == sorted(m_ids, key=lambda x: h(seed, x)), whole)
    ok('places: ... and a choice question added whole is in the teacher\'s order, as before',
       view(d, a, {'seed': seed, 'questions': [oq], 'choices': {}})[cq] == [c['id'] for c in qq[2]['choices']] + [new_choice])
    no_seed = {'questions': [oq, mq, cq], 'choices': {oq: old[::-1]}}
    v1, v2 = view(d, a, no_seed), view(d, a, no_seed)
    ok('places: an order with no seed (made before 2026120506) is drawn from the order itself, the same each time',
       v1 == v2 and [x for x in v1[oq] if x != new_step] == old[::-1] and new_step in v1[oq], v1)
    # The returned view reads the same order as the try was answered in.
    seen = {q: shown(w, a, q, w.dev) for q in (oq, mq, cq)}
    ok('places: the try is sent', qs.SD(w, e=w.dev, a=a)['ok'])
    t = d.one('select id from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.dev)
    marked = {'earned': 0, 'possible': 6, 'questions': {q: {'earned': 0, 'result': 'wrong'} for q in (oq, mq, cq)}}
    qt.qr.levels(w, a, w.dev, [2, 2, 2]); qt.qr.confirm(w, a, [(t, marked)]); qt.qr.give_back(w, a, w.dev)
    r = qt.qr.R(w, e=w.dev, a=a)
    by = {x['id']: [c['id'] for c in (x['choices'] or [])] for x in (r.get('questions') or [])}
    ok('places: the returned view shows each question\'s choices in the order the try was answered in',
       r.get('returned') and all(by.get(q) == seen[q] for q in (oq, mq, cq)), (r.get('returned'), by, seen))
    d.close()

# == trim ==
def scen_trim():
    w = world('trim'); d = w.d
    a, qq = piece(w, 'Trim', [textq(), qt.short()])
    tq, sq = qq[0]['id'], qq[1]['id']
    Q(w, a=a)
    def kept(q): return d.one("select answer #>> '{}' from quiz_answer where question_id = :q", q=q)
    def saves(label, q, ans, want):
        r = SV(w, q, ans, a=a)
        if want is None: ok('trim: %s is bad_answer' % label, r.get('error') == 'bad_answer', r)
        else: ok('trim: %s is kept as %r' % (label, want if len(want) < 40 else want[:8] + '...'), r.get('ok') and kept(q) == want, (r, (kept(q) or '')[:40]))
    saves('a Text answer between no-break spaces', tq, '\u00a0 Plants grow toward light. \u202f\n', 'Plants grow toward light.')
    saves('a Text answer with ASCII white space', tq, '\t Plants grow. \r\n', 'Plants grow.')
    saves('a Text answer with a no-break space inside', tq, 'Pourquoi\u00a0?', 'Pourquoi\u00a0?')
    saves('a Text answer of no-break spaces only', tq, '\u00a0\u202f ', None)
    saves('a Text answer of 5,000 characters between no-break spaces', tq, '\u00a0' + 'x' * 5000 + '\u202f', 'x' * 5000)
    saves('a Text answer of 5,001 characters', tq, 'x' * 5001, None)
    saves('another space (an em space) at an end', tq, '\u2003Plants', '\u2003Plants')
    saves('a short answer between no-break spaces, as before', sq, '\u00a0Bibliotheque\u202f', 'Bibliotheque')
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    a, qq = piece(w, 'Apply', [ordering(), textq()])
    Q(w, e=w.dev, a=a)
    add_items(w, a, qq[0]['id'], ['Appeal'])
    SV(w, qq[1]['id'], 'Plants\u00a0', e=w.dev, a=a)
    r = d.statements(split(text_of(PRE)))
    ok('apply: the pre-check gives only its count rows', [x[0] for x in d.rows] == [
        'count: Text answers with a no-break space at an end (kept as they are until saved again)',
        'count: open tries with a matching or ordering question whose order leaves out an item (shown in a new order once)']
       and [x[1] for x in d.rows] == ['1', '1'], (r, d.rows))
    # A guard: a changed function stops the file, and nothing changes.
    defn = d.one("select pg_get_functiondef('%s'::regprocedure)" % CHANGED[0])
    d.run(defn.replace('Numbered 1, 2, ...', 'Numbered 1, 2, 3 ...'))
    cat = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a changed function stops the file', r.startswith('STOPPED') and 'is not the definition' in r, r)
    ok('apply: ... and nothing changed', catalog(d.c) == cat)
    d.run(defn)
    defn = d.one("select pg_get_functiondef('%s'::regprocedure)" % CHANGED[1])
    d.run(defn.replace("'^[[:space:]]+|[[:space:]]+$', '', 'g'));\n        if char_length", "'^[[:space:]]+|[[:space:]]+$', '', 'g') );\n        if char_length"))
    if md5(d, CHANGED[1]) != live_md5s()[1]:
        cat = catalog(d.c)
        r = d.file(FILE)
        ok('apply: a changed quiz_save stops the file', r.startswith('STOPPED') and 'is not the definition' in r, r)
        ok('apply: ... and nothing changed', catalog(d.c) == cat)
    d.run(defn)
    ok('apply: live\'s md5s again', [md5(d, s) for s in CHANGED] == live_md5s())
    cat = catalog(d.c)
    rows = row_checksums(d.c)
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    ok('apply: both functions at the header\'s md5s', [md5(d, s) for s in CHANGED] == file_md5s())
    gone, came = differences(cat, catalog(d.c))
    names = ('student_submit._quiz_questions(p_assessment_id uuid, p_order jsonb) ',
             'student_submit.quiz_save(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_question_id uuid, p_answer jsonb, p_ip_hash text) ')
    ok('apply: only the two functions changed', gone and came and all(any(n in l for n in names) for l in gone + came),
       [l[:120] for l in gone + came if not any(n in l for n in names)])
    ok('apply: no row changed', row_checksums(d.c) == rows)
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and [md5(d, s) for s in CHANGED] == file_md5s() and row_checksums(d.c) == rows, r)
    d.statements(split(text_of(POST)))
    ok('apply: the post-check is all ok', d.rows and all(x[1] == 'ok' for x in d.rows), d.rows)
    ok('apply: the file, undo, pre- and post-check carry the same md5s',
       [x[:2] for x in listed(text_of(PRE), 'precheck')[:2]] == [x[:2] for x in listed(text_of(FILE), 'replaces')] and
       [x[1] for x in listed(text_of(POST), 'postcheck')[:2]] == file_md5s() and
       listed(text_of(UNDO), 'undo') == listed(text_of(FILE), 'replaces') and
       [x[1] for x in listed(text_of(UNDO), 'undo-after')] == live_md5s() and
       [x[1] for x in listed(text_of(PRE), 'precheck')[2:]] == [x[1] for x in listed(text_of(POST), 'postcheck')[2:]])
    for f in (FILE, UNDO, PRE, POST):
        t = text_of(f)
        ok('apply: %s is plain ASCII with no backslash' % f, all(ord(c) < 128 for c in t) and '\\' not in t)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo'); d = w.d
    a, qq = piece(w, 'Undo', [ordering()])
    oq = qq[0]['id']
    for e in (w.cece, w.dev, w.eli): Q(w, e=e, a=a)
    new = add_items(w, a, oq, ['Appeal'])[0]
    rows = row_checksums(d.c)
    r = d.file(UNDO)
    ok('undo: it runs', r == 'ok', r)
    ok('undo: both functions back at live\'s md5s', [md5(d, s) for s in CHANGED] == live_md5s())
    ok('undo: no row changed', row_checksums(d.c) == rows)
    ok('undo: the added step shows last again', all(shown(w, a, oq, e)[-1] == new for e in (w.cece, w.dev, w.eli)))
    r = d.file(UNDO)
    ok('undo: a second run changes nothing', r == 'ok' and [md5(d, s) for s in CHANGED] == live_md5s(), r)
    r = d.file(FILE)
    ok('undo: the file applies again', r == 'ok' and [md5(d, s) for s in CHANGED] == file_md5s(), r)
    d.close()

# == fingerprints ==
def scen_fingerprints():
    d = Db('qa_fp')
    try:
        before = {s: md5(d, s) for s in CHANGED + RELIED}
        if None in before.values(): sys.exit('not on the template: %s' % before)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'replaces', [tup(s, before[s], before[s]) for s in CHANGED])
        text = put_list(text, 'after', [tup(s, '-') for s in CHANGED])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in CHANGED + RELIED}
        if any(after[s] != before[s] for s in RELIED): sys.exit('the file changed a function it relies on')
        text = put_list(text, 'replaces', [tup(s, before[s], after[s]) for s in CHANGED])
        text = put_list(text, 'after', [tup(s, after[s]) for s in CHANGED])
        open(path, 'w').write(text)
        for fn, name, rows in ((PRE, 'precheck', [(s, before[s]) for s in CHANGED + RELIED]),
                               (POST, 'postcheck', [(s, after[s]) for s in CHANGED + RELIED])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', [tup(s, before[s], after[s]) for s in CHANGED])
        t = put_list(t, 'undo-after', [tup(s, before[s]) for s in CHANGED])
        open(p, 'w').write(t)
        print('written: %s' % ', '.join('%s %s -> %s' % (s, before[s], after[s]) for s in CHANGED))
    finally:
        d.close()

SCENARIOS = {'before': scen_before, 'places': scen_places, 'trim': scen_trim, 'apply': scen_apply, 'undo': scen_undo}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
