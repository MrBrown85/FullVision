"""A last day before the due date becomes Yes, Marked Late: migrations/2026120201_until_not_before_due.sql on a
database rebuilt from the repo and proved equal to it (scripts/db-rebuild.mjs --check)
(sections/2026-12-01-until-not-before-due.md).

    PGPORT=<port> PGDATABASE=<db> python3 until_not_before_due.py           every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 until_not_before_due.py moved     or some

The database named by PGDATABASE is only a template, without the file: every scenario runs on its own copy, made
and dropped here. Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  before    without the file, Colin's case happens: Until Nov 12, due date moved to Jan 31 through update_assessment,
            and the row keeps Until Nov 12 (the bug); save_quiz stores a quiz Until a day before its due date.
  existing  the file corrects the rows wrong when it is applied (a piece and a quiz) and only those; the course's
            sync cursor moves.
  moved     update_assessment moving the due date past the last day: Keep Accepting. Moving it to the last day
            itself, or earlier, or to no due date: Until kept. A rename (due_date rewritten unchanged) of a right
            row changes nothing.
  quiz      a quiz follows its piece's due date (AFTER trigger, as the teacher, who has no grant on quiz);
            quiz.updated_at is left alone, so the open builder's next save is not stale; that save, sending its
            old Until day, is stored as Keep Accepting. save_quiz with a day on or after the due date keeps it.
  paths     duplicate_assessment (it copies no settings), a write and an insert straight to the table: the
            same rule.
            set_assessment_student_work still refuses a day before the due date with its own error.
  race      a due date moved while the quiz builder saves its old Until day, in both orders, three times each:
            no deadlock, neither waits for ever, and the quiz ends Keep Accepting.
  roles     no client role can call the three functions.
  apply     a second run changes nothing; each guard stops with the catalog unchanged; plain ASCII, no backslash;
            the precheck, the postcheck.
  undo      the undo leaves the catalog exactly as before the file, and runs twice.
"""
import json, os, sys, threading, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, text_of, connect
from catalog import catalog, differences

FILE = '../2026120201_until_not_before_due.sql'
UNDO = 'until-not-before-due-undo.sql'
PRE = 'until-not-before-due-live-precheck.sql'
POST = 'until-not-before-due-live-postcheck.sql'
A = '11111111-1111-1111-1111-111111111111'; B = '22222222-2222-2222-2222-222222222222'
FNS = ['public._assessment_until_not_before_due()', 'public._quiz_until_not_before_due()', 'public._assessment_due_moves_quiz()']

def T(d, sql, uid=A, **kw): return d.teacher(sql, uid, **kw)
def there(d): return d.one("select to_regprocedure('public._assessment_until_not_before_due()') is not null")
def row(d, a): return tuple(d.all('select after_due, accept_until::text from assessment where id = :a', a=a)[0])
def qrow(d, a): return tuple(d.all('select after_due, accept_until::text, updated_at::text from quiz where assessment_id = :a', a=a)[0])
def refusal(fn):
    try: fn()
    except Exception as e: return (sqlstate(e), message(e))
    return None

class W: pass

def world(tag, with_file=True):
    """Teacher A: Socials 10 with pieces due Nov 5, taking work Until Nov 12. Teacher B: one class, one piece."""
    d = Db('und_' + tag)
    w = W(); w.d = d
    if there(d):
        r = d.file(UNDO)
        if r != 'ok': sys.exit('could not take the template back to before the file: %s' % r)
    # catalog.py reads these columns of cron.job, which the rebuild's stand-in leaves out.
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    d.run("insert into auth.users (id, email) values (:a, 'alpha@example.test'), (:b, 'bravo@example.test')", a=A, b=B)
    T(d, "bootstrap_teacher('alpha@example.test', 'Alpha Teacher')", A)
    T(d, "bootstrap_teacher('bravo@example.test', 'Bravo Teacher')", B)
    def course(name, uid=A):
        return str(T(d, "create_course(p_name => :n, p_subjects => array['Social Studies'], p_idempotency_key => gen_random_uuid())", uid, n=name))
    def piece(c, title, due='2026-11-05', uid=A):
        a = str(T(d, "create_assessment(:c, :t, p_due_date => cast(:due as date))", uid, c=c, t=title, due=due))
        T(d, "set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())", uid, a=a,
          p=json.dumps({'students_send': 'photos_files', 'after_due': 'until', 'accept_until': '2026-11-12'}))
        return a
    w.piece = piece
    w.c = course('Social Studies 10')
    w.a = piece(w.c, '2.1 Causes of the First World War')
    w.q = piece(w.c, 'Chapter 1 Quiz')
    w.cb = course('Bravo History', B); w.ab = piece(w.cb, 'Bravo Piece', uid=B)
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def quiz(after_due='until', accept_until='2026-11-12'):
    return {'shuffle_questions': False, 'shuffle_choices': False, 'tries': 1, 'counts': 'best', 'shows': 'answers',
            'add_total': False, 'after_due': after_due, 'accept_until': accept_until, 'questions': [
                {'kind': 'true_false', 'prompt': 'Canada entered the war in 1914.', 'points': 1, 'tag_id': None, 'key': {'answer': True}}]}
def save_quiz(w, a, q, uid=A):
    up = w.d.one("select to_jsonb(updated_at) #>> '{}' from quiz where assessment_id = :a", a=a)
    return T(w.d, 'save_quiz(:a, cast(:q as jsonb), null)', uid, a=a, q=json.dumps(dict(q, updated_at=up)))
def move_due(w, a, due, uid=A):
    T(w.d, "update_assessment(:a, cast(:p as jsonb))", uid, a=a, p=json.dumps({'due_date': due}))

def s_before():
    w = world('before', with_file=False); d = w.d
    move_due(w, w.a, '2027-01-31')
    ok('before: the due date moved to Jan 31 and the piece still closes Nov 12 (the bug)', row(d, w.a) == ('until', '2026-11-12'), row(d, w.a))
    move_due(w, w.q, '2026-11-05'); save_quiz(w, w.q, quiz()); move_due(w, w.q, '2027-01-31')
    ok('before: a quiz keeps Until Nov 12 under a due date of Jan 31', qrow(d, w.q)[:2] == ('until', '2026-11-12'), qrow(d, w.q))
    d.close()

def s_existing():
    w = world('existing', with_file=False); d = w.d
    save_quiz(w, w.q, quiz())
    # Two wrong rows, as live has them, and one right one (Bravo's).
    d.run("update assessment set due_date = '2027-01-31' where id in (:a, :q)", a=w.a, q=w.q)
    ok('existing: the setup holds two pieces wrong', row(d, w.a) == ('until', '2026-11-12') and row(d, w.q) == ('until', '2026-11-12'))
    cur = d.one('select sync_cursor from course where id = :c', c=w.c) if d.one(
        "select exists (select 1 from information_schema.columns where table_name = 'course' and column_name = 'sync_cursor')") else None
    pre = d.file(PRE); pre_rows = d.rows
    ok('existing: the precheck runs', pre == 'ok', pre)
    r = d.file(FILE); ok('existing: the file applies', r == 'ok', r)
    ok('existing: the wrong piece is Keep Accepting', row(d, w.a) == ('keep', None), row(d, w.a))
    ok('existing: the wrong piece with a quiz is Keep Accepting', row(d, w.q) == ('keep', None), row(d, w.q))
    ok('existing: its quiz is Keep Accepting', qrow(d, w.q)[:2] == ('keep', None), qrow(d, w.q))
    ok('existing: the right piece is untouched', row(d, w.ab) == ('until', '2026-11-12'), row(d, w.ab))
    if cur is not None:
        ok('existing: the class\'s sync cursor moved', d.one('select sync_cursor from course where id = :c', c=w.c) != cur)
    print('     precheck rows:', pre_rows)
    d.close()

def s_moved():
    w = world('moved'); d = w.d
    move_due(w, w.a, '2026-11-12')
    ok('moved: due date moved to the last day itself: Until kept', row(d, w.a) == ('until', '2026-11-12'), row(d, w.a))
    move_due(w, w.a, '2026-11-01')
    ok('moved: due date moved earlier: Until kept', row(d, w.a) == ('until', '2026-11-12'), row(d, w.a))
    move_due(w, w.a, '')
    ok('moved: no due date: Until kept', row(d, w.a) == ('until', '2026-11-12'), row(d, w.a))
    T(d, "update_assessment(:a, cast(:p as jsonb))", a=w.a, p=json.dumps({'title': 'Renamed'}))
    ok('moved: a rename changes nothing', row(d, w.a) == ('until', '2026-11-12'), row(d, w.a))
    move_due(w, w.a, '2027-01-31')
    ok('moved: due date moved past the last day: Keep Accepting (Colin\'s case)', row(d, w.a) == ('keep', None), row(d, w.a))
    move_due(w, w.ab, '2026-11-13', uid=B)
    ok('moved: one day past: Keep Accepting', row(d, w.ab) == ('keep', None), row(d, w.ab))
    d.close()

def s_quiz():
    w = world('quiz'); d = w.d
    save_quiz(w, w.q, quiz())
    before = qrow(d, w.q)
    ok('quiz: Until Nov 12 on a piece due Nov 5 is kept', before[:2] == ('until', '2026-11-12'), before)
    stale_read = d.one("select to_jsonb(updated_at) #>> '{}' from quiz where assessment_id = :a", a=w.q)
    move_due(w, w.q, '2027-01-31')
    after = qrow(d, w.q)
    ok('quiz: its piece\'s due date moved to Jan 31 (as the teacher): the quiz is Keep Accepting', after[:2] == ('keep', None), after)
    ok('quiz: quiz.updated_at is left alone', after[2] == before[2], (before[2], after[2]))
    # The builder that was open before the move saves its old settings, with the updated_at it read.
    T(d, 'save_quiz(:a, cast(:q as jsonb), null)', a=w.q, q=json.dumps(dict(quiz(), updated_at=stale_read)))
    ok('quiz: the open builder\'s save is not stale, and its old Until day is stored as Keep Accepting', qrow(d, w.q)[:2] == ('keep', None), qrow(d, w.q))
    save_quiz(w, w.q, quiz(accept_until='2027-01-31'))
    ok('quiz: Until the due date itself is kept', qrow(d, w.q)[:2] == ('until', '2027-01-31'), qrow(d, w.q))
    save_quiz(w, w.q, quiz(accept_until='2027-02-07'))
    ok('quiz: Until a week after is kept', qrow(d, w.q)[:2] == ('until', '2027-02-07'), qrow(d, w.q))
    save_quiz(w, w.q, quiz(accept_until='2027-01-30'))
    ok('quiz: save_quiz with a day before the due date stores Keep Accepting', qrow(d, w.q)[:2] == ('keep', None), qrow(d, w.q))
    d.close()

def s_paths():
    w = world('paths'); d = w.d
    r = refusal(lambda: T(d, "set_assessment_student_work(:a, cast(:p as jsonb), gen_random_uuid())", a=w.a,
                         p=json.dumps({'after_due': 'until', 'accept_until': '2026-11-01'})))
    ok('paths: set_assessment_student_work still refuses a day before the due date, with its own error',
       r == ('22023', 'accept_until is before the due date'), r)
    dup = str(T(d, "duplicate_assessment(:a, gen_random_uuid())", a=w.a))
    # duplicate_assessment copies no Student Work settings: the copy starts at the defaults (Keep Accepting).
    ok('paths: duplicate_assessment makes a copy at Keep Accepting, as before the file', row(d, dup) == ('keep', None), row(d, dup))
    d.run("update assessment set after_due = 'until', accept_until = '2026-11-12' where id = :a", a=dup)
    ok('paths: Until a day after the due date straight on the table is kept', row(d, dup) == ('until', '2026-11-12'), row(d, dup))
    d.run("update assessment set due_date = '2027-01-31' where id = :a", a=dup)
    ok('paths: a write straight to the table: Keep Accepting', row(d, dup) == ('keep', None), row(d, dup))
    d.run("update assessment set after_due = 'until', accept_until = '2026-11-12' where id = :a", a=dup)
    ok('paths: setting a day before the due date straight on the table: Keep Accepting', row(d, dup) == ('keep', None), row(d, dup))
    d.run("insert into assessment (id, course_id, title, due_date, after_due, accept_until) "
          "select gen_random_uuid(), course_id, 'Inserted', '2027-01-31', 'until', '2026-11-12' from assessment where id = :a", a=w.a)
    ok('paths: an insert (as import_json_restore makes one): Keep Accepting',
       d.all("select after_due, accept_until from assessment where title = 'Inserted'") == [['keep', None]])
    d.close()

def as_teacher(d, uid=A):
    c = connect(d.name)
    c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid); c.run('set role authenticated')
    return c

def s_race():
    w = world('race'); d = w.d
    for rnd in range(3):
        for first in ('move', 'save'):
            move_due(w, w.q, '2026-11-05'); save_quiz(w, w.q, quiz())
            up = d.one("select to_jsonb(updated_at) #>> '{}' from quiz where assessment_id = :a", a=w.q)
            due = '2027-0%d-2%d' % (1 + rnd, rnd)
            sql = {'move': ("select update_assessment(:a, cast(:p as jsonb))", {'a': w.q, 'p': json.dumps({'due_date': due})}),
                   'save': ("select save_quiz(:a, cast(:q as jsonb), null)", {'a': w.q, 'q': json.dumps(dict(quiz(), updated_at=up))})}
            second = 'save' if first == 'move' else 'move'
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
            ok('race %d (%s first): the second waits for the first, then both finish' % (rnd, first), waited and out.get('two') == 'ok', out)
            ok('race %d (%s first): the quiz ends Keep Accepting' % (rnd, first), qrow(d, w.q)[:2] == ('keep', None), qrow(d, w.q))
            c1.close(); c2.close()
    d.close()

def s_roles():
    w = world('roles'); d = w.d
    for sig in FNS:
        for role in ('anon', 'authenticated', 'service_role'):
            ok('roles: %s cannot call %s' % (role, sig), not d.one('select has_function_privilege(:r, :s, \'execute\')', r=role, s=sig))
    d.close()

def s_apply():
    w = world('apply'); d = w.d
    one = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run is ok', r == 'ok', r)
    gone, came = differences(one, catalog(d.c))
    ok('apply: a second run changes nothing in the catalog', not gone and not came, (gone[:3], came[:3]))
    src = text_of(FILE)
    ok('apply: plain ASCII outside comments, no backslash', '\\' not in src and all(
        ord(ch) < 128 for l in src.splitlines() if not l.lstrip().startswith('--') for ch in l))
    post = d.file(POST)
    ok('apply: the postcheck runs and every row is ok', post == 'ok' and d.rows and all(x[-1] is True for x in d.rows), (post, d.rows))
    d.close()
    # Each guard: a function of another body, and a trigger name taken by another function.
    for n, (setup, why) in enumerate([
        (["create function public._quiz_until_not_before_due() returns trigger language plpgsql as $$ begin return new; end $$"], 'is not this file'),
        (["create function public._x() returns trigger language plpgsql as $$ begin return new; end $$",
          "create trigger assessment_due_moves_quiz after update on public.assessment for each row execute function public._x()"], 'already runs another')]):
        g = world('guard%d' % n, with_file=False)
        for st in setup: g.d.run(st)
        cat = catalog(g.d.c)
        r = g.d.file(FILE)
        gone, came = differences(cat, catalog(g.d.c))
        ok('apply: guard %d stops (%s) with the catalog unchanged' % (n, why), r.startswith('STOPPED') and why in r and not gone and not came, r)
        g.d.close()

def s_undo():
    w = world('undo', with_file=False); d = w.d
    cat = catalog(d.c)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    r = d.file(UNDO); ok('undo: the undo runs', r == 'ok', r)
    gone, came = differences(cat, catalog(d.c))
    ok('undo: the catalog is exactly as before the file', not gone and not came, (gone[:5], came[:5]))
    r = d.file(UNDO); ok('undo: it runs twice', r == 'ok', r)
    move_due(w, w.a, '2027-01-31')
    ok('undo: after it, a due date move keeps Until again (as before the file)', row(d, w.a) == ('until', '2026-11-12'), row(d, w.a))
    d.close()

SCENARIOS = {'before': s_before, 'existing': s_existing, 'moved': s_moved, 'quiz': s_quiz, 'paths': s_paths,
             'race': s_race, 'roles': s_roles, 'apply': s_apply, 'undo': s_undo}
if __name__ == '__main__':
    for name in (sys.argv[1:] or SCENARIOS):
        SCENARIOS[name]()
    finish()
