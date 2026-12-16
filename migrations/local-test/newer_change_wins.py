"""The newer change wins: migrations/2026121601_newer_change_wins.sql on a database rebuilt from the repo and proved
equal to the baseline (scripts/db-rebuild.mjs --check; sections/2026-12-16-newer-change-wins.md).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 newer_change_wins.py fingerprints   write the md5 lists
    PGPORT=<port> PGDATABASE=<db> python3 newer_change_wins.py                                  every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 newer_change_wins.py rule race                        or some
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, with live's default privileges
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)
    FV_RACE_RUNS=<n>     how many times each pair of scenario race runs (default 60)

PGDATABASE is only a template (live's structure, before the file): every scenario runs on its own copy, made and
dropped here, with teachers A and B seeded by tests/db/seed.sql through the app's own functions. Never against
gradebook-prod: a throwaway PostgreSQL 17 only.

  released  What the app in teachers' browsers sends today (each of the six with its named arguments, with and
            without an idempotency key, and no age) answers and writes the same with and without the file; a cleared
            self-assessment answers null both ways and is not listed either way.
  clock     fv_private.change_time: no age and a negative age are now; an hour is an hour ago; 400 days is exactly 180
            days ago, never now. newer_wins_since is the marker's time.
  rule      For each of the six: a write with no age applies; one aged older than the row's change changes nothing,
            answers the row's id, moves no updated_at and no class version; a newer one applies; a tie applies; the
            older write sent again with its key writes nothing and answers the same; another teacher is refused. A row
            from before the file settles by its updated_at.
  rating    Group by group: an older comment does not undo a newer habit tick; an older approval does not land on a
            newer comment; on a row written before the file, a habits tick aged one hour and then a comment aged two
            hours both stand; a payload with one older group and one newer keeps the newer only; attendance is its own
            group; a first save of a rating, however old, applies.
  cleared   A self-assessment cleared, then an older set: stays cleared, the row kept emptied and not listed; a newer
            set brings it back. Another teacher's clear writes nothing. A direct update of a row with no changed_at
            stamps it; the list gives a row from before the file its updated_at; goal dates leave out an empty goal.
  student   A questionnaire answer sent as fv_student_submit (student_submit.answer) stamps the row's changed_at and
            moves the class's version; the teacher's older offline edit does not overwrite it; a later one does. The
            student page's roles hold no grant on any new function.
  race      docs/migrations.md item 8. Two saves of one rating at once, different groups, on a row and on no row: both
            groups' values and times stand. The teacher's self-assessment save against the student's answer on the
            same student, many times: no deadlock, both land. The same key from two sessions: one write.
  apply     The fingerprint check and the pre-check return no rows; each guard stops with the catalog unchanged; only
            what the file names changes; grants; no existing row changes; a second run changes nothing and keeps
            newer_wins_since; the post-check every row ok; plain ASCII, no backslash-u; small enough to send.
  undo      The fast stop puts the six back as 2026121501 left them and touches nothing else; the full removal leaves
            the catalog as before the file, deletes only emptied self-assessments, keeps every other row; each changes
            nothing on a database without the file or on a second run; the file applies again after either.
  collations On ICU en-US and on C: the same md5s and post-check rows.
"""
import datetime, hashlib, json, os, re, secrets, sys, threading, time, uuid
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of, admin, KEY_ID, FAKE_KEY, code_tag, key_id
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs

FILE = '../2026121601_newer_change_wins.sql'
STOP = 'newer-change-wins-stop.sql'
UNDO = 'newer-change-wins-undo.sql'
PRE = 'newer-change-wins-live-precheck.sql'
POST = 'newer-change-wins-live-postcheck.sql'
FPS = 'newer-change-wins-live-fingerprints.sql'
A = '00000000-0000-4000-8000-00000000000a'; B = '00000000-0000-4000-8000-00000000000b'
SEED = os.path.join(HERE, '..', '..', 'tests', 'db')
SIX = [('upsert_goal', 'uuid,uuid,text,uuid'), ('upsert_reflection', 'uuid,uuid,text,integer,uuid'),
       ('upsert_core_self_assessment', 'uuid,text,text,integer,text,text,uuid'), ('save_report_config', 'uuid,jsonb,text,uuid'),
       ('save_term_rating', 'uuid,integer,jsonb,uuid'), ('save_term_attendance', 'uuid,integer,integer,integer,uuid')]
OLD = ['public.%s(%s)' % s for s in SIX]
NEW = ['public.%s(%s,bigint)' % s for s in SIX]
LISTS = ['public.list_course_core_self_assessments(uuid)', 'public.list_course_goal_dates(uuid)']
HELPERS = ['fv_private.change_time(bigint)', 'fv_private.newer_wins_since()']
TRIGGER_FN = 'fv_private.core_self_changed_at()'
RELIES = ['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'fv_private.term_rating_lists(uuid,jsonb)',
          'public.fv_owns_enrollment(uuid)', 'public._touch_course_sync_cursor_from_trigger()',
          'student_submit.answer(text,uuid,uuid,jsonb,text)']
MAY = 'authenticated, service_role'
HOUR = 3600 * 1000

def md5(d, sig): return d.one("select coalesce(md5(pg_get_functiondef(to_regprocedure(:s))), 'absent')", s=sig)
def applied(d): return md5(d, NEW[0]) != 'absent'
def u4(): return str(uuid.uuid4())
def q(s): return "'" + s.replace("'", "''") + "'"
def tup(*v): return '(' + ', '.join(q(x) for x in v) + ')'
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith('(')]
def put_list(text, name, rows):
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN %s\n)(.*?)([ \t]*-- FINGERPRINTS-END)' % re.escape(name), re.S)
    m = pat.search(text)
    if not m: sys.exit('no list %s' % name)
    ind = re.match(r'[ \t]*', m.group(3)).group(0)
    return text[:m.start(2)] + ',\n'.join(ind + r for r in rows) + '\n' + text[m.start(3):]
def without_final(text):
    a = text.index('do $final$'); b = text.index('$final$;', a + 12) + len('$final$;')
    return text[:a] + text[b:]
def refused(fn):
    try:
        fn(); return None
    except Exception as e:
        return (sqlstate(e), message(e))
def quiet(diff):
    gone, came = ([l for l in side if not l.startswith(('depends', 'dropped columns'))] for side in diff)
    return [l for l in gone if l not in came], [l for l in came if l not in gone]
def grants(d, sig):
    return ', '.join(r[0] for r in d.all(
        "select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end "
        "from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a "
        "where p.oid = to_regprocedure(:s) and a.grantee <> p.proowner order by 1", s=sig))

# == The md5 lists the files carry ==
def scen_fingerprints():
    d = Copy('fp', template_only=True)
    try:
        if applied(d): sys.exit('the template already has the file: rebuild it from the baseline')
        before = {s: md5(d, s) for s in OLD + LISTS}; relies = {s: md5(d, s) for s in RELIES}
        if 'absent' in list(before.values()) + list(relies.values()): sys.exit('the template lacks a function: rebuild it')
        path = os.path.join(HERE, FILE); text = open(path).read()
        six = lambda after: [tup(n, o, before[o], w, after.get(w, '-')) for (n, _), o, w in zip(SIX, OLD, NEW)]
        text = put_list(text, 'relies', [tup(s, relies[s]) for s in RELIES])
        text = put_list(text, 'replaces', six({}))
        text = put_list(text, 'lists', [tup(s, before[s], before[s]) for s in LISTS])
        r = d.statements(split(without_final(text)))
        if r != 'ok': sys.exit('the file without its last check did not apply: ' + r)
        after = {s: md5(d, s) for s in NEW + LISTS + HELPERS + [TRIGGER_FN]}
        rows = ([tup(w, after[w], o, MAY) for o, w in zip(OLD, NEW)] + [tup(s, after[s], '', MAY) for s in LISTS + HELPERS]
                + [tup(TRIGGER_FN, after[TRIGGER_FN], '', '')])
        text = put_list(text, 'replaces', six(after))
        text = put_list(text, 'lists', [tup(s, before[s], after[s]) for s in LISTS])
        text = put_list(text, 'after', rows)
        open(path, 'w').write(text)
        for fn, name, new in ((FPS, 'live', [tup(s, before[s]) for s in OLD + LISTS] + [tup(s, relies[s]) for s in RELIES]),
                              (PRE, 'precheck', [tup(n, o, w) for (n, _), o, w in zip(SIX, OLD, NEW)]), (POST, 'postcheck', rows)):
            p = os.path.join(HERE, fn); t_ = put_list(open(p).read(), name, new); open(p, 'w').write(t_)
        for fn in (STOP, UNDO):
            p = os.path.join(HERE, fn); t = put_list(open(p).read(), 'undo', six(after))
            back = [tup(o, before[o], w) for o, w in zip(OLD, NEW)]
            if fn == UNDO: back += [tup(s, before[s], '') for s in LISTS]
            t = put_list(t, 'undo-after', back); open(p, 'w').write(t)
        print('written:\n' + '\n'.join('%s %s -> %s' % (o, before[o], after[w]) for o, w in zip(OLD, NEW)))
    finally:
        d.close()

# == The world ==
SEEDED = {}
def seeded(template=None):
    """Once per template: a copy without the file, with teachers A and B seeded through the app's own functions."""
    key = template or ''
    if key in SEEDED: return SEEDED[key]
    d = Db('m9_seeded' + ('_' + template if template else ''), template); d.run('set search_path = public')
    if applied(d):
        r = d.statements(split(text_of(UNDO)))
        if r != 'ok' or applied(d): sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for f in ('helpers.sql', 'seed.sql'):
        text = open(os.path.join(SEED, f)).read()
        if f == 'seed.sql':
            # The seed gives the marker table its row; this copy is from before the file, which makes the table.
            line = [l for l in text.splitlines() if 'fv_newer_wins_marker' in l]
            if len(line) != 1: sys.exit('tests/db/seed.sql no longer has its one line for fv_newer_wins_marker')
            text = text.replace(line[0] + '\n', '')
        for st in split(text): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.m9_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a, "
          f"rls_test.seed('{B}', 'bravo@example.test', 'Bravo') b")
    d.c.close()
    SEEDED[key] = d.name
    return d.name

class Copy(Db):
    """A copy of the seeded database; self.a and self.b are the ids rls_test.seed answered for A and B."""
    def __init__(self, tag, with_file=False, template=None, template_only=False):
        Db.__init__(self, 'm9_' + tag, template if template_only else seeded(template))
        self.run('set search_path = public')
        if template_only:
            if applied(self):
                r = self.file(UNDO)
                if r != 'ok': sys.exit('could not take the template back to before the file: ' + r)
            return
        self.a, self.b = (json.loads(v) if isinstance(v, str) else v for v in self.all('select a::text, b::text from rls_test.m9_ids')[0])
        if qs.NONSUPER:
            flags = qs.as_live_postgres(self)
            # The edge function's login belongs to the whole server; the stand-in for live's postgres may act as it.
            admin("do $r$ begin if not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then "
                  "create role fv_student_submit nologin; end if; end $r$")
            admin('grant fv_student_submit to "%s"' % qs.NONSUPER)
            ok('(setup %s) every later statement is a role that is not a superuser, as live\'s postgres' % tag, flags == 'falsetruetrue', flags)
        if with_file:
            r = self.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    def file(self, rel):
        r = self.statements(split(text_of(rel)))
        self.run('set search_path = public')
        return r
    def T(self, sql, uid=A, **kw): return self.teacher(sql, uid, **kw)
    def idem(self, uid=A): return self.one('select count(*) from fv_idempotency where teacher_id = :u', u=uid)
    def version(self, ids): return self.one('select version from course_sync_cursor where course_id = :c', c=ids['course'])
    def old_row(self, table, where, days=3, **kw):
        """Makes a row look written `days` ago and before the file: its times moved back, changed_at and field_changed
        emptied, as the owner, with the row's triggers off."""
        extra = ", field_changed = '{}'" if table == 'term_rating' else ', changed_at = null'
        self.quietly(table, "update %s set updated_at = now() - make_interval(days => %d)%s where %s" % (table, days, extra, where), **kw)
    def quietly(self, table, sql, **kw):
        """One statement as the owner with the table's own triggers off (the owner may; a superuser is not needed)."""
        self.run('alter table %s disable trigger user' % table)
        try: self.run(sql, **kw)
        finally: self.run('alter table %s enable trigger user' % table)

# The six, as the app calls them through PostgREST: named arguments. `v` is the words or number a save writes; `key`
# None sends no key and `ago` None no age, as the released app does.
def call(d, name, ids, v, key=None, ago=None, uid=A, level=3, payload=None):
    e, c, sec = ids['enrollment'], ids['course'], ids['section']
    k = ('' if key is None else ', p_idempotency_key => cast(:k as uuid)') + ('' if ago is None else ', p_made_ms_ago => cast(:g as bigint)')
    kw = dict(({'k': key} if key is not None else {}), **({'g': ago} if ago is not None else {}))
    if name == 'save_term_rating':
        p = payload if payload is not None else {'narrative_html': v}
        return d.T('save_term_rating(p_enrollment_id => cast(:e as uuid), p_term => 2, p_payload => cast(:p as jsonb)%s)' % k,
                   uid, e=e, p=json.dumps(p), **kw)
    if name == 'save_report_config':
        return d.T('save_report_config(p_course_id => cast(:c as uuid), p_blocks_config => cast(:b as jsonb), p_preset => null%s)' % k,
                   uid, c=c, b=json.dumps({'note': v}), **kw)
    if name == 'upsert_goal':
        return d.T('upsert_goal(p_enrollment_id => cast(:e as uuid), p_section_id => cast(:s as uuid), p_body => :v%s)' % k,
                   uid, e=e, s=sec, v=v, **kw)
    if name == 'upsert_core_self_assessment':
        return d.T("upsert_core_self_assessment(p_enrollment_id => cast(:e as uuid), p_core_id => 'CT', p_term_key => 'T2', "
                   "p_level => cast(:l as integer), p_body => :v, p_goal => null%s)" % k, uid, e=e, l=level, v=v, **kw)
    if name == 'upsert_reflection':
        return d.T('upsert_reflection(p_enrollment_id => cast(:e as uuid), p_section_id => cast(:s as uuid), p_body => :v, '
                   'p_confidence => 4%s)' % k, uid, e=e, s=sec, v=v, **kw)
    if name == 'save_term_attendance':
        return d.T('save_term_attendance(p_enrollment_id => cast(:e as uuid), p_term => 2, p_absences => cast(:v as integer), '
                   'p_lates => 1%s)' % k, uid, e=e, v=len(v), **kw)
    raise KeyError(name)

ROW = {
    'save_term_rating': ('narrative_html', 'term_rating', 'enrollment_id = :e and term = 2'),
    'save_report_config': ("blocks_config->>'note'", 'report_config', 'course_id = :c'),
    'upsert_goal': ('body', 'goal', 'enrollment_id = :e and section_id = :s'),
    'upsert_core_self_assessment': ('body', 'core_self_assessment', "enrollment_id = :e and core_id = 'CT' and term_key = 'T2'"),
    'upsert_reflection': ('body', 'reflection', 'enrollment_id = :e and section_id = :s'),
    'save_term_attendance': ('absences::text', 'term_rating', 'enrollment_id = :e and term = 2'),
}
def where(name, ids):
    col, table, w = ROW[name]
    kw = {k: v for k, v in (('e', ids['enrollment']), ('c', ids['course']), ('s', ids['section'])) if ':' + k in w}
    return col, table, w, kw
def row(d, name, ids):
    """What the save wrote, and when (updated_at), read as the owner."""
    col, table, w, kw = where(name, ids)
    r = d.all('select %s, updated_at::text, id_or.x from %s, lateral (select 1 x) id_or where %s' % (col, table, w), **kw)
    return tuple(r[0][:2]) if r else None
def row_id(d, name, ids):
    col, table, w, kw = where(name, ids)
    return None if table == 'report_config' else d.one('select id::text from %s where %s' % (table, w), **kw)
def words(name, v): return str(len(v)) if name == 'save_term_attendance' else v
def shape(ans): return 'null' if ans is None else 'an id' if re.fullmatch(r'[0-9a-f-]{36}', str(ans)) else str(ans)
def rating(d, ids, term=2):
    r = d.all("select narrative_html, habits::text, approved_at is not null, absences, field_changed::text from term_rating "
              "where enrollment_id = :e and term = :t", e=ids['enrollment'], t=term)
    return None if not r else dict(zip(('nar', 'habits', 'approved', 'absences', 'fc'), [r[0][0], json.loads(r[0][1]), r[0][2], r[0][3], json.loads(r[0][4])]))
def core_list(d, ids, uid=A):
    r = d.T('list_course_core_self_assessments(cast(:c as uuid))', uid, c=ids['course'])
    r = json.loads(r) if isinstance(r, str) else (r or {})
    return (r.get(ids['enrollment']) or {}).get('T2', {}).get('CT')

# == released ==
def scen_released():
    seen = {}
    for tag, with_file in (('rel_before', False), ('rel_after', True)):
        d = Copy(tag, with_file=with_file)
        answers = []
        for name, _ in SIX:
            a1 = call(d, name, d.a, 'Alpha first ' + name)
            a2 = call(d, name, d.a, 'Alpha second ' + name, key=u4())
            a3 = call(d, name, d.a, 'Alpha third, ' + name)
            answers.append((name, shape(a1), shape(a2), shape(a3), row(d, name, d.a)[0]))
        ok('released (%s): each call, with a key and without, writes; the last words stay' % tag,
           all(x[4] == words(x[0], 'Alpha third, ' + x[0]) for x in answers), answers)
        e = refused(lambda: d.T("upsert_core_self_assessment(cast(:e as uuid), 'CT', 'T2', null, null, null)", e=d.a['enrollment']))
        answers.append(('core removal, positional', e, core_list(d, d.a)))
        a = d.T("upsert_core_self_assessment(p_enrollment_id => cast(:e as uuid), p_core_id => 'CT', p_term_key => 'T2', p_level => null, "
                "p_body => '', p_goal => null, p_idempotency_key => cast(:k as uuid))", e=d.a['enrollment'], k=u4())
        answers.append(('core removal, keyed', a, core_list(d, d.a)))
        dates = d.T('list_course_goal_dates(cast(:c as uuid))', c=d.a['course'])
        answers.append(('goal dates', sorted((json.loads(dates) if isinstance(dates, str) else dates).keys()) == sorted(
            r[0] for r in d.all('select distinct g.enrollment_id::text from goal g join enrollment e on e.id = g.enrollment_id where e.course_id = :c', c=d.a['course']))))
        seen[tag] = answers
        d.close()
    ok('released: the same answers and rows with and without the file', seen['rel_before'] == seen['rel_after'], seen)

# == clock ==
def scen_clock():
    d = Copy('clock', with_file=True)
    r = d.all("""select extract(epoch from clock_timestamp() - fv_private.change_time(null)),
                        extract(epoch from clock_timestamp() - fv_private.change_time(-5000)),
                        extract(epoch from clock_timestamp() - fv_private.change_time(3600000)),
                        extract(epoch from clock_timestamp() - fv_private.change_time(400::bigint * 86400000)),
                        extract(epoch from clock_timestamp() - fv_private.change_time(15552000000)),
                        extract(epoch from clock_timestamp() - fv_private.change_time(9223372036854775807))""")[0]
    r = [float(x) for x in r]
    ok('clock: no age is now', abs(r[0]) < 1, r)
    ok('clock: a negative age is now, never the future', abs(r[1]) < 1, r)
    ok('clock: an hour is an hour ago', abs(r[2] - 3600) < 1, r)
    ok('clock: 400 days is exactly 180 days ago, never now', abs(r[3] - 180 * 86400) < 1, r)
    ok('clock: 180 days is 180 days; the largest number there is is 180 days', all(abs(x - 180 * 86400) < 1 for x in r[4:]), r)
    for tz in ('UTC', 'America/Vancouver', 'Asia/Kolkata'):
        d.run("set timezone = '%s'" % tz)
        x = float(d.one('select extract(epoch from clock_timestamp() - fv_private.change_time(3600000))'))
        ok('clock: the same under time zone %s' % tz, abs(x - 3600) < 1, x)
    d.run('reset timezone')
    ok('clock: newer_wins_since is the marker row', d.one("select fv_private.newer_wins_since() = (select applied_at from fv_newer_wins_marker where name = 'term_rating')"))
    ok('clock: a teacher may run both; a visitor neither', all(
        d.one("select has_function_privilege('authenticated', :s, 'execute') and not has_function_privilege('anon', :s, 'execute')", s=s) for s in HELPERS))
    e = refused(lambda: d.role('authenticated', 'select * from fv_newer_wins_marker', uid=A))
    ok('clock: a teacher cannot read the marker table (42501)', e is not None and e[0] == '42501', e)
    e = refused(lambda: d.role('authenticated', "update fv_newer_wins_marker set applied_at = now() + interval '1 year'", uid=A))
    ok('clock: or move it', e is not None and e[0] == '42501', e)
    d.close()

# == rule ==
def scen_rule():
    d = Copy('rule', with_file=True)
    for name, _ in SIX:
        a0 = call(d, name, d.a, 'Now ' + name)
        r0 = row(d, name, d.a); rid = row_id(d, name, d.a)
        ok('rule %s: a write with no age applies' % name, r0[0] == words(name, 'Now ' + name), r0)
        v0 = d.version(d.a); n0 = d.idem(); k = u4()
        a1 = call(d, name, d.a, 'An hour old, ' + name, key=k, ago=HOUR)
        ok('rule %s: an older write changes nothing (words, updated_at)' % name, row(d, name, d.a) == r0, (r0, row(d, name, d.a)))
        ok('rule %s: and answers as if it had saved (the row\'s id)' % name, a1 == rid if rid else a1 in (None, ''), (a1, rid))
        ok('rule %s: and moves no class version' % name, d.version(d.a) == v0, (v0, d.version(d.a)))
        ok('rule %s: its answer is stored under its key' % name, d.idem() == n0 + 1, d.idem() - n0)
        call(d, name, d.a, 'Newer! ' + name, ago=0)
        r2 = row(d, name, d.a)
        ok('rule %s: a newer write applies' % name, r2[0] == words(name, 'Newer! ' + name) and r2[1] != r0[1], r2)
        a3 = call(d, name, d.a, 'An hour old, ' + name, key=k, ago=2 * HOUR)
        ok('rule %s: the older write sent again with its key: same answer, nothing written, no new key row' % name,
           a3 == a1 and row(d, name, d.a) == r2 and d.idem() == n0 + 1, (a1, a3))
        col, table, w, kw = where(name, d.a)
        if table != 'term_rating':
            held = d.one('select changed_at::text from %s where %s' % (table, w), **kw)
            d.run("select set_config('fv.m9_test', :t, false)", t=held)
            # A tie: the same instant as the one held. The later arrival wins.
            d.quietly(table, "update %s set changed_at = now() + interval '1 hour' where %s" % (table, w), **kw)
            call(d, name, d.a, 'Before the held one ' + name)
            ok('rule %s: a write made now loses to a change the row holds from later' % name, row(d, name, d.a)[0] == r2[0])
            d.quietly(table, "update %s set changed_at = cast(:t as timestamptz) where %s" % (table, w), t=held, **kw)
        e = refused(lambda: call(d, name, d.a, 'Bravo ' + name, key=u4(), ago=0, uid=B))
        ok("rule %s: another teacher's write is still refused" % name, e is not None and e[0] in ('42501', 'P0002') and row(d, name, d.a) == row(d, name, d.a), e)
        e = refused(lambda: call(d, name, d.a, 'Bravo old ' + name, ago=HOUR, uid=B))
        ok("rule %s: and an older one of theirs is refused too, never answered with the row's id" % name, e is not None and e[0] in ('42501', 'P0002'), e)
    ok("rule: A's rows hold A's newer words", all(row(d, n, d.a)[0] == words(n, 'Newer! ' + n) for n, _ in SIX))
    # A row from before the file: no changed_at, so its updated_at stands in.
    for name in ('upsert_goal', 'upsert_reflection', 'upsert_core_self_assessment', 'save_report_config'):
        col, table, w, kw = where(name, d.a)
        d.old_row(table, w, days=3, **kw)
        r0 = row(d, name, d.a)
        call(d, name, d.a, 'Four days old ' + name, ago=4 * 24 * HOUR)
        ok('rule %s: on a row from before the file, a change older than its updated_at changes nothing' % name, row(d, name, d.a) == r0)
        call(d, name, d.a, 'Two days old ' + name, ago=2 * 24 * HOUR)
        ok('rule %s: and one newer than its updated_at applies and dates the row' % name, row(d, name, d.a)[0] == 'Two days old ' + name
           and d.one("select changed_at between now() - interval '49 hours' and now() - interval '47 hours' from %s where %s" % (table, w), **kw))
    d.close()

# == rating ==
def scen_rating():
    d = Copy('rating', with_file=True)
    S = lambda p, ago=None, key=None: call(d, 'save_term_rating', d.a, None, payload=p, ago=ago, key=key)
    # The file was applied a day ago: a group with no time of its own is taken to be no newer than that.
    d.run("update fv_newer_wins_marker set applied_at = now() - interval '1 day'")
    S({'narrative_html': 'First words', 'habits': {'completes': 2}})
    S({'habits': {'completes': 4}}, ago=0)
    S({'narrative_html': 'An older comment'}, ago=HOUR)
    r = rating(d, d.a)
    ok('rating: an older comment does not undo a newer habit tick, and does not land', r['habits'] == {'completes': 4} and r['nar'] == 'First words', r)
    S({'narrative_html': 'Rewritten at ten'}, ago=0)
    S({'approved': True}, ago=HOUR)
    r = rating(d, d.a)
    ok('rating: an older approval does not land on a newer comment', r['approved'] is False and r['nar'] == 'Rewritten at ten', r)
    S({'approved': True}, ago=0)
    ok('rating: a newer approval does', rating(d, d.a)['approved'] is True)
    a = S({'narrative_html': 'Old words', 'habits': {'ready': 5}, 'work_habits_rating': 2}, ago=HOUR)
    r = rating(d, d.a)
    ok('rating: a payload with an older comment and a first work-habits rating keeps the comment and takes the rating',
       r['nar'] == 'Rewritten at ten' and r['approved'] is True and r['habits'] == {'completes': 4} and 'work_habits_rating' in r['fc'], r)
    ok('rating: field_changed holds a time for each group changed, as UTC text',
       set(r['fc']) == {'comment', 'habits', 'work_habits_rating', '_floor'} and all(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z', v) for v in r['fc'].values()), r['fc'])
    e = refused(lambda: S({'narrative_html': 'x', 'habits': {'nope': 1}}, ago=HOUR))
    ok('rating: an older write is still checked (an unknown habit is refused)', e is not None and e[0] == '22023', e)
    # Dimensions, a list group: an older list does not replace a newer one.
    S({'dimensions': [{'section_id': d.a['section'], 'rating': 4}]}, ago=0)
    S({'dimensions': []}, ago=HOUR)
    ok('rating: an older dimensions list does not replace a newer one',
       d.one('select count(*) from term_rating_dimension x join term_rating t on t.id = x.term_rating_id where t.enrollment_id = :e and t.term = 2', e=d.a['enrollment']) == 1)
    # Attendance is its own group.
    call(d, 'save_term_attendance', d.a, 'xxxx', ago=0)
    call(d, 'save_term_attendance', d.a, 'x', ago=HOUR)
    r = rating(d, d.a)
    ok('rating: older attendance totals do not replace newer ones, and touch nothing else', r['absences'] == 4 and r['nar'] == 'Rewritten at ten', r)
    d.run('delete from term_rating where enrollment_id = :e and term = 1', e=d.a['enrollment'])
    d.T("save_term_rating(cast(:e as uuid), 1, cast(:p as jsonb), null, 0)", e=d.a['enrollment'], p=json.dumps({'narrative_html': 'Term 7'}))
    d.T("save_term_attendance(cast(:e as uuid), 1, 3, 0, null, cast(:g as bigint))", e=d.a['enrollment'], g=30 * 60 * 1000)
    ok('rating: attendance half an hour older than the comment just saved applies (the groups are apart)',
       rating(d, d.a, 1)['absences'] == 3 and rating(d, d.a, 1)['nar'] == 'Term 7', rating(d, d.a, 1))
    # A row written before the file: the case the first draft of the design got wrong.
    d.old_row('term_rating', 'enrollment_id = :e and term = 2', days=3, e=d.a['enrollment'])
    S({'habits': {'feedback': 3}}, ago=HOUR)
    S({'narrative_html': 'Two hours old, after the file'}, ago=2 * HOUR)
    r = rating(d, d.a)
    ok('rating: on a row from before the file, a habits tick aged one hour and then a comment aged two hours both stand',
       r['habits'] == {'feedback': 3} and r['nar'] == 'Two hours old, after the file', r)
    # The floor is kept (the independent review, Dec 16): the row was last written three days ago, "Friday"; the file
    # went in a day ago; the habits tick above was the row's first write after the file and moved updated_at. A change
    # made two days ago on another device is newer than Friday and must land. Before the fix its floor had become the
    # file's time (least(the new updated_at, newer_wins_since())) and it was dropped.
    fl = datetime.datetime.strptime(r['fc']['_floor'], '%Y-%m-%dT%H:%M:%S.%fZ')
    was = d.one("select (now() at time zone 'UTC' - interval '3 days')::text")
    ok('rating: the first write after the file keeps the row\'s floor (its updated_at before that write) in field_changed._floor',
       abs((fl - datetime.datetime.fromisoformat(was)).total_seconds()) < 120, (r['fc'], was))
    S({'participation_rating': 3}, ago=2 * 24 * HOUR)
    ok('rating: there, a change made after the row\'s last write and before the file lands, after another group was saved',
       d.one('select participation_rating from term_rating where enrollment_id = :e and term = 2', e=d.a['enrollment']) == 3)
    S({'work_habits_rating': 4}, ago=4 * 24 * HOUR)
    ok('rating: and one made before the row\'s last write still does not',
       d.one('select work_habits_rating is distinct from 4 from term_rating where enrollment_id = :e and term = 2', e=d.a['enrollment']))
    ok('rating: the floor is written once and not moved by later saves', rating(d, d.a)['fc']['_floor'] == r['fc']['_floor'])
    # The reviewer's case in its own words: Friday's row, the PC ticks a habit after the file, the laptop's comment
    # typed two days ago arrives last. Both stand.
    d.old_row('term_rating', 'enrollment_id = :e and term = 2', days=3, e=d.a['enrollment'])
    S({'narrative_html': 'Friday'})
    d.old_row('term_rating', 'enrollment_id = :e and term = 2', days=3, e=d.a['enrollment'])
    S({'habits': {'completes': 1}}, ago=0)
    S({'narrative_html': 'Typed on the laptop two days ago'}, ago=2 * 24 * HOUR)
    r = rating(d, d.a)
    ok('rating: Friday\'s row, a habit ticked after the file, then the laptop\'s comment from two days ago: both stand',
       r['nar'] == 'Typed on the laptop two days ago' and r['habits'] == {'completes': 1}, r)
    # Attendance keeps and reads the same floor.
    d.old_row('term_rating', 'enrollment_id = :e and term = 2', days=3, e=d.a['enrollment'])
    call(d, 'save_term_attendance', d.a, 'xxxxx', ago=0)
    ok('rating: attendance, as a row\'s first write after the file, keeps the floor too', '_floor' in rating(d, d.a)['fc'], rating(d, d.a)['fc'])
    S({'narrative_html': 'Two days old, after attendance'}, ago=2 * 24 * HOUR)
    ok('rating: so a comment from two days ago lands after it', rating(d, d.a)['nar'] == 'Two days old, after attendance')
    d.old_row('term_rating', 'enrollment_id = :e and term = 2', days=3, e=d.a['enrollment'])
    S({'habits': {'completes': 2}}, ago=0)
    call(d, 'save_term_attendance', d.a, 'xx', ago=2 * 24 * HOUR)
    call(d, 'save_term_attendance', d.a, 'xxxxxxx', ago=4 * 24 * HOUR)
    ok('rating: and attendance from two days ago lands after a habit tick, and from four days ago does not', rating(d, d.a)['absences'] == 2, rating(d, d.a))
    d.old_row('term_rating', 'enrollment_id = :e and term = 2', days=3, e=d.a['enrollment'])
    S({'participation_rating': 3}, ago=2 * 24 * HOUR)
    S({'social_traits': ['kind']}, ago=4 * 24 * HOUR)
    ok('rating: on an untouched old row, a change newer than its updated_at applies and one older does not',
       d.all('select participation_rating, social_traits::text from term_rating where enrollment_id = :e and term = 2', e=d.a['enrollment'])[0][0] == 3
       and 'kind' not in d.all('select social_traits::text from term_rating where enrollment_id = :e and term = 2', e=d.a['enrollment'])[0][0])
    # A first save, however old, applies: there is nothing for it to lose to.
    a = d.T("save_term_rating(cast(:e as uuid), 5, cast(:p as jsonb), null, cast(:g as bigint))", e=d.a['enrollment'],
            p=json.dumps({'narrative_html': 'A year old'}), g=365 * 24 * HOUR)
    ok('rating: a first save of a rating applies however old it is, and a row made after the file gets no floor on its insert',
       a is not None and rating(d, d.a, 5)['nar'] == 'A year old' and '_floor' not in rating(d, d.a, 5)['fc'], rating(d, d.a, 5))
    a = d.T("save_term_attendance(cast(:e as uuid), 6, 2, 1, null, cast(:g as bigint))", e=d.a['enrollment'], g=365 * 24 * HOUR)
    ok('rating: and a first attendance save', a is not None and rating(d, d.a, 6)['absences'] == 2)
    # An empty payload does what it did: it makes or touches the row.
    a = d.T("save_term_rating(cast(:e as uuid), 4, '{}'::jsonb)", e=d.a['enrollment'])
    ok('rating: an empty payload still makes the row, as before', a is not None and rating(d, d.a, 4)['fc'] == {})
    d.close()

# == cleared ==
def scen_cleared():
    d = Copy('cleared', with_file=True)
    C = lambda v, level=3, ago=None, key=None, uid=A, ids=None: call(d, 'upsert_core_self_assessment', ids or d.a, v, level=level, ago=ago, key=key, uid=uid)
    n = lambda: d.one("select count(*) from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment'])
    C('I can explain my thinking')
    a = C(None, level=None, ago=0)
    r = d.all("select level, body, goal, changed_at is not null from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment'])
    ok('cleared: a clear answers null and keeps the row, emptied, with its time', a is None and r == [[None, None, None, True]], (a, r))
    ok('cleared: the list leaves the emptied row out', core_list(d, d.a) is None, core_list(d, d.a))
    a = C('Typed on the laptop at nine', ago=HOUR)
    ok('cleared: an older set arriving later stays cleared', core_list(d, d.a) is None and r == d.all(
        "select level, body, goal, changed_at is not null from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment']), a)
    ok('cleared: and answers the row\'s id', a == row_id(d, 'upsert_core_self_assessment', d.a), a)
    C('Typed again after the clear', ago=0)
    got = core_list(d, d.a)
    ok('cleared: a newer set brings it back, dated by its change', got and got['text'] == 'Typed again after the clear' and got['level'] == 3 and n() == 1, got)
    k = u4(); a1 = C('', level=None, ago=2 * HOUR, key=k); a2 = C('', level=None, ago=3 * HOUR, key=k)
    ok('cleared: an older clear changes nothing and answers null, twice with its key', a1 is None and a2 is None and core_list(d, d.a)['text'] == 'Typed again after the clear')
    # Another teacher.
    v0 = d.version(d.a); nb = d.idem(B)
    a = C(None, level=None, ago=0, uid=B, key=u4())
    ok("cleared: another teacher's clear answers null and writes nothing, as the delete did", a is None and core_list(d, d.a)['text'] == 'Typed again after the clear'
       and d.version(d.a) == v0, a)
    a = d.T("upsert_core_self_assessment(cast(:e as uuid), 'CT', 'T2', null, null, null)", e=u4())
    ok('cleared: a clear for a student who is gone answers null, as before', a is None)
    e = refused(lambda: C('Bravo sets', uid=B))
    ok("cleared: another teacher's set is refused (42501)", e is not None and e[0] == '42501', e)
    # A first clear, with no row: the emptied row is made, so an older set cannot land later.
    a = d.T("upsert_core_self_assessment(cast(:e as uuid), 'COM', 'T2', null, null, null)", e=d.a['enrollment'])
    d.T("upsert_core_self_assessment(cast(:e as uuid), 'COM', 'T2', 2, 'older', null, null, cast(:g as bigint))", e=d.a['enrollment'], g=HOUR)
    ok('cleared: a clear with no row makes the emptied row, and an older set does not land',
       d.all("select level, body from core_self_assessment where enrollment_id = :e and core_id = 'COM' and term_key = 'T2'", e=d.a['enrollment']) == [[None, None]])
    # The trigger: a write that gives no time.
    d.old_row('core_self_assessment', "enrollment_id = :e and core_id = 'CT'", days=3, e=d.a['enrollment'])
    got = core_list(d, d.a)
    upd = d.one("select updated_at from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment'])
    ok('cleared: the list gives a row from before the file its updated_at as the date', got and str(got['date'])[:19] == upd.isoformat()[:19], (got, upd))
    d.run("update core_self_assessment set updated_at = updated_at where enrollment_id = :e and core_id = 'CT'", e=d.a['enrollment'])
    ok('cleared: any update of a row with no changed_at stamps it',
       d.one("select changed_at = now() from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment']) is not None
       and d.one("select changed_at is not null from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment']))
    d.run("update core_self_assessment set changed_at = now() - interval '2 days' where enrollment_id = :e and core_id = 'CT'", e=d.a['enrollment'])
    d.run("update core_self_assessment set updated_at = now() where enrollment_id = :e and core_id = 'CT'", e=d.a['enrollment'])
    ok('cleared: an update that changes no level, text or goal leaves a changed_at alone',
       d.one("select changed_at < now() - interval '47 hours' from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment']))
    d.run("update core_self_assessment set level = 1 where enrollment_id = :e and core_id = 'CT'", e=d.a['enrollment'])
    ok('cleared: one that changes the level and gives no time is stamped now',
       d.one("select changed_at > now() - interval '1 minute' from core_self_assessment where enrollment_id = :e and core_id = 'CT' and term_key = 'T2'", e=d.a['enrollment']))
    # Goal dates.
    d.old_row('goal', 'enrollment_id = :e and section_id = :s', days=3, e=d.a['enrollment'], s=d.a['section'])
    call(d, 'upsert_goal', d.a, 'A goal', ago=HOUR)
    dates = d.T('list_course_goal_dates(cast(:c as uuid))', c=d.a['course']); dates = json.loads(dates) if isinstance(dates, str) else dates
    when = d.one("select extract(epoch from now() - cast(:t as timestamptz))", t=dates[d.a['enrollment']][d.a['section']])
    ok("cleared: a goal's date is when the change was made, not when it arrived", 3590 < float(when) < 3700, when)
    call(d, 'upsert_goal', d.a, '  ', ago=0)
    dates = d.T('list_course_goal_dates(cast(:c as uuid))', c=d.a['course']); dates = json.loads(dates) if isinstance(dates, str) else dates
    ok('cleared: a goal with no words has no date listed', d.a['section'] not in (dates.get(d.a['enrollment']) or {}), dates)
    d.close()

# == student ==
def student_world(d):
    """A card session for A's first student and a Core Competencies reflection that is on: (token, questionnaire id,
    the scale question's id, its first competency). The student's own answer goes through student_submit.answer."""
    d.run("do $r$ begin if not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then create role fv_student_submit nologin; end if; end $r$")
    d.run('grant usage on schema student_submit to fv_student_submit')
    d.run('grant execute on function student_submit.answer(text, uuid, uuid, jsonb, text) to fv_student_submit')
    d.run("insert into student_submit.card_key (one, key_id) values (true, :k) on conflict do nothing", k=KEY_ID)
    d.run('update course set student_page_enabled = true where id = :c', c=d.a['course'])
    d.run("update student set date_of_birth = date '2012-05-15' where id = :s", s=d.a['student'])
    code, _pw, _row = d.make(d.a['enrollment'], d.a['course'], A)
    # 2026112401: the edge function hashes a device's token; verify_card is given the hash of a token it made.
    new = hashlib.sha256(secrets.token_hex(32).encode()).hexdigest()
    r = d.service('student_submit.verify_card(:h, :k, :b, null, null, null, :i, false, :s)', h=code_tag(code, FAKE_KEY), k=key_id(FAKE_KEY),
                  b='2012-05-15', i='ip-1', s=new)
    assert r['ok'], r
    r = dict(r, session_token=new)
    qn = d.T("upsert_questionnaire(cast(:c as uuid), 'custom', 'November Reflection', p_theme => 'How are you doing?', p_report_period => 1, "
             "p_opens_on => current_date - 1, p_closes_on => current_date + 7, p_questions => cast(:q as jsonb), "
             "p_idempotency_key => gen_random_uuid())", c=d.a['course'],
             q=json.dumps([{'prompt': 'Where are you now?', 'kind': 'scale4', 'options': {}, 'core_ids': ['CT', 'COM']}]))
    qn = json.loads(qn) if isinstance(qn, str) else qn
    sq = [x for x in qn['questions'] if x['kind'] == 'scale4'][-1]
    core = (sq.get('core_ids') or d.all('select core_ids from question where id = :q', q=sq['id'])[0][0])[0]
    return r['session_token'], qn['id'], sq['id'], core
def student_answer(c, tok, e, qn, sq, core, level=2, why='I asked two questions'):
    """As the edge function's login: student_submit.answer."""
    r = c.run("select student_submit.answer(:t, cast(:e as uuid), cast(:q as uuid), cast(:a as jsonb), 'ip-1')", t=tok, e=e, q=qn,
              a=json.dumps({sq: {'levels': {core: level}, 'why': {core: why}}}))
    return r[0][0]
def scen_student():
    d = Copy('student', with_file=True)
    tok, qn, sq, core = student_world(d)
    term = d.one("select case when jsonb_typeof(reporting_terms) = 'array' and jsonb_array_length(reporting_terms) > 0 then 'T1' else '' end from course where id = :c", c=d.a['course'])
    T = lambda v, level=3, ago=None: d.T("upsert_core_self_assessment(p_enrollment_id => cast(:e as uuid), p_core_id => :c, p_term_key => :t, "
                                         "p_level => cast(:l as integer), p_body => :v, p_goal => null, p_made_ms_ago => cast(:g as bigint))",
                                         e=d.a['enrollment'], c=core, t=term, l=level, v=v, g=ago)
    got = lambda: d.all('select level, body, changed_at is not null, changed_at >= updated_at - interval \'1 second\' from core_self_assessment '
                        'where enrollment_id = :e and core_id = :c and term_key = :t', e=d.a['enrollment'], c=core, t=term)
    T('The teacher typed this first', level=1)
    d.old_row('core_self_assessment', 'enrollment_id = :e and core_id = :c', days=1, e=d.a['enrollment'], c=core)
    v0 = d.version(d.a)
    r = d.role('fv_student_submit', "select student_submit.answer(:t, cast(:e as uuid), cast(:q as uuid), cast(:a as jsonb), 'ip-1')",
               t=tok, e=d.a['enrollment'], q=qn, a=json.dumps({sq: {'levels': {core: 2}, 'why': {core: 'I asked two questions'}}}))[0][0]
    ok('student: the questionnaire answer, sent as fv_student_submit, is taken', r.get('ok') is True, r)
    ok('student: the row holds the answer, stamped with when it arrived', got() == [[2, 'I asked two questions', True, True]], got())
    ok("student: and the class's version moved", d.version(d.a) > v0, (v0, d.version(d.a)))
    T('Typed offline an hour before the student answered', ago=HOUR)
    ok("student: the teacher's older offline edit does not overwrite what the student just said", got()[0][:2] == [2, 'I asked two questions'], got())
    T('The teacher, afterwards', level=4, ago=0)
    ok("student: the teacher's later edit wins", got()[0][:2] == [4, 'The teacher, afterwards'], got())
    for role in ('fv_student_submit', 'fv_teacher_cards'):
        if not d.one('select exists (select 1 from pg_roles where rolname = :r)', r=role): continue
        ok('student: %s may run none of the six, the two reads or the helpers' % role,
           not any(d.one('select has_function_privilege(:r, :s, \'execute\')', r=role, s=s) for s in NEW + LISTS + HELPERS + [TRIGGER_FN]))
    d.close()

# == race ==
class Raw:
    """A second session, signed in as a teacher, holding its own transaction."""
    def __init__(self, d, uid=A):
        self.c = d.other()
        self.c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid)
        self.c.run('set role authenticated')
    def T(self, sql, uid=A, **kw):
        r = self.c.run('select ' + sql, **kw); return None if not r else (str(r[0][0]) if r[0][0] is not None else None)
def together(*fns):
    """Run each in its own thread, started together: the errors, if any."""
    errs = []; gate = threading.Barrier(len(fns))
    def go(f):
        try: gate.wait(5); f()
        except Exception as e: errs.append((sqlstate(e), message(e)))
    ts = [threading.Thread(target=go, args=(f,)) for f in fns]
    for t in ts: t.start()
    for t in ts: t.join(30)
    return errs
def scen_race():
    runs = int(os.environ.get('FV_RACE_RUNS', '60'))
    d = Copy('race', with_file=True)
    # Two saves of one rating at once, one holding its transaction: the second waits, then both groups stand.
    for label, term in (('on a row', 2), ('with no row yet', 3)):
        if term == 3: d.run('delete from term_rating where enrollment_id = :e and term = 3', e=d.a['enrollment'])
        if term == 2: call(d, 'save_term_rating', d.a, 'Seed')
        s1, s2 = Raw(d), Raw(d)
        s1.c.run('begin')
        s1.T("save_term_rating(cast(:e as uuid), %d, cast(:p as jsonb), cast(:k as uuid), 0)" % term, e=d.a['enrollment'], p=json.dumps({'narrative_html': 'Session one'}), k=u4())
        got = {}
        def second():
            try: got['a'] = s2.T("save_term_rating(cast(:e as uuid), %d, cast(:p as jsonb), cast(:k as uuid), 0)" % term, e=d.a['enrollment'],
                                 p=json.dumps({'habits': {'ready': 5}}), k=u4())
            except Exception as e: got['e'] = message(e)
        t = threading.Thread(target=second); t.start(); time.sleep(0.3); waited = t.is_alive(); s1.c.run('commit'); t.join(10)
        r = rating(d, d.a, term)
        ok('race: two saves of one rating at once, %s: the second waits, and both groups\' values and times stand' % label,
           waited and 'e' not in got and r['nar'] == 'Session one' and r['habits'] == {'ready': 5} and {'comment', 'habits'} <= set(r['fc']), (waited, got, r))
        s1.c.close(); s2.c.close()
    lost = []; errs = []
    for i in range(runs):
        term = 4 + (i % 2)
        d.run('delete from term_rating where enrollment_id = :e and term = :t', e=d.a['enrollment'], t=term)
        s1, s2, s3 = Raw(d), Raw(d), Raw(d)
        e_ = together(
            lambda: s1.T("save_term_rating(cast(:e as uuid), %d, cast(:p as jsonb), cast(:k as uuid), 0)" % term, e=d.a['enrollment'], p=json.dumps({'narrative_html': 'Run %d' % i}), k=u4()),
            lambda: s2.T("save_term_rating(cast(:e as uuid), %d, cast(:p as jsonb), cast(:k as uuid), 0)" % term, e=d.a['enrollment'], p=json.dumps({'habits': {'part': 3}}), k=u4()),
            lambda: s3.T("save_term_attendance(cast(:e as uuid), %d, 7, 1, cast(:k as uuid), 0)" % term, e=d.a['enrollment'], k=u4()))
        errs += e_
        r = rating(d, d.a, term)
        if not (r and r['nar'] == 'Run %d' % i and r['habits'] == {'part': 3} and r['absences'] == 7 and {'comment', 'habits', 'attendance'} <= set(r['fc'])): lost.append((i, r))
        for s in (s1, s2, s3): s.c.close()
    ok('race: a comment, a habits tick and attendance on a rating with no row, all at once, %d times: all three stand each time' % runs, lost == [] and errs == [], (lost[:2], errs[:2]))
    # The teacher's self-assessment save against the student's own answer, on the same student.
    tok, qn, sq, core = student_world(d)
    term = d.one("select case when jsonb_typeof(reporting_terms) = 'array' and jsonb_array_length(reporting_terms) > 0 then 'T1' else '' end from course where id = :c", c=d.a['course'])
    cores = d.all('select core_ids from question where id = :q', q=sq)[0][0]
    errs = []; wrong = []
    for i in range(runs):
        d.run('delete from response where questionnaire_id = :q', q=qn)
        d.run('delete from student_submit.write_log')
        if i % 2: d.run('delete from core_self_assessment where enrollment_id = :e', e=d.a['enrollment'])
        s1 = Raw(d); c2 = d.other(); c2.run('set role service_role')
        ans = json.dumps({sq: {'levels': {c: 2 for c in cores}}})
        e_ = together(
            lambda: s1.T("upsert_core_self_assessment(cast(:e as uuid), :c, :t, 4, 'Teacher', null, cast(:k as uuid), 0)", e=d.a['enrollment'], c=cores[-1], t=term, k=u4()),
            lambda: c2.run("select student_submit.answer(:t, cast(:e as uuid), cast(:q as uuid), cast(:a as jsonb), 'ip-1')", t=tok, e=d.a['enrollment'], q=qn, a=ans))
        errs += e_
        if d.one('select count(*) from core_self_assessment where enrollment_id = :e and term_key = :t and level is not null', e=d.a['enrollment'], t=term) != len(cores):
            wrong.append(i)
        s1.c.close(); c2.close()
    ok("race: the teacher's self-assessment save against the student's answer, same student, %d times: no deadlock, every row there" % runs,
       errs == [] and wrong == [], (errs[:3], wrong[:5]))
    # The same key from two sessions: the second waits and answers from the first.
    for name, _ in SIX:
        k = u4(); s1, s2 = Raw(d), Raw(d)
        s1.c.run('begin'); a1 = call(s1, name, d.a, 'Session one ' + name, key=k, ago=0)
        got = {}
        def again():
            try: got['a'] = call(s2, name, d.a, 'Session two, same key ' + name + '!', key=k, ago=0)
            except Exception as e: got['e'] = message(e)
        t = threading.Thread(target=again); t.start(); time.sleep(0.3); waited = t.is_alive(); s1.c.run('commit'); t.join(10)
        ok('race %s: the same key at once: the second waits, answers from the first and writes nothing' % name,
           waited and 'e' not in got and got.get('a') == a1 and row(d, name, d.a)[0] == words(name, 'Session one ' + name), (waited, got, a1))
        s1.c.close(); s2.c.close()
    d.close()

# == apply ==
def scen_apply():
    d = Copy('apply')
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    for name, _ in SIX: call(d, name, d.a, 'Before the file ' + name)
    cat0 = catalog(d.c); cols0 = table_columns(d.c); rows0 = row_checksums(d.c, cols0)
    grants0 = {o: grants(d, o) for o in OLD}
    def stops(label, setup, undo_sql, precheck=False):
        d.run(setup)
        c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r)
        if precheck:
            r = d.file(PRE); ok('apply: the pre-check names %s' % label, r == 'ok' and len(d.rows) >= 1, (r, d.rows))
        d.run(undo_sql)
    for sig in OLD + LISTS + RELIES:
        defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=sig)
        changed = re.sub(r'(?i)\bbegin\n', 'begin\n    -- changed\n', defn, count=1) if re.search(r'(?i)\bbegin\n', defn) else defn.replace('select ', 'select  ', 1)
        stops('%s changed' % sig, changed, defn)
    stops('a second upsert_goal', 'create function public.upsert_goal(uuid) returns int language sql as $$ select 1 $$',
          'drop function public.upsert_goal(uuid)', precheck=True)
    stops("an aged save_report_config beside 2026121501's",
          'create function public.save_report_config(uuid, jsonb, text, uuid, bigint) returns void language sql as $$ select $$',
          'drop function public.save_report_config(uuid, jsonb, text, uuid, bigint)', precheck=True)
    stops('a visitor (anon) allowed to run upsert_goal', 'grant execute on function public.upsert_goal(uuid, uuid, text, uuid) to anon',
          'revoke execute on function public.upsert_goal(uuid, uuid, text, uuid) from anon', precheck=True)
    stops('the service role not allowed to run upsert_reflection',
          'revoke execute on function public.upsert_reflection(uuid, uuid, text, integer, uuid) from service_role',
          'grant execute on function public.upsert_reflection(uuid, uuid, text, integer, uuid) to service_role', precheck=True)
    stops('a comment on save_term_rating', "comment on function public.save_term_rating(uuid, integer, jsonb, uuid) is 'kept'",
          'comment on function public.save_term_rating(uuid, integer, jsonb, uuid) is null', precheck=True)
    ok('apply: after the stops the catalog is as it was', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
    cat0 = catalog(d.c)
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    cat1 = catalog(d.c)
    gone, came = quiet(differences(cat0, cat1))
    named = tuple('.%s(' % n for n, _ in SIX) + ('list_course_core_self_assessments', 'list_course_goal_dates', 'change_time', 'newer_wins_since',
                                                  'core_self_changed_at', 'fv_newer_wins_marker', 'changed_at', 'field_changed',
                                                  'course_sync_cursor_core_self_assessment_student_records')
    ok('apply: only what the file names changes', gone and came and all(any(n in l for n in named) for l in gone + came),
       [l for l in gone + came if not any(n in l for n in named)][:6])
    ok('apply: each old one is gone and the aged one is there', all(md5(d, o) == 'absent' and md5(d, w) != 'absent' for o, w in zip(OLD, NEW)))
    ok('apply: each aged one is run by whom the old one was', all(grants(d, w) == grants0[o] == MAY for o, w in zip(OLD, NEW)), {w: grants(d, w) for w in NEW})
    ok('apply: each keeps SECURITY INVOKER and search_path public',
       all(d.all("select prosecdef, proconfig::text from pg_proc where oid = to_regprocedure(:s)", s=w)[0] == [False, '{search_path=public}'] for w in NEW))
    ok('apply: no existing row changes (every table, every column it had)', row_checksums(d.c, cols0) == rows0)
    ok('apply: every existing row has an empty changed_at or field_changed', d.one(
        "select (select count(*) from goal where changed_at is not null) + (select count(*) from reflection where changed_at is not null) "
        "+ (select count(*) from core_self_assessment where changed_at is not null) + (select count(*) from report_config where changed_at is not null) "
        "+ (select count(*) from term_rating where field_changed <> '{}')") == 0)
    hdr = {x[0]: x[1] for x in listed(text_of(FILE), 'after')}
    ok("apply: every function is the header's md5", all(md5(d, w) == hdr[w] for w in hdr), {w: md5(d, w) for w in hdr})
    since = d.one('select fv_private.newer_wins_since()::text')
    time.sleep(1.1)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == cat1, r)
    ok('apply: and leaves newer_wins_since at its first time', d.one('select fv_private.newer_wins_since()::text') == since, since)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) >= 20 and all(x[1] == 'ok' for x in post), post)
    r = d.file(PRE); ok('apply: after the file, the pre-check names what is already there', r == 'ok' and len(d.rows) >= 10, d.rows)
    raw = text_of(FILE)
    ok('apply: plain ASCII, no backslash-u', all(ord(ch) < 128 for ch in raw) and '\\u' not in raw)
    ok('apply: small enough to send whole (under 64 KB)', len(raw.encode()) < 64000, len(raw.encode()))
    for f in (STOP, UNDO, PRE, POST, FPS, 'newer-change-wins-live-counts.sql'):
        t_ = text_of(f); ok('apply: %s is plain ASCII, no backslash-u' % f, all(ord(ch) < 128 for ch in t_) and '\\u' not in t_)
    r = d.file('newer-change-wins-live-counts.sql')
    ok('apply: the counts query runs and reads four numbers', r == 'ok' and len(d.rows) == 4 and d.rows[0][1] == 0 and d.rows[2][1] == 0, d.rows)
    d.close()

# == undo ==
def scen_undo():
    for which, rel in (('stop', STOP), ('undo', UNDO)):
        d = Copy('undo_' + which)
        cat0 = catalog(d.c); cols0 = table_columns(d.c)
        before = {o: md5(d, o) for o in OLD + LISTS}
        r = d.file(rel); ok('%s: on a database without the file it changes nothing' % which, r == 'ok' and catalog(d.c) == cat0, r)
        r = d.file(FILE); ok('%s: the file applies' % which, r == 'ok', r)
        cat1 = catalog(d.c)
        for name, _ in SIX: call(d, name, d.a, 'Aged before the %s ' % which + name, key=u4(), ago=1000)
        call(d, 'upsert_core_self_assessment', d.a, None, level=None, ago=0)
        kept = row_checksums(d.c, cols0); n_core = d.one('select count(*) from core_self_assessment')
        r = d.file(rel); ok('%s: runs' % which, r == 'ok', r)
        ok("%s: puts the six back at 2026121501's md5s, the aged ones gone" % which,
           all(md5(d, o) == before[o] for o in OLD) and all(md5(d, w) == 'absent' for w in NEW), {o: md5(d, o) for o in OLD})
        ok('%s: a teacher and the service role may run each' % which, all(grants(d, o) == MAY for o in OLD))
        if which == 'stop':
            gone, came = quiet(differences(cat1, catalog(d.c)))
            ok('stop: nothing but the six changes', all(any('.%s(' % n in l for n, _ in SIX) for l in gone + came), (gone, came))
            ok('stop: every row kept, the emptied self-assessment too', d.one('select count(*) from core_self_assessment') == n_core)
            ok('stop: the emptied row is still not listed', core_list(d, d.a) is None)
        else:
            ok('undo: the catalog is as before the file', quiet(differences(cat0, catalog(d.c))) == ([], []), quiet(differences(cat0, catalog(d.c))))
            ok('undo: only the emptied self-assessment is deleted', d.one('select count(*) from core_self_assessment') == n_core - 1)
            now = row_checksums(d.c, cols0)
            ok('undo: every other row kept', {t: v for t, v in now.items() if 'core_self_assessment' not in t} == {t: v for t, v in kept.items() if 'core_self_assessment' not in t})
        for name, _ in SIX: call(d, name, d.a, 'After the %s ' % which + name, key=u4())
        ok("%s: the released app's calls work after it" % which, all(row(d, n, d.a)[0] == words(n, 'After the %s ' % which + n) for n, _ in SIX))
        e = refused(lambda: call(d, 'upsert_goal', d.a, 'aged', key=u4(), ago=5))
        ok('%s: a call with an age is refused as a missing function (42883), which the app answers by sending it without' % which, e is not None and e[0] == '42883', e)
        c2 = catalog(d.c)
        r = d.file(rel); ok('%s: a second run changes nothing' % which, r == 'ok' and catalog(d.c) == c2, r)
        r = d.file(FILE); ok('%s: the file applies again after it' % which, r == 'ok' and applied(d), r)
        r = d.file(POST); ok('%s: and its post-check is ok' % which, r == 'ok' and all(x[1] == 'ok' for x in d.rows), d.rows)
        d.close()

# == collations ==
def scen_collations():
    seen = {}
    want = {'icu': ['i', 'en-US', 'en_US.UTF-8', 'en_US.UTF-8'], 'c': ['c', None, 'C', 'C']}
    for tag, db in (('icu', os.environ.get('FV_ICU_DB')), ('c', os.environ.get('FV_C_DB'))):
        if not db:
            ok('collations: FV_ICU_DB and FV_C_DB name the two templates', False); return
        d = Copy('col_' + tag, template=db)
        loc = d.all('select datlocprovider::text, datlocale, datcollate, datctype from pg_database where datname = current_database()')[0]
        ok('collations: the %s copy is %s' % (tag, want[tag]), loc == want[tag], loc)
        r = d.file(PRE); ok('collations %s: the pre-check returns no rows' % tag, r == 'ok' and d.rows == [], d.rows)
        for step in ('applies', 'runs again'):
            r = d.file(FILE); ok('collations %s: the file %s' % (tag, step), r == 'ok', r)
        r = d.file(POST); post = d.rows
        ok('collations %s: the post-check says ok on every row' % tag, r == 'ok' and post and all(x[1] == 'ok' for x in post), post)
        fp = {s: md5(d, s) for s in NEW + LISTS + HELPERS}
        call(d, 'upsert_goal', d.a, 'Newer', ago=0); call(d, 'upsert_goal', d.a, 'Older', ago=HOUR)
        ok('collations %s: the newer change wins' % tag, row(d, 'upsert_goal', d.a)[0] == 'Newer')
        r = d.file(UNDO); ok('collations %s: the undo runs' % tag, r == 'ok' and not applied(d), r)
        r = d.file(FILE); ok('collations %s: the file applies again' % tag, r == 'ok' and applied(d), r)
        seen[tag] = (fp, post)
        d.close()
    ok('collations: the fingerprints are the same under ICU en-US and under C', seen['icu'][0] == seen['c'][0])
    ok("collations: the post-check's rows are the same under both", seen['icu'][1] == seen['c'][1])

SCENARIOS = {'released': scen_released, 'clock': scen_clock, 'rule': scen_rule, 'rating': scen_rating, 'cleared': scen_cleared,
             'student': scen_student, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo, 'collations': scen_collations}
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
