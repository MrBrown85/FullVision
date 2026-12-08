"""Text Assessed by Level, a level on a confirmed answer and on a returned one: migrations/2026120803_quiz_level.sql
on a database rebuilt from the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check;
sections/2026-12-08-quiz-level.md). The rules: docs/decisions/2026-12-08-quiz-text-by-level.md.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_level.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 quiz_level.py   every scenario below

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here. A
template that already carries the file (this branch's baseline does) is taken back by the undo first. Never against
gradebook-prod: a throwaway PostgreSQL 17 only. The world is quizzes_student.py's (Science 8 with Cece, Dev and Eli
signed in on their cards); the question shapes are quiz_types.py's.

  before    without the file, the bug: confirm_quiz refuses a marking that names a level (bad_marks), and a returned
            answer carries no level.
  confirm   with the file: a level of 1 to 4 with result level and earned 0 on a Text question with descriptors is
            stored as sent; refused (bad_marks, nothing written): a level of 0, 5 or 2.5, a level as text, result
            level with no level, a level with result right or waiting, earned 1 with a level, a level on a Text
            question by points, on a choice, on a question of another quiz; a marking with no level as before (right,
            waiting, out with earned 0; out with earned 1 still refused).
  result    with the file, a returned quiz that shows which were right: the level-assessed answer carries its level,
            no other answer has the key; shows answers the same; shows grade sends no answers; a level changed and
            confirmed again after Return, where grades wait for Return, still reads the returned level until returned
            again, then the new one; a class that returns at once shows the new level at once; while a classmate
            still has to write it (Writes Later) the answers carry no level.
  apply     the pre-check gives only its count row (one question by level counted); each guard stops with the catalog
            unchanged (a changed function, an edit's text missing); only the two functions change; no row changes; a
            second run; the post-check; the md5 lists of the file, undo, pre- and post-check agree; plain ASCII, no
            backslash.
  undo      both functions back at live's md5s, no row changed; a level refused again and a stored one not sent; a
            second run; the file applies again.
  collations  ICU en-US and C give the same md5s, post-check rows and answers.
"""
import json, os, re, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of
from catalog import catalog, differences, row_checksums
import quizzes_student as qs
import quiz_types as qt
import quiz_returned as qr
from quizzes_student import T, choice, textq, payload, tsave, Q, SV, SD, u4
from quiz_overrides import md5, put_list, tup, without_final, refused

FILE = '../2026120803_quiz_level.sql'
UNDO = 'quiz-level-undo.sql'
PRE = 'quiz-level-live-precheck.sql'
POST = 'quiz-level-live-postcheck.sql'
FILES = (FILE, UNDO, PRE, POST)
CHANGED = ['public.confirm_quiz(uuid,jsonb,uuid)', 'student_submit.quiz_result(text,uuid,uuid,text)']
RELIED = ['public.level_quiz_answer(uuid,uuid,integer,uuid)', 'public._grade_copy(uuid,uuid)',
          'student_submit._quiz_questions(uuid,jsonb)', 'student_submit._quiz_window(uuid,uuid,uuid)',
          'student_submit._returned_grade(uuid,uuid)']

def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def live_md5s(): return [x[1] for x in listed(text_of(FILE), 'replaces')]
def file_md5s(): return [x[1] for x in listed(text_of(FILE), 'after')]
def applied(d): return "'level'" in d.one("select pg_get_functiondef('%s'::regprocedure)" % CHANGED[0])

def world(tag, with_file=True, template=None):
    """quizzes_student.py's world on the template, as live has it (the undo first if the template carries the file);
    then, if asked, this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('ql_' + tag, with_file=False, template=template)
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

# == The piece: a Text question by level, one by points, a choice ==
def piece(w, title='Level', **kw):
    a = qt.fresh(w, title)
    qq = tsave(w, a, payload([qt.level(tag=w.t[0]), textq(tag=w.t[1]), choice(tag=w.t[2])],
                             **dict(dict(shuffle_questions=False, shuffle_choices=False), **kw)))['questions']
    return a, qq
def sent(w, a, qq, e=None):
    """e answers all three and sends: the try's id."""
    e = e or w.cece
    Q(w, e=e, a=a)
    SV(w, qq[0]['id'], 'Short sentences build tension.', e=e, a=a)
    SV(w, qq[1]['id'], 'Because of the light.', e=e, a=a)
    SV(w, qq[2]['id'], [qq[2]['choices'][0]['id']], e=e, a=a)
    assert SD(w, e=e, a=a)['ok']
    return qr.try_id(w.d, a, e)
def marking(qq, lv=3, extra=None):
    """What shared/calc.js stores for the try: the level question by its level, the Text one by points, the choice right."""
    m = {'earned': 1, 'possible': 4, 'questions': {
        qq[0]['id']: {'earned': 0, 'result': 'level', 'level': lv},
        qq[1]['id']: {'earned': 0, 'result': 'waiting'},
        qq[2]['id']: {'earned': 1, 'result': 'right'}}}
    if extra: m['questions'][qq[0]['id']] = extra
    return m
def CF(w, a, t, m): return qr.confirm(w, a, [(t, m)])
def stored(w, t): return w.d.one('select marked from quiz_attempt where id = :t', t=t)
def by_id(r): return {x['id']: x for x in (r.get('questions') or [])}

# == before ==
def scen_before():
    w = world('before', with_file=False); d = w.d
    a, qq = piece(w, 'Before', shows='right')
    t = sent(w, a, qq)
    got = refused(lambda: CF(w, a, t, marking(qq)))
    ok('before: confirm_quiz refuses a marking that names a level (bad_marks)', got and got[1] == 'bad_marks', got)
    m = marking(qq); del m['questions'][qq[0]['id']]
    CF(w, a, t, m); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a)
    ok('before: returned, and no answer carries a level', r.get('returned') and not any('level' in x for x in r['questions']), r)
    d.close()

# == confirm ==
def scen_confirm():
    w = world('confirm'); d = w.d
    a, qq = piece(w, 'Confirm')
    t = sent(w, a, qq)
    for lv in (1, 2, 3, 4):
        CF(w, a, t, marking(qq, lv))
        ok('confirm: a level of %d is stored as sent' % lv, stored(w, t) == marking(qq, lv), stored(w, t))
    keep = stored(w, t)
    lq = qq[0]['id']
    other_a, other_q = piece(w, 'Other')
    bad = [('a level of 0', {'earned': 0, 'result': 'level', 'level': 0}),
           ('a level of 5', {'earned': 0, 'result': 'level', 'level': 5}),
           ('a level of 2.5', {'earned': 0, 'result': 'level', 'level': 2.5}),
           ('a level as text', {'earned': 0, 'result': 'level', 'level': '2'}),
           ('a level of null', {'earned': 0, 'result': 'level', 'level': None}),
           ('result level with no level', {'earned': 0, 'result': 'level'}),
           ('a level with result right', {'earned': 0, 'result': 'right', 'level': 3}),
           ('a level with result waiting', {'earned': 0, 'result': 'waiting', 'level': 3}),
           ('earned 1 with a level', {'earned': 1, 'result': 'level', 'level': 3})]
    for label, v in bad:
        got = refused(lambda: CF(w, a, t, marking(qq, extra=v)))
        ok('confirm: refused, %s (bad_marks)' % label, got and got[1] == 'bad_marks' and 'assessed by level' in (got[2] or ''), got)
    m = marking(qq); m['questions'][qq[1]['id']] = {'earned': 0, 'result': 'level', 'level': 2}
    got = refused(lambda: CF(w, a, t, m))
    ok('confirm: refused, a level on a Text question by points', got and got[1] == 'bad_marks', got)
    m = marking(qq); m['questions'][qq[2]['id']] = {'earned': 0, 'result': 'level', 'level': 2}
    got = refused(lambda: CF(w, a, t, m))
    ok('confirm: refused, a level on a choice', got and got[1] == 'bad_marks', got)
    m = marking(qq); m['questions'][other_q[0]['id']] = {'earned': 0, 'result': 'level', 'level': 2}
    got = refused(lambda: CF(w, a, t, m))
    ok('confirm: refused, a level on a question of another quiz', got and got[1] == 'bad_marks', got)
    ok('confirm: nothing refused was written', stored(w, t) == keep)
    for label, v in (('right', {'earned': 3, 'result': 'right'}), ('waiting', {'earned': 0, 'result': 'waiting'}),
                     ('out with earned 0', {'earned': 0, 'result': 'out'})):
        CF(w, a, t, marking(qq, extra=v))
        ok('confirm: a marking with no level, %s, as before' % label, stored(w, t)['questions'][lq] == v)
    got = refused(lambda: CF(w, a, t, marking(qq, extra={'earned': 1, 'result': 'out'})))
    ok('confirm: out with earned 1 still refused', got and got[1] == 'bad_marks', got)
    d.close()

# == result ==
def scen_result():
    w = world('result'); d = w.d
    qr.at_once(w, False)
    for shows in ('right', 'answers'):
        a, qq = piece(w, 'Result ' + shows, shows=shows)
        t = sent(w, a, qq)
        CF(w, a, t, marking(qq, 3)); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
        r = qr.R(w, a=a); by = by_id(r)
        ok('result %s: the level-assessed answer carries its level, 3' % shows, r.get('returned') and by[qq[0]['id']].get('level') == 3, r)
        ok('result %s: no other answer has the key' % shows, 'level' not in by[qq[1]['id']] and 'level' not in by[qq[2]['id']])
        ok('result %s: its result is level and the descriptors come with it' % shows,
           by[qq[0]['id']]['result'] == 'level' and by[qq[0]['id']]['body']['levels'] == qt.LEVELS)
    a, qq = piece(w, 'Grade Only', shows='grade')
    t = sent(w, a, qq)
    CF(w, a, t, marking(qq, 3)); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a)
    ok('result grade: returned, and no answers sent', r.get('returned') and 'questions' not in r, r)
    # Where grades wait for Return: a new level waits with the copy.
    a, qq = piece(w, 'Held', shows='right')
    t = sent(w, a, qq)
    CF(w, a, t, marking(qq, 2)); qr.levels(w, a, w.cece, [2, 2, 2]); qr.give_back(w, a, w.cece)
    ok('result held: returned at Developing (2)', by_id(qr.R(w, a=a))[qq[0]['id']].get('level') == 2)
    CF(w, a, t, marking(qq, 4))
    ok('result held: confirmed again at Extending, the grade waits as a draft', qr.gr(w, a, w.cece) == (True, True), qr.gr(w, a, w.cece))
    ok('result held: ... and the student still reads the returned level, 2', by_id(qr.R(w, a=a))[qq[0]['id']].get('level') == 2)
    qr.give_back(w, a, w.cece)
    ok('result held: returned again, 4', by_id(qr.R(w, a=a))[qq[0]['id']].get('level') == 4)
    # A class that returns at once.
    qr.at_once(w, True)
    a, qq = piece(w, 'At Once', shows='right')
    t = sent(w, a, qq)
    CF(w, a, t, marking(qq, 1)); qr.levels(w, a, w.cece, [1, 2, 2]); qr.give_back(w, a, w.cece)
    CF(w, a, t, marking(qq, 3))
    ok('result at once: a new level shows at once', by_id(qr.R(w, a=a))[qq[0]['id']].get('level') == 3)
    # Writes Later: while a classmate still has to write it, own answers only.
    qr.at_once(w, False)
    a, qq = piece(w, 'Later', shows='right')
    t = sent(w, a, qq)
    T(d, 'set_quiz_write_later(:a, :e, cast(:dy as date), null)', a=a, e=w.dev,
      dy=d.one("select ((now() at time zone public._fv_timezone(c.timezone))::date + 3)::text from course c where c.id = :c", c=w.c))
    CF(w, a, t, marking(qq, 3)); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a)
    ok('result later: the answers wait, and none carries a level', r.get('wait') is True and not any('level' in x for x in r['questions']), r)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    a, qq = piece(w, 'Apply')
    sent(w, a, qq)
    r = d.file(PRE)
    ok('apply: the pre-check gives only its count row, one question by level',
       r == 'ok' and d.rows == [['count: Text questions assessed by level (descriptors in body.levels)', '1']], (r, d.rows))
    for i, sig in enumerate(CHANGED):
        defn = d.one("select pg_get_functiondef('%s'::regprocedure)" % sig)
        d.run(defn.replace('begin\n', 'begin\n    -- changed\n', 1))
        cat = catalog(d.c)
        r = d.file(FILE)
        ok('apply: a changed %s stops the file' % sig.split('(')[0], r.startswith('STOPPED') and 'is not the definition' in r, r)
        ok('apply: ... and nothing changed', catalog(d.c) == cat)
        d.run(defn)
    ok('apply: live\'s md5s again', [md5(d, s) for s in CHANGED] == live_md5s())
    # An edit's text not found: the guard passes (the md5 is in the list as the file's own), the patch stops.
    text = text_of(FILE).replace("'waiting', 'out') then true", "'waiting', 'out')  then true", 1)
    cat = catalog(d.c)
    r = d.statements(split(text))
    ok('apply: an edit whose text is not found stops the file', r.startswith('STOPPED') and 'matches for the text to change' in r, r)
    ok('apply: ... and nothing changed', catalog(d.c) == cat)
    cat = catalog(d.c)
    rows = row_checksums(d.c)
    before = {s: md5(d, s) for s in RELIED}
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    ok('apply: both functions at the header\'s md5s', [md5(d, s) for s in CHANGED] == file_md5s())
    ok('apply: the functions it relies on are untouched', {s: md5(d, s) for s in RELIED} == before)
    gone, came = differences(cat, catalog(d.c))
    names = ('public.confirm_quiz(p_assessment_id uuid, p_marks jsonb, p_idempotency_key uuid) ',
             'student_submit.quiz_result(p_session_token text, p_enrollment_id uuid, p_assessment_id uuid, p_ip_hash text) ')
    ok('apply: only the two functions changed', gone and came and all(any(n in l for n in names) for l in gone + came),
       [l[:120] for l in gone + came if not any(n in l for n in names)])
    ok('apply: no row changed', row_checksums(d.c) == rows)
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and [md5(d, s) for s in CHANGED] == file_md5s() and row_checksums(d.c) == rows, r)
    r = d.file(POST)
    ok('apply: the post-check is all ok', r == 'ok' and d.rows and all(x[1] == 'ok' for x in d.rows), d.rows)
    ok('apply: the file, undo, pre- and post-check carry the same md5s',
       [x[:2] for x in listed(text_of(PRE), 'precheck')[:2]] == [x[:2] for x in listed(text_of(FILE), 'replaces')] and
       [x[1] for x in listed(text_of(POST), 'postcheck')[:2]] == file_md5s() and
       listed(text_of(UNDO), 'undo') == listed(text_of(FILE), 'replaces') and
       [x[1] for x in listed(text_of(UNDO), 'undo-after')] == live_md5s() and
       [x[1] for x in listed(text_of(PRE), 'precheck')[2:]] == [x[1] for x in listed(text_of(POST), 'postcheck')[2:]])
    for f in FILES:
        t = text_of(f)
        ok('apply: %s is plain ASCII with no backslash' % f, all(ord(c) < 128 for c in t) and '\\' not in t)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo'); d = w.d
    qr.at_once(w, True)
    a, qq = piece(w, 'Undo', shows='right')
    t = sent(w, a, qq)
    CF(w, a, t, marking(qq, 3)); qr.levels(w, a, w.cece, [3, 2, 2]); qr.give_back(w, a, w.cece)
    rows = row_checksums(d.c)
    r = d.file(UNDO)
    ok('undo: it runs', r == 'ok', r)
    ok('undo: both functions back at live\'s md5s', [md5(d, s) for s in CHANGED] == live_md5s())
    ok('undo: no row changed', row_checksums(d.c) == rows)
    got = refused(lambda: CF(w, a, t, marking(qq, 2)))
    ok('undo: a level is refused again', got and got[1] == 'bad_marks', got)
    r = qr.R(w, a=a)
    ok('undo: a level already stored is not sent', r.get('returned') and not any('level' in x for x in r['questions']), r)
    r = d.file(UNDO)
    ok('undo: a second run changes nothing', r == 'ok' and [md5(d, s) for s in CHANGED] == live_md5s(), r)
    r = d.file(FILE)
    ok('undo: the file applies again', r == 'ok' and [md5(d, s) for s in CHANGED] == file_md5s(), r)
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
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        qr.at_once(w, True)
        a, qq = piece(w, 'Collation', shows='right')
        t = sent(w, a, qq)
        CF(w, a, t, marking(qq, 4)); qr.levels(w, a, w.cece, [4, 2, 2]); qr.give_back(w, a, w.cece)
        seen[tag] = ([md5(d, s) for s in CHANGED], post, by_id(qr.R(w, a=a))[qq[0]['id']].get('level'))
        d.close()
    ok('collations: the same md5s, post-check rows and answers under ICU en-US and under C',
       seen['icu'] == seen['c'] and seen['icu'][2] == 4, seen)

# == fingerprints ==
def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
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

SCENARIOS = {'before': scen_before, 'confirm': scen_confirm, 'result': scen_result, 'apply': scen_apply, 'undo': scen_undo,
             'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
