"""A note changed after Return needs Return again: migrations/2026120505_quiz_note_needs_return.sql (G7b of the Quiz
Answers Board build) on a database rebuilt from the repo, which has 2026120503 as live will have it
(scripts/db-rebuild.mjs --check; sections/2026-12-05-quiz-note-needs-return.md). The world, the quizzes and the
calls are quiz_notes_wait.py's.

    PGPORT=<port> PGDATABASE=<db> python3 quiz_note_needs_return.py fingerprints   write the md5 the files carry
    PGPORT=<port> PGDATABASE=<db> python3 quiz_note_needs_return.py                every scenario below
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here.
Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  held       A class that holds grades: a For the Student note written or changed after the return makes the grade a
             draft that keeps the returned copy; an Only Me note, the same note again, and a note before the return
             do not; the student still sees the old result; the next return sends the note.
  atonce     A class that returns every save at once: no draft.
  apply      fingerprints, pre-check, each guard stops, only note_quiz_answer changes, no row changes, a second run,
             the post-check, plain ASCII.
  undo       puts note_quiz_answer back at the earlier md5 and touches no row; a second run changes nothing.
  collations On ICU en-US and on C: the same md5 and post-check rows.
"""
import os, sys
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, split, text_of
from catalog import catalog, differences, row_checksums, table_columns
import quiz_overrides as qo
import quiz_returned as qr
import quiz_notes_wait as nw
from quiz_overrides import NT, md5, quiet

FILE = '../2026120505_quiz_note_needs_return.sql'
UNDO = 'quiz-note-needs-return-undo.sql'
PRE = 'quiz-note-needs-return-live-precheck.sql'
POST = 'quiz-note-needs-return-live-postcheck.sql'
FPS = 'quiz-note-needs-return-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST)
FN = 'public.note_quiz_answer(uuid,uuid,text,boolean,uuid)'
BEFORE_MD5 = '4fa22174eb40a48a0630e1b2f05f662a'

def applied(d): return md5(d, FN) != BEFORE_MD5

def world(tag, with_file=False, template=None):
    w = nw.world('nr_' + tag, with_file=True, template=template)
    if applied(w.d):  # the baseline carries this file: its undo puts the earlier function back first
        r = w.d.file(UNDO); ok('(setup %s) the baseline has this file: its undo runs first' % tag, r == 'ok', r)
    ok('(setup %s) the template has 2026120503 applied and not this file' % tag, not applied(w.d), md5(w.d, FN))
    if with_file:
        r = w.d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

def cell(w, a):
    """(is_draft, whether the returned copy is kept) of Cece's grade on the quiz."""
    return tuple(w.d.all('select is_draft, returned_copy is not null from grade_return where enrollment_id = :e and assessment_id = :a', e=w.cece, a=a)[0])

def returned_quiz(w, tag='Notes'):
    """A quiz with Cece's try sent, confirmed and returned, a note on one answer before the return."""
    a, qq, t = nw.sent_and_confirmed(w, 'answers')
    NT(w, t, qq[0]['id'], 'Before the return.')
    nw.pause(w.d); qr.give_back(w, a, w.cece)
    return a, qq, t

def scen_held():
    w = world('held', with_file=True); d = w.d
    a, qq, t = returned_quiz(w)
    ch, tfq, nq = [x['id'] for x in qq[:3]]
    ok('held: returned, not a draft', cell(w, a) == (False, False), cell(w, a))
    NT(w, t, nq, 'Only for me.', True)
    ok('held: an Only Me note changes nothing', cell(w, a) == (False, False), cell(w, a))
    NT(w, t, ch, 'Before the return.')
    ok('held: the same note again changes nothing', cell(w, a) == (False, False), cell(w, a))
    nw.pause(d); NT(w, t, tfq, 'After the return.')
    ok('held: a new For the Student note after the return makes a draft that keeps the returned copy', cell(w, a) == (True, True), cell(w, a))
    ok('held: the student does not see the new note yet', nw.notes(w, a)[tfq] is None, nw.notes(w, a))
    qr.give_back(w, a, w.cece)
    ok('held: the next return clears the draft and sends the note', cell(w, a) == (False, False) and nw.notes(w, a)[tfq] == 'After the return.', nw.notes(w, a))
    nw.pause(d); NT(w, t, ch, 'Changed after the return.')
    ok('held: a changed note makes a draft', cell(w, a) == (True, True), cell(w, a))
    qr.give_back(w, a, w.cece); nw.pause(d); NT(w, t, ch, None)
    ok('held: taking a note away makes a draft', cell(w, a) == (True, True), cell(w, a))
    qr.give_back(w, a, w.cece); NT(w, t, nq, 'Only for me, again.', True); NT(w, t, nq, None)
    ok('held: an Only Me note changed or removed changes nothing', cell(w, a) == (False, False), cell(w, a))
    NT(w, t, nq, 'Now for the student.', True); NT(w, t, nq, 'Now for the student.', False)
    ok('held: an Only Me note switched to For the Student makes a draft', cell(w, a) == (True, True), cell(w, a))
    d.close()

def scen_atonce():
    w = world('atonce', with_file=True); d = w.d
    qr.at_once(w)
    a, qq, t = nw.sent_and_confirmed(w)
    nw.pause(d); NT(w, t, qq[0]['id'], 'Later.')
    ok('atonce: no draft where every save is returned at once', cell(w, a)[0] is False, cell(w, a))
    qr.at_once(w, False)
    d.close()

def scen_apply():
    w = world('apply'); d = w.d
    a, qq, t = returned_quiz(w)
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns only count rows', r == 'ok' and pre and all(x[0].startswith('count: ') for x in pre), pre)
    got = dict((x[0], x[1]) for x in pre)
    ok('apply: it counts the note and the returned grade it would make a draft', got['count: For the Student notes'] == '1'
       and got['count: returned grades with a For the Student note, in a class that holds grades'] == '1', pre)
    cat0 = catalog(d.c); rows0 = row_checksums(d.c)
    def stops(label, setup, undo_sql):
        d.run(setup); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(undo_sql)
    defn = d.one("select pg_get_functiondef(to_regprocedure('public._grade_return_holds(uuid)'))")
    stops('a relied-on function changed', defn.replace('select coalesce', 'select  coalesce'), defn)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % FN)
    stops('note_quiz_answer changed', defn.replace('_out    jsonb;', '_out     jsonb;'), defn)
    ok('apply: after the stops the catalog is as it was', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    gone, came = quiet(differences(cat0, catalog(d.c)))
    ok('apply: only note_quiz_answer changes', gone and came and all('note_quiz_answer' in l for l in gone + came), gone + came)
    rows1 = row_checksums(d.c, cols0)
    ok('apply: no existing row changes', all(rows1[k] == rows0[k] for k in rows0 if k != 'public.fv_idempotency'), [k for k in rows0 if rows1.get(k) != rows0[k]])
    ok('apply: the md5 the file and the post-check carry', md5(d, FN) in text_of(FILE) and md5(d, FN) in text_of(POST), md5(d, FN))
    cat1 = catalog(d.c)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
    for f in FILES + (FPS,):
        raw = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in raw) and '\\' not in raw)
    d.close()

def scen_undo():
    w = world('undo'); d = w.d
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    a, qq, t = returned_quiz(w); NT(w, t, qq[1]['id'], 'Kept.')
    rows1 = row_checksums(d.c)
    r = d.file(UNDO); ok('undo: runs', r == 'ok' and md5(d, FN) == BEFORE_MD5, r)
    ok('undo: no row is touched', row_checksums(d.c) == rows1)
    ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and md5(d, FN) == BEFORE_MD5, r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % FN)
    d.run(defn.replace('_out    jsonb;', '_out     jsonb;')); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a changed function stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.close()

def scen_collations():
    seen = {}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('collations: FV_ICU_DB and FV_C_DB name the two templates', False); return
        w = world('col_' + tag, template=db); d = w.d
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        a, qq, t = returned_quiz(w); nw.pause(d); NT(w, t, qq[1]['id'], 'After.')
        ok('collations %s: a note after the return makes a draft' % tag, cell(w, a) == (True, True), cell(w, a))
        seen[tag] = (md5(d, FN), post)
        d.close()
    ok('collations: the same md5 under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

def scen_fingerprints():
    w = world('fp'); d = w.d
    text = open(os.path.join(HERE, FILE)).read()
    last = "if md5(pg_get_functiondef(to_regprocedure(_fn))) <> 'AFTER' then"
    if last not in text: sys.exit('the file has no AFTER to write')
    r = d.statements(split(text.replace(last, 'if false then')))
    if r != 'ok': sys.exit('the file without its last md5 check did not apply: ' + r)
    after = md5(d, FN); d.close()
    for f in FILES:
        p = os.path.join(HERE, f); t = open(p).read()
        open(p, 'w').write(t.replace("'AFTER'", "'%s'" % after))
    print('written: note_quiz_answer after = %s' % after)

SCENARIOS = {'held': scen_held, 'atonce': scen_atonce, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for name in (args or SCENARIOS):
        SCENARIOS[name]()
    finish()
