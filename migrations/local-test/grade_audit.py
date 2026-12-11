"""The grade audit written by the database: migrations/2026121004_grade_audit_by_trigger.sql on a database rebuilt from
the repo (scripts/db-rebuild.mjs --check; sections/2026-12-10-grade-audit-by-trigger.md).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 grade_audit.py               every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 grade_audit.py same direct                       or some
    PGPORT=<port> PGDATABASE=<db> python3 grade_audit.py fingerprints                      write the md5 lists the files carry

PGDATABASE is only a template (live's structure, before the file): every scenario runs on its own copy, made and
dropped here. Teachers A and B are seeded on each copy by tests/db/seed.sql, through the app's own functions. Never
against gradebook-prod: a throwaway PostgreSQL 17 only.

  same      The seven functions, called in the same order before and after the file, leave the same audit rows (one per
            real change, none for a no-op), but one: a new term rating with no social traits no longer writes
            null -> ''. Each step's count is checked too.
  direct    After the file: a teacher's own insert and update of score and term_rating, straight to the table, write one
            row per change, a no-op none; a delete writes none and does not fail; a change with no one signed in writes
            changed_by null; B's rows cannot be reached, so nothing is written for them.
  refused   Before the file a teacher adds a made-up audit row through _score_audit_diff and _term_rating_audit_field.
            After it: both helpers are gone; the new functions refuse a teacher, a visitor and the service role but
            term_rating_lists, which refuses B's term rating with nothing changed; an insert into either audit table is
            refused by row security. No audit row is added by any of it.
  restore   import_json_restore writes one score_audit row per restored score that has a value or a status and
            differs, and one term_rating_audit row per differing field; a second identical restore writes none.
  race      Two sessions write the same score, and the same term rating, each holding its row while the other waits,
            in both orders: no deadlock, one row per change.
  apply     Each guard stops with the catalog unchanged; only the expected objects change; no row changes; a second run
            changes nothing; the post-check every row ok; plain ASCII, no backslash-u.
  undo      After use the catalog is as before the file, every row kept; a second run changes nothing; the file applies
            again.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of, connect, admin
from catalog import catalog, differences, row_checksums

FILE = '../2026121004_grade_audit_by_trigger.sql'
UNDO = 'grade-audit-undo.sql'
PRE = 'grade-audit-live-precheck.sql'
POST = 'grade-audit-live-postcheck.sql'
A = '00000000-0000-4000-8000-00000000000a'; B = '00000000-0000-4000-8000-00000000000b'
SEED = os.path.join(HERE, '..', '..', 'tests', 'db')
REPLACED = ['public.clear_column_scores(uuid)', 'public.clear_row_scores(uuid,uuid)', 'public.clear_score(uuid,uuid)',
            'public.set_score_status(uuid,uuid,text)', 'public.upsert_score(uuid,uuid,numeric,smallint,numeric)',
            'public.save_term_attendance(uuid,integer,integer,integer)', 'public.save_term_rating(uuid,integer,jsonb)']
DROPPED = ['public._score_audit_diff(uuid,numeric,numeric,text,text)', 'public._term_rating_audit_field(uuid,text,text,text)']
NEW = ['fv_private.score_audit_row()', 'fv_private.term_rating_audit_row()',
       'fv_private.term_rating_audit_field(uuid,text,text,text)', 'fv_private.term_rating_lists(uuid,jsonb)']

def md5(d, sig): return d.all("select coalesce(md5(pg_get_functiondef(to_regprocedure(:s))), 'absent')", s=sig)[0][0]
def q(s): return "'" + s.replace("'", "''") + "'"

SEEDED = None
def seeded():
    """Once per run: a copy of the template taken back to before the file (its undo, when the template carries it),
    with teachers A and B seeded through the app's own functions. Every scenario copies this one, so ids match."""
    global SEEDED
    if SEEDED: return SEEDED
    d = Db('ga_seeded'); d.run('set search_path = public')
    if md5(d, NEW[0]) != 'absent':
        r = d.statements(split(text_of(UNDO)))
        if r != 'ok': sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    if any(md5(d, s) == 'absent' for s in REPLACED + DROPPED): sys.exit('the template lacks a function the file replaces: rebuild it')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for f in ('helpers.sql', 'seed.sql'):
        for st in split(open(os.path.join(SEED, f)).read()): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.ga_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a, "
          f"rls_test.seed('{B}', 'bravo@example.test', 'Bravo') b")
    d.c.close()
    SEEDED = d.name
    return SEEDED

class Copy(Db):
    """A copy of the seeded database; self.a and self.b are the ids rls_test.seed answered for A and B."""
    def __init__(self, tag, applied=False):
        super().__init__(tag, seeded())
        self.run('set search_path = public')
        self.a, self.b = (json.loads(v) if isinstance(v, str) else v for v in self.all('select a::text, b::text from rls_test.ga_ids')[0])
        if applied: assert self.file(FILE) == 'ok', 'the file did not apply'
    def file(self, rel):
        r = self.statements(split(text_of(rel)))
        self.run('set search_path = public')
        return r
    def T(self, sql, uid=A, **kw): return self.teacher(sql, uid, **kw)
    def audit(self):
        """Every audit row, by the cell or term rating it names (ids differ between copies), without id and time."""
        s = self.all("""select e.id::text, a.title, x.changed_by::text, x.old_value::text, x.new_value::text, x.old_status, x.new_status
                          from score_audit x join score s on s.id = x.score_id join enrollment e on e.id = s.enrollment_id
                          join assessment a on a.id = s.assessment_id""")
        t = self.all("""select tr.enrollment_id::text, tr.term, x.changed_by::text, x.field_changed, x.old_value, x.new_value
                          from term_rating_audit x join term_rating tr on tr.id = x.term_rating_id""")
        key = lambda r: [('' if v is None else str(v)) for v in r]
        t = [r[:5] + ['(a time)'] if r[3] == 'approved_at' and r[5] else r for r in t]   # now(), which differs by copy
        return sorted(s, key=key), sorted(t, key=key)
    def counts(self): return self.all('select (select count(*) from score_audit), (select count(*) from term_rating_audit)')[0]

def try_(f):
    try: f(); return None
    except Exception as e: return sqlstate(e) or message(e)

# -- same --------------------------------------------------------------------------------------------------------
def steps(d):
    """The released app's calls, as teacher A, each with the audit rows it should write: (label, call, score rows,
    term rating rows). The counts are what the helpers wrote; None where a delete takes rows with it (a deleted
    score's audit rows go with it), so only before and after are compared."""
    i = d.a; c, e1, e2 = i['course'], i['enrollment'], i['enrollment2']
    pts, prof, rub, sec, tg = i['assessment'], i['assessment_prof'], i['assessment_rubric'], i['section'], i['tag']
    tr = lambda p: f"public.save_term_rating('{e2}', %s, {q(json.dumps(p))}::jsonb)"
    return [
        ('upsert_score new', f"public.upsert_score('{e2}', '{pts}', 5)", 1, 0),
        ('upsert_score same', f"public.upsert_score('{e2}', '{pts}', 5)", 0, 0),
        ('upsert_score change', f"public.upsert_score('{e2}', '{pts}', 7)", 1, 0),
        ('upsert_score modifier only', f"public.upsert_score('{e2}', '{pts}', 7, 1::smallint)", 0, 0),
        ('upsert_score out of only', f"public.upsert_score('{e2}', '{pts}', 7, 1::smallint, 20)", 0, 0),
        ('upsert_score cleared', f"public.upsert_score('{e2}', '{pts}', null)", 1, 0),
        ('upsert_score new, no value', f"public.upsert_score('{e2}', '{rub}', null)", 0, 0),
        ('upsert_tag_score on points', f"public.upsert_tag_score('{e2}', '{pts}', '{tg}', 4)", 1, 0),
        ('set_score_status new', f"public.set_score_status('{e2}', '{prof}', 'LATE')", 1, 0),
        ('set_score_status same', f"public.set_score_status('{e2}', '{prof}', 'LATE')", 0, 0),
        ('set_score_status change', f"public.set_score_status('{e2}', '{prof}', 'EXC')", 1, 0),
        ('set_score_status on a value', f"public.set_score_status('{e2}', '{pts}', 'NS')", 1, 0),
        ('set_score_status cleared', f"public.set_score_status('{e2}', '{prof}', null)", 1, 0),
        ('clear_score kept (comment)', f"public.clear_score('{e1}', '{pts}')", 1, 0),
        ('clear_score again', f"public.clear_score('{e1}', '{pts}')", 0, 0),
        ('clear_score deleted', f"public.clear_score('{e2}', '{rub}')", 0, 0),
        ('clear_row_scores', f"public.clear_row_scores('{e2}', '{c}')", None, 0),
        ('upsert_score for column', f"public.upsert_score('{e2}', '{pts}', 3)", 1, 0),
        ('clear_column_scores', f"public.clear_column_scores('{pts}')", None, 0),
        ('save_term_attendance new', f"public.save_term_attendance('{e2}', 1, 3, 0)", 0, 2),
        ('save_term_attendance same', f"public.save_term_attendance('{e2}', 1, 3, 0)", 0, 0),
        ('save_term_attendance change', f"public.save_term_attendance('{e2}', 1, 4, 0)", 0, 1),
        ('save_term_rating update', tr({'narrative_html': 'Bo grew', 'work_habits_rating': 3, 'social_traits': ['kind'],
                                        'habits': {'ready': 4}, 'reporting_basis': 'ie', 'ie_deadline': '2027-06-01',
                                        'draft_meta': {'facts_hash': 'h1'}, 'dimensions': [{'section_id': sec, 'rating': 2}],
                                        'strength_tags': [tg], 'mention_assessments': [prof]}) % 1, 0, 10),
        ('save_term_rating same', tr({'narrative_html': 'Bo grew', 'work_habits_rating': 3, 'social_traits': ['kind'],
                                      'habits': {'ready': 4}, 'reporting_basis': 'ie', 'ie_deadline': '2027-06-01',
                                      'draft_meta': {'facts_hash': 'h1'}, 'dimensions': [{'section_id': sec, 'rating': 2}],
                                      'strength_tags': [tg], 'mention_assessments': [prof]}) % 1, 0, 0),
        ('save_term_rating approve', tr({'approved': True}) % 1, 0, 1),
        ('save_term_rating lists change', tr({'dimensions': [], 'strength_tags': [], 'growth_tags': [tg],
                                              'social_traits': [], 'participation_rating': 2}) % 1, 0, 5),
        ('save_term_rating new with traits', tr({'narrative_html': 'T2', 'social_traits': ['kind', 'calm']}) % 2, 0, 2),
        ('save_term_rating new, no traits', tr({'narrative_html': 'T3'}) % 3, 0, 1),
    ]

def scenario_same():
    before, after = Copy('ga_same0'), Copy('ga_same1', applied=True)
    seen = {}
    for d, when in ((before, 'before'), (after, 'after')):
        start = d.audit()
        for label, call, ns, nt in steps(d):
            s0, t0 = d.counts()
            d.T(call)
            s1, t1 = d.counts()
            got = (s1 - s0, t1 - t0)
            seen.setdefault(label, {})[when] = got
            if ns is None: continue
            want = (ns, nt + (1 if when == 'before' and label == 'save_term_rating new, no traits' else 0))
            ok(f'same: {when}: {label}: {want[0]} score row(s), {want[1]} term rating row(s)', got == want, got)
        end = d.audit()
        added = [r for r in end[0] + end[1] if r not in start[0] + start[1]]
        ok(f'same: {when}: every row the calls wrote says teacher A', added and all(r[2] == A for r in added), added)
    for label in ('clear_row_scores', 'clear_column_scores'):
        ok(f'same: {label} takes the same rows with it before and after', seen[label]['before'] == seen[label]['after'], seen[label])
    sb, tb = before.audit(); sa, ta = after.audit()
    ok('same: the score audit rows are the same before and after', sb == sa, (sb, sa))
    gone = [r for r in tb if r not in ta]
    ok("same: the term rating audit rows are the same but one, a new term rating's null -> '' social traits",
       len(tb) == len(ta) + 1 and len(gone) == 1 and gone[0][3:] == ['social_traits', None, ''] and gone[0][1] == 3, gone)
    before.close(); after.close()

# -- direct ------------------------------------------------------------------------------------------------------
def scenario_direct():
    d = Copy('ga_direct', applied=True)
    i = d.a; e2, rub, prof = i['enrollment2'], i['assessment_rubric'], i['assessment_prof']
    def delta(f):
        s0, t0 = d.counts(); f(); s1, t1 = d.counts(); return (s1 - s0, t1 - t0)
    T = lambda sql: d.role('authenticated', sql, A)
    ok('direct: insert a score with a value: one row', delta(lambda: T(f"insert into score (enrollment_id, assessment_id, value) values ('{e2}', '{rub}', 3)")) == (1, 0))
    last = d.all('select changed_by::text, old_value, new_value from score_audit order by changed_at desc, id desc limit 1')[0]
    ok('direct: it says who and what', last[0] == A and last[1] is None and str(last[2]) == '3', last)
    ok('direct: update the value: one row', delta(lambda: T(f"update score set value = 4 where enrollment_id = '{e2}' and assessment_id = '{rub}'")) == (1, 0))
    ok('direct: update to the same value: none', delta(lambda: T(f"update score set value = 4 where enrollment_id = '{e2}' and assessment_id = '{rub}'")) == (0, 0))
    ok('direct: update the comment only: none', delta(lambda: T(f"update score set comment = 'x' where enrollment_id = '{e2}' and assessment_id = '{rub}'")) == (0, 0))
    ok('direct: update the status: one row', delta(lambda: T(f"update score set status = 'LATE' where enrollment_id = '{e2}' and assessment_id = '{rub}'")) == (1, 0))
    ok('direct: insert with neither value nor status: none', delta(lambda: T(f"insert into score (enrollment_id, assessment_id, comment) values ('{e2}', '{prof}', 'c')")) == (0, 0))
    err = try_(lambda: T(f"delete from score where enrollment_id = '{e2}' and assessment_id = '{rub}'"))
    ok('direct: delete a score: no error', err is None, err)
    ok('direct: its audit rows went with it (ON DELETE CASCADE), as before',
       d.one(f"select count(*) from score_audit x where not exists (select 1 from score s where s.id = x.score_id)") == 0)
    tr = d.one(f"select id::text from term_rating where enrollment_id = '{i['enrollment']}' and term = 1")
    ok('direct: update a narrative: one row', delta(lambda: T(f"update term_rating set narrative_html = 'changed' where id = '{tr}'")) == (0, 1))
    ok('direct: update updated_at only: none', delta(lambda: T(f"update term_rating set updated_at = now() where id = '{tr}'")) == (0, 0))
    ok('direct: update three fields: three rows', delta(lambda: T(f"update term_rating set lates = 9, absences = 9, social_traits = '{{a,b}}' where id = '{tr}'")) == (0, 3))
    ok('direct: insert a term rating with lates: one row', delta(lambda: T(f"insert into term_rating (enrollment_id, term, lates) values ('{e2}', 4, 2)")) == (0, 1))
    err = try_(lambda: T(f"delete from term_rating where enrollment_id = '{e2}' and term = 4"))
    ok('direct: delete a term rating: no error', err is None, err)
    ok("direct: B's score and term rating are out of reach: nothing changed or written",
       delta(lambda: (T(f"update score set value = 1 where id = '{d.b['score']}'"),
                      T(f"update term_rating set lates = 1 where id = '{d.b['term_rating']}'"))) == (0, 0)
       and d.one(f"select value from score where id = '{d.b['score']}'") is not None
       and str(d.one(f"select value from score where id = '{d.b['score']}'")) != '1')
    ok('direct: with no one signed in (a job, the SQL editor): one row, changed_by null',
       delta(lambda: d.run(f"update score set value = 2 where id = '{i['score']}'")) == (1, 0)
       and d.one('select changed_by from score_audit order by changed_at desc, id desc limit 1') is None)
    d.close()

# -- refused -----------------------------------------------------------------------------------------------------
def scenario_refused():
    d = Copy('ga_refused0')
    i = d.a
    s0, t0 = d.counts()
    d.T(f"public._score_audit_diff('{i['score']}', 1, 99, null, null)")
    d.T(f"public._term_rating_audit_field('{i['term_rating']}', 'narrative_html', 'made', 'up')")
    s1, t1 = d.counts()
    ok('refused: before the file a teacher adds a made-up row through each helper', (s1 - s0, t1 - t0) == (1, 1))
    d.close()
    d = Copy('ga_refused1', applied=True)
    i = d.a
    s0, t0 = d.counts()
    for sig, call in ((DROPPED[0], f"public._score_audit_diff('{i['score']}', 1, 99, null, null)"),
                      (DROPPED[1], f"public._term_rating_audit_field('{i['term_rating']}', 'narrative_html', 'made', 'up')")):
        ok(f'refused: {sig} is gone (42883)', try_(lambda: d.T(call)) == '42883')
    calls = {'fv_private.term_rating_audit_field': f"fv_private.term_rating_audit_field('{i['term_rating']}', 'narrative_html', 'made', 'up')",
             'fv_private.score_audit_row': 'fv_private.score_audit_row()',
             'fv_private.term_rating_audit_row': 'fv_private.term_rating_audit_row()'}
    for name, call in calls.items():
        for role in ('authenticated', 'anon', 'service_role'):
            ok(f'refused: {name} as {role} (42501)', try_(lambda: d.role(role, 'select ' + call, A if role == 'authenticated' else None)) == '42501')
    lists = lambda tr: f"select fv_private.term_rating_lists('{tr}', '{{\"growth_tags\": []}}'::jsonb)"
    for role in ('anon', 'service_role'):
        ok(f'refused: term_rating_lists as {role} (42501)', try_(lambda: d.role(role, lists(i['term_rating']))) == '42501')
    bt = d.one(f"select count(*) from term_rating_growth_area where term_rating_id = '{d.b['term_rating']}'")
    ok("refused: term_rating_lists with B's term rating (P0002), B's list unchanged",
       try_(lambda: d.role('authenticated', lists(d.b['term_rating']), A)) == 'P0002'
       and d.one(f"select count(*) from term_rating_growth_area where term_rating_id = '{d.b['term_rating']}'") == bt and bt > 0)
    for t, cols in (('score_audit', f"(score_id, new_value) values ('{i['score']}', 1)"),
                    ('term_rating_audit', f"(term_rating_id, field_changed) values ('{i['term_rating']}', 'x')")):
        ok(f'refused: a teacher inserting into {t} (row security, 42501)', try_(lambda: d.role('authenticated', f'insert into {t} {cols}', A)) == '42501')
    ok('refused: no audit row was added by any of it', d.counts() == [s0, t0], (d.counts(), s0, t0))
    ok("refused: term_rating_lists with A's own term rating changes the list and writes its one true row",
       d.role('authenticated', lists(i['term_rating']), A) is not None and d.counts() == [s0, t0 + 1]
       and d.one(f"select count(*) from term_rating_growth_area where term_rating_id = '{i['term_rating']}'") == 0)
    d.close()

# -- restore -----------------------------------------------------------------------------------------------------
def scenario_restore():
    d = Copy('ga_restore', applied=True)
    i = d.a
    payload = {'scores': [{'enrollment_id': i['enrollment2'], 'assessment_id': i['assessment'], 'value': 6},
                          {'enrollment_id': i['enrollment2'], 'assessment_id': i['assessment_prof'], 'status': 'EXC'},
                          {'enrollment_id': i['enrollment2'], 'assessment_id': i['assessment_rubric'], 'comment': 'only words'},
                          {'enrollment_id': i['enrollment'], 'assessment_id': i['assessment'], 'value': 9}],
               'term_ratings': [{'enrollment_id': i['enrollment2'], 'term': 2, 'narrative_html': 'restored', 'lates': 1}]}
    call = f"public.import_json_restore({q(json.dumps(payload))}::jsonb, gen_random_uuid())"
    s0, t0 = d.counts(); d.T(call); s1, t1 = d.counts()
    # e1's quiz was 9 already (the seed): no change, no row.
    ok('restore: one row per restored score with a value or status that differs (2 of 4), one per field (2)',
       (s1 - s0, t1 - t0) == (2, 2), (s1 - s0, t1 - t0))
    d.T(call); s2, t2 = d.counts()
    ok('restore: the same restore again writes none', (s2, t2) == (s1, t1), (s2 - s1, t2 - t1))
    d.close()

# -- race --------------------------------------------------------------------------------------------------------
def scenario_race():
    d = Copy('ga_race', applied=True)
    i = d.a
    pairs = [('upsert_score', f"public.upsert_score('{i['enrollment2']}', '{i['assessment']}', %d)"),
             ('save_term_rating', f"public.save_term_rating('{i['enrollment2']}', 1, jsonb_build_object('narrative_html', 'v%d', 'growth_tags', jsonb_build_array('{i['tag']}')))"),
             ('save_term_attendance', f"public.save_term_attendance('{i['enrollment2']}', 1, %d, 0)")]
    n = 0
    for name, tmpl in pairs:
        for order in (0, 1):
            n += 2
            c1, c2 = connect(d.name), connect(d.name)
            for c in (c1, c2):
                c.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c.run('set role authenticated')
            s0, t0 = d.counts()
            c1.run('begin'); c1.run('select ' + tmpl % (n * 10 + order))
            out = {}
            def second():
                try: c2.run('select ' + tmpl % (n * 10 + 5)); out['ok'] = True
                except Exception as e: out['err'] = message(e)
            th = threading.Thread(target=second); th.start(); time.sleep(0.4)
            waited = th.is_alive()
            (c1.run('commit') if order == 0 else c1.run('rollback')); th.join(10)
            s1, t1 = d.counts()
            # The first pair makes the row (upsert_score: its value; save_term_rating: narrative and growth tags;
            # save_term_attendance: absences and lates), then the second changes one field. The second pair: one change.
            expect = {'upsert_score': (2, 0), 'save_term_rating': (0, 3), 'save_term_attendance': (0, 3)}[name] if order == 0 \
                else {'upsert_score': (1, 0), 'save_term_rating': (0, 1), 'save_term_attendance': (0, 1)}[name]
            ok(f"race: {name}, the first {'commits' if order == 0 else 'rolls back'}: the second waited, then wrote; one row per change",
               waited and out.get('ok') and (s1 - s0, t1 - t0) == expect, (waited, out, (s1 - s0, t1 - t0), expect))
            c1.close(); c2.close()
    d.close()

# -- apply -------------------------------------------------------------------------------------------------------
def scenario_apply():
    src = text_of(FILE)
    ok('apply: plain ASCII, no backslash-u', all(ord(ch) < 128 for ch in src) and '\\u' not in src.lower())
    d = Copy('ga_apply')
    cat0, rows0 = catalog(d.c), row_checksums(d.c)
    ok('apply: the pre-check, no row NOT OK', d.file(PRE) == 'ok' and not [r for r in d.rows if 'NOT OK' in str(r)], d.rows)
    breaks = [
        ('a replaced function changed', "create or replace function public.clear_score(p_enrollment_id uuid, p_assessment_id uuid) returns void language sql as 'select'"),
        ('a relied-on function changed', "create or replace function public.fv_owns_term_rating(trid uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as 'select true'"),
        ('an audit column added', 'alter table public.score_audit add column extra int'),
        ('a new function there, different', "create function fv_private.term_rating_lists(uuid, jsonb) returns void language sql as 'select'"),
        ('a grade_audit trigger on another table', "create trigger grade_audit after insert on public.note for each row execute function fv_private.same_teacher()"),
        ('row security forced', 'alter table public.score_audit force row level security'),
    ]
    for label, sql in breaks:
        d.run('begin'); d.run(sql); cat1 = catalog(d.c)
        r = d.statements(split(src))   # rolls back on a stop, the break with it
        if r == 'ok': d.run('rollback')
        ok(f'apply: stops on {label}, nothing changed', r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == cat0, r)
    d.run('create role ga_not_owner nologin')
    d.run('grant usage on schema public, fv_private to ga_not_owner')
    d.run('begin'); d.run('set local role ga_not_owner')
    r = d.statements(split(src))
    ok('apply: stops for a role that does not own the tables', r.startswith('STOPPED') and 'owner' in r, r)
    d.run('reset role'); d.run('drop owned by ga_not_owner'); d.run('drop role ga_not_owner')
    ok('apply: the file runs', d.file(FILE) == 'ok')
    cat1 = catalog(d.c)
    gone, new = differences(cat0, cat1)
    names = REPLACED + DROPPED + NEW
    bare = {re.sub(r'\(.*', '', s) for s in names}
    # pg_depend's shape: two functions more (four new, two dropped) and two triggers.
    other = [l for l in gone + new if not (any(n + '(' in l for n in bare) or 'grade_audit' in l
                                           or l.startswith(('depends pg_proc |', 'depends pg_trigger |')))]
    ok('apply: only the seven, the two dropped, the four new functions and the two triggers change', not other, other)
    ok('apply: no row changes', row_checksums(d.c) == rows0)
    ok('apply: a second run changes nothing', d.file(FILE) == 'ok' and catalog(d.c) == cat1)
    ok('apply: the post-check, every row ok', d.file(POST) == 'ok' and d.rows and all(r[-1] == 'ok' for r in d.rows), d.rows)
    d.close()

# -- undo --------------------------------------------------------------------------------------------------------
def scenario_undo():
    d = Copy('ga_undo')
    cat0 = catalog(d.c)
    ok('undo: the file runs', d.file(FILE) == 'ok')
    for label, call, *_ in steps(d)[:12]: d.T(call)
    rows = row_checksums(d.c)
    ok('undo: runs', d.file(UNDO) == 'ok')
    gone, new = differences(cat0, catalog(d.c))
    ok('undo: the catalog is as before the file', not gone and not new, (gone[:5], new[:5]))
    ok('undo: every row kept', row_checksums(d.c) == rows)
    ok('undo: a second run changes nothing', d.file(UNDO) == 'ok' and catalog(d.c) == cat0)
    s0, _ = d.counts(); d.T(f"public.upsert_score('{d.a['enrollment2']}', '{d.a['assessment']}', 1)")
    ok('undo: upsert_score audits through the helper again', d.counts()[0] == s0 + 1)
    ok('undo: the file applies again', d.file(FILE) == 'ok')
    d.close()

# -- fingerprints -------------------------------------------------------------------------------------------------
def fill(rel, marker, lines):
    path = os.path.join(HERE, rel); src = open(path).read()
    pat = re.compile(r'(-- FINGERPRINTS-BEGIN %s\n)(.*?)(\n\s*-- FINGERPRINTS-END)' % marker, re.S)
    m = pat.search(src); indent = re.match(r'\s*', m.group(2)).group(0)
    open(path, 'w').write(src[:m.start(2)] + (',\n').join(indent + l for l in lines) + src[m.end(2):])

def fingerprints():
    d = Db('ga_fp'); d.run('set search_path = public')
    before = {s: md5(d, s) for s in REPLACED + DROPPED}
    src = text_of(FILE)
    body = src[:src.index('-- == 5. Everything came out as written ==')] + 'commit;'
    assert d.statements(split(body)) == 'ok', d.statements(split(body))
    d.run('set search_path = public')
    after = {s: md5(d, s) for s in REPLACED + DROPPED + NEW}
    d.close()
    fill(FILE, 'replaces', [f"('{s}', '{before[s]}', '{after[s]}')" for s in REPLACED + DROPPED])
    fill(FILE, 'new', [f"('{s}', '{after[s]}')" for s in NEW])
    fill(FILE, 'check', [f"('{s}', '{after[s]}')" for s in REPLACED + DROPPED + NEW])
    fill(UNDO, 'undo', [f"('{s}', '{after[s]}', '{before[s]}')" for s in REPLACED + DROPPED] +
                       [f"('{s}', '{after[s]}', 'absent')" for s in NEW])
    fill(POST, 'post', [f"('{s}', '{after[s]}')" for s in REPLACED + DROPPED + NEW])
    fill(PRE, 'pre', [f"('{s}', '{before[s]}')" for s in REPLACED + DROPPED])
    print('\n'.join(f'{s} {before.get(s, "absent")} -> {after[s]}' for s in REPLACED + DROPPED + NEW))

SCENARIOS = {'same': scenario_same, 'direct': scenario_direct, 'refused': scenario_refused, 'restore': scenario_restore,
             'race': scenario_race, 'apply': scenario_apply, 'undo': scenario_undo}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']: fingerprints(); sys.exit(0)
    for name in args or SCENARIOS:
        try: SCENARIOS[name]()
        except Exception as e: ok(f'{name}: ran to the end', False, repr(e))
    if SEEDED: admin('drop database if exists "%s" with (force)' % SEEDED)
    finish()
