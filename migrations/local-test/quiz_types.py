"""Quiz types: migrations/2026120506_quiz_types.sql (T0 of the Quiz Answers Board build, Stage 4) on a database rebuilt
from the repo and proved equal to live (scripts/db-rebuild.mjs --check; sections/2026-12-05-quiz-types.md). The
shapes are docs/decisions/2026-12-05-quiz-type-storage.md. The world, the teacher's quizzes and the student's calls are
quizzes_student.py's, quiz_returned.py's and quiz_overrides.py's.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_types.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 quiz_types.py                every scenario below
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  kinds     save_quiz takes each new kind with its body and rules, and a passage; list_quiz gives them back and a save
            of what it gives back changes nothing; each wrong shape is refused with its question's number (answers by
            position, an id used twice, an Ordering key saved reversed); a picture's id is kept on every kind; a passage
            left out goes, and a question that had answers keeps its row with no passage.
  locked    once answered, a blank, an item to match or a choice cannot be added, removed or given a new id; blanks
            and items may move, and each answer still names its own.
  student   the student's quiz carries body and passage and never the key or its rules; a passage's questions stay
            together and in order when shuffled; matches and ordering items are shuffled even with Shuffle Choices off,
            uniformly, so any can come first; a matching and an ordering question added after a try started show the
            same choices each time, mixed by each try's seed; each new answer shape
            saves, and each wrong one is bad_answer; text on a number only with a unit or Fractions; a short answer is
            200 characters at most; a new answer clears given_level.
  marking   mark_quiz_answer takes a short answer and a number and still refuses a choice; level_quiz_answer gives and
            clears a level on a text answer assessed by level only, refuses the rest, replays its key, and is a
            teacher's only; list_quiz_tries carries given_level; set_quiz_accepted takes a short answer, blanks, a
            matching, an order and a number typed as text, trimmed, and refuses a wrong shape and Text.
  result    a returned view carries body, passage and the accepted answers, and no reply at any stage carries rules.
  released  what the app in teachers' browsers sends still works the same: a save of the four first kinds (list_quiz
            gives the same, with the new fields null), the student's answers to them, Text points; a question a note names,
            left out, is archived (2026120505's rule).
  apply     the fingerprint check returns no rows; the pre-check only count rows; each guard stops with the catalog
            unchanged; only what the header names changes; no row changes; a second run changes nothing; the
            post-check; plain ASCII, no backslash, size.
  undo      PART 0 puts every function back at live's md5 and drops the two new ones, keeping every row; PART 1 alone
            stops until PART 0 has run; the full removal refuses while a new type is kept, then leaves the catalog and
            every row as before; a second run; the file applies again after it.
  collations On ICU en-US and on C: pre-check, apply, second run, post-check, a passage kept together, undo, apply
            again; the same md5s and post-check rows under both.
"""
import hashlib, json, os, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of
from catalog import catalog, differences, row_checksums, table_columns
import quiz_overrides as qo
import quiz_returned as qr
from quizzes_student import T, SV, SD, Q, A, B, SETTINGS, choice, tf, num, textq, payload, tsave, u4
from quiz_overrides import md5, put_list, tup, without_final, part, refused, quiet, AC

FILE = '../2026120506_quiz_types.sql'
UNDO = 'quiz-types-undo.sql'
PRE = 'quiz-types-live-precheck.sql'
POST = 'quiz-types-live-postcheck.sql'
FPS = 'quiz-types-live-fingerprints.sql'
RELIED = ['public.fv_owns_assessment(uuid)', 'public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)',
          'public.list_quiz(uuid)', 'student_submit._session_class(text,uuid)', 'student_submit._quiz_window(uuid,uuid)',
          'student_submit.quiz(text,uuid,uuid,text,boolean)', 'student_submit.quiz_result(text,uuid,uuid,text)']
WHOLE = ['public.save_quiz(uuid,jsonb,uuid)', 'student_submit._quiz_new_order(uuid)']
PATCHED = ['fv_private.quiz_json(uuid)', 'student_submit._quiz_questions(uuid,jsonb)',
           'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)', 'public.mark_quiz_answer(uuid,uuid,numeric,text,uuid)',
           'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)', 'public.list_quiz_tries(uuid)']
REPLACED = WHOLE + PATCHED
LEVEL = 'public.level_quiz_answer(uuid,uuid,integer,uuid)'
HELPER = 'fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)'
NEW = [LEVEL, HELPER]

def applied(d): return d.one("select to_regprocedure('%s') is not null" % LEVEL)

def world(tag, with_file=True, template=None):
    """quiz_overrides.py's world on a template that has G1, as live has it; then this file."""
    w = qo.world('qt_' + tag, with_file=False, template=template)
    ok('(setup %s) the template does not have this file' % tag, not applied(w.d))
    if with_file:
        r = w.d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == The new kinds, as the app will send them ==
SPELLING = {'ignore_caps': True, 'ignore_spaces': True, 'ignore_accents': False}
LEVELS = ['Is beginning to explain.', 'Explains, with growing consistency.', 'Consistently explains.', 'Explains with depth.']
def short(answers=('la bibliotheque', 'bibliotheque'), others='assess', tag=None):
    return {'kind': 'short', 'prompt': 'The French word for library?', 'points': 1, 'tag_id': tag,
            'key': {'answer': list(answers), 'rules': dict(SPELLING, others=others)}}
def blanks(tag=None):
    b1, b2 = u4(), u4()
    return {'kind': 'blanks', 'prompt': 'Fill in the blanks.', 'points': 2, 'tag_id': tag,
            'body': {'parts': ['Plants make food by ', {'id': b1}, ' in their ', {'id': b2}, '.'], 'bank': ['chloroplasts', 'photosynthesis']},
            'key': {'answer': {b1: ['photosynthesis'], b2: ['chloroplasts', 'chloroplast']}, 'rules': dict(SPELLING)}}
def blank_ids(q): return [x['id'] for x in q['body']['parts'] if isinstance(x, dict)]
def match(reuse=False, tag=None):
    ch = [{'id': u4(), 'text': t} for t in ('Holds instructions', 'Releases energy', 'Controls what enters', 'Stores water')]
    items = [{'id': u4(), 'text': t} for t in ('Nucleus', 'Mitochondria', 'Cell membrane')]
    return {'kind': 'match', 'prompt': 'Match each part to its job.', 'points': 3, 'tag_id': tag, 'choices': ch,
            'body': {'items': items, 'reuse': reuse},
            'key': {'answer': {i['id']: c['id'] for i, c in zip(items, ch)}, 'rules': {'score': 'each'}}}
def item_ids(q): return [x['id'] for x in q['body']['items']]
def order(tag=None):
    ch = [{'id': u4(), 'text': t} for t in ('Arrest', 'Charge laid', 'Trial', 'Sentencing')]
    return {'kind': 'order', 'prompt': 'Put the steps in order.', 'points': 2, 'tag_id': tag, 'choices': ch,
            'key': {'answer': [c['id'] for c in ch], 'rules': {'score': 'steps'}}}
def unit(tag=None):
    return {'kind': 'number', 'prompt': 'Three batches of 3/4 cup?', 'points': 1, 'tag_id': tag, 'body': {'unit': 'cups', 'fractions': True},
            'key': {'answer': 2.25, 'rules': {'unit_required': False, 'missing_unit': 'assess'}}}
def level(tag=None):
    return {'kind': 'text', 'prompt': 'How does the author build tension?', 'points': 3, 'tag_id': tag,
            'body': {'long': True, 'levels': list(LEVELS)}, 'key': {'answer': None}}
def passage(title='The Backpack Search'):
    return {'id': u4(), 'title': title, 'text': 'Police stopped a car for speeding and opened a closed backpack.'}
def under(q, p): return dict(q, passage_id=p['id'])

def fresh(w, title, **quiz):
    """A piece of Science 8 with the three competencies and no quiz yet."""
    return str(T(w.d, "create_assessment(:c, :t, p_score_mode => 'proficiency', p_tag_ids => cast(:g as uuid[]), p_is_draft => false)",
                 c=w.c, t=title, g=list(w.t)))
def all_kinds(w):
    """The seven new shapes, three of them under one passage, and the four first kinds; not shuffled."""
    p = passage()
    qq = [short(tag=w.t[0]), blanks(tag=w.t[1]), match(tag=w.t[2]), order(tag=w.t[0]), unit(tag=w.t[1]), level(tag=w.t[2]),
          under(choice(tag=w.t[0]), p), under(tf(tag=w.t[1]), p), under(textq(tag=w.t[2]), p), num(tag=w.t[0])]
    return payload(qq, passages=[p], shuffle_questions=False, shuffle_choices=False)
def as_read(r):
    """A list_quiz answer back into a save, unchanged, with the new fields."""
    r = json.loads(json.dumps(r))
    out = {k: r['quiz'][k] for k in SETTINGS}
    out['passages'] = r['passages']
    out['questions'] = []
    for q in r['questions']:
        x = {k: q[k] for k in ('id', 'kind', 'prompt', 'choices', 'multiple', 'points', 'tag_id', 'body', 'passage_id') if q[k] is not None}
        x['tag_id'] = q['tag_id']
        x['key'] = {k: q['key'][k] for k in ('answer', 'tolerance', 'why', 'rules') if q['key'][k] is not None or k == 'answer'}
        out['questions'].append(x)
    return out
def strip_times(r):
    r = json.loads(json.dumps(r)); r['quiz'].pop('updated_at', None)
    for q in r['questions']: q.pop('updated_at', None); q.pop('created_at', None)
    return r
def bad(fn):
    """(message, detail) of a save that must be refused."""
    x = refused(fn)
    return (x[1], x[2]) if x else None
def LV(w, t, qid, level_, key=None, uid=A):
    return T(w.d, 'level_quiz_answer(:t, :q, cast(:l as integer), cast(:k as uuid))', uid, t=t, q=qid, l=level_, k=key)
def MK(w, t, qid, points, uid=A):
    return T(w.d, 'mark_quiz_answer(:t, :q, :p, null, null)', uid, t=t, q=qid, p=points)
def tries(w, a, e=None):
    e = e or w.cece
    return [s for s in T(w.d, 'list_quiz_tries(:a)', a=a)['students'] if s['enrollment_id'] == e][0]['tries']

# == kinds ==
def scen_kinds():
    w = world('kinds'); d = w.d
    a = fresh(w, 'Kinds')
    p = all_kinds(w)
    r = tsave(w, a, p)
    qq = r['questions']
    ok('kinds: the eleven questions save, in order, of their kinds', [q['kind'] for q in qq] ==
       ['short', 'blanks', 'match', 'order', 'number', 'text', 'choice', 'true_false', 'text', 'number'], [q['kind'] for q in qq])
    ok('kinds: each body comes back as sent', [q['body'] for q in qq] == [x.get('body') for x in p['questions']], [q['body'] for q in qq])
    ok('kinds: each key carries its rules as sent', [q['key']['rules'] for q in qq] == [x['key'].get('rules') for x in p['questions']])
    ok('kinds: the short answers, blanks, matches and order are kept as sent',
       [q['key']['answer'] for q in qq[:4]] == [x['key']['answer'] for x in p['questions'][:4]])
    ok('kinds: matching and ordering keep their choices', all(len(q['choices']) == 4 for q in qq[2:4]))
    ok('kinds: the passage is the quiz\'s, and three questions sit under it',
       r['passages'] == [{'id': p['passages'][0]['id'], 'title': 'The Backpack Search', 'text': p['passages'][0]['text']}]
       and [q['passage_id'] for q in qq].count(p['passages'][0]['id']) == 3, r['passages'])
    before = strip_times(T(d, 'list_quiz(:a)', a=a))
    tsave(w, a, as_read(T(d, 'list_quiz(:a)', a=a)))
    ok('kinds: a save of what list_quiz gives back changes nothing', strip_times(T(d, 'list_quiz(:a)', a=a)) == before)
    ok('kinds: a save with no passages key keeps none (the released app\'s save)',
       tsave(w, a, dict(as_read(T(d, 'list_quiz(:a)', a=a)), passages=[], questions=[short()]))['passages'] == [])
    def refuse(label, n, mutate):
        q = all_kinds(w); mutate(q)
        got = bad(lambda: tsave(w, a, q))
        ok('kinds: refused, %s' % label, got is not None and got[0] == 'bad_quiz' and (n is None or ('Question %d:' % n) in got[1]), got)
    refuse('a short answer with no rules', 1, lambda q: q['questions'][0]['key'].pop('rules'))
    refuse('a short answer with a rule it does not have', 1, lambda q: q['questions'][0]['key']['rules'].update(score='each'))
    refuse('Other Answers neither wrong nor assess', 1, lambda q: q['questions'][0]['key']['rules'].update(others='maybe'))
    refuse('an accepted answer with a space at an end', 1, lambda q: q['questions'][0]['key'].update(answer=['bibliotheque ']))
    refuse('the same accepted answer twice', 1, lambda q: q['questions'][0]['key'].update(answer=['a', 'a']))
    refuse('no accepted answer', 1, lambda q: q['questions'][0]['key'].update(answer=[]))
    refuse('an accepted answer of 201 characters', 1, lambda q: q['questions'][0]['key'].update(answer=['x' * 201]))
    refuse('a body on a short answer', 1, lambda q: q['questions'][0].update(body={'unit': 'm'}))
    refuse('a sentence with no blank', 2, lambda q: q['questions'][1]['body'].update(parts=['No blank here.']))
    refuse('answers for one blank of two', 2, lambda q: q['questions'][1]['key']['answer'].pop(blank_ids(q['questions'][1])[1]))
    refuse('a blank with no answer', 2, lambda q: q['questions'][1]['key']['answer'].update({blank_ids(q['questions'][1])[1]: []}))
    refuse('answers kept by position, not by blank', 2, lambda q: q['questions'][1]['key'].update(answer=[['photosynthesis'], ['chloroplasts']]))
    refuse('a blank with no id', 2, lambda q: q['questions'][1]['body']['parts'].__setitem__(1, None))
    refuse('a blank id used twice', 2, lambda q: q['questions'][1]['body']['parts'].__setitem__(3, q['questions'][1]['body']['parts'][1]))
    refuse('a sentence part that is a number', 2, lambda q: q['questions'][1]['body'].update(parts=['A ', {'id': u4()}, 5]))
    refuse('a sentence that is an object', 2, lambda q: q['questions'][1]['body'].update(parts={'a': 1}))
    refuse('a Word Bank that is not a list', 2, lambda q: q['questions'][1]['body'].update(bank='words'))
    def m_key(q): return q['questions'][2]['key']['answer']
    def m_item(q, i): return item_ids(q['questions'][2])[i]
    refuse('a match that is not one of the choices', 3, lambda q: m_key(q).update({m_item(q, 0): u4()}))
    refuse('a match used twice without Matches Can Repeat', 3, lambda q: m_key(q).update({m_item(q, 1): m_key(q)[m_item(q, 0)]}))
    refuse('a match for two items of three', 3, lambda q: m_key(q).pop(m_item(q, 2)))
    refuse('matches kept by position, not by item', 3, lambda q: q['questions'][2]['key'].update(answer=list(m_key(q).values())))
    refuse('an item with no id', 3, lambda q: q['questions'][2]['body']['items'][0].pop('id'))
    refuse('an item id used twice', 3, lambda q: q['questions'][2]['body']['items'][1].update(id=m_item(q, 0)))
    refuse('an item that is a bare word', 3, lambda q: q['questions'][2]['body']['items'].__setitem__(0, 'Nucleus'))
    refuse('matching with no items', 3, lambda q: q['questions'][2].pop('body'))
    refuse('a match score that is not each or all', 3, lambda q: q['questions'][2]['key']['rules'].update(score='steps'))
    refuse('an order missing an item', 4, lambda q: q['questions'][3]['key']['answer'].pop())
    refuse('an order with an item twice', 4, lambda q: q['questions'][3]['key']['answer'].__setitem__(1, q['questions'][3]['key']['answer'][0]))
    refuse('an order score that is not steps or all', 4, lambda q: q['questions'][3]['key']['rules'].update(score='each'))
    refuse('an order key saved reversed (the items not listed in the right order)', 4,
           lambda q: q['questions'][3]['key'].update(answer=list(reversed(q['questions'][3]['key']['answer']))))
    refuse('an ordering question with no choices', 4, lambda q: q['questions'][3].pop('choices'))
    refuse('a unit of 21 characters', 5, lambda q: q['questions'][4]['body'].update(unit='u' * 21))
    refuse('a number rule of the wrong kind', 5, lambda q: q['questions'][4]['key']['rules'].update(unit_required='yes'))
    refuse('Fractions kept as a rule', 5, lambda q: q['questions'][4]['key']['rules'].update(fractions=True))
    refuse('Fractions false', 5, lambda q: q['questions'][4]['body'].update(fractions=False))
    refuse('Unit Required with no unit', 5, lambda q: q['questions'][4]['body'].pop('unit'))
    refuse('a picture that is not a version-4 UUID', 1, lambda q: q['questions'][0].update(body={'picture': 'p1'}))
    refuse('an empty body', 1, lambda q: q['questions'][0].update(body={}))
    refuse('three descriptors', 6, lambda q: q['questions'][5]['body'].update(levels=LEVELS[:3]))
    refuse('rules on a text question', 6, lambda q: q['questions'][5]['key'].update(rules={'score': 'each'}))
    refuse('choices on a short answer', 1, lambda q: q['questions'][0].update(choices=[{'id': u4(), 'text': 'a'}, {'id': u4(), 'text': 'b'}]))
    refuse('a passage the quiz does not list', 7, lambda q: q['questions'][6].update(passage_id=u4()))
    refuse('a passage with no text', None, lambda q: q['passages'][0].update(text='  '))
    refuse('a passage id that is not a version-4 UUID', None, lambda q: q['passages'][0].update(id='p1'))
    refuse('passages that are not a list', None, lambda q: q.update(passages={}))
    refuse('a body that is a string', 1, lambda q: q['questions'][0].update(body='x'))
    q = all_kinds(w)
    for x in q['questions']: x['body'] = dict(x.get('body') or {}, picture=u4())
    ok('kinds: a picture\'s id is kept on every kind (T6)',
       [x['body']['picture'] for x in tsave(w, a, q)['questions']] == [x['body']['picture'] for x in q['questions']])
    a2 = fresh(w, 'Other')
    theirs = all_kinds(w); tsave(w, a2, theirs)
    q = all_kinds(w); q['passages'] = theirs['passages']
    for x in q['questions']:
        if 'passage_id' in x: x['passage_id'] = theirs['passages'][0]['id']
    got = bad(lambda: tsave(w, a, q))
    ok('kinds: refused, another quiz\'s passage id', got is not None and 'another quiz' in got[1], got)
    ok('kinds: the other quiz\'s passage is untouched', T(d, 'list_quiz(:a)', a=a2)['passages'] == [dict(theirs['passages'][0])])
    # A passage left out goes; an answered question under it is archived with no passage.
    tsave(w, a, all_kinds(w))
    r = T(d, 'list_quiz(:a)', a=a)
    pq = [q for q in r['questions'] if q['passage_id']]
    st = Q(w, a=a); assert st['ok'] and st['can_answer'], st
    ok('student (setup): the choice under the passage takes an answer', SV(w, pq[0]['id'], [pq[0]['choices'][0]['id']], a=a)['ok'])
    SD(w, a=a)
    p2 = as_read(r); p2['passages'] = []; p2['questions'] = [x for x in p2['questions'] if 'passage_id' not in x]
    r2 = tsave(w, a, p2)
    ok('kinds: a passage left out goes', r2['passages'] == [] and d.one('select count(*) from quiz_passage where assessment_id = :a', a=a) == 0)
    ok('kinds: the answered question under it is archived, with no passage',
       [(x['id'], x['passage_id']) for x in r2['archived']] == [(pq[0]['id'], None)], r2['archived'])
    d.close()

# == locked ==
def scen_locked():
    w = world('locked'); d = w.d
    a = fresh(w, 'Locked')
    r = tsave(w, a, payload([blanks(), match(), order()], shuffle_questions=False))
    qq = r['questions']
    Q(w, a=a)
    ok('locked (setup): answers save', SV(w, qq[0]['id'], {blank_ids(qq[0])[0]: 'photosynthesis'}, a=a)['ok'] and
       SV(w, qq[1]['id'], {item_ids(qq[1])[0]: qq[1]['choices'][0]['id']}, a=a)['ok'] and
       SV(w, qq[2]['id'], [c['id'] for c in qq[2]['choices']], a=a)['ok'])
    SD(w, a=a)
    def change(label, mutate, code):
        p = as_read(T(d, 'list_quiz(:a)', a=a)); mutate(p['questions'])
        got = bad(lambda: tsave(w, a, p))
        ok('locked: %s is refused (%s)' % (label, code), got is not None and got[0] == code, got)
    nb = u4()
    change('a blank added', lambda q: (q[0]['body'].update(parts=q[0]['body']['parts'] + [{'id': nb}]),
                                       q[0]['key']['answer'].update({nb: ['x']})), 'choices_locked')
    change('a blank given a new id', lambda q: (q[0]['body']['parts'].__setitem__(1, {'id': nb}),
                                                q[0]['key'].update(answer={nb: ['x'], blank_ids(q[0])[1]: ['y']})), 'choices_locked')
    change('an item to match taken out', lambda q: (q[1]['key']['answer'].pop(q[1]['body']['items'][2]['id']),
                                                    q[1]['body'].update(items=q[1]['body']['items'][:2])), 'choices_locked')
    change('an ordering item taken out', lambda q: (q[2].update(choices=q[2]['choices'][:3]),
                                                    q[2]['key'].update(answer=q[2]['key']['answer'][:3])), 'choices_locked')
    change('the kind', lambda q: q[2].update(kind='choice', key={'answer': [q[2]['choices'][0]['id']]}), 'kind_locked')
    p = as_read(T(d, 'list_quiz(:a)', a=a))
    p['questions'][0]['body']['parts'][0] = 'Green plants make food by '
    p['questions'][0]['key']['answer'][blank_ids(p['questions'][0])[1]] = ['chloroplasts']
    p['questions'][1]['body']['items'][0]['text'] = 'The nucleus'
    ok('locked: the words and the key may still change', tsave(w, a, p)['questions'][0]['body']['parts'][0] == 'Green plants make food by ')
    p = as_read(T(d, 'list_quiz(:a)', a=a))
    parts = p['questions'][0]['body']['parts']
    parts[1], parts[3] = parts[3], parts[1]
    p['questions'][1]['body']['items'].reverse()
    r = tsave(w, a, p)['questions']
    saved = {x[0]: x[1] for x in d.all("select question_id::text, answer from quiz_answer where assessment_id = :a", a=a)}
    ok('locked: blanks and items may move, and each answer still names its own blank and item',
       blank_ids(r[0]) == list(reversed(blank_ids(qq[0]))) and item_ids(r[1]) == list(reversed(item_ids(qq[1])))
       and saved[qq[0]['id']] == {blank_ids(qq[0])[0]: 'photosynthesis'}
       and saved[qq[1]['id']] == {item_ids(qq[1])[0]: qq[1]['choices'][0]['id']}, (r[0]['body'], saved))
    d.close()

# == student ==
def scen_student():
    w = world('student'); d = w.d
    a = fresh(w, 'Student')
    p = all_kinds(w)
    p['shuffle_questions'] = True
    qq = tsave(w, a, p)['questions']
    pid = p['passages'][0]['id']
    under_ = [q['id'] for q in qq if q['passage_id']]
    orders = [d.one('select student_submit._quiz_new_order(:a)', a=a) for _ in range(40)]
    ok('student: a passage\'s questions stay together and in order in every shuffle',
       all(any(o['questions'][i:i + 3] == under_ for i in range(len(o['questions']))) for o in orders))
    ok('student: the questions are shuffled', len({tuple(o['questions']) for o in orders}) > 1)
    ch = {q['id']: [c['id'] for c in q['choices']] for q in qq if q['choices']}
    m, o_, c_ = qq[2]['id'], qq[3]['id'], qq[6]['id']
    ok('student: matches are shuffled with Shuffle Choices off', len({tuple(o['choices'][m]) for o in orders}) > 1)
    ok('student: any match and any ordering item can come first (a uniform shuffle)',
       all({o['choices'][x][0] for o in orders} == set(ch[x]) for x in (m, o_)), [{o['choices'][x][0] for o in orders} for x in (m, o_)])
    ok('student: an ordering is shuffled', len({tuple(o['choices'][o_]) for o in orders}) > 1)
    ok('student: a choice question keeps the teacher\'s order with Shuffle Choices off', all(o['choices'][c_] == ch[c_] for o in orders))
    r = Q(w, a=a)
    ok('student: the quiz opens', r['ok'] and r['can_answer'], r)
    by = {q['id']: q for q in r['questions']}
    ok('student: each question carries body and passage, and nothing else new',
       all(set(q) == {'id', 'number', 'kind', 'prompt', 'points', 'multiple', 'choices', 'body', 'passage'} for q in r['questions']))
    ok('student: the bodies are the teacher\'s', [by[q['id']]['body'] for q in qq] == [q['body'] for q in qq])
    ok('student: a question under the passage carries it, the rest none',
       all((by[q['id']]['passage'] == {'id': pid, 'title': 'The Backpack Search', 'text': p['passages'][0]['text']}) == bool(q['passage_id'])
           and (by[q['id']]['passage'] is None) == (not q['passage_id']) for q in qq))
    blob = json.dumps(r)
    ok('student: no rule and no key reaches the student', not any(x in blob for x in ('ignore_caps', 'score', 'unit_required', '"chloroplast"', 'la bibliotheque')))
    s, b, mq, oq, nq, lv, plain = qq[0], qq[1], qq[2], qq[3], qq[4], qq[5], qq[9]
    cid = [c['id'] for c in mq['choices']]
    oid = [c['id'] for c in oq['choices']]
    bid, iid = blank_ids(b), item_ids(mq)
    def saves(label, q, ans, good):
        x = SV(w, q['id'], ans, a=a)
        ok('student: %s %s' % (label, 'saves' if good else 'is bad_answer'), x['ok'] if good else x.get('error') == 'bad_answer', x)
    saves('a short answer', s, '  Bibliotheque  ', True)
    ok('student: a short answer is trimmed', d.one('select answer #>> \'{}\' from quiz_answer where question_id = :q', q=s['id']) == 'Bibliotheque')
    saves('a short answer between no-break spaces', s, '\u00a0Bibliotheque\u202f\t', True)
    ok('student: no-break spaces at either end are trimmed too, as the Quiz Creator trims',
       d.one('select answer #>> \'{}\' from quiz_answer where question_id = :q', q=s['id']) == 'Bibliotheque')
    saves('a short answer of 200 characters', s, 'x' * 200, True)
    saves('a short answer of 201 characters', s, 'x' * 201, False)
    saves('a list for a short answer', s, ['a'], False)
    saves('a blank filled and one empty', b, {bid[0]: ' photosynthesis ', bid[1]: ''}, True)
    ok('student: a blank is trimmed and one left empty is left out',
       d.one('select answer from quiz_answer where question_id = :q', q=b['id']) == {bid[0]: 'photosynthesis'})
    saves('both blanks empty', b, {bid[0]: '', bid[1]: ' '}, False)
    saves('blanks by position', b, ['photosynthesis', 'chloroplasts'], False)
    saves('a blank that is not the question\'s', b, {u4(): 'photosynthesis'}, False)
    saves('a number in a blank', b, {bid[0]: 'photosynthesis', bid[1]: 3}, False)
    saves('a blank of 201 characters', b, {bid[0]: 'x' * 201}, False)
    saves('a match for one item', mq, {iid[1]: cid[1]}, True)
    saves('no match at all', mq, {}, False)
    saves('a match that is not one of the choices', mq, {iid[0]: u4()}, False)
    saves('a match for an item that is not the question\'s', mq, {u4(): cid[0]}, False)
    saves('matches by position', mq, [cid[0], cid[1], cid[2]], False)
    saves('an order of every item', oq, list(reversed(oid)), True)
    saves('an order missing an item', oq, oid[:3], False)
    saves('an order with an item twice', oq, [oid[0], oid[0], oid[1], oid[2]], False)
    saves('a number as typed with a fraction', nq, '2 1/4 cups', True)
    saves('a number as a number', nq, 2.25, True)
    saves('a number typed as 101 characters', nq, '9' * 101, False)
    saves('text on a number with no unit or Fractions', plain, 'banana', False)
    saves('a number on a number with no unit', plain, 3, True)
    saves('a text answer assessed by level', lv, 'The author slows down.', True)
    d.run('update quiz_answer set given_level = 3, given_points = 1 where question_id = :q', q=lv['id'])
    saves('a new answer to it', lv, 'The author speeds up.', True)
    ok('student: a new answer clears given_level and given_points',
       d.all('select given_level, given_points from quiz_answer where question_id = :q', q=lv['id']) == [[None, None]])
    # Added after the student started: the try's order does not name its choices.
    later = [match(), dict(order(), choices=[{'id': u4(), 'text': 'Step %d' % i} for i in range(1, 7)])]
    later[1]['key']['answer'] = [c['id'] for c in later[1]['choices']]
    Q(w, e=w.dev, a=a)
    p2 = as_read(T(d, 'list_quiz(:a)', a=a)); p2['questions'] += later
    added = tsave(w, a, p2)['questions'][-2:]
    seen = []
    for e in (w.cece, w.dev):
        views = [{x['id']: x for x in Q(w, e=e, a=a)['questions']} for _ in range(2)]
        ok('student: a question added later shows the same choices each time it opens',
           all(views[0][x['id']]['choices'] == views[1][x['id']]['choices'] for x in added))
        seen.append([[c['id'] for c in views[0][x['id']]['choices']] for x in added])
    seeds = [d.one('select question_order->>\'seed\' from quiz_attempt where enrollment_id = :e and assessment_id = :a', e=e, a=a)
             for e in (w.cece, w.dev)]
    ok('student: its matches and items are in the order of md5(the try\'s seed and each id)',
       all(seen[k][i] == sorted((c['id'] for c in added[i]['choices']), key=lambda x: hashlib.md5((seeds[k] + x).encode()).hexdigest())
           for k in (0, 1) for i in (0, 1)), (seeds, seen))
    ok('student: each try mixes them by its own seed', seen[0] != seen[1], seen)
    d.close()

# == marking ==
def sent_kinds(w, title='Marking', e=None, **quiz):
    """A piece of all_kinds, answered by e (short, blanks, match, order, number, level text) and sent: (a, qq, try)."""
    e = e or w.cece
    a = fresh(w, title)
    qq = tsave(w, a, dict(all_kinds(w), **quiz))['questions']
    Q(w, e=e, a=a)
    bid = blank_ids(qq[1])
    SV(w, qq[0]['id'], 'Biblio', e=e, a=a); SV(w, qq[1]['id'], {bid[0]: 'photosynthesis', bid[1]: 'chloroplast'}, e=e, a=a)
    SV(w, qq[2]['id'], {item_ids(qq[2])[0]: qq[2]['choices'][0]['id']}, e=e, a=a)
    SV(w, qq[3]['id'], [c['id'] for c in qq[3]['choices']], e=e, a=a)
    SV(w, qq[4]['id'], '2 1/4', e=e, a=a); SV(w, qq[5]['id'], 'Short sentences.', e=e, a=a)
    SV(w, qq[8]['id'], 'I agree.', e=e, a=a)
    assert SD(w, e=e, a=a)['ok']
    return a, qq, qr.try_id(w.d, a, e)

def scen_marking():
    w = world('marking'); d = w.d
    a, qq, t = sent_kinds(w)
    ok('marking: a short answer is given points by hand', MK(w, t, qq[0]['id'], 1)['answer']['given_points'] == 1)
    ok('marking: a number is given points by hand', MK(w, t, qq[4]['id'], 0.5)['answer']['given_points'] == 0.5)
    got = refused(lambda: MK(w, t, qq[2]['id'], 1))
    ok('marking: a match is not given points by hand (not_text)', got and got[1] == 'not_text', got)
    got = refused(lambda: MK(w, t, qq[6]['id'], 1))
    ok('marking: nor a choice', got and got[1] == 'not_text', got)
    lv, plain = qq[5]['id'], qq[8]['id']
    r = LV(w, t, lv, 3)
    ok('marking: a level is given', r == {'answer': {'attempt_id': t, 'question_id': lv, 'given_level': 3}}, r)
    ans = {x['question_id']: x for x in tries(w, a)[0]['answers']}
    ok('marking: list_quiz_tries carries given_level on every answer',
       ans[lv]['given_level'] == 3 and all('given_level' in x for x in ans.values()) and ans[qq[0]['id']]['given_level'] is None)
    ok('marking: null clears it', LV(w, t, lv, None)['answer']['given_level'] is None)
    for label, args, code in (('a level of 5', (t, lv, 5), 'bad_level'), ('a level of 0', (t, lv, 0), 'bad_level'),
                              ('a text answer assessed by points', (t, plain, 2), 'not_level'),
                              ('a short answer', (t, qq[0]['id'], 2), 'not_level')):
        got = refused(lambda: LV(w, *args))
        ok('marking: level_quiz_answer refuses %s (%s)' % (label, code), got and got[1] == code, got)
    got = refused(lambda: LV(w, t, lv, 2, uid=B))
    ok('marking: another teacher is refused (not found)', got and got[1] == 'not found', got)
    Q(w, e=w.dev, a=a); SV(w, qq[5]['id'], 'Draft.', e=w.dev, a=a)
    open_t = d.one('select id::text from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=w.dev)
    got = refused(lambda: LV(w, open_t, lv, 2))
    ok('marking: an unsent try is refused (not_sent)', got and got[1] == 'not_sent', got)
    k = u4()
    LV(w, t, lv, 2, key=k); d.run('update quiz_answer set given_level = 4 where attempt_id = :t and question_id = :q', t=t, q=lv)
    ok('marking: the same key again replays the first answer', LV(w, t, lv, 1, key=k)['answer']['given_level'] == 2
       and d.one('select given_level from quiz_answer where attempt_id = :t and question_id = :q', t=t, q=lv) == 4)
    got = refused(lambda: d.role('anon', "select level_quiz_answer('%s', '%s', 2)" % (t, lv)))
    ok('marking: a visitor may not run it', got is not None, got)
    ok('marking: a short answer is counted as right', AC(w, qq[0]['id'], 'Biblio')['accepted'] == ['Biblio'])
    got = refused(lambda: AC(w, qq[0]['id'], 'x' * 201))
    ok('marking: one of 201 characters is refused', got and got[1] == 'bad_answer', got)
    ok('marking: a short answer counted as right is trimmed', AC(w, qq[0]['id'], ' Bib ')['accepted'] == ['Biblio', 'Bib'])
    bid, iid = blank_ids(qq[1]), item_ids(qq[2])
    ok('marking: blanks are counted as right, by blank, trimmed',
       AC(w, qq[1]['id'], {bid[0]: 'photosynthesis ', bid[1]: 'chloroplast'})['accepted'] == [{bid[0]: 'photosynthesis', bid[1]: 'chloroplast'}])
    ok('marking: matches are counted as right', AC(w, qq[2]['id'], {iid[0]: qq[2]['choices'][0]['id']})['accepted']
       == [{iid[0]: qq[2]['choices'][0]['id']}])
    o = [c['id'] for c in reversed(qq[3]['choices'])]
    ok('marking: an order is counted as right', AC(w, qq[3]['id'], o)['accepted'] == [o])
    ok('marking: a number with a unit typed as text is counted as right', AC(w, qq[4]['id'], '2 1/4 cups')['accepted'] == ['2 1/4 cups'])
    for label, qi, ans in (('an order missing an item', 3, o[:3]), ('a blank that is not the question\'s', 1, {u4(): 'x'}),
                           ('text on a number with no unit', 9, 'three')):
        got = refused(lambda: AC(w, qq[qi]['id'], ans))
        ok('marking: Count As Right refuses %s (bad_answer)' % label, got and got[1] == 'bad_answer', got)
    got = refused(lambda: AC(w, qq[5]['id'], 'x'))
    ok('marking: Count As Right is not offered on text', got and got[1] == 'not_offered', got)
    ok('marking: a number is still counted as right', AC(w, qq[9]['id'], 3)['accepted'] == [3])
    ok('marking: list_quiz carries the short answer\'s accepted answers and rules',
       [x for x in T(d, 'list_quiz(:a)', a=a)['questions'] if x['id'] == qq[0]['id']][0]['key']['accepted'] == ['Biblio', 'Bib'])
    d.close()

# == result ==
def scen_result():
    w = world('result'); d = w.d
    a, qq, t = sent_kinds(w, 'Result', shows='answers')
    marked = {'earned': 0, 'possible': 18, 'questions': {q['id']: {'earned': 0, 'result': 'wrong'} for q in qq}}
    qr.levels(w, a, w.cece, [2, 2, 2]); qr.confirm(w, a, [(t, marked)]); qr.give_back(w, a, w.cece)
    r = qr.R(w, a=a)
    by = {q['id']: q for q in r['questions']}
    ok('result: returned, with every question', r['returned'] and len(r['questions']) == 10, r.get('returned'))
    ok('result: the short answer\'s accepted answers are its answer', by[qq[0]['id']]['answer'] == ['la bibliotheque', 'bibliotheque'])
    bid = blank_ids(qq[1])
    ok('result: the blanks\' body and answers come back', by[qq[1]['id']]['body'] == qq[1]['body']
       and by[qq[1]['id']]['answer'] == {bid[0]: ['photosynthesis'], bid[1]: ['chloroplasts', 'chloroplast']})
    ok('result: a question under the passage carries it', by[qq[6]['id']]['passage']['title'] == 'The Backpack Search')
    ok('result: your answer is as sent', by[qq[4]['id']]['your_answer'] == '2 1/4')
    seen = [json.dumps(x) for x in (r, Q(w, a=a), T(d, 'list_quiz_tries(:a)', a=a))]
    ok('result: no student reply carries rules', not any(k in seen[0] or k in seen[1] for k in ('ignore_caps', 'unit_required', '"score"')))
    d.close()

# == released ==
def scen_released():
    w = world('released', with_file=False); d = w.d
    a, qq = qo.piece(w, 'Released')
    def answers(e):
        Q(w, e=e, a=a)
        return [SV(w, qq[0]['id'], [qq[0]['choices'][1]['id']], e=e, a=a).get('ok'), SV(w, qq[1]['id'], True, e=e, a=a).get('ok'),
                SV(w, qq[2]['id'], 3.5, e=e, a=a).get('ok'), SV(w, qq[2]['id'], '3.5', e=e, a=a).get('error'),
                SV(w, qq[3]['id'], 'x' * 5000, e=e, a=a).get('ok'), SV(w, qq[3]['id'], 'x' * 5001, e=e, a=a).get('error'),
                SV(w, qq[4]['id'], [c['id'] for c in qq[4]['choices'][:2]], e=e, a=a).get('ok')]
    old = answers(w.cece)
    before = strip_times(T(d, 'list_quiz(:a)', a=a))
    r = d.file(FILE); ok('released: the file applies', r == 'ok', r)
    after = strip_times(T(d, 'list_quiz(:a)', a=a))
    ok('released: list_quiz is as before, with body, passage_id and rules null and no passages', after['passages'] == []
       and [dict((k, v) for k, v in q.items() if k not in ('body', 'passage_id')) for q in after['questions']]
       == [dict(q, key=dict(q['key'], rules=None)) for q in before['questions']]
       and all(q['body'] is None and q['passage_id'] is None for q in after['questions']))
    r = qo.settings(w, a, shows='right')
    ok('released: a save as the released app builds it (no passages, no body, no rules) saves', r['quiz']['shows'] == 'right')
    new = answers(w.dev)
    ok('released: the student\'s answers to the four first kinds are taken and refused as before (a number typed as text too)',
       old == new and old[3] == 'bad_answer', (old, new))
    SD(w, e=w.dev, a=a)
    t = qr.try_id(d, a, w.dev)
    ok('released: Text points as before', MK(w, t, qq[3]['id'], 2)['answer']['given_points'] == 2)
    # 2026120505's rule, kept in the whole save_quiz: a note the student was given keeps its question.
    d.run('delete from quiz_answer where question_id = :q', q=qq[1]['id'])
    T(d, 'note_quiz_answer(:t, :q, :n, false, null)', t=t, q=qq[1]['id'], n='On the one left blank.')
    p = as_read(T(d, 'list_quiz(:a)', a=a)); p['questions'] = [x for x in p['questions'] if x['id'] != qq[1]['id']]
    tsave(w, a, p)
    ok('released: a question with a note and no answer, left out of the quiz, is archived, not deleted',
       d.one('select archived_at is not null from quiz_question where id = :q', q=qq[1]['id']) is True)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    a, qq = qo.piece(w, 'Before')
    qr.answer_all(w, a, qq)
    r = d.file(FPS)
    ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only count rows', r == 'ok' and pre and all(x[0].startswith('count: ') for x in pre), pre)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, setup, undo_sql):
        d.run(setup); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(undo_sql)
    for sig, find in (('public.list_quiz(uuid)', 'return fv_private'), ('public.save_quiz(uuid,jsonb,uuid)', '_made     int;'),
                      ('public.list_quiz_tries(uuid)', 'begin')):
        defn = d.one("select pg_get_functiondef(to_regprocedure(:s))", s=sig)
        assert defn.count(find) == 1, (sig, find)
        stops('%s changed' % sig, defn.replace(find, find.replace(' ', '  ', 1) if ' ' in find else find + ' ', 1), defn)
    stops('a column added to quiz_answer', 'alter table public.quiz_answer add column extra int', 'alter table public.quiz_answer drop column extra')
    stops('a function named level_quiz_answer elsewhere', 'create function student_submit.level_quiz_answer() returns int language sql as $$ select 1 $$',
          'drop function student_submit.level_quiz_answer()')
    ok('apply: after the stops the catalog is as it was (but for dropped-column slots)', quiet(differences(cat0, catalog(d.c))) == ([], []),
       quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = quiet(differences(cat0, catalog(d.c)))
    names = ('save_quiz', '_quiz_new_order', 'quiz_json', '_quiz_questions', 'quiz_save', 'mark_quiz_answer', 'set_quiz_accepted',
             'list_quiz_tries', 'level_quiz_answer', 'quiz_answer_of', 'quiz_passage', 'quiz_question', 'quiz_key', 'quiz_answer', 'pgrst',
             'internal triggers quiz |', 'comments on pg_class |')
    ok('apply: only what the header names changes', came and all(any(n in l for n in names) for l in gone + came),
       [l for l in gone + came if not any(n in l for n in names)])
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes (every table, its columns)', all(rows1[k] == rows0[k] for k in rows0 if k != 'public.fv_idempotency'),
       [k for k in rows0 if rows1.get(k) != rows0[k]])
    text = text_of(FILE)
    ok('apply: each function is the md5 the file and the post-check carry',
       all(md5(d, s) in text and md5(d, s) in text_of(POST) for s in REPLACED + NEW), {s: md5(d, s) for s in REPLACED + NEW})
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
    for f in (FILE, UNDO, PRE, POST, FPS):
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    ok('apply: small enough to send whole', len(text.encode()) < 64000, len(text.encode()))
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    md0 = {s: md5(d, s) for s in REPLACED}
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    full = text_of(UNDO)
    r = d.statements(split(part(full, 1)))
    ok('undo: PART 1 alone stops until PART 0 has run', r.startswith('STOPPED') and 'PART 0' in r, r)
    a = fresh(w, 'Kept'); tsave(w, a, all_kinds(w))
    rows1 = row_checksums(d.c)
    r = d.statements(split(part(full, 0))); ok('undo: PART 0 runs', r == 'ok', r)
    ok('undo: PART 0 puts every function back at live\'s md5', {s: md5(d, s) for s in REPLACED} == md0)
    ok('undo: PART 0 drops level_quiz_answer and quiz_answer_of', not applied(d) and md5(d, HELPER) is None)
    ok('undo: PART 0 keeps every row', row_checksums(d.c) == rows1)
    r = d.statements(split(part(full, 0))); ok('undo: PART 0 again changes nothing', r == 'ok' and row_checksums(d.c) == rows1, r)
    r = d.file(UNDO)
    ok('undo: the full removal refuses while a new type is kept', r.startswith('STOPPED') and 'kept' in r, r)
    T(d, 'save_quiz(:a, null, null)', a=a)
    r = d.file(UNDO); ok('undo: the full removal runs once they are gone', r == 'ok', r)
    ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    rows2 = row_checksums(d.c)
    ok('undo: every row is as before the file (the piece made since aside)',
       all(rows2[k] == rows0[k] for k in rows0 if k not in ('public.assessment', 'public.assessment_tag', 'public.quiz', 'public.fv_idempotency',
                                                               'public.course_sync_cursor')),
       [k for k in rows0 if rows2.get(k) != rows0[k]])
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
        a = fresh(w, 'Collations'); qq = tsave(w, a, dict(all_kinds(w), shuffle_questions=True))['questions']
        under_ = [q['id'] for q in qq if q['passage_id']]
        o = d.one('select student_submit._quiz_new_order(:a)', a=a)['questions']
        ok('collations %s: a passage is kept together' % tag, any(o[i:i + 3] == under_ for i in range(len(o))))
        T(d, 'save_quiz(:a, null, null)', a=a)
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and not applied(d), r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok', r)
        seen[tag] = ({s: md5(d, s) for s in REPLACED + NEW}, post)
        d.close()
    ok('collations: the same md5s under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

# == The md5 lists the files carry ==
def scen_fingerprints():
    d = Db('qt_fp')
    try:
        if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
        relied = {s: md5(d, s) for s in RELIED}
        before = {s: md5(d, s) for s in REPLACED}
        missing = [s for s, v in list(relied.items()) + list(before.items()) if v is None]
        if missing: sys.exit('not on the template: %s' % missing)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s, relied[s]) for s in RELIED])
        text = put_list(text, 'replaces', [tup(s, before[s], before[s]) for s in REPLACED])
        text = put_list(text, 'new', [tup(s, '-') for s in NEW])
        text = put_list(text, 'after', [tup(s, '-') for s in REPLACED + NEW])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in REPLACED + NEW}
        text = put_list(text, 'replaces', [tup(s, before[s], after[s]) for s in REPLACED])
        text = put_list(text, 'new', [tup(s, after[s]) for s in NEW])
        text = put_list(text, 'after', [tup(s, after[s]) for s in REPLACED + NEW])
        open(path, 'w').write(text)
        live = list(relied.items()) + list(before.items())
        for fn, name, rows in ((FPS, 'live', live), (PRE, 'precheck', live),
                               (POST, 'postcheck', list(relied.items()) + [(s, after[s]) for s in REPLACED + NEW])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo-whole', [tup(s, before[s], after[s]) for s in WHOLE])
        t = put_list(t, 'undo-replaced', [tup(s, before[s], after[s]) for s in PATCHED])
        t = put_list(t, 'undo-check', [tup(s, before[s]) for s in REPLACED])
        t = put_list(t, 'undo-after', [tup(s, before[s]) for s in REPLACED])
        open(p, 'w').write(t)
        print('written: relied %d, replaced %d, new %d' % (len(relied), len(before), len(NEW)))
    finally:
        d.close()

SCENARIOS = {'kinds': scen_kinds, 'locked': scen_locked, 'student': scen_student, 'marking': scen_marking, 'result': scen_result,
             'released': scen_released, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
