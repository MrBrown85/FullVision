"""A question the teacher changes while students are writing: migrations/2026120901_quiz_changed_while_writing.sql on a
database rebuilt from the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check;
sections/2026-12-09-quiz-changed-while-writing.md). The rules: docs/decisions/2026-12-09-quiz-changed-while-writing.md.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_changed.py fingerprints   write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> FV_ICU_DB=<db> FV_C_DB=<db_c> python3 quiz_changed.py   every scenario below

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here. A
template that already carries the file (a baseline printed after it does) is taken back by the undo first. Never
against gradebook-prod: a throwaway PostgreSQL 17 only. The world is quizzes_student.py's (Science 8 with Cece, Dev and
Eli signed in on their cards); the question shapes are quiz_types.py's.

  before    without the file, the bug: a save that changes nothing writes every question again (updated_at moves on
            each), so nothing tells a real change from none.
  version   with the file: a save that changes nothing moves no version and runs none of the three triggers; the
            prompt, a choice's text, Several Right, the kind, a body's unit, Fractions, a sentence, a Word Bank, an
            item's text, a Text question's levels, the passage a question sits under, that passage's title or text,
            and Unit Required each move the version of that question alone, by one; points, competency, the key
            (answer, Within, why, accepted answers, Missing Unit), the order of the questions, of the choices, of
            the items to match and of an Ordering question's items (its key), and a passage left as it was move none.
  student   the student's side: quiz sends versions and an empty changed; an answer keeps the version the page
            names; after the teacher changes an answered question, a save of another question answers changed with
            it, and quiz too, the answer kept as it was; saved again to the old version it stays changed, to the new
            one it leaves; no version (a page or edge function from before) keeps the question's own; a version of
            0, -1 or above the question's keeps the question's own; a cleared answer leaves changed; a question not
            answered is never in changed; a key-only change shows nothing; a question taken off the quiz leaves
            changed; a sent try's quiz says changed []; Try Again starts clean; the six-argument call still works.
  teacher   list_quiz_tries: each answer of a sent try carries before_change, true only for an answer given to an
            older version than its question has now; every other key as before; no score, answer or copy changed.
  race      the student's quiz_save against the teacher's save_quiz changing that question, each order, the first
            holding its transaction open: no deadlock, and the answer saved to the old version is in changed; a
            passage's text changed against a student saving under it; a Unit Required turned on against a save; and
            save_quiz against set_quiz_question_for_everyone and set_quiz_accepted, each order: both save.
  apply     the pre-check gives only its count rows; each guard stops with the catalog unchanged (a changed function,
            an edit's text missing, a version column of another type); only the expected functions, columns,
            constraints and triggers change; no row changes on the columns before the file; a second run; the
            post-check; the md5 lists agree; plain ASCII, no backslash.
  undo      every function back at live's md5s, the catalog as before the file, no row changed on live's columns;
            the six-argument call saves; a second run; the file applies again.
  collations  ICU en-US and C give the same md5s, post-check rows and answers.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, split, text_of, sqlstate
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs
import quiz_types as qt
import quiz_returned as qr
from quizzes_student import T, S, choice, textq, tf, num, payload, tsave, Q, SV, SD, u4
from quiz_overrides import md5, put_list, tup, without_final, refused

FILE = '../2026120901_quiz_changed_while_writing.sql'
UNDO = 'quiz-changed-undo.sql'
PRE = 'quiz-changed-live-precheck.sql'
POST = 'quiz-changed-live-postcheck.sql'
FILES = (FILE, UNDO, PRE, POST)
OLD_SAVE = 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text)'
NEW_SAVE = 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)'
PATCHED = ['student_submit.quiz(text,uuid,uuid,text,boolean)', 'public.list_quiz_tries(uuid)', 'student_submit._quiz_questions(uuid,jsonb)']
HELPERS = ['fv_private.quiz_question_seen()', 'fv_private.quiz_key_unit_seen()', 'fv_private.quiz_passage_seen()',
           'fv_private.quiz_try_changed(uuid)', 'fv_private.quiz_try_sent()', 'fv_private.quiz_shown_body(uuid,text,jsonb)',
           'fv_private.quiz_seen(text,jsonb,jsonb)']
RELIED = ['public.save_quiz(uuid,jsonb,uuid)', 'public.set_quiz_accepted(uuid,jsonb,boolean,uuid)',
          'public.set_quiz_question_for_everyone(uuid,text,uuid)', 'fv_private.quiz_unit_hidden(uuid)',
          'student_submit._quiz_window(uuid,uuid,uuid)', 'student_submit._session_class(text,uuid)',
          'student_submit._write_limit(uuid,text,integer)', 'fv_private.quiz_answer_of(text,jsonb,jsonb,jsonb)',
          'student_submit.quiz_send(text,uuid,uuid,text)', 'student_submit.quiz_result(text,uuid,uuid,text)']

def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def live_md5s(): return [x[1] for x in listed(text_of(FILE), 'replaces')]
def file_after(): return dict(x for x in listed(text_of(FILE), 'after'))
def applied(d): return d.one("select to_regprocedure('%s') is not null" % NEW_SAVE)
def now_md5s(d): return [md5(d, s) or 'absent' for s in [OLD_SAVE] + PATCHED]
def after_md5s(d): return {s: md5(d, s) or 'absent' for s in [NEW_SAVE] + PATCHED + HELPERS}

def world(tag, with_file=True, template=None):
    """quizzes_student.py's world on the template, as live has it (the undo first if the template carries the file);
    then, if asked, this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('qc_' + tag, with_file=False, template=template)
    finally:
        qs.applied = keep
    d = w.d
    d.run('set search_path = public')
    if applied(d):
        r = d.file(UNDO); ok('(setup %s) the template has this file: its undo runs first' % tag, r == 'ok' and not applied(d), r)
    ok('(setup %s) the functions are live\'s' % tag, now_md5s(d) == live_md5s(), now_md5s(d))
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == Helpers ==
def SVV(w, q, ans, ver, e=None, a=None):
    """quiz_save as the new edge function calls it, with the version the page showed."""
    e = e or w.cece
    return S(w.d, "student_submit.quiz_save(:t, :e, :a, :q, cast(:v as jsonb), 'ip', cast(:n as integer))",
             t=w.tok.get(e), e=e, a=a or w.a, q=q, v=None if ans is None else json.dumps(ans), n=ver)
def versions(d, a): return {str(x[0]): x[1] for x in d.c.run('select id, version from quiz_question where assessment_id = :a', a=a)}
def read(w, a): return qt.as_read(T(w.d, 'list_quiz(:a)', a=a))
def save(w, a, p):
    p = json.loads(json.dumps(p)); p['updated_at'] = qs.last_read(w.d, a)
    return T(w.d, 'save_quiz(:a, cast(:p as jsonb), null)', a=a, p=json.dumps(p))
def by_prompt(w, a): return {x['prompt']: x['id'] for x in T(w.d, 'list_quiz(:a)', a=a)['questions']}
def piece(w, title='Changed'):
    """Not shuffled: a choice (Several Right), a True or False, a number with a unit, a Text, a match, an Ordering, a
    blanks, and a choice and a Text under a passage."""
    a = qt.fresh(w, title)
    p = qt.passage()
    qq = [choice('Which are producers?', texts=('Grass', 'Hawk', 'Moss', 'Fox'), right=(0, 2), multiple=True, tag=w.t[0]),
          tf(tag=w.t[1]), qt.unit(tag=w.t[2]), textq(tag=w.t[0]), qt.match(tag=w.t[1]), qt.order(tag=w.t[2]),
          qt.blanks(tag=w.t[0]), qt.under(choice('Was the search legal?', texts=('Yes', 'No'), tag=w.t[1]), p),
          qt.under(textq('Why?', tag=w.t[2]), p)]
    r = tsave(w, a, payload(qq, passages=[p], shuffle_questions=False, shuffle_choices=False))
    return a, [x['id'] for x in r['questions']]
def calls(d):
    """How many times each of the three trigger functions ran in this transaction."""
    return {x[0]: x[1] for x in d.c.run("select funcname, calls from pg_stat_xact_user_functions where schemaname = 'fv_private' "
                                        "and funcname in ('quiz_question_seen', 'quiz_key_unit_seen', 'quiz_passage_seen')")}

# == before ==
def scen_before():
    w = world('before', with_file=False); d = w.d
    a, qq = piece(w, 'Before')
    was = {str(x[0]): x[1] for x in d.c.run('select id, updated_at from quiz_question where assessment_id = :a', a=a)}
    time.sleep(0.01)
    save(w, a, read(w, a))
    now = {str(x[0]): x[1] for x in d.c.run('select id, updated_at from quiz_question where assessment_id = :a', a=a)}
    ok('before: a save that changes nothing moves every question\'s updated_at', all(now[k] > was[k] for k in was), (was, now))
    ok('before: no question has a version', not d.one("select exists (select 1 from pg_attribute where attrelid = 'quiz_question'::regclass and attname = 'version')"))
    d.close()

# == version ==
def scen_version():
    w = world('version'); d = w.d
    a, qq = piece(w, 'Version')
    ok('version: every question starts at 1', set(versions(d, a).values()) == {1}, versions(d, a))
    d.run("set track_functions = 'all'"); d.run('begin')
    c0 = calls(d); save(w, a, read(w, a)); c1 = calls(d)
    ok('version: a save that changes nothing moves no version', set(versions(d, a).values()) == {1}, versions(d, a))
    ok('version: ... and none of the three triggers runs', c1 == c0, (c0, c1))
    d.run('commit')
    def change(label, fn, moved, extra=None):
        p = read(w, a); fn(p); before = versions(d, a)
        d.run('begin'); c0 = calls(d); save(w, a, p); after = versions(d, a); c1 = calls(d); d.run('commit')
        ran = {k: v - c0.get(k, 0) for k, v in c1.items()}
        want = {k: before[k] + (1 if k in moved else 0) for k in before}
        ok('version: %s moves %s' % (label, 'question %s by one, no other' % ', '.join(str(qq.index(m) + 1) for m in moved) if moved else 'no version'),
           after == want, (label, before, after))
        if not moved:
            ok('version: ... %s runs no trigger that writes' % label, all(v == 0 for k, v in ran.items() if k != 'quiz_question_seen') , ran)
    Q_ = lambda p, i: p['questions'][i]
    change('the prompt', lambda p: Q_(p, 0).update(prompt='Which are producers in a pond?'), [qq[0]])
    change('a choice\'s text', lambda p: Q_(p, 0)['choices'][1].update(text='Heron'), [qq[0]])
    change('the choices moved in the list', lambda p: Q_(p, 0).update(choices=list(reversed(Q_(p, 0)['choices']))), [])
    change('Several Right off (one right answer)', lambda p: (Q_(p, 0).update(multiple=False), Q_(p, 0)['key'].update(answer=Q_(p, 0)['key']['answer'][:1])), [qq[0]])
    change('the key\'s answer', lambda p: Q_(p, 0)['key'].update(answer=[Q_(p, 0)['choices'][2]['id']]), [])
    change('the why line', lambda p: Q_(p, 0)['key'].update(why='Producers make their own food.'), [])
    change('the points', lambda p: Q_(p, 1).update(points=2), [])
    change('the competency', lambda p: Q_(p, 1).update(tag_id=w.t[2]), [])
    change('True or False\'s answer', lambda p: Q_(p, 1)['key'].update(answer=False), [])
    change('the kind (True or False to a choice, no answer yet)', lambda p: p['questions'].__setitem__(1, dict(choice('Plants make food.', texts=('Yes', 'No')), id=Q_(p, 1)['id'], tag_id=Q_(p, 1)['tag_id'])), [qq[1]])
    change('the unit', lambda p: Q_(p, 2)['body'].update(unit='cup'), [qq[2]])
    change('Fractions off', lambda p: Q_(p, 2)['body'].pop('fractions'), [qq[2]])
    change('Within', lambda p: Q_(p, 2)['key'].update(tolerance=0.1), [])
    change('Missing Unit', lambda p: Q_(p, 2)['key']['rules'].update(missing_unit='wrong'), [])
    change('Unit Required on', lambda p: Q_(p, 2)['key']['rules'].update(unit_required=True), [qq[2]])
    change('a unit Unit Required hides (the student is not shown it)', lambda p: Q_(p, 2)['body'].update(unit='cups'), [])
    change('Fractions under Unit Required (shown)', lambda p: Q_(p, 2)['body'].update(fractions=True), [qq[2]])
    change('Unit Required off', lambda p: Q_(p, 2)['key']['rules'].update(unit_required=False), [qq[2]])
    change('a match\'s item text', lambda p: Q_(p, 4)['body']['items'][0].update(text='The nucleus'), [qq[4]])
    change('the items to match moved in the list', lambda p: Q_(p, 4)['body'].update(items=list(reversed(Q_(p, 4)['body']['items']))), [])
    change('the matches moved in the list', lambda p: Q_(p, 4).update(choices=list(reversed(Q_(p, 4)['choices']))), [])
    change('Matches Can Repeat', lambda p: Q_(p, 4)['body'].update(reuse=True), [qq[4]])
    change('the right order of an Ordering question (its key)', lambda p: (Q_(p, 5).update(choices=list(reversed(Q_(p, 5)['choices']))),
                                                                         Q_(p, 5)['key'].update(answer=[c['id'] for c in Q_(p, 5)['choices']])), [])
    change('an Ordering item\'s text', lambda p: Q_(p, 5)['choices'][0].update(text='The arrest'), [qq[5]])
    change('a sentence\'s words', lambda p: Q_(p, 6)['body']['parts'].__setitem__(0, 'Green plants make food by '), [qq[6]])
    change('the Word Bank', lambda p: Q_(p, 6)['body'].update(bank=['photosynthesis', 'chloroplasts', 'roots']), [qq[6]])
    change('the Word Bank put in another order', lambda p: Q_(p, 6)['body'].update(bank=['roots', 'photosynthesis', 'chloroplasts']), [])
    change('Long Answer on written out (long true, the default)', lambda p: Q_(p, 3).update(body={'long': True}), [])
    change('Long Answer off (one line)', lambda p: Q_(p, 3).update(body={'long': False}), [qq[3]])
    change('Long Answer on again, written as the default (no body)', lambda p: Q_(p, 3).pop('body'), [qq[3]])
    change('the passage\'s text', lambda p: p['passages'][0].update(text='Police stopped a car and searched a closed backpack.'), [qq[7], qq[8]])
    change('the passage\'s title', lambda p: p['passages'][0].update(title='The Search'), [qq[7], qq[8]])
    change('the order of the questions', lambda p: p.update(questions=list(reversed(p['questions']))), [])
    change('a question moved out from under its passage', lambda p: [x.pop('passage_id') for x in p['questions'] if x['id'] == qq[8]], [qq[8]])
    d.close()

# == student ==
def scen_student():
    w = world('student'); d = w.d
    a, qq = piece(w, 'Student')
    r = Q(w, a=a)
    ok('student: quiz sends each question\'s version, 1, and an empty changed',
       r['versions'] == {k: 1 for k in qq} and r['changed'] == [], (r.get('versions'), r.get('changed')))
    yes, tf_ = qq[7], qq[1]
    r = SVV(w, qq[0], [read(w, a)['questions'][0]['choices'][0]['id']], 1, a=a)
    ok('student: a save answers the question\'s version and an empty changed', r['ok'] and r['version'] == 1 and r['changed'] == [], r)
    ok('student: the answer keeps version 1', d.one('select version from quiz_answer where question_id = :q', q=qq[0]) == 1)
    SVV(w, tf_, True, 1, a=a)
    first = qs.answers_of(d, a, w.cece)
    p = read(w, a); p['questions'][0]['prompt'] = 'Which are producers in a pond?'; save(w, a, p)
    r = SVV(w, qq[3], 'Because it grows.', 1, a=a)
    ok('student: after the teacher changes question 1, a save of another answers changed [question 1]', r['changed'] == [qq[0]], r)
    r = Q(w, a=a)
    ok('student: quiz says changed [question 1] and question 1 at version 2', r['changed'] == [qq[0]] and r['versions'][qq[0]] == 2, r['changed'])
    ok('student: ... and the answer to it is kept as it was', r['answers'][qq[0]] == first[qq[0]], (r['answers'].get(qq[0]), first[qq[0]]))
    ok('student: ... and quiz shows the new prompt', [x for x in r['questions'] if x['id'] == qq[0]][0]['prompt'] == 'Which are producers in a pond?')
    ans = [read(w, a)['questions'][0]['choices'][2]['id']]
    r = SVV(w, qq[0], ans, 1, a=a)
    ok('student: saved again to the old version (a page not yet drawn again), it stays changed', r['changed'] == [qq[0]] and r['version'] == 2, r)
    ok('student: ... and the answer is the new one', qs.answers_of(d, a, w.cece)[qq[0]] == ans)
    r = SVV(w, qq[0], ans, 2, a=a)
    ok('student: saved to the new version, it leaves changed', r['changed'] == [], r)
    p = read(w, a); p['questions'][0]['prompt'] = 'Which are producers in a creek?'; save(w, a, p)
    ok('student: changed again: in changed', Q(w, a=a)['changed'] == [qq[0]])
    r = SVV(w, qq[0], ans, Q(w, a=a)['versions'][qq[0]], a=a)
    ok('student: Keep My Answer (the same answer saved again, to the version shown) leaves changed, the answer as it was',
       r['changed'] == [] and qs.answers_of(d, a, w.cece)[qq[0]] == ans, r)
    p = read(w, a); p['questions'][0]['prompt'] = 'Which are producers in a lake?'; save(w, a, p)
    r = SV(w, qq[3], 'Because it grows tall.', a=a)
    ok('student: the six-argument call (an edge function from before) still saves', r['ok'] and r['changed'] == [qq[0]], r)
    r = SV(w, qq[0], ans, a=a)
    ok('student: no version (a page from before) keeps the question\'s own, 4', r['ok'] and r['changed'] == [] and
       d.one('select version from quiz_answer where question_id = :q', q=qq[0]) == versions(d, a)[qq[0]] == 4, r)
    for bad_v in (0, -1, 5, 99):
        SVV(w, qq[0], ans, bad_v, a=a)
        ok('student: a version of %d keeps the question\'s own' % bad_v, d.one('select version from quiz_answer where question_id = :q', q=qq[0]) == 4)
    p = read(w, a); p['questions'][1]['prompt'] = 'Green plants make their own food.'; save(w, a, p)
    ok('student: True or False changed: in changed', Q(w, a=a)['changed'] == [tf_])
    SVV(w, tf_, None, 1, a=a)
    ok('student: its answer cleared, it leaves changed', Q(w, a=a)['changed'] == [])
    p = read(w, a); p['questions'][5]['choices'][0]['text'] = 'Arrested'; save(w, a, p)
    ok('student: a question changed that the student has not answered is never in changed', Q(w, a=a)['changed'] == [])
    SVV(w, qq[6], {qt.blank_ids(read(w, a)['questions'][6])[0]: 'photosynthesis'}, 1, a=a)
    p = read(w, a); p['questions'][6]['key']['answer'][qt.blank_ids(p['questions'][6])[0]] = ['photo-synthesis']; save(w, a, p)
    ok('student: a key-only change shows nothing (no version moves, nothing in changed)',
       Q(w, a=a)['changed'] == [] and Q(w, a=a)['versions'][qq[6]] == 1)
    SVV(w, yes, [read(w, a)['questions'][7]['choices'][0]['id']], 1, a=a)
    p = read(w, a); p['passages'][0]['text'] = 'Police searched a backpack.'; save(w, a, p)
    ok('student: the passage changed: the answered question under it is in changed', Q(w, a=a)['changed'] == [yes])
    p = read(w, a); p['questions'] = [x for x in p['questions'] if x['id'] != yes]; save(w, a, p)
    r = Q(w, a=a)
    ok('student: that question taken off the quiz leaves changed and versions', r['changed'] == [] and yes not in r['versions'], r['changed'])
    p = read(w, a); p['questions'][0]['prompt'] = 'Which are producers in the sea?'; save(w, a, p)
    ok('student: question 1 changed again: changed', Q(w, a=a)['changed'] == [qq[0]])
    r = SD(w, a=a); ok('student: sent', r['ok'], r)
    r = Q(w, a=a)
    ok('student: a sent try\'s quiz says changed []', r['changed'] == [] and r['try']['sent'], r['changed'])
    ok('student: no grade row was written by any of it', d.one('select count(*) from score where assessment_id = :a', a=a) == 0)
    # The version a page may name: from the one the try was first shown to the question's own.
    a3 = qt.fresh(w, 'Floor')
    r3 = tsave(w, a3, payload([tf(tag=w.t[0]), textq(tag=w.t[1])], shuffle_questions=False))
    q3 = [x['id'] for x in r3['questions']]
    for words in ('Plants make some food.', 'Plants make most food.'):
        p = read(w, a3); p['questions'][0]['prompt'] = words; save(w, a3, p)
    r = Q(w, a=a3)
    ok('student: opened at version 3, the try keeps each question\'s version as first shown',
       json.loads(d.one('select versions_shown::text from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a3, e=w.cece))
       == {q3[0]: 3, q3[1]: 1})
    r = SVV(w, q3[0], True, 1, a=a3)
    ok('student: a version below the one first shown (a student naming a change their try never met) keeps the question\'s own',
       r['changed'] == [] and d.one('select version from quiz_answer where question_id = :q', q=q3[0]) == 3, r)
    p = read(w, a3); p['questions'][0]['prompt'] = 'Plants make all their food.'; save(w, a3, p)
    Q(w, a=a3)
    ok('student: opened again after a change, the first-shown version is kept, not moved on',
       json.loads(d.one('select versions_shown::text from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a3, e=w.cece))[q3[0]] == 3)
    r = SVV(w, q3[0], False, 3, a=a3)
    ok('student: the version first shown, after a change, is taken: changed', r['changed'] == [q3[0]], r)
    r = SVV(w, q3[0], False, 2, a=a3)
    ok('student: a version below it is not: the question\'s own', r['changed'] == [] and
       d.one('select version from quiz_answer where question_id = :q', q=q3[0]) == 4, r)
    # Two tries: Try Again starts clean.
    a2 = qt.fresh(w, 'Two Tries')
    r2 = tsave(w, a2, payload([tf(tag=w.t[0]), textq(tag=w.t[1])], tries=2, shuffle_questions=False))
    q2 = [x['id'] for x in r2['questions']]
    Q(w, a=a2); SVV(w, q2[0], True, 1, a=a2)
    p = read(w, a2); p['questions'][0]['prompt'] = 'Plants make all their food.'; save(w, a2, p)
    ok('student: try 1 changed', Q(w, a=a2)['changed'] == [q2[0]])
    SD(w, a=a2); r = Q(w, a=a2, new_try=True)
    ok('student: Try Again starts clean, at the question\'s version now', r['changed'] == [] and r['versions'][q2[0]] == 2, r.get('changed'))
    d.close()

# == teacher ==
def scen_teacher():
    """before_change names an answer given before a change made while its try was open, never one made after the try
    was sent; the try keeps that list when it is sent (changed_at_send), and only then."""
    w = world('teacher'); d = w.d
    a, qq = piece(w, 'Teacher')
    for e in (w.cece, w.dev, w.eli):
        Q(w, e=e, a=a); SVV(w, qq[1], True, 1, e=e, a=a); SVV(w, qq[3], 'Because.', 1, e=e, a=a)
    SD(w, e=w.dev, a=a)
    p = read(w, a); p['questions'][1]['prompt'] = 'Green plants make their own food.'; save(w, a, p)
    SVV(w, qq[3], 'Because it grows.', 1, e=w.cece, a=a)
    SD(w, e=w.cece, a=a)
    # Eli presses Keep My Answer (the same answer saved again, to the version shown), then sends.
    r = SVV(w, qq[1], True, 2, e=w.eli, a=a)
    ok('teacher: Keep My Answer: the same answer saved again to the new version leaves changed', r['changed'] == [], r)
    SD(w, e=w.eli, a=a)
    # A change after every try was sent.
    p = read(w, a); p['questions'][3]['prompt'] = 'Explain why, in two sentences.'; save(w, a, p)
    rows = row_checksums(d.c)
    t = T(d, 'list_quiz_tries(:a)', a=a)
    by = {s_['enrollment_id']: s_ for s_ in t['students']}
    def flag(e, q): return [x for x in by[e]['tries'][0]['answers'] if x['question_id'] == q][0]
    ok('teacher: Cece answered question 2, the teacher changed it while her try was open, she sent: before_change true',
       flag(w.cece, qq[1])['before_change'] is True)
    ok('teacher: Dev sent before the change: false', flag(w.dev, qq[1])['before_change'] is False)
    ok('teacher: Eli pressed Keep My Answer before sending: false', flag(w.eli, qq[1])['before_change'] is False)
    ok('teacher: question 4 changed after every try was sent: false for all three',
       all(flag(e, qq[3])['before_change'] is False for e in (w.cece, w.dev, w.eli)))
    ok('teacher: the tries keep what was so when each was sent',
       {e: d.one('select changed_at_send::text from quiz_attempt where assessment_id = :a and enrollment_id = :e', a=a, e=e)
        for e in (w.cece, w.dev, w.eli)} == {w.cece: '["%s"]' % qq[1], w.dev: '[]', w.eli: '[]'})
    ok('teacher: each answer has exactly the keys it had, and before_change',
       all(set(x) == {'question_id', 'answer', 'saved_at', 'given_points', 'given_level', 'note', 'before_change'}
           for s_ in t['students'] for tr in s_['tries'] for x in tr['answers']))
    ok('teacher: reading changes no row', row_checksums(d.c) == rows)
    # The try's trigger runs only as a try is sent.
    tid = qr.try_id(d, a, w.cece)
    d.run("update quiz_attempt set changed_at_send = '[]'::jsonb where id = :t", t=tid)
    d.run('update quiz_attempt set sent_at = sent_at + interval \'1 second\', started_at = started_at where id = :t', t=tid)
    ok('teacher: a sent try written again keeps its list (the trigger runs only from not sent to sent)',
       d.one('select changed_at_send::text from quiz_attempt where id = :t', t=tid) == '[]')
    d.close()

# == race ==
def tconn(d):
    c = d.other(); c.run('set search_path = public'); return c
def waits(d, c):
    pid = c.run('select pg_backend_pid()')[0][0]
    return lambda: d.one("select wait_event_type = 'Lock' from pg_stat_activity where pid = :p", p=pid)
def until(cond):
    for _ in range(300):
        if cond(): return True
        time.sleep(0.02)
    return False
def as_role(c, role, uid=None):
    if uid: c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid)
    c.run('set role ' + role)
def held(w, first, second):
    """first runs in a transaction held open; second starts and waits on it; first commits. The SQLSTATE each ends
    with ('' when it saved) and second's answer."""
    d = w.d
    out = {}
    c1 = tconn(d); c1.run('begin')
    try:
        role, sql, kw = first; as_role(c1, role, qs.A if role == 'authenticated' else None)
        c1.run('select ' + sql, **kw); out['first'] = ''
    except Exception as e:
        out['first'] = sqlstate(e)
    c2 = tconn(d); blocked = waits(d, c2)
    def call():
        try:
            role, sql, kw = second; as_role(c2, role, qs.A if role == 'authenticated' else None)
            out['answer'] = c2.run('select ' + sql, **kw)[0][0]; out['second'] = ''
        except Exception as e:
            out['second'] = sqlstate(e)
    th = threading.Thread(target=call); th.start()
    out['waited'] = until(blocked)
    try: c1.run('commit')
    except Exception as e: out['first'] = sqlstate(e)
    th.join(40)
    c1.close(); c2.close()
    return out
def scen_race():
    w = world('race'); d = w.d
    a, qq = piece(w, 'Race')
    Q(w, a=a)
    ch = read(w, a)['questions'][0]['choices']
    def student(q, ans, ver):
        return ('service_role', "student_submit.quiz_save(:t, :e, :a, :q, cast(:v as jsonb), 'ip', cast(:n as integer))",
                dict(t=w.tok[w.cece], e=w.cece, a=a, q=q, v=json.dumps(ans), n=ver))
    def teacher(fn):
        p = read(w, a); fn(p); p['updated_at'] = qs.last_read(d, a)
        return ('authenticated', 'save_quiz(:a, cast(:p as jsonb), null)', dict(a=a, p=json.dumps(p)))
    n = [1]
    def prompt(p):
        n[0] += 1; p['questions'][0]['prompt'] = 'Which are producers, %d?' % n[0]
    # The teacher first: the student's save waits for the quiz's row, then sees the new version.
    v = versions(d, a)[qq[0]]
    r = held(w, teacher(prompt), student(qq[0], [ch[0]['id']], v))
    ok('race: save_quiz first, the student\'s quiz_save waits and both save', r['first'] == '' and r['second'] == '' and r['waited'], r)
    ok('race: ... and the answer, saved to the old version, is in changed', json.loads(r['answer'])['changed'] == [qq[0]] if isinstance(r.get('answer'), str) else r.get('answer', {}).get('changed') == [qq[0]], r)
    # The student first: save_quiz waits for the student's key share on the quiz, then moves the version.
    v = versions(d, a)[qq[0]]
    r = held(w, student(qq[0], [ch[1]['id']], v), teacher(prompt))
    ok('race: quiz_save first, save_quiz waits and both save', r['first'] == '' and r['second'] == '' and r['waited'], r)
    ok('race: ... and the answer is then in changed', Q(w, a=a)['changed'] == [qq[0]])
    # A passage's text, and Unit Required, against a student's save under them.
    SVV(w, qq[7], [read(w, a)['questions'][7]['choices'][0]['id']], versions(d, a)[qq[7]], a=a)
    r = held(w, teacher(lambda p: p['passages'][0].update(text='A new text %s.' % u4()[:4])), student(qq[7], [read(w, a)['questions'][7]['choices'][1]['id']], versions(d, a)[qq[7]]))
    ok('race: a passage\'s text changed first, a save under it waits; both save', r['first'] == '' and r['second'] == '' and r['waited'], r)
    SVV(w, qq[2], '2 1/4 cups', versions(d, a)[qq[2]], a=a)
    r = held(w, student(qq[2], '2.25 cups', versions(d, a)[qq[2]]), teacher(lambda p: p['questions'][2]['key']['rules'].update(unit_required=True)))
    ok('race: a save, then Unit Required turned on, waiting; both save', r['first'] == '' and r['second'] == '' and r['waited'], r)
    ok('race: ... and that answer is then in changed', qq[2] in Q(w, a=a)['changed'])
    # Teacher writers on the same questions: both orders.
    everyone = ('authenticated', "set_quiz_question_for_everyone(:q, 'full_points', null)", dict(q=qq[1]))
    accept = ('authenticated', 'set_quiz_accepted(:q, cast(:v as jsonb), true, null)', dict(q=qq[1], v=json.dumps(False)))
    for name, other in (('set_quiz_question_for_everyone', everyone), ('set_quiz_accepted', accept)):
        for label in ('after', 'before'):
            d.run('update quiz_question set for_everyone = null'); d.run('update quiz_key set accepted = null')
            sv = teacher(lambda p: p['questions'][1].update(prompt='Plants make food %s.' % u4()[:4]))
            pair = (sv, other) if label == 'after' else (other, sv)
            r = held(w, *pair)
            ok('race: %s %s a save_quiz changing that question: both save, no deadlock' % (name, label),
               r['first'] == '' and r['second'] == '', r)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    a, qq = piece(w, 'Apply')
    Q(w, a=a); SV(w, qq[1], True, a=a)
    Q(w, e=w.dev, a=a); SV(w, qq[1], False, e=w.dev, a=a); SD(w, e=w.dev, a=a)
    nq = d.one('select count(*) from quiz_question')
    r = d.file(PRE)
    want = [['count: open tries with an answer (their answers read version 1)', '1'], ['count: questions (each reads version 1)', str(nq)]]
    ok('apply: the pre-check gives only its count rows', r == 'ok' and d.rows == want, (r, d.rows))
    for sig in [OLD_SAVE] + PATCHED:
        defn = d.one("select pg_get_functiondef('%s'::regprocedure)" % sig)
        d.run(defn.replace('$function$\n', '$function$\n    -- changed\n', 1) if 'LANGUAGE sql' in defn
              else defn.replace('begin\n', 'begin\n    -- changed\n', 1))
        cat = catalog(d.c)
        r = d.file(FILE)
        ok('apply: a changed %s stops the file' % sig.split('(')[0], r.startswith('STOPPED') and 'is not the definition' in r, r)
        ok('apply: ... and nothing changed', catalog(d.c) == cat)
        d.run(defn)
    ok('apply: live\'s md5s again', now_md5s(d) == live_md5s())
    d.run('alter table quiz_answer add column version text')
    cat = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a version column of another type stops the file', r.startswith('STOPPED') and 'version column' in r, r)
    ok('apply: ... and nothing changed', catalog(d.c) == cat)
    d.run('alter table quiz_answer drop column version')
    text = text_of(FILE).replace("'note', a.note) order by a.question_id)$a$", "'note', a.note)  order by a.question_id)$a$", 1)
    cat = catalog(d.c)
    r = d.statements(split(text))
    ok('apply: an edit whose text is not found stops the file', r.startswith('STOPPED') and 'matches for the text to change' in r, r)
    ok('apply: ... and nothing changed', catalog(d.c) == cat)
    cat = catalog(d.c)
    cols = table_columns(d.c)
    rows = row_checksums(d.c, cols)
    relied = {s: md5(d, s) for s in RELIED}
    r = d.file(FILE)
    ok('apply: the file applies', r == 'ok', r)
    ok('apply: every function at the file\'s md5s', after_md5s(d) == file_after(), after_md5s(d))
    ok('apply: the functions it relies on are untouched', {s: md5(d, s) for s in RELIED} == relied)
    gone, came = differences(cat, catalog(d.c))
    names = ('student_submit.quiz_save(', 'student_submit.quiz(', 'public.list_quiz_tries(', 'fv_private.quiz_question_seen(',
             'fv_private.quiz_key_unit_seen(', 'fv_private.quiz_passage_seen(', 'fv_private.quiz_try_changed(',
             'quiz_question_seen', 'quiz_key_unit_seen', 'quiz_passage_seen', 'version', 'fv_private.quiz_try_sent(',
             'quiz_attempt_sent', 'changed_at_send', 'student_submit._quiz_questions(', 'fv_private.quiz_shown_body(',
             'fv_private.quiz_seen(', 'versions_shown')
    odd = [l[:160] for l in gone + came if not any(n in l for n in names) and not l.startswith(('depends ', 'comments on pg_class '))]
    ok('apply: only the expected functions, columns, constraints and triggers changed', bool(gone or came) and not odd, odd)
    ok('apply: no row changed on the columns before the file', row_checksums(d.c, cols) == rows)
    ok('apply: every question reads version 1, no answer has one', d.one('select count(*) from quiz_question where version <> 1') == 0
       and d.one('select count(*) from quiz_answer where version is not null') == 0)
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and after_md5s(d) == file_after() and row_checksums(d.c, cols) == rows, r)
    r = d.file(POST)
    ok('apply: the post-check is all ok', r == 'ok' and d.rows and all(x[1] == 'ok' for x in d.rows), d.rows)
    fa = file_after()
    n = 1 + len(PATCHED)
    ok('apply: the file, undo, pre- and post-check carry the same md5s',
       [x[1] for x in listed(text_of(PRE), 'precheck')[:n]] == live_md5s() and
       [x[1] for x in listed(text_of(POST), 'postcheck')[:n]] == [fa[s_] for s_ in [NEW_SAVE] + PATCHED] and
       [x[1] for x in listed(text_of(UNDO), 'undo')[:n]] == live_md5s() and
       [x[2] for x in listed(text_of(UNDO), 'undo')] == [x[2] for x in listed(text_of(FILE), 'replaces')] + [fa[NEW_SAVE]] and
       [x[1] for x in listed(text_of(UNDO), 'undo-after')] == live_md5s() and
       [x[1] for x in listed(text_of(PRE), 'precheck')[n:]] == [x[1] for x in listed(text_of(POST), 'postcheck')[n:]])
    for f in FILES:
        t = text_of(f)
        ok('apply: %s is plain ASCII with no backslash' % f, all(ord(c) < 128 for c in t) and '\\' not in t)
    ok('apply: the open try\'s answer still saves, and nothing is in changed', SV(w, qq[1], False, a=a)['changed'] == [])
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c)
    r = d.file(FILE); ok('(setup undo) the file applies', r == 'ok', r)
    a, qq = piece(w, 'Undo')
    Q(w, a=a); SVV(w, qq[1], True, 1, a=a)
    p = read(w, a); p['questions'][1]['prompt'] = 'Green plants make food.'; save(w, a, p)
    cols = {t: [c for c in cs if c not in ('version', 'changed_at_send', 'versions_shown') or t not in ('public.quiz_question', 'public.quiz_answer', 'public.quiz_attempt')]
            for t, cs in table_columns(d.c).items()}
    rows = row_checksums(d.c, cols)
    r = d.file(UNDO)
    ok('undo: it runs', r == 'ok', r)
    ok('undo: every function back at live\'s md5s', now_md5s(d) == live_md5s(), now_md5s(d))
    # A dropped column stays in the catalog as dropped (PostgreSQL keeps its place): the one difference allowed.
    gone, came = differences(cat0, catalog(d.c))
    def dropped(lines): return {l.split(' | ')[0]: int(l.split(' | ')[1]) for l in lines if l.startswith('dropped columns ')}
    was, now = dropped(gone), dropped(came)
    ok('undo: the catalog is as before the file, but for one more column kept as dropped on each of the two tables',
       all(l.startswith('dropped columns ') for l in gone + came) and sorted(now) == ['dropped columns public.quiz_answer', 'dropped columns public.quiz_attempt', 'dropped columns public.quiz_question']
       and all(now[k] == was.get(k, 0) + (2 if k.endswith('quiz_attempt') else 1) for k in now), (gone, came))
    ok('undo: no row changed on live\'s columns', row_checksums(d.c, cols) == rows)
    r = SV(w, qq[1], False, a=a)
    ok('undo: the six-argument call saves, as before the file', r['ok'] and set(r) == {'ok', 'question_id', 'saved_at'}, r)
    r = d.file(UNDO)
    ok('undo: a second run changes nothing', r == 'ok' and differences(cat0, catalog(d.c)) == (gone, came), r)
    r = d.file(FILE)
    ok('undo: the file applies again', r == 'ok' and after_md5s(d) == file_after(), r)
    # The fast stop: the triggers alone dropped, a save changes nothing more.
    d.run('drop trigger quiz_question_seen on quiz_question')
    p = read(w, a); p['questions'][1]['prompt'] = 'Plants make food again.'; save(w, a, p)
    ok('undo: the fast stop (triggers dropped): a real change moves no version', set(versions(d, a).values()) == {1})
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
        a, qq = piece(w, 'Collation')
        Q(w, a=a)
        for q in (qq[1], qq[3]): SVV(w, q, True if q == qq[1] else 'Because.', 1, a=a)
        p = read(w, a)
        for i in (0, 1, 3): p['questions'][i]['prompt'] += ' Again.'
        p['questions'][0]['choices'] = list(reversed(p['questions'][0]['choices']))
        save(w, a, p)
        r = Q(w, a=a)
        seen[tag] = (after_md5s(d), post, sorted(r['changed']) == sorted([qq[1], qq[3]]), sorted(r['versions'].values()))
        d.close()
    ok('collations: the same md5s, post-check rows and answers under ICU en-US and under C',
       seen['icu'] == seen['c'] and seen['icu'][2], seen)

# == fingerprints ==
def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
    try:
        before = {s: md5(d, s) for s in [OLD_SAVE] + PATCHED + RELIED}
        if None in before.values(): sys.exit('not on the template: %s' % before)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'replaces', [tup(OLD_SAVE, before[OLD_SAVE], 'absent')] + [tup(s, before[s], '-') for s in PATCHED])
        text = put_list(text, 'after', [tup(s, '-') for s in [NEW_SAVE] + PATCHED + HELPERS])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = after_md5s(d)
        if any(md5(d, s) != before[s] for s in RELIED): sys.exit('the file changed a function it relies on')
        text = put_list(text, 'replaces', [tup(OLD_SAVE, before[OLD_SAVE], 'absent')] + [tup(s, before[s], after[s]) for s in PATCHED])
        text = put_list(text, 'after', [tup(s, after[s]) for s in [NEW_SAVE] + PATCHED + HELPERS])
        open(path, 'w').write(text)
        for fn, name, rows in ((PRE, 'precheck', [(s, before[s]) for s in [OLD_SAVE] + PATCHED + RELIED]),
                               (POST, 'postcheck', [(s, after[s]) for s in [NEW_SAVE] + PATCHED] + [(s, before[s]) for s in RELIED])):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, name, [tup(s, v) for s, v in rows]))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', [tup(OLD_SAVE, before[OLD_SAVE], 'absent')] + [tup(s, before[s], after[s]) for s in PATCHED]
                     + [tup(NEW_SAVE, 'absent', after[NEW_SAVE])])
        t = put_list(t, 'undo-after', [tup(s, before[s]) for s in [OLD_SAVE] + PATCHED])
        open(p, 'w').write(t)
        print('written: %s' % ', '.join('%s %s' % (s, after[s]) for s in after))
    finally:
        d.close()

SCENARIOS = {'before': scen_before, 'version': scen_version, 'student': scen_student, 'teacher': scen_teacher,
             'race': scen_race, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
