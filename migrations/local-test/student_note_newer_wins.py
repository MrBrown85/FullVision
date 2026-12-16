"""A student's note, newer wins: migrations/2026121606_student_note_newer_wins.sql on a database rebuilt from the repo
and proved equal to the baseline (scripts/db-rebuild.mjs --check; sections/2026-12-16-student-note-newer-wins.md).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 student_note_newer_wins.py fingerprints   write the md5 lists
    PGPORT=<port> PGDATABASE=<db> python3 student_note_newer_wins.py                                  every scenario below
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

PGDATABASE is only a template (live's structure): every scenario runs on its own copy, made and dropped here, with
teachers A and B seeded by tests/db/seed.sql through the app's own functions. Never against gradebook-prod.

  rule       A save with no age applies and leaves one row; an older one changes nothing, is no error and moves no class
             version; a newer one replaces the row and moves the version; a clear leaves no row, and an older edit
             after it stays cleared; several old rows become one; with no note_state row, and after the released
             app's upsert_note, an older edit is dropped and a newer one applies; the same key twice writes once;
             another teacher is refused (P0002) and nothing changes; the released app's two calls still work.
  race       Two saves of one student's note at once: the second waits, and one row is left, the newer text.
  apply      The fingerprint check and the pre-check return no rows; each guard stops with the catalog unchanged; only
             set_student_note and note_state are added; no existing row changes; a second run changes nothing; the
             post-check every row ok; the counts query runs; plain ASCII, no backslash.
  undo       The undo leaves the catalog as before the file and every note row; changes nothing without the file or on a
             second run; the file applies again after it.
  collations On ICU en-US and on C: the same md5 and post-check rows.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of, admin
from catalog import catalog, differences, row_checksums, table_columns
from newer_change_wins import md5, u4, tup, listed, put_list, without_final, refused, quiet, grants, Raw

FILE = '../2026121606_student_note_newer_wins.sql'
UNDO = 'student-note-newer-wins-undo.sql'
PRE = 'student-note-newer-wins-live-precheck.sql'
POST = 'student-note-newer-wins-live-postcheck.sql'
FPS = 'student-note-newer-wins-live-fingerprints.sql'
COUNTS = 'student-note-newer-wins-live-counts.sql'
A = '00000000-0000-4000-8000-00000000000a'; B = '00000000-0000-4000-8000-00000000000b'
SEED = os.path.join(HERE, '..', '..', 'tests', 'db')
NEW = 'public.set_student_note(uuid,text,uuid,bigint)'
RELIES = ['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'public.fv_owns_enrollment(uuid)',
          'fv_private.change_time(bigint)', 'public._touch_course_sync_cursor_from_trigger()',
          'public.upsert_note(uuid,text,uuid)', 'public.delete_note(uuid)']
MAY = 'authenticated, service_role'
HOUR = 3600 * 1000

def applied(d): return md5(d, NEW) != 'absent'
def write(fn, name, rows):
    p = os.path.join(HERE, fn); t = put_list(open(p).read(), name, rows); open(p, 'w').write(t)

def scen_fingerprints():
    d = Copy('fp', template_only=True)
    try:
        relies = {s: md5(d, s) for s in RELIES}
        if 'absent' in relies.values(): sys.exit('the template lacks a function: rebuild it')
        path = os.path.join(HERE, FILE); text = put_list(open(path).read(), 'relies', [tup(s, relies[s]) for s in RELIES])
        r = d.statements(split(without_final(put_list(text, 'makes', [tup(NEW, '-')]))))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = md5(d, NEW)
        text = put_list(put_list(text, 'makes', [tup(NEW, after)]), 'after', [tup(NEW, after, MAY)])
        open(path, 'w').write(text)
        write(FPS, 'live', [tup(s, relies[s]) for s in RELIES]); write(POST, 'postcheck', [tup(NEW, after, MAY)])
        write(UNDO, 'undo', [tup(NEW, after)])
        print('written: %s %s' % (NEW, after))
    finally:
        d.close()

SEEDED = {}
def seeded(template=None):
    """Once per template: a copy without the file, with teachers A and B seeded through the app's own functions."""
    key = template or ''
    if key in SEEDED: return SEEDED[key]
    d = Db('m18_seeded' + ('_' + template if template else ''), template); d.run('set search_path = public')
    if applied(d):
        r = d.statements(split(text_of(UNDO)))
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for f in ('helpers.sql', 'seed.sql'):
        text = open(os.path.join(SEED, f)).read()
        if f == 'seed.sql':
            # The seed saves a note through set_student_note; this copy is from before the file, which makes it.
            text = '\n'.join(l for l in text.splitlines() if 'set_student_note' not in l) + '\n'
        for st in split(text): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.m18_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a, "
          f"rls_test.seed('{B}', 'bravo@example.test', 'Bravo') b")
    d.c.close()
    SEEDED[key] = d.name
    return d.name

class Copy(Db):
    def __init__(self, tag, with_file=False, template=None, template_only=False):
        Db.__init__(self, 'm18_' + tag, template if template_only else seeded(template))
        self.run('set search_path = public')
        if template_only:
            if applied(self) and self.file(UNDO) != 'ok': sys.exit('could not take the template back to before the file')
            return
        self.a, self.b = (json.loads(v) if isinstance(v, str) else v for v in self.all('select a::text, b::text from rls_test.m18_ids')[0])
        if with_file:
            r = self.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    def file(self, rel):
        r = self.statements(split(text_of(rel)))
        self.run('set search_path = public')
        return r
    def T(self, sql, uid=A, **kw): return self.teacher(sql, uid, **kw)
    def notes(self, ids=None): return [r[0] for r in self.all('select body from note where enrollment_id = :e order by created_at, body', e=(ids or self.a)['enrollment'])]
    def version(self): return self.one('select version from course_sync_cursor where course_id = :c', c=self.a['course'])

def save(d, body, ago=None, key=None, uid=A, ids=None):
    """As the app calls it through PostgREST: named arguments."""
    k = ('' if key is None else ', p_idempotency_key => cast(:k as uuid)') + ('' if ago is None else ', p_made_ms_ago => cast(:g as bigint)')
    kw = dict(({'k': key} if key is not None else {}), **({'g': ago} if ago is not None else {}))
    return d.T('set_student_note(p_enrollment_id => cast(:e as uuid), p_body => :b%s)' % k, uid, e=(ids or d.a)['enrollment'], b=body, **kw)

def scen_rule():
    d = Copy('rule', with_file=True)
    seed_note = d.notes()
    ok('rule: the seed left the student one note, by the released app\'s upsert_note', len(seed_note) == 1, seed_note)
    d.run("update note set created_at = now() - interval '2 hours' where enrollment_id = :e", e=d.a['enrollment'])
    v0 = d.version(); save(d, 'Typed three hours ago, offline', ago=3 * HOUR)
    ok("rule: after the released app's upsert_note and with no note_state row, an older edit is dropped, with no error and no version move",
       d.notes() == seed_note and d.version() == v0 and d.one('select count(*) from note_state') == 0, d.notes())
    save(d, 'Typed an hour ago', ago=HOUR)
    ok('rule: a newer edit replaces the note: one row, and the class\'s version moves', d.notes() == ['Typed an hour ago'] and d.version() > v0, d.notes())
    ok("rule: the row and note_state carry the change's time, an hour ago",
       d.one("select count(*) from note n join note_state s using (enrollment_id) where n.enrollment_id = :e and n.created_at = s.changed_at "
             "and abs(extract(epoch from now() - s.changed_at) - 3600) < 5", e=d.a['enrollment']) == 1)
    v1 = d.version(); save(d, 'Typed two hours ago on the laptop', ago=2 * HOUR)
    ok('rule: an older edit changes nothing and moves no version', d.notes() == ['Typed an hour ago'] and d.version() == v1, d.notes())
    save(d, 'Now')
    ok('rule: a save with no age is now, and wins', d.notes() == ['Now'], d.notes())
    save(d, '', ago=0)
    ok('rule: a clear leaves no row, and keeps its time', d.notes() == [] and d.one('select count(*) from note_state where enrollment_id = :e', e=d.a['enrollment']) == 1)
    save(d, 'An older edit, arriving after the clear', ago=HOUR)
    ok('rule: an older edit after a clear stays cleared', d.notes() == [], d.notes())
    save(d, '   ', ago=0); ok('rule: a body of spaces is a clear', d.notes() == [])
    # Several rows, as the released app leaves them after an offline start or two devices.
    for b in ('First row', 'Second row', 'Third row'): d.T("upsert_note(p_enrollment_id => cast(:e as uuid), p_body => :b)", e=d.a['enrollment'], b=b)
    ok("rule: the released app's upsert_note still works beside it, row on row", d.notes() == ['First row', 'Second row', 'Third row'], d.notes())
    save(d, 'An edit made before those rows arrived', ago=HOUR)
    ok("rule: an edit older than the released app's last write is dropped", len(d.notes()) == 3, d.notes())
    save(d, 'One note')
    ok('rule: several old rows become one', d.notes() == ['One note'], d.notes())
    k = u4(); save(d, 'Keyed', key=k, ago=0); n = d.one('select changed_at::text from note_state where enrollment_id = :e', e=d.a['enrollment'])
    save(d, 'Later'); save(d, 'Keyed', key=k, ago=0)
    ok('rule: the same key twice writes once', d.notes() == ['Later'] and n is not None, d.notes())
    other = d.notes(d.b)
    e = refused(lambda: save(d, 'Not mine', uid=A, ids=d.b))
    ok("rule: another teacher's student is refused (P0002) and nothing changes", e is not None and e[0] == 'P0002' and d.notes(d.b) == other, e)
    nid = d.one('select id::text from note where enrollment_id = :e', e=d.a['enrollment'])
    d.T('delete_note(cast(:i as uuid))', i=nid)
    ok("rule: the released app's delete_note still works", d.notes() == [])
    for role in ('fv_student_submit', 'fv_teacher_cards', 'anon'):
        if not d.one('select exists (select 1 from pg_roles where rolname = :r)', r=role): continue
        ok('rule: %s may not run it or touch note_state' % role, not d.one("select has_function_privilege(:r, :s, 'execute')", r=role, s=NEW)
           and not d.one("select has_table_privilege(:r, 'public.note_state', 'select')", r=role))
    d.close()

def scen_race():
    d = Copy('race', with_file=True)
    sql = "set_student_note(cast(:e as uuid), :b, cast(:k as uuid), :g)"
    for label, first, second, want in (('the newer second', (2000, 'Older'), (0, 'Newer'), ['Newer']), ('the older second', (0, 'Newer'), (2000, 'Older'), ['Newer'])):
        save(d, ''); d.run('delete from note_state')
        s1, s2 = Raw(d), Raw(d)
        s1.c.run('begin'); s1.T(sql, e=d.a['enrollment'], b=first[1], k=u4(), g=first[0])
        got = {}
        def again():
            try: s2.T(sql, e=d.a['enrollment'], b=second[1], k=u4(), g=second[0])
            except Exception as e: got['e'] = message(e)
        t = threading.Thread(target=again); t.start(); time.sleep(0.3); waited = t.is_alive(); s1.c.run('commit'); t.join(10)
        ok('race: two saves of one note at once, %s: the second waits, and one row is left, the newer text' % label,
           waited and 'e' not in got and d.notes() == want, (waited, got, d.notes()))
        s1.c.close(); s2.c.close()
    d.close()

def scen_apply():
    d = Copy('apply')
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(COUNTS); ok('apply: the counts query runs and reads three numbers', r == 'ok' and len(d.rows) == 3 and d.rows[2][1] == 0, d.rows)
    cat0 = catalog(d.c); cols0 = table_columns(d.c); rows0 = row_checksums(d.c, cols0)
    def stops(label, setup, undo_sql, precheck=False):
        d.run(setup)
        c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r)
        if precheck:
            r = d.file(PRE); ok('apply: the pre-check names %s' % label, r == 'ok' and len(d.rows) >= 1, (r, d.rows))
        d.run(undo_sql)
    for sig in RELIES:
        defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=sig)
        changed = re.sub(r'(?i)\bbegin\n', 'begin\n    -- changed\n', defn, count=1) if re.search(r'(?i)\bbegin\n', defn) else defn.replace('select ', 'select  ', 1)
        stops('%s changed' % sig, changed, defn)
    stops('a set_student_note made by something else', 'create function public.set_student_note(uuid, text, uuid, bigint) returns void language sql as $$ select $$',
          'drop function public.set_student_note(uuid, text, uuid, bigint)', precheck=True)
    stops('another set_student_note', 'create function public.set_student_note(uuid) returns int language sql as $$ select 1 $$',
          'drop function public.set_student_note(uuid)', precheck=True)
    ok('apply: after the stops the catalog is as it was', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    cat1 = catalog(d.c); gone, came = quiet(differences(cat0, cat1))
    # The foreign key to enrollment adds two internal triggers to enrollment: its count is the one line that changes.
    fk = lambda ls: [l for l in ls if not l.startswith('internal triggers enrollment ')]
    ok('apply: only set_student_note and note_state are added (and the foreign key\'s two internal triggers on enrollment)',
       fk(gone) == [] and came and all('set_student_note' in l or 'note_state' in l for l in fk(came)), (gone, [l for l in came if 'set_student_note' not in l and 'note_state' not in l][:5]))
    ok('apply: a teacher and the service role may run it; it is SECURITY INVOKER with search_path public',
       grants(d, NEW) == MAY and d.all("select prosecdef, proconfig::text from pg_proc where oid = to_regprocedure(:s)", s=NEW)[0] == [False, '{search_path=public}'], grants(d, NEW))
    ok("apply: the function is the header's md5", md5(d, NEW) == listed(text_of(FILE), 'after')[0][1])
    ok('apply: no existing row changes (every table, every column it had)', row_checksums(d.c, cols0) == rows0)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == 5 and all(x[1] == 'ok' for x in post), post)
    r = d.file(PRE); ok('apply: after the file, the pre-check names what is already there', r == 'ok' and len(d.rows) == 2, d.rows)
    for f in (FILE, UNDO, PRE, POST, FPS, COUNTS):
        t_ = text_of(f); ok('apply: %s is plain ASCII, no backslash' % f, all(ord(ch) < 128 for ch in t_) and '\\' not in t_)
    d.close()

def scen_undo():
    d = Copy('undo')
    cat0 = catalog(d.c); cols0 = table_columns(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: the file applies', r == 'ok', r)
    save(d, 'Saved through the new function'); kept = row_checksums(d.c, cols0)
    r = d.file(UNDO); ok('undo: runs', r == 'ok' and not applied(d), r)
    ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    ok('undo: every row of every table it had is kept, the note saved meanwhile too', row_checksums(d.c, cols0) == kept and d.notes() == ['Saved through the new function'])
    c2 = catalog(d.c)
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and catalog(d.c) == c2, r)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    save(d, 'Aged an hour, after the table was made again', ago=HOUR)
    ok('undo: after it the note\'s own created_at still stands in: the older edit is dropped', d.notes() == ['Saved through the new function'], d.notes())
    d.close()

def scen_collations():
    seen = {}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('collations: FV_ICU_DB and FV_C_DB name the two templates', False); return
        d = Copy('col_' + tag, template=db)
        loc = d.all('select datlocprovider::text, datcollate from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, loc), loc == (['i', 'en_US.UTF-8'] if tag == 'icu' else ['c', 'C']), loc)
        r = d.file(FILE); ok('collations %s: the file applies' % tag, r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        save(d, 'Newer', ago=0); save(d, 'Older', ago=HOUR)
        ok('collations %s: the newer change wins' % tag, d.notes() == ['Newer'], d.notes())
        seen[tag] = (md5(d, NEW), post)
        d.close()
    ok('collations: the same md5 and post-check rows under ICU en-US and under C', seen['icu'] == seen['c'])

SCENARIOS = {'rule': scen_rule, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    try:
        if args == ['fingerprints']:
            scen_fingerprints(); sys.exit(0)
        for name in (args or SCENARIOS):
            SCENARIOS[name]()
    finally:
        for name in SEEDED.values():
            admin('drop database if exists "%s" with (force)' % name)
    finish()
