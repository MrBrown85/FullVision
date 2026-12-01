"""Highlight, superscript and subscript: migrations/2026120105_writing_marks.sql on a database rebuilt from the repo
and proved equal to live (scripts/db-rebuild.mjs --check; README.md, "Writing marks"). Built on student_writing.py's
world (its file applied, as live has it).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 writing_marks.py            every scenario
    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 writing_marks.py rule rows   or some

Never against gradebook-prod: a throwaway PostgreSQL 17 only.

  rule     PARITY. Every case of tests/fixtures/writing-rule.json: the old good ones keep their plain text and the
           old bad ones still stop with 22023, with the file applied; the marks' good ones give their plain text,
           and their bad ones stop with 22023. Before the file, every marks good case stops with 22023 (as the
           browser refuses them with the flag off).
  rows     a draft and a sent writing saved before the file are untouched and still meet the rule; with the file a
           student saves a draft with every mark, sends it, and the teacher's comment offsets are as for the same
           words without marks; a draft with both sup and sub is refused with nothing saved.
  apply    the fingerprints say no rows before; only _writing_runs changes in the catalog; a second run changes
           nothing; the post-check is ok on every row; a _writing_runs that is not the one tested stops the file
           with the catalog unchanged; the files are plain ASCII with no backslash.
  undo     refuses while a draft holds a mark, with nothing changed; with none, puts _writing_runs back byte for
           byte and leaves the catalog as before the file; a second run changes nothing; the file again after it.
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import student_writing as sw
from student_writing import world, ok, finish, J, doc, para, err, SAVE, START, A
from catalog import catalog, differences

# The template is rebuilt from the repo as live is now: 2026112702 and 2026113001 already applied. Its world is
# taken as it is (student_writing.py's would take 2026112702 back off, which 2026113001's patches refuse).
sw.applied = lambda d: False
_world = world
world = lambda tag: _world(tag, with_file=False)

MARKS = '../2026120105_writing_marks.sql'
UNDO = 'writing-marks-undo.sql'
FPS = 'writing-marks-live-fingerprints.sql'
POST = 'writing-marks-live-postcheck.sql'
FIX = json.load(open(os.path.join(HERE, '..', '..', 'tests', 'fixtures', 'writing-rule.json')))
RUNS = 'public._writing_runs(jsonb)'
BEFORE = '04fc22dfbf4abd15a9cd0fb4d0ff2d2d'
AFTER = 'd624a01f71eac86a4f4fe867306864ba'


def plain(d, b): return d.one('select public._writing_plain(:b::text::jsonb)', b=J(b))
def md5(d): return sw.md5(d, RUNS)


def scen_rule():
    w = world('mk_rule'); d = w.d
    for g in FIX['marks']['good']:
        r = err(lambda: plain(d, g['doc']))
        ok('rule: before the file, %s is refused with 22023' % g['name'], r is not None and r[1] == '22023', r)
    r = d.file(MARKS); ok('rule: the file applies', r == 'ok', r)
    for g in FIX['good'] + FIX['marks']['good']:
        got = err(lambda: plain(d, g['doc'])) or plain(d, g['doc'])
        ok('rule: %s gives its plain text' % g['name'], got == g['plain'], repr(got))
    for b in FIX['bad'] + FIX['marks']['bad']:
        r = err(lambda: plain(d, b['doc']))
        ok('rule: %s is refused with 22023' % b['name'], r is not None and r[1] == '22023', r)
    d.close()


def scen_rows():
    w = world('mk_rows'); d = w.d
    old = doc(para('Before the marks.'))
    r = SAVE(w, old, 0); ok('rows: a draft saved before the file', r.get('ok') is True, r)
    kept = d.all('select enrollment_id::text, body::text, plain, rev from writing_draft order by 1')
    r = d.file(MARKS); ok('rows: the file applies', r == 'ok', r)
    ok('rows: the draft saved before is untouched', d.all('select enrollment_id::text, body::text, plain, rev from writing_draft order by 1') == kept)
    ok('rows: every row still meets the rule',
       d.one('select count(*) from writing_draft where plain collate "C" <> public._writing_plain(body) collate "C"') == 0)
    marked = doc(para({'x': 'Water is '}, {'x': 'H', 'h': 'y'}, {'x': '2', 'sub': True, 'h': 'y'}, {'x': 'O in cm'}, {'x': '3', 'sup': True}))
    r = SAVE(w, marked, kept[0][3]); ok('rows: a draft with every mark is saved', r.get('ok') is True, r)
    ok('rows: its plain text has no trace of the marks', d.one('select plain from writing_draft') == 'Water is H2O in cm3')
    both = doc(para({'x': 'a', 'sup': True, 'sub': True}))
    rev = d.one('select rev from writing_draft')
    r = err(lambda: SAVE(w, both, rev))
    ok('rows: a draft with sup and sub on one run is refused with 22023', r is not None and r[1] == '22023', r)
    ok('rows: and nothing is saved', d.one('select plain from writing_draft') == 'Water is H2O in cm3' and d.one('select rev from writing_draft') == rev)
    r = START(w, rev); ok('rows: the marked draft is sent', r.get('ok') is True, r)
    ok('rows: the sent writing keeps its marks',
       json.loads(d.one('select body::text from submission_writing'))['blocks'][0]['c'][2] == {'x': '2', 'sub': True, 'h': 'y'})
    d.close()


def scen_apply():
    w = world('mk_apply'); d = w.d
    r = d.file(FPS); ok('apply: the fingerprints, before the file: no rows', r == 'ok' and d.rows == [], d.rows)
    before = catalog(d.c)
    r = d.file(MARKS); ok('apply: the file applies', r == 'ok', r)
    after = catalog(d.c)
    gone, came = differences(before, after)
    stray = [l for l in gone + came if '_writing_runs' not in l]
    ok('apply: only _writing_runs changes', stray == [] and (gone or came), (stray[:10], len(gone), len(came)))
    ok('apply: it is as written (%s)' % AFTER, md5(d) == AFTER, md5(d))
    r = d.file(MARKS); ok('apply: a second run applies', r == 'ok', r)
    ok('apply: and changes nothing', differences(after, catalog(d.c)) == ([], []))
    r = d.file(POST)
    ok('apply: the post-check is ok on every row', r == 'ok' and len(d.rows) == 6 and all(x[1] for x in d.rows), d.rows)
    d.close()
    w = world('mk_guard'); d = w.d
    body = sw.text_of(UNDO)
    body = body[body.index('create or replace function public._writing_runs'):body.index('$function$;') + len('$function$;')]
    d.run(body.replace("-- One line's runs", "-- one line's runs"))
    cat = catalog(d.c)
    r = d.file(MARKS)
    ok('apply: a _writing_runs not as tested stops the file', r.startswith('STOPPED') and 'Nothing was changed' in r, r)
    ok('apply: and the catalog is unchanged', differences(cat, catalog(d.c)) == ([], []))
    d.close()
    for f in (MARKS, UNDO, FPS, POST):
        raw = open(os.path.join(HERE, f), 'rb').read()
        ok('apply: %s is plain ASCII with no backslash' % f, all(b < 128 for b in raw) and b'\\' not in raw)


def scen_undo():
    w = world('mk_undo'); d = w.d
    before = catalog(d.c)
    d.file(MARKS)
    SAVE(w, doc(para({'x': 'hi', 'h': 'g'})), 0)
    cat = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: refuses while a draft holds a mark', r.startswith('STOPPED') and 'Nothing was changed' in r, r)
    ok('undo: and nothing changed', differences(cat, catalog(d.c)) == ([], []) and md5(d) == AFTER)
    rev = d.one('select rev from writing_draft')
    r = SAVE(w, doc(para('hi')), rev); ok('undo: the mark taken off', r.get('ok') is True, r)
    r = d.file(UNDO); ok('undo: runs', r == 'ok', r)
    ok('undo: _writing_runs back byte for byte', md5(d) == BEFORE, md5(d))
    ok('undo: the catalog as before the file', differences(before, catalog(d.c)) == ([], []), differences(before, catalog(d.c)))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and md5(d) == BEFORE, r)
    r = err(lambda: plain(d, doc(para({'x': 'a', 'h': 'y'}))))
    ok('undo: a mark is refused again', r is not None and r[1] == '22023', r)
    r = d.file(MARKS); ok('undo: the file applies again after it', r == 'ok' and md5(d) == AFTER, r)
    d.close()


SCENARIOS = {'rule': scen_rule, 'rows': scen_rows, 'apply': scen_apply, 'undo': scen_undo}

if __name__ == '__main__':
    for name in (sys.argv[1:] or list(SCENARIOS)):
        try:
            SCENARIOS[name]()
        except Exception:
            import traceback
            ok('%s: ran to the end' % name, False, traceback.format_exc()[-1500:])
    finish()
