"""Quiz notes wait for Return: migrations/2026120503_quiz_notes_wait.sql (G7 of the Quiz Answers Board build) on a
database rebuilt from the repo, which has G1 (2026120501) as live will have it (scripts/db-rebuild.mjs --check;
sections/2026-12-05-quiz-notes-wait.md). The world, the teacher's quizzes and the student's calls are
quiz_overrides.py's, quiz_returned.py's and quizzes_student.py's.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_notes_wait.py fingerprints   write the md5 the files carry
    PGPORT=<port> PGDATABASE=<db> python3 quiz_notes_wait.py                every scenario below
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  held      A class that holds grades until Return: a note written before the return reaches the student at the
            return; one written, changed or switched to For the Student after it does not, and the earlier version
            does not either (it waits); the next return sends the notes as they are; an Only Me note never; a note
            on a blank answer; with the answers too.
  atonce    A class that returns every save at once: a note written or changed after the return shows at once.
  same      Nothing else in the reply changes: the view is as G1 sent it; grade only sends no question; a quiz not
            returned sends nothing; stable.
  apply     the fingerprint check returns no rows, the pre-check only count rows (and counts the notes that would
            wait); each guard stops with the catalog unchanged; only quiz_result changes; no row changes; the md5;
            a second run changes nothing; the post-check; plain ASCII, no backslash, size.
  undo      puts quiz_result back at G1's md5 and touches no row; a second run, and a database without the file,
            change nothing; a changed function stops it; the file applies again after it.
  collations On ICU en-US and on C: the same md5s and post-check rows, and the same held view.
"""
import json, os, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, split, text_of
from catalog import catalog, differences, row_checksums, table_columns
import quiz_overrides as qo
import quiz_returned as qr
from quiz_overrides import piece, sent_try, NT, md5, quiet

FILE = '../2026120503_quiz_notes_wait.sql'
UNDO = 'quiz-notes-wait-undo.sql'
PRE = 'quiz-notes-wait-live-precheck.sql'
POST = 'quiz-notes-wait-live-postcheck.sql'
FPS = 'quiz-notes-wait-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST)
RESULT = 'student_submit.quiz_result(text,uuid,uuid,text)'
G1_MD5 = '4c24cd84522f1dcf9ddb3bfa1c599806'
ONLY_ME = 'ZQX-ONLY-ME-MARKER'

def applied(d): return md5(d, RESULT) != G1_MD5

def world(tag, with_file=False, template=None):
    """quiz_overrides.py's world on a template that has G1, as live will; then this file."""
    w = qo.world('nw_' + tag, with_file=False, template=template)
    if applied(w.d):  # migrations/baseline now carries this file: put G1's quiz_result back first, as the undo does
        r = w.d.file(UNDO); ok('(setup %s) the baseline has this file: its undo runs first' % tag, r == 'ok', r)
    ok('(setup %s) the template has G1 and not this file' % tag, not applied(w.d), md5(w.d, RESULT))
    if with_file:
        r = w.d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def notes(w, a):
    """question id -> the note the student is sent, or None while the quiz is not returned."""
    r = qr.R(w, a=a)
    return {x['id']: x['note'] for x in r['questions']} if r.get('returned') else None

def sent_and_confirmed(w, shows='right'):
    """A piece, Cece's try sent and confirmed, not returned: (assessment, questions, try)."""
    a, qq = piece(w, 'Notes', shows=shows)
    t = sent_try(w, a, qq)
    qr.levels(w, a, w.cece, [3, 2, 4]); qr.confirm(w, a, [(t, qr.M1(qq))])
    return a, qq, t

def pause(d):
    """Every write after this is later than every write before it."""
    d.run('select pg_sleep(0.02)')

# == held ==
def scen_held():
    w = world('held', with_file=True); d = w.d
    a, qq, t = sent_and_confirmed(w, 'answers')
    ch, tfq, nq, tx, mc = [x['id'] for x in qq]
    ok('held: the class holds grades until Return', d.one('select return_grades from course where id = :c', c=w.c) == 'on_return')
    NT(w, t, ch, 'Before the return.'); NT(w, t, tfq, 'You left this blank.'); NT(w, t, nq, ONLY_ME, True)
    ok('held: confirmed, not returned: returned false', qr.R(w, a=a) == qr.NOT_RETURNED)
    pause(d); qr.give_back(w, a, w.cece)
    n = notes(w, a)
    ok('held: notes written before the return reach the student at the return', n[ch] == 'Before the return.' and n[tfq] == 'You left this blank.', n)
    ok('held: an Only Me note, and a question with none, are null', n[nq] is None and n[tx] is None and n[mc] is None, n)
    pause(d); NT(w, t, tx, 'After the return.')
    ok('held: a note written after the return waits', notes(w, a)[tx] is None, notes(w, a))
    NT(w, t, ch, 'Changed after the return.')
    n = notes(w, a)
    ok('held: a note changed after the return waits, and the earlier version is not sent in its place', n[ch] is None, n)
    ok('held: a note not touched still shows', n[tfq] == 'You left this blank.', n)
    NT(w, t, mc, ONLY_ME, True); NT(w, t, mc, 'Now for the student.', False)
    ok('held: a note switched to For the Student after the return waits', notes(w, a)[mc] is None)
    ok('held: the Only Me marker is in no reply', ONLY_ME not in json.dumps(qr.R(w, a=a)))
    pause(d); qr.levels(w, a, w.cece, [4, 4, 4])
    ok('held: a grade changed after the return, not returned yet: the notes still wait', notes(w, a)[tx] is None)
    qr.give_back(w, a, w.cece)
    n = notes(w, a)
    ok('held: the next return sends the notes as they are now', n[tx] == 'After the return.' and n[ch] == 'Changed after the return.'
       and n[tfq] == 'You left this blank.' and n[mc] == 'Now for the student.', n)
    r = qr.R(w, a=a)
    ok('held: still no Only Me note', ONLY_ME not in json.dumps(r))
    ok('held (answers): each question has the keys it had, with note and accepted', all(set(x) == qr.K_ANSWERS | {'note', 'accepted'} for x in r['questions']))
    d.close()

# == atonce ==
def scen_atonce():
    w = world('atonce', with_file=True); d = w.d
    qr.at_once(w)
    a, qq, t = sent_and_confirmed(w)
    ch, tfq = qq[0]['id'], qq[1]['id']
    ok('atonce: returned with the marking', notes(w, a) is not None)
    pause(d); NT(w, t, ch, 'First.')
    ok('atonce: a note written after the return shows at once', notes(w, a)[ch] == 'First.', notes(w, a))
    pause(d); NT(w, t, ch, 'Changed.'); NT(w, t, tfq, 'Blank.')
    n = notes(w, a)
    ok('atonce: a note changed or added later shows at once', n[ch] == 'Changed.' and n[tfq] == 'Blank.', n)
    NT(w, t, tfq, 'Blank.', True)
    ok('atonce: Only Me hides it', notes(w, a)[tfq] is None)
    qr.at_once(w, False)
    d.close()

# == same ==
def scen_same():
    w = world('same'); d = w.d
    a, qq, t = sent_and_confirmed(w)
    NT(w, t, qq[0]['id'], 'A note.')
    pause(d); qr.give_back(w, a, w.cece)
    before = qr.R(w, a=a)
    ok('same (before the file): G1 sends the note', before['questions'][0]['note'] == 'A note.')
    r = d.file(FILE); ok('same: the file applies', r == 'ok', r)
    ok('same: the view is exactly as before', qr.R(w, a=a) == before, qr.R(w, a=a))
    qo.settings(w, a, shows='grade')
    r = qr.R(w, a=a)
    ok('same (grade): no questions', 'questions' not in r and 'note' not in json.dumps(r), r)
    other, oq = piece(w, 'Not Returned', shows='right')
    to = sent_try(w, other, oq); NT(w, to, oq[0]['id'], 'Early.')
    ok('same: a quiz not returned says returned false and sends no note', qr.R(w, a=other) == qr.NOT_RETURNED)
    ok('same: stable', d.one("select provolatile from pg_proc where oid = to_regprocedure('%s')" % RESULT) == 's')
    d.close()

# == apply ==
def scen_apply():
    w = world('apply'); d = w.d
    a, qq, t = sent_and_confirmed(w)
    NT(w, t, qq[0]['id'], 'Before.'); pause(d); qr.give_back(w, a, w.cece); pause(d); NT(w, t, qq[1]['id'], 'After.')
    r = d.file(FPS)
    ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only count rows', r == 'ok' and pre and all(x[0].startswith('count: ') for x in pre), pre)
    got = dict((x[0], x[1]) for x in pre)
    ok('apply: it counts the notes and the one that would wait', got['count: For the Student notes'] == '2'
       and got['count: notes that would wait for the next return'] == '1', pre)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, setup, undo_sql):
        d.run(setup); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(undo_sql)
    defn = d.one("select pg_get_functiondef(to_regprocedure('public._grade_return_holds(uuid)'))")
    stops('a relied-on function changed', defn.replace('select coalesce', 'select  coalesce'), defn)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % RESULT)
    stops('quiz_result changed', defn.replace('_left  int;', '_left   int;'), defn)
    stops('a column added to quiz_review', 'alter table public.quiz_review add column extra int', 'alter table public.quiz_review drop column extra')
    ok('apply: after the stops the catalog is as it was (but for dropped-column slots)', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = quiet(differences(cat0, catalog(d.c)))
    ok('apply: only quiz_result changes', gone and came and all('quiz_result' in l for l in gone + came), gone + came)
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes (every table, its columns)', all(rows1[k] == rows0[k] for k in rows0 if k != 'public.fv_idempotency'), [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok("apply: quiz_result is the md5 the file and the post-check carry", md5(d, RESULT) in text_of(FILE) and md5(d, RESULT) in text_of(POST), md5(d, RESULT))
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
    for f in FILES + (FPS,):
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    ok('apply: small enough to send whole', len(text_of(FILE).encode()) < 64000)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo'); d = w.d
    a, qq, t = sent_and_confirmed(w)
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    NT(w, t, qq[0]['id'], 'Kept.')
    rows1 = row_checksums(d.c)
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok("undo: quiz_result is G1's again, byte for byte", md5(d, RESULT) == G1_MD5, md5(d, RESULT))
    ok('undo: no row is touched', row_checksums(d.c) == rows1)
    ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and md5(d, RESULT) == G1_MD5, r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % RESULT)
    d.run(defn.replace('_left  int;', '_left   int;')); c1 = catalog(d.c)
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
        w = world('col_' + tag, template=db); d = w.d
        loc = d.all('select datlocprovider::text, datlocale, datcollate, datctype from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, want[tag]), loc == want[tag], loc)
        r = d.file(PRE); ok('collations %s: the pre-check returns only count rows' % tag, r == 'ok' and all(x[0].startswith('count: ') for x in d.rows), d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        a, qq, t = sent_and_confirmed(w)
        NT(w, t, qq[0]['id'], 'Before.'); pause(d); qr.give_back(w, a, w.cece); pause(d); NT(w, t, qq[1]['id'], 'After.')
        n = notes(w, a)
        ok('collations %s: a note before the return shows, one after waits' % tag, n[qq[0]['id']] == 'Before.' and n[qq[1]['id']] is None, n)
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and md5(d, RESULT) == G1_MD5, r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok', r)
        seen[tag] = (md5(d, RESULT), post)
        d.close()
    ok('collations: the same md5 under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

# == the md5 the files carry ==
def scen_fingerprints():
    w = world('fp'); d = w.d
    text = open(os.path.join(HERE, FILE)).read()
    last = "if md5(pg_get_functiondef(to_regprocedure('student_submit.quiz_result(text,uuid,uuid,text)'))) <> 'AFTER' then"
    if last not in text: sys.exit('the file has no AFTER to write')
    r = d.statements(split(text.replace(last, 'if false then')))
    if r != 'ok': sys.exit('the file without its last md5 check did not apply: ' + r)
    after = md5(d, RESULT); d.close()
    for f in FILES:
        p = os.path.join(HERE, f); t = open(p).read()
        open(p, 'w').write(t.replace("'AFTER'", "'%s'" % after))
    print('written: quiz_result after = %s' % after)

SCENARIOS = {'held': scen_held, 'atonce': scen_atonce, 'same': scen_same, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
