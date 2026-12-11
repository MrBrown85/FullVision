"""The grade audit written by the database: migrations/2026121004_grade_audit_by_trigger.sql on a database rebuilt from
the repo (scripts/db-rebuild.mjs --check; sections/2026-12-10-grade-audit-by-trigger.md).

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 grade_audit.py               every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 grade_audit.py same direct                       or some
    PGPORT=<port> PGDATABASE=<db> python3 grade_audit.py fingerprints                      write the md5 lists the files carry
    PGPORT=<port> PGDATABASE=<db> python3 grade_audit.py fingerprints marks                the same, for 2026121005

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

And migrations/2026121005_mark_audit.sql (mark_audit, the history of rubric levels, competency levels and ticks), on
copies with 2026121004 applied (sections/2026-12-10-mark-audit.md):

  mark_marks    Each of the app's calls on the three mark tables (upsert_rubric_score, upsert_tag_score,
                set_rubric_check, clear_score, clear_row_scores, clear_column_scores) writes one row per real change
                of level, modifier or tick, with its old and new, as teacher A; a no-op or a comment none; a cleared
                mark keeps its history. A move (move_rubric_scores, or a mark moved to another student straight in
                each table) writes two rows at one changed_at. Straight writes to the tables the same. B's
                marks are out of reach; A reads only A's history and a visitor none; no role may write history or run
                the trigger's function; with no one signed in changed_by is null.
  mark_restore  import_json_restore writes one row per restored mark that has a level and differs, and per new tick;
                the same restore again none.
  mark_clears   A criterion removed from a rubric logs every student's level and tick on it, and its history outlives
                it; a deleted competency logs its levels; a piece deleted for good logs each mark removed and its
                history is kept, readable by its teacher only; a student deleted for good and a purged class write none
                and their history goes; the 2-year purge deletes only old rows and reports how many.
  mark_cost     A restore of 4,111 marks, a rubric copy's move of a 30-student piece, clear_column_scores on it, and
                a second such piece deleted, timed before and after.
  mark_race     Two sessions on one cell, in both orders, the first committing or rolling back: no deadlock, and the
                cell's history is one chain ending at its level.
  mark_lock     A save waiting behind the file's locks goes ahead when it commits and writes its row; a save open on a
                mark table or on enrollment stops the file at its lock timeout with the catalog unchanged.
  mark_apply    The pre-check; each guard stops with the catalog unchanged; only mark_audit, its function and
                fv_retention_cleanup change; no row changes; a second run changes nothing; the post-check; plain ASCII.
  mark_undo     The fast stop turns only the three triggers off and keeps the history; the file run again turns them
                back on; the full removal leaves the catalog as before the file and every other row as it was; a
                second run changes nothing; the file applies again.
  mark_locks    docs/migrations.md item 8: the real functions that write the mark tables, score and term_rating or lock
                their parents, against each other in both orders, the first paused before each resource they share
                (the class cursor, the piece, each student, the teacher, a level row), before and after the file. The
                file adds no deadlock.
  stop_locks    Each fast stop with a reader open finishes at once and holds up no read; with a writer open it stops at
                its 2 s lock timeout with nothing changed, reads going on meanwhile. Each undo with a reader open stops
                at 2 s with nothing changed. For 2026121005 and 2026121004 both.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, sqlstate, message, split, text_of, connect, admin, bare
from catalog import catalog, differences, row_checksums, table_columns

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
MA = '../2026121005_mark_audit.sql'
MA_UNDO = 'mark-audit-undo.sql'
MA_PRE = 'mark-audit-live-precheck.sql'
MA_POST = 'mark-audit-live-postcheck.sql'
MA_NEW = ['public.fv_retention_cleanup()', 'fv_private.mark_audit_row()', 'fv_private.mark_audit_gone()']
MA_FAST = 'mark-audit-fast-stop.sql'
GA_FAST = 'grade-audit-fast-stop.sql'

def md5(d, sig): return d.all("select coalesce(md5(pg_get_functiondef(to_regprocedure(:s))), 'absent')", s=sig)[0][0]
def q(s): return "'" + s.replace("'", "''") + "'"

SEEDED = {}
def seeded(stage='before'):
    """Once per run and stage: a copy of the template taken back to before the file (its undo, when the template
    carries it), with teachers A and B seeded through the app's own functions. Every scenario copies this one, so ids
    match. Stage 'marks': 2026121004 applied (it is live), 2026121005 not; 'before': neither."""
    if stage in SEEDED: return SEEDED[stage]
    d = Db('ga_seeded' if stage == 'before' else 'ga_seeded_marks'); d.run('set search_path = public')
    if md5(d, MA_NEW[1]) != 'absent':
        r = d.statements(split(text_of(MA_UNDO)))
        if r != 'ok': sys.exit('could not take the template back to before 2026121005: ' + r)
        d.run('set search_path = public')
    if stage == 'before' and md5(d, NEW[0]) != 'absent':
        r = d.statements(split(text_of(UNDO)))
        if r != 'ok': sys.exit('could not take the template back to before the file: ' + r)
        d.run('set search_path = public')
    if stage == 'marks' and md5(d, NEW[0]) == 'absent':
        r = d.statements(split(text_of(FILE)))
        if r != 'ok': sys.exit('could not apply 2026121004 to the template: ' + r)
        d.run('set search_path = public')
    if stage == 'before' and any(md5(d, s) == 'absent' for s in REPLACED + DROPPED): sys.exit('the template lacks a function the file replaces: rebuild it')
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    for f in ('helpers.sql', 'seed.sql'):
        for st in split(open(os.path.join(SEED, f)).read()): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"create table rls_test.ga_ids as select rls_test.seed('{A}', 'alpha@example.test', 'Alpha') a, "
          f"rls_test.seed('{B}', 'bravo@example.test', 'Bravo') b")
    d.c.close()
    SEEDED[stage] = d.name
    return d.name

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

# == 2026121005: mark_audit ======================================================================================
# The same harness, for ../2026121005_mark_audit.sql. Its scenarios run on copies of a template seeded with 2026121004
# applied and 2026121005 not (seeded('marks')).

def mcount(d):
    if d.one("select to_regclass('public.mark_audit') is null"): return 0
    return d.one('select count(*) from public.mark_audit')
def mlast(d, n=1):
    """The newest n history rows, oldest first: [kind, old, new, old modifier, new modifier, changed_by]."""
    return d.all(f"""select kind, old_value, new_value, old_modifier, new_modifier, changed_by::text from
                       (select *, ctid c from mark_audit order by changed_at desc, ctid desc limit {n}) x order by changed_at, c""")

class MCopy(Copy):
    """A copy of the template with 2026121004 applied and 2026121005 not (or, applied=True, applied too)."""
    def __init__(self, tag, applied=False):
        Db.__init__(self, tag, seeded('marks'))
        self.run('set search_path = public')
        self.a, self.b = (json.loads(v) if isinstance(v, str) else v for v in self.all('select a::text, b::text from rls_test.ga_ids')[0])
        if applied: assert self.file(MA) == 'ok', 'the mark file did not apply'
    def delta(self, f):
        n0 = mcount(self); f(); return mcount(self) - n0

def mark_steps(d):
    """The app's calls on rubric, competency and checklist marks, as teacher A: (label, call, rows, newest row or None).
    A newest row is [kind, old, new, old modifier, new modifier]. The seed gave enrollment 1 a rubric level 3 with a
    comment, a tick and a competency level 3 with a comment; enrollment 2 has none."""
    i = d.a; c, e1, e2 = i['course'], i['enrollment'], i['enrollment2']
    rub, crit, chk, prof, pts, tg = i['assessment_rubric'], i['criterion'], i['criterion_check'], i['assessment_prof'], i['assessment'], i['tag']
    R = lambda *a: f"public.upsert_rubric_score('{e2}', '{rub}', '{crit}', " + ', '.join(a) + ')'
    T = lambda *a: f"public.upsert_tag_score('{e2}', '{prof}', '{tg}', " + ', '.join(a) + ')'
    K = lambda on: f"public.set_rubric_check('{e2}', '{rub}', '{chk}', {on})"
    return [
        ('rubric: a new level', R('3'), 1, ['rubric', None, 3, None, 0]),
        ('rubric: the same level', R('3'), 0, None),
        ('rubric: the modifier only', R('3', '1::smallint'), 1, ['rubric', 3, 3, 0, 1]),
        ('rubric: the comment only', R('3', '1::smallint', "'Alpha words'"), 0, None),
        ('rubric: beyond and own comment only', R('3', '1::smallint', 'null', "'Alpha beyond'", "'Alpha own'"), 0, None),
        ('rubric: a new level, modifier back to 0', R('2'), 1, ['rubric', 3, 2, 1, 0]),
        ('rubric: cleared, the row kept for its notes', R('null'), 1, ['rubric', 2, None, 0, None]),
        ('rubric: cleared again', R('null'), 0, None),
        ('rubric: a level again', R('4'), 1, ['rubric', None, 4, None, 0]),
        ('rubric: cleared with its notes, the row deleted', R('0', 'null', "''", "''", "''"), 1, ['rubric', 4, None, 0, None]),
        ('rubric: a new row with notes only', R('null', 'null', "'Alpha note'"), 0, None),
        ('rubric: that row deleted', R('null', 'null', "''"), 0, None),
        ('competency: a new level', T('2'), 1, ['tag', None, 2, None, 0]),
        ('competency: the same level', T('2'), 0, None),
        ('competency: level and modifier', T('3', '1::smallint'), 1, ['tag', 2, 3, 0, 1]),
        ('competency: the comment only', T('3', '1::smallint', "'Alpha tag words'"), 0, None),
        ('competency: cleared, the row kept for its comment', T('null'), 1, ['tag', 3, None, 1, None]),
        ('competency: on a points piece (a score, not a mark)', f"public.upsert_tag_score('{e2}', '{pts}', '{tg}', 5)", 0, None),
        ('checklist: ticked', K('true'), 1, ['check', None, 1, None, None]),
        ('checklist: ticked again', K('true'), 0, None),
        ('checklist: unticked', K('false'), 1, ['check', 1, None, None, None]),
        ('checklist: unticked again', K('false'), 0, None),
        ('rubric: a level before clear_score', R('3'), 1, ['rubric', None, 3, None, 0]),
        ('clear_score: the cell', f"public.clear_score('{e2}', '{rub}')", 1, ['rubric', 3, None, 0, None]),
        ('clear_score again', f"public.clear_score('{e2}', '{rub}')", 0, None),
        ('rubric: a level before clear_row_scores', R('2'), 1, None),
        ('competency: a level before clear_row_scores', T('4'), 1, None),
        ('clear_row_scores: both of the student\'s marks', f"public.clear_row_scores('{e2}', '{c}')", 2, None),
        ('clear_column_scores: the one level left on the piece', f"public.clear_column_scores('{rub}')", 1, ['rubric', 3, None, 0, None]),
    ]

def scenario_marks():
    """Every call above, and straight writes to the tables, after the file. Before it, none writes anything."""
    before, d = MCopy('ma_marks0'), MCopy('ma_marks1', applied=True)
    for label, call, n, last in mark_steps(before): before.T(call)
    ok('marks: before the file, the calls write no history (there is no table)', mcount(before) == 0)
    before.close()
    for label, call, n, last in mark_steps(d):
        got = d.delta(lambda: d.T(call))
        row = mlast(d)[0] if got else None
        ok(f'marks: {label}: {n} row(s)' + (f', {last[1]} -> {last[2]}' if last else ''),
           got == n and (last is None or row[:5] == last) and (not got or row[5] == A), (got, row))
    i = d.a; e1, e2, rub, crit, chk = i['enrollment'], i['enrollment2'], i['assessment_rubric'], i['criterion'], i['criterion_check']
    ok('marks: a cleared mark keeps its history (clear_score, clear_row_scores, clear_column_scores)',
       d.one(f"select count(*) from mark_audit where enrollment_id = '{e2}' and assessment_id = '{rub}' and kind = 'rubric'") == 10)
    # A rubric move: the levels and ticks follow the criteria of another rubric. Each is a move: the old cell cleared,
    # the new one set, at one changed_at.
    T = lambda sql: d.role('authenticated', sql, A)
    d.T(f"public.upsert_rubric_score('{e1}', '{rub}', '{crit}', 3, 1::smallint)")
    rub2 = d.T(f"""public.upsert_rubric(null, '{i['course']}', 'Alpha Rubric 2', '[{{"name": "Alpha C2", "checks": [{{"level": 3, "label": "Alpha K2"}}]}}]'::jsonb,
                   null, gen_random_uuid(), 'advanced')""")
    crit2 = d.one(f"select id::text from criterion where rubric_id = '{rub2}'"); chk2 = d.one(f"select k.id::text from criterion_check k where k.criterion_id = '{crit2}'")
    got = d.delta(lambda: d.T(f"""public.move_rubric_scores('{rub}', '{rub2}', '{{"{crit}": "{crit2}"}}'::jsonb, '{{"{chk}": "{chk2}"}}'::jsonb)"""))
    rows = d.all(f"""select kind, target_id::text, old_value, new_value, old_modifier, new_modifier from mark_audit
                      where enrollment_id = '{e1}' and target_id in ('{crit}', '{crit2}', '{chk}', '{chk2}')
                        and changed_at = (select max(changed_at) from mark_audit) order by kind, new_value nulls first""")
    ok('marks: move_rubric_scores records each moved level and tick: old cell cleared, new cell set, one changed_at (4 rows)',
       got == 4 and rows == [['check', chk, 1, None, None, None], ['check', chk2, None, 1, None, None],
                             ['rubric', crit, 3, None, 1, None], ['rubric', crit2, None, 3, None, 1]]
       and d.one(f"select value from rubric_score where enrollment_id = '{e1}' and criterion_id = '{crit2}'") == 3, (got, rows))
    # A mark moved to another student, straight to each table: two rows each.
    def moved(t, where, v):
        got = d.delta(lambda: T(f"update {t} set enrollment_id = '{e2}' where enrollment_id = '{e1}' and {where}"))
        last = d.all(f"""select enrollment_id::text, old_value, new_value, changed_at::text from
                           (select *, ctid c from mark_audit order by changed_at desc, ctid desc limit 2) x order by c""")
        ok(f'marks: {t} moved to another student: two rows at one changed_at, student 1 {v} -> null, student 2 null -> {v}',
           got == 2 and [r[:3] for r in last] == [[e1, v, None], [e2, None, v]] and last[0][3] == last[1][3], (got, last))
        d.run(f"delete from {t} where enrollment_id = '{e2}' and {where}")   # out of the way of the steps below
    moved('rubric_score', f"criterion_id = '{crit2}'", 3)
    moved('rubric_check_score', f"check_id = '{chk2}'", 1)
    tag = f"assessment_id = '{i['assessment_prof']}'"
    d.T(f"public.upsert_tag_score('{e1}', '{i['assessment_prof']}', '{i['tag']}', 2)")
    moved('tag_score', tag, 2)
    d.T(f"public.upsert_tag_score('{e1}', '{i['assessment_prof']}', '{i['tag']}', 3)")   # as the seed left it
    # Straight to the tables, as /rest/v1/rubric_score would.
    ok('marks: direct insert with a level: one row', d.delta(lambda: T(f"insert into rubric_score (enrollment_id, assessment_id, criterion_id, value) values ('{e2}', '{rub}', '{crit2}', 2)")) == 1)
    ok('marks: direct update of the level: one row', d.delta(lambda: T(f"update rubric_score set value = 3 where enrollment_id = '{e2}' and criterion_id = '{crit2}'")) == 1)
    ok('marks: direct update to the same level: none', d.delta(lambda: T(f"update rubric_score set value = 3 where enrollment_id = '{e2}' and criterion_id = '{crit2}'")) == 0)
    ok('marks: direct update of the comment only: none', d.delta(lambda: T(f"update rubric_score set comment = 'x', beyond = 'y', own_comment = 'z' where enrollment_id = '{e2}' and criterion_id = '{crit2}'")) == 0)
    ok('marks: direct update of a modifier on no level: none', d.delta(lambda: T(f"update rubric_score set value = null where enrollment_id = '{e2}' and criterion_id = '{crit2}'")) == 1
       and d.delta(lambda: T(f"update rubric_score set modifier = 1 where enrollment_id = '{e2}' and criterion_id = '{crit2}'")) == 0)
    ok('marks: direct delete of a row with no level: none', d.delta(lambda: T(f"delete from rubric_score where enrollment_id = '{e2}' and criterion_id = '{crit2}'")) == 0)
    ok('marks: direct insert and delete of a tick: two rows', d.delta(lambda: (T(f"insert into rubric_check_score (enrollment_id, assessment_id, check_id) values ('{e2}', '{rub}', '{chk2}')"),
                                                                             T(f"delete from rubric_check_score where enrollment_id = '{e2}' and check_id = '{chk2}'"))) == 2)
    ok('marks: direct delete of a competency level: one row, level -> null',
       d.delta(lambda: T(f"delete from tag_score where enrollment_id = '{e1}' and assessment_id = '{i['assessment_prof']}'")) == 1
       and mlast(d)[0][:3] == ['tag', 3, None])
    # Teacher B: a mark of B's own is B's history, out of A's reach.
    d.T(f"public.upsert_rubric_score('{d.b['enrollment2']}', '{d.b['assessment_rubric']}', '{d.b['criterion']}', 2)", uid=B)
    ok("marks: B's save is B's row", mlast(d)[0][5] == B)
    bm = d.one(f"select count(*) from mark_audit where course_id = '{d.b['course']}'")
    ok("marks: A's update and delete of B's marks reach nothing and write nothing",
       d.delta(lambda: (T(f"update rubric_score set value = 1 where course_id = '{d.b['course']}'"),
                        T(f"delete from rubric_check_score where course_id = '{d.b['course']}'"))) == 0
       and d.one(f"select count(*) from rubric_check_score where course_id = '{d.b['course']}'") == 1)
    seen = d.all("select course_id::text from mark_audit")
    a_sees = d.role('authenticated', 'select course_id::text from mark_audit', A)
    ok("marks: A reads A's history and none of B's", a_sees and all(str(r[0]) == i['course'] for r in a_sees) and bm > 0, (len(a_sees), bm))
    ok('marks: a visitor reads none', try_(lambda: d.role('anon', 'select count(*) from mark_audit')) == '42501')
    # No one may write history of their own, or run the trigger's function.
    hist = mcount(d)
    for role, uid in (('authenticated', A), ('anon', None), ('service_role', None)):
        ok(f'marks: {role} may not insert into mark_audit (42501)',
           try_(lambda: d.role(role, f"insert into mark_audit (kind, enrollment_id, assessment_id, course_id, target_id, new_value) values ('rubric', '{e1}', '{rub}', '{i['course']}', '{crit}', 4)", uid)) == '42501')
        ok(f'marks: {role} may not change or delete mark_audit (42501)',
           try_(lambda: d.role(role, 'update mark_audit set new_value = 4', uid)) == '42501'
           and try_(lambda: d.role(role, 'delete from mark_audit', uid)) == '42501')
        ok(f'marks: {role} may not run fv_private.mark_audit_row (42501)', try_(lambda: d.role(role, 'select fv_private.mark_audit_row()', uid)) == '42501')
    ok('marks: none of it wrote a row', mcount(d) == hist)
    ok('marks: with no one signed in (a job, the SQL editor): one row, changed_by null',
       d.delta(lambda: d.run(f"insert into rubric_score (enrollment_id, assessment_id, criterion_id, value) values ('{e1}', '{rub}', '{crit2}', 4)")) == 1
       and mlast(d)[0][5] is None)
    d.close()

def scenario_mark_restore():
    d = MCopy('ma_restore', applied=True)
    i = d.a; e1, e2 = i['enrollment'], i['enrollment2']
    payload = {'rubric_scores': [{'enrollment_id': e1, 'assessment_id': i['assessment_rubric'], 'criterion_id': i['criterion'], 'value': 3, 'comment': 'other words'},
                                 {'enrollment_id': e2, 'assessment_id': i['assessment_rubric'], 'criterion_id': i['criterion'], 'value': 2}],
               'tag_scores': [{'enrollment_id': e1, 'assessment_id': i['assessment_prof'], 'tag_id': i['tag'], 'value': 3},
                              {'enrollment_id': e2, 'assessment_id': i['assessment_prof'], 'tag_id': i['tag'], 'value': 4, 'modifier': -1}],
               'rubric_check_scores': [{'enrollment_id': e1, 'assessment_id': i['assessment_rubric'], 'check_id': i['criterion_check']},
                                       {'enrollment_id': e2, 'assessment_id': i['assessment_rubric'], 'check_id': i['criterion_check']}]}
    call = f"public.import_json_restore({q(json.dumps(payload))}::jsonb, gen_random_uuid())"
    got = d.delta(lambda: d.T(call))
    # Enrollment 1's level, competency level and tick are as the seed left them: no row. Enrollment 2's three are new.
    ok('mark restore: one row per restored mark that has a level and differs, and per new tick (3 of 6)', got == 3, got)
    ok('mark restore: the same restore again writes none', d.delta(lambda: d.T(call)) == 0)
    d.close()

def scenario_mark_clears():
    """What happens to history when a mark goes with something bigger."""
    d = MCopy('ma_clears', applied=True)
    i = d.a; c, e1, e2, rub, crit, chk, tg = i['course'], i['enrollment'], i['enrollment2'], i['assessment_rubric'], i['criterion'], i['criterion_check'], i['tag']
    for call in (f"public.upsert_rubric_score('{e2}', '{rub}', '{crit}', 2)", f"public.set_rubric_check('{e2}', '{rub}', '{chk}', true)",
                 f"public.upsert_tag_score('{e2}', '{i['assessment_prof']}', '{tg}', 2)"):
        d.T(call)
    # A criterion removed from the rubric (upsert_rubric without it): every student's level on it and its ticks.
    got = d.delta(lambda: d.T(f"""public.upsert_rubric('{i['rubric']}', '{c}', 'Alpha Rubric', '[{{"name": "Alpha Other"}}]'::jsonb)"""))
    rows = d.all(f"select kind, old_value, new_value from mark_audit where target_id in ('{crit}', '{chk}') and new_value is null order by kind, enrollment_id")
    ok('clears: a criterion removed from a rubric logs every student\'s level and tick on it (4 rows, each -> null)',
       got == 4 and sorted(r[0] for r in rows) == ['check', 'check', 'rubric', 'rubric'], (got, rows))
    ok('clears: and the history outlives the criterion', d.one(f"select count(*) from mark_audit where target_id = '{crit}'") >= 2
       and d.one(f"select count(*) from criterion where id = '{crit}'") == 0)
    # A competency removed (delete_tag): every student's level on it.
    got = d.delta(lambda: d.T(f"public.delete_tag('{tg}')"))
    ok('clears: a competency deleted logs every student\'s level on it (2 rows)', got == 2, got)
    # A piece deleted for good: its marks go with it, and each is logged as removed; the history is kept (Colin, Dec 10:
    # recently-deleted-plan.md, "Colin's Answers", 5). A teacher still reads it, through the student.
    crit3 = d.one(f"select id::text from criterion where rubric_id = '{i['rubric']}'")
    a2 = d.T(f"public.create_assessment('{c}', 'Alpha Lab 2', '{i['category']}', p_rubric_id => '{i['rubric']}')")
    for e in (e1, e2): d.T(f"public.upsert_rubric_score('{e}', '{a2}', '{crit3}', 3)")
    ok('clears: two levels on a second piece, two rows', d.one(f"select count(*) from mark_audit where assessment_id = '{a2}'") == 2)
    got = d.delta(lambda: d.T(f"public.delete_assessment('{a2}')"))
    ok('clears: deleting the piece logs each of its marks removed (2 rows, 3 -> null) and keeps its history (4 rows)',
       got == 2 and d.one(f"select count(*) from mark_audit where assessment_id = '{a2}'") == 4
       and d.one(f"select count(*) from mark_audit where assessment_id = '{a2}' and old_value = 3 and new_value is null") == 2
       and d.one(f"select count(*) from assessment where id = '{a2}'") == 0, got)
    ok("clears: A still reads the deleted piece's history, B does not",
       len(d.role('authenticated', f"select 1 from mark_audit where assessment_id = '{a2}'", A)) == 4
       and len(d.role('authenticated', f"select 1 from mark_audit where assessment_id = '{a2}'", B)) == 0)
    # A student permanently deleted: their marks and history go; the classmate's stay.
    d.T(f"public.upsert_rubric_score('{e2}', '{rub}', '{crit3}', 4)")
    e2_rows = d.one(f"select count(*) from mark_audit where enrollment_id = '{e2}'"); e1_rows = d.one(f"select count(*) from mark_audit where enrollment_id = '{e1}'")
    d.run(f"update enrollment set withdrawn_at = now() where id = '{e2}'")
    got = d.delta(lambda: d.T(f"public.delete_withdrawn_student('{e2}')"))
    ok('clears: a student permanently deleted: none written, their history gone, the classmate\'s kept',
       got == -e2_rows and e2_rows > 0 and d.one(f"select count(*) from mark_audit where enrollment_id = '{e1}'") == e1_rows, (got, e2_rows))
    # A class deleted and purged 30 days on, and the 2-year purge, in one run of fv_retention_cleanup. B's history:
    # two rows aged past 2 years, one younger.
    b = d.b
    d.T(f"public.upsert_rubric_score('{b['enrollment2']}', '{b['assessment_rubric']}', '{b['criterion']}', 2)", uid=B)
    d.T(f"public.upsert_rubric_score('{b['enrollment2']}', '{b['assessment_rubric']}', '{b['criterion']}', 3)", uid=B)
    d.run(f"""update mark_audit set changed_at = now() - interval '2 years 1 day'
               where id in (select id from mark_audit where course_id = '{b['course']}' order by changed_at limit 2)""")
    b_rows = d.one(f"select count(*) from mark_audit where course_id = '{b['course']}'")
    d.run(f"update course set deleted_at = now() - interval '31 days' where id = '{c}'")
    out = json.loads(d.one('select public.fv_retention_cleanup()::text'))
    ok('clears: the class purged: none written, all its history gone',
       out['courses_purged'] == 1 and d.one(f"select count(*) from mark_audit where course_id = '{c}'") == 0, out)
    ok('clears: the 2-year purge deletes the two old rows, keeps the young one, and reports it',
       out['mark_audit_purged'] == 2 and d.one(f"select count(*) from mark_audit where course_id = '{b['course']}'") == b_rows - 2
       and out['score_audit_purged'] == 0, out)
    d.close()

def build_big(d, students=30, pieces=14, criteria=10):
    """In A's class: students, one rubric of `criteria` criteria (one checkbox each), `pieces` pieces on it. Answers
    the ids: {'enrollments': [...], 'pieces': [...], 'criteria': [...], 'checks': [...]}."""
    i = d.a; c = i['course']
    ens = [i['enrollment'], i['enrollment2']]
    for n in range(students - 2):
        r = d.T(f"public.create_student_and_enroll('{c}', 'Alpha S{n}', 'Alpha L{n}')::text")
        ens.append(json.loads(r)['enrollment_id'])
    crits = json.dumps([{'name': f'Alpha C{n}', 'checks': [{'level': 3, 'label': f'Alpha K{n}'}]} for n in range(criteria)])
    rub = d.T(f"public.upsert_rubric(null, '{c}', 'Alpha Big', {q(crits)}::jsonb, null, gen_random_uuid(), 'advanced')")
    cr = [r[0] for r in d.all(f"select id::text from criterion where rubric_id = '{rub}' order by display_order, name")]
    ck = [r[0] for r in d.all(f"select k.id::text from criterion_check k join criterion x on x.id = k.criterion_id where x.rubric_id = '{rub}' order by x.display_order, x.name")]
    ps = [d.T(f"public.create_assessment('{c}', 'Alpha Big {n}', '{i['category']}', p_rubric_id => '{rub}')") for n in range(pieces)]
    return {'enrollments': ens, 'pieces': ps, 'criteria': cr, 'checks': ck}

def timed(f):
    t = time.perf_counter(); f(); return (time.perf_counter() - t) * 1000

def scenario_mark_cost():
    """What the trigger costs: a restore of 4,111 marks (the biggest class on live), and clear_column_scores on one
    rubric piece of 30 students, before and after the file, on copies built the same way."""
    res = {}
    for when, applied in (('before', False), ('after', True)):
        d = MCopy('ma_cost_' + when, applied=applied)
        big = build_big(d)
        cells = [(e, p, k) for p in big['pieces'] for e in big['enrollments'] for k in big['criteria']][:4111]
        def payload(shift):
            return {'rubric_scores': [{'enrollment_id': e, 'assessment_id': p, 'criterion_id': k, 'value': (n + shift) % 4 + 1}
                                      for n, (e, p, k) in enumerate(cells)]}
        runs = {}
        for label, shift in (('new', 0), ('same', 0), ('changed', 1)):
            call = f"public.import_json_restore({q(json.dumps(payload(shift)))}::jsonb, gen_random_uuid())"
            n0 = mcount(d); runs[label] = (timed(lambda: d.T(call)), mcount(d) - n0)
        # One rubric piece of 30 students: a level on each of its 10 criteria for each student, and a tick on each.
        p = big['pieces'][0]
        ticks = json.dumps({'rubric_check_scores': [{'enrollment_id': e, 'assessment_id': p, 'check_id': k} for e in big['enrollments'] for k in big['checks']]})
        d.T(f"public.import_json_restore({q(ticks)}::jsonb, gen_random_uuid())")
        marks = d.one(f"select count(*) from rubric_score where assessment_id = '{p}'")
        # The piece's levels and ticks moved to a copy of its rubric (move_rubric_scores): two rows each.
        crits = json.dumps([{'name': f'Alpha C{n}', 'checks': [{'level': 3, 'label': f'Alpha K{n}'}]} for n in range(len(big['criteria']))])
        copy = d.T(f"public.upsert_rubric(null, '{d.a['course']}', 'Alpha Big Copy', {q(crits)}::jsonb, null, gen_random_uuid(), 'advanced')")
        cc = [r[0] for r in d.all(f"select id::text from criterion where rubric_id = '{copy}' order by display_order, name")]
        ck = [r[0] for r in d.all(f"select k.id::text from criterion_check k join criterion x on x.id = k.criterion_id where x.rubric_id = '{copy}' order by x.display_order, x.name")]
        cmap, kmap = json.dumps(dict(zip(big['criteria'], cc))), json.dumps(dict(zip(big['checks'], ck)))
        n0 = mcount(d)
        runs['move'] = (timed(lambda: d.T(f"public.move_rubric_scores('{p}', '{copy}', {q(cmap)}::jsonb, {q(kmap)}::jsonb)")), mcount(d) - n0)
        n0 = mcount(d); runs['clear_column_scores'] = (timed(lambda: d.T(f"public.clear_column_scores('{p}')")), mcount(d) - n0)
        runs['marks on the piece'] = marks
        # A second such piece, with a tick on every criterion too, deleted for good: one row per level and tick.
        p2 = big['pieces'][1]
        ticks = json.dumps({'rubric_check_scores': [{'enrollment_id': e, 'assessment_id': p2, 'check_id': k} for e in big['enrollments'] for k in big['checks']]})
        d.T(f"public.import_json_restore({q(ticks)}::jsonb, gen_random_uuid())")
        n0 = mcount(d); runs['delete_assessment'] = (timed(lambda: d.T(f"public.delete_assessment('{p2}')")), mcount(d) - n0)
        if applied: runs['bytes per row'] = d.one("select pg_total_relation_size('public.mark_audit') / count(*) from mark_audit")
        res[when] = runs
        d.close()
    b, a = res['before'], res['after']
    ok('cost: the restore of 4,111 new marks writes 4,111 rows; the same again none; all changed 4,111',
       (a['new'][1], a['same'][1], a['changed'][1]) == (4111, 0, 4111) and (b['new'][1], b['same'][1]) == (0, 0), a)
    ok('cost: clear_column_scores on a 30-student piece writes one row per level it clears (ticks stay)',
       a['clear_column_scores'][1] == a['marks on the piece'] == 300, a)
    ok('cost: a rubric copy for a 30-student piece moves 300 levels and 300 ticks: 1,200 rows', a['move'][1] == 1200 and b['move'][1] == 0, a)
    ok('cost: deleting a 30-student piece of 10 criteria with a tick on each logs 600 rows', a['delete_assessment'][1] == 600, a)
    for k in ('new', 'same', 'changed', 'move', 'clear_column_scores', 'delete_assessment'):
        print(f'COST {k}: {b[k][0]:.0f} ms before, {a[k][0]:.0f} ms after ({a[k][1]} history rows)')
    print(f"COST size: {a['bytes per row']} bytes per history row with its indexes")

def scenario_mark_race():
    """Two sessions on one cell, each holding it while the other waits, in both orders and with the first committing
    or rolling back. No deadlock; the cell's history is one chain (each row starts where the one before ended) that
    ends at the cell's final level."""
    d = MCopy('ma_race', applied=True)
    i = d.a; e2, rub, crit, chk = i['enrollment2'], i['assessment_rubric'], i['criterion'], i['criterion_check']
    ops = {'set 3': f"public.upsert_rubric_score('{e2}', '{rub}', '{crit}', 3)",
           'set 2+': f"public.upsert_rubric_score('{e2}', '{rub}', '{crit}', 2, 1::smallint)",
           'clear': f"public.clear_score('{e2}', '{rub}')",
           'tick': f"public.set_rubric_check('{e2}', '{rub}', '{chk}', true)",
           'untick': f"public.set_rubric_check('{e2}', '{rub}', '{chk}', false)"}
    pairs = [('set 3', 'set 2+'), ('set 3', 'clear'), ('tick', 'untick'), ('tick', 'tick')]
    for x, y in pairs:
        for first, second in ((x, y), (y, x)):
            for end in ('commit', 'rollback'):
                d.run(f"delete from rubric_score where enrollment_id = '{e2}'"); d.run(f"delete from rubric_check_score where enrollment_id = '{e2}'")
                d.run(f"delete from mark_audit where enrollment_id = '{e2}'")
                if 'clear' in (first, second) or 'untick' in (first, second):   # something there to clear
                    d.T(ops['set 3'] if 'clear' in (first, second) else ops['tick'])
                c1, c2 = connect(d.name), connect(d.name)
                for cn in (c1, c2):
                    cn.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); cn.run('set role authenticated')
                c1.run('begin'); c1.run('select ' + ops[first])
                out = {}
                def go():
                    try: c2.run('select ' + ops[second]); out['ok'] = True
                    except Exception as e: out['err'] = message(e)
                th = threading.Thread(target=go); th.start(); time.sleep(0.4)
                waited = th.is_alive() or first == second == 'tick'   # a tick on a tick still there waits too
                c1.run(end); th.join(10)
                kind = 'check' if 'tick' in first else 'rubric'
                chain = d.all(f"select old_value, new_value, old_modifier, new_modifier from mark_audit where enrollment_id = '{e2}' and kind = '{kind}' order by changed_at, ctid")
                if kind == 'rubric':
                    final = d.all(f"select value, modifier from rubric_score where enrollment_id = '{e2}' and assessment_id = '{rub}'")
                    final = [final[0][0], final[0][1]] if final and final[0][0] is not None else [None, None]
                else:
                    final = [1 if d.one(f"select count(*) from rubric_check_score where enrollment_id = '{e2}'") else None, None]
                linked = all([chain[n][0], chain[n][2]] == [chain[n - 1][1], chain[n - 1][3]] for n in range(1, len(chain)))
                ends = (chain and [chain[-1][1], chain[-1][3]] == final) or (not chain and final[0] is None)
                ok(f'race: {first} holds, {second} waits, the first {end}s: no deadlock, one chain ending at the cell',
                   out.get('ok') and linked and ends, (waited, out, chain, final))
                c1.close(); c2.close()
    d.close()

def scenario_mark_lock():
    """The file's locks: a save waiting behind them, and the file waiting behind a save."""
    d = MCopy('ma_lock')
    i = d.a
    cat0 = catalog(d.c)
    # 1. The file holds its locks (everything run but its commit) while a teacher saves a level.
    sts = split(text_of(MA))
    body = [s for s in sts if bare(s).lower() != 'commit']
    c1 = connect(d.name); c1.run('set search_path = public')
    for st in body: c1.run(st)
    c2 = connect(d.name); c2.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c2.run('set role authenticated')
    out = {}
    def save():
        try: out['id'] = c2.run(f"select public.upsert_rubric_score('{i['enrollment2']}', '{i['assessment_rubric']}', '{i['criterion']}', 2)")[0][0]
        except Exception as e: out['err'] = message(e)
    th = threading.Thread(target=save); th.start(); time.sleep(1)
    waited = th.is_alive()
    c1.run('commit'); th.join(10)
    ok('lock: a save waiting behind the file goes ahead when it commits, and writes its history row',
       waited and out.get('id') and mcount(d) == 1 and mlast(d)[0][:3] == ['rubric', None, 2], (waited, out, mcount(d)))
    c1.close(); c2.close()
    d.close()
    # 2. A teacher's save is open on rubric_score (or on enrollment): the file stops at its 5 s lock timeout.
    for table, sql in (('rubric_score', "update rubric_score set comment = 'Alpha held' where id = (select id from rubric_score limit 1)"),
                       ('enrollment', "update enrollment set updated_at = now() where id = (select id from enrollment limit 1)")):
        d = MCopy('ma_lock2')
        cat0 = catalog(d.c)
        h = connect(d.name); h.run('begin'); h.run(sql)
        t = time.perf_counter(); r = d.file(MA); took = time.perf_counter() - t
        h.run('rollback'); h.close()
        ok(f'lock: with a write open on {table}, the file stops at its lock timeout (5 s), catalog unchanged',
           r.startswith('STOPPED') and 'lock timeout' in r and 4.5 < took < 9 and catalog(d.c) == cat0, (r, took))
        d.close()

def scenario_mark_apply():
    src = text_of(MA)
    ok('mark apply: plain ASCII, no backslash-u', all(ord(ch) < 128 for ch in src) and '\\u' not in src.lower())
    d = MCopy('ma_apply')
    cat0, cols0 = catalog(d.c), table_columns(d.c)
    rows0 = row_checksums(d.c, cols0)
    ok('mark apply: the pre-check, no row NOT OK', d.file(MA_PRE) == 'ok' and d.rows and not [r for r in d.rows if 'NOT OK' in str(r)], d.rows)
    breaks = [
        ('fv_retention_cleanup changed', "create or replace function public.fv_retention_cleanup() returns jsonb language sql security definer set search_path = public, pg_temp as 'select null::jsonb'"),
        ('a relied-on function changed', "create or replace function public.fv_owns_enrollment(eid uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as 'select true'"),
        ('a mark table without a column it reads', 'alter table public.rubric_check_score rename column check_id to check_ref'),
        ('a mark table with a column of another type', 'alter table public.tag_score alter column modifier type integer'),
        ('mark_audit already there, different', 'create table public.mark_audit (id uuid)'),
        ('mark_audit_row already there, different', "create function fv_private.mark_audit_row() returns trigger language plpgsql as 'begin return null; end'"),
        ('a mark_audit trigger on another table', 'create trigger mark_audit after insert on public.note for each row execute function fv_private.same_teacher()'),
        ('a mark_audit_gone trigger on another table', 'create trigger mark_audit_gone after insert on public.note for each row execute function fv_private.same_teacher()'),
        ('mark_audit_gone already there, different', "create function fv_private.mark_audit_gone() returns trigger language plpgsql as 'begin return null; end'"),
        ('row security forced', 'alter table public.rubric_score force row level security'),
    ]
    for label, sql in breaks:
        d.run('begin'); d.run(sql)
        r = d.statements(split(src))   # rolls back on a stop, the break with it
        if r == 'ok': d.run('rollback')
        ok(f'mark apply: stops on {label}, nothing changed', r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == cat0, r)
    d.run('create role ma_not_owner nologin')
    d.run('grant usage on schema public, fv_private to ma_not_owner')
    d.run('begin'); d.run('set local role ma_not_owner')
    r = d.statements(split(src))
    ok('mark apply: stops for a role that does not own the tables', r.startswith('STOPPED') and 'owner' in r, r)
    d.run('reset role'); d.run('drop owned by ma_not_owner'); d.run('drop role ma_not_owner')
    ok('mark apply: the file runs', d.file(MA) == 'ok')
    cat1 = catalog(d.c)
    gone, new = differences(cat0, cat1)
    # Besides: pg_depend's shape. No internal trigger appears on another table: mark_audit has no foreign key.
    other = [l for l in gone + new if not ('mark_audit' in l or 'fv_retention_cleanup' in l or l.startswith('depends '))]
    ok('mark apply: only mark_audit (table, indexes, policy, grants, triggers), its two functions and fv_retention_cleanup change', not other, other)
    ok('mark apply: no row changes, and mark_audit is empty', row_checksums(d.c, cols0) == rows0 and mcount(d) == 0)
    ok('mark apply: a second run changes nothing', d.file(MA) == 'ok' and catalog(d.c) == cat1)
    ok('mark apply: the post-check, every row ok', d.file(MA_POST) == 'ok' and d.rows and all(r[-1] == 'ok' for r in d.rows), d.rows)
    # A grant live may hold that the four API roles do not name: the post-check and the file's last check both see it.
    d.run('create role fv_ma_login nologin')
    for grant, what in (('grant insert on public.mark_audit to fv_ma_login', 'a write on mark_audit'),
                        ('grant execute on function fv_private.mark_audit_row() to fv_ma_login', 'mark_audit_row'),
                        ('grant execute on function fv_private.mark_audit_gone() to public', 'mark_audit_gone, to PUBLIC')):
        d.run(grant)
        d.file(MA_POST); post = [r for r in d.rows if r[-1] != 'ok']
        last = d.file(MA)
        ok(f'mark apply: another role given {what}: the post-check says NOT OK', len(post) == 1, d.rows)
        ok(f'mark apply: and a run of the file revokes it (every grantee but the owner)', last == 'ok' and d.file(MA_POST) == 'ok'
           and all(r[-1] == 'ok' for r in d.rows), (last, d.rows))
    d.run('drop owned by fv_ma_login'); d.run('drop role fv_ma_login')
    d.close()

def scenario_mark_undo():
    d = MCopy('ma_undo')
    cat0 = catalog(d.c)
    ok('mark undo: the file runs', d.file(MA) == 'ok')
    cat1 = catalog(d.c)
    for label, call, *_ in mark_steps(d)[:10]: d.T(call)
    hist = mcount(d)
    # Fast stop: the three triggers turned off. Saves write nothing; the history stays.
    ok('mark undo: the fast stop runs', d.file(MA_FAST) == 'ok')
    gone, new = differences(cat1, catalog(d.c))
    ok('mark undo: the fast stop turns off only the three mark_audit triggers',
       len(gone) == len(new) == 3 and all(l.startswith('trigger ') and '| mark_audit | D |' in l for l in new), (gone, new))
    ok('mark undo: after the fast stop a save writes no history, and the history is kept',
       d.delta(lambda: d.T(f"public.upsert_rubric_score('{d.a['enrollment2']}', '{d.a['assessment_rubric']}', '{d.a['criterion']}', 1)")) == 0 and mcount(d) == hist > 0)
    ok('mark undo: a second fast stop changes nothing', d.file(MA_FAST) == 'ok' and differences(cat1, catalog(d.c))[1] == new)
    ok('mark undo: the file run again after a fast stop turns the history back on, as it was',
       d.file(MA) == 'ok' and catalog(d.c) == cat1)
    ok('mark undo: the fast stop again', d.file(MA_FAST) == 'ok')
    cols = {t: c for t, c in table_columns(d.c).items() if t != 'public.mark_audit'}
    rows = row_checksums(d.c, cols)
    ok('mark undo: the full removal runs', d.file(MA_UNDO) == 'ok')
    gone, new = differences(cat0, catalog(d.c))
    ok('mark undo: the catalog is as before the file', not gone and not new, (gone[:5], new[:5]))
    ok('mark undo: every other row kept; mark_audit and its rows gone', row_checksums(d.c, cols) == rows and mcount(d) == 0)
    ok('mark undo: a second run changes nothing', d.file(MA_UNDO) == 'ok' and catalog(d.c) == cat0)
    ok('mark undo: from the full file too (no fast stop first)', d.file(MA) == 'ok' and d.file(MA_UNDO) == 'ok' and catalog(d.c) == cat0)
    # A column's pg_attver option is stamped anew each time the table is made; nothing else may differ.
    unstamped = lambda cat: [re.sub(r'pg_attver=\d+', 'pg_attver', l) for l in cat]
    r = d.file(MA); g, n = differences(unstamped(cat1), unstamped(catalog(d.c)))
    ok('mark undo: the file applies again, as the first time', r == 'ok' and not g and not n, (r, g, n))
    d.close()

def fingerprints_marks():
    d = MCopy('ma_fp')
    before = {s: md5(d, s) for s in MA_NEW}
    src = text_of(MA)
    body = src[:src.index('-- == 4. Everything came out as written ==')] + 'commit;'
    r = d.statements(split(body)); assert r == 'ok', r
    d.run('set search_path = public')
    after = {s: md5(d, s) for s in MA_NEW}
    d.close()
    for name in SEEDED.values(): admin('drop database if exists "%s" with (force)' % name)
    fill(MA, 'replaces', [f"('{s}', '{before[s]}', '{after[s]}')" for s in MA_NEW])
    fill(MA, 'check', [f"('{s}', '{after[s]}')" for s in MA_NEW])
    fill(MA_UNDO, 'undo', [f"('{s}', '{after[s]}', '{before[s]}')" for s in MA_NEW])
    fill(MA_POST, 'post', [f"('{s}', '{after[s]}')" for s in MA_NEW])
    fill(MA_PRE, 'pre', [f"('{s}', '{before[s]}')" for s in MA_NEW])
    print('\n'.join(f'{s} {before[s]} -> {after[s]}' for s in MA_NEW))

# -- mark_locks: docs/migrations.md item 8 --------------------------------------------------------------------------
# The real functions that write rubric_score, tag_score, rubric_check_score, score and term_rating, or lock their
# parents (the assessment, the enrollment, the teacher, the class's sync cursor), run against each other in both
# orders. Each run pauses the first call just before it takes one resource (a third session holds it), starts the
# second, then lets both go: a cycle of waits shows as deadlock_detected (40P01). Everything is rolled back, so every
# run starts from the same rows. Run before the file and after it: a deadlock after it that is not there before is the
# file's.

def lock_ops(d):
    """(name, statement) as teacher A, on the rubric piece, its two students and the class."""
    i = d.a; c, e1, e2 = i['course'], i['enrollment'], i['enrollment2']
    rub, crit, chk, prof, pts, tg = i['assessment_rubric'], i['criterion'], i['criterion_check'], i['assessment_prof'], i['assessment'], i['tag']
    crit2, chk2 = d.one('select criterion::text from rls_test.ga_locks'), d.one('select k::text from rls_test.ga_locks')
    rub2 = d.one('select rubric::text from rls_test.ga_locks')
    restore = {'rubric_scores': [{'enrollment_id': e1, 'assessment_id': rub, 'criterion_id': crit, 'value': 1},
                                 {'enrollment_id': e2, 'assessment_id': rub, 'criterion_id': crit, 'value': 1}],
               'tag_scores': [{'enrollment_id': e1, 'assessment_id': prof, 'tag_id': tg, 'value': 1}],
               'rubric_check_scores': [{'enrollment_id': e2, 'assessment_id': rub, 'check_id': chk}]}
    return [
        ('a level, existing', f"select public.upsert_rubric_score('{e1}', '{rub}', '{crit}', 2)"),
        ('a level, new', f"select public.upsert_rubric_score('{e1}', '{rub}', '{d.one('select crit_b::text from rls_test.ga_locks')}', 2)"),
        ('a competency level', f"select public.upsert_tag_score('{e1}', '{prof}', '{tg}', 2)"),
        ('a tick', f"select public.set_rubric_check('{e2}', '{rub}', '{chk}', true)"),
        ('an untick', f"select public.set_rubric_check('{e1}', '{rub}', '{chk}', false)"),
        ('a rubric move', f"""select public.move_rubric_scores('{rub}', '{rub2}', '{{"{crit}": "{crit2}"}}'::jsonb, '{{"{chk}": "{chk2}"}}'::jsonb)"""),
        ('clear_score', f"select public.clear_score('{e1}', '{rub}')"),
        ('clear_row_scores', f"select public.clear_row_scores('{e1}', '{c}')"),
        ('clear_column_scores', f"select public.clear_column_scores('{rub}')"),
        ('a restore', f"select public.import_json_restore({q(json.dumps(restore))}::jsonb, gen_random_uuid())"),
        ('a score', f"select public.upsert_score('{e1}', '{pts}', 5)"),
        ('a term rating', f"select public.save_term_attendance('{e1}', 1, 5, 0)"),
        ('Student Work settings', f"""select public.set_assessment_student_work('{rub}', '{{"students_send": "photos"}}'::jsonb)"""),
        ('recording settings', f"""select public.set_assessment_recording('{rub}', '{{"takes_recording": true}}'::jsonb)"""),
        ('a student deleted', f"select public.delete_withdrawn_student('{e2}')"),
        ('the piece deleted', f"select public.delete_assessment('{rub}')"),
        ('a competency deleted', f"select public.delete_tag('{tg}')"),
        ('a criterion removed', f"""select public.upsert_rubric('{i['rubric']}', '{c}', 'Alpha Rubric', '[{{"name": "Alpha Other"}}]'::jsonb)"""),
        ('a phone subscribed', "select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/alpha', "
                               f"'{'A' * 87}', '{'B' * 22}', gen_random_uuid())"),
    ]

def lock_barriers(d):
    i = d.a
    return [('the class cursor', f"select 1 from course_sync_cursor where course_id = '{i['course']}' for update"),
            ('the piece', f"select 1 from assessment where id = '{i['assessment_rubric']}' for update"),
            ('student 1', f"select 1 from enrollment where id = '{i['enrollment']}' for update"),
            ('student 2', f"select 1 from enrollment where id = '{i['enrollment2']}' for update"),
            ('the teacher', f"select 1 from teacher where id = '{A}' for update"),
            ('a level row', f"select 1 from rubric_score where enrollment_id = '{i['enrollment']}' for update")]

def lock_setup(d):
    """Committed before the runs: a copy rubric to move to; a second criterion on the piece's rubric (student 1 has
    no level on it); both students with a level and a tick on the first; a score row on the rubric piece (a status),
    so the clears take the class cursor through score before they reach the marks; student 2 withdrawn, so a delete
    is allowed."""
    i = d.a; c, e1, e2, rub, crit, chk = i['course'], i['enrollment'], i['enrollment2'], i['assessment_rubric'], i['criterion'], i['criterion_check']
    rub2 = d.T(f"""public.upsert_rubric(null, '{c}', 'Alpha Rubric 2', '[{{"name": "Alpha C2", "checks": [{{"level": 3, "label": "Alpha K2"}}]}}]'::jsonb,
                   null, gen_random_uuid(), 'advanced')""")
    d.T(f"""public.upsert_rubric('{i['rubric']}', '{c}', 'Alpha Rubric', '[{{"id": "{crit}", "name": "Alpha Criterion",
               "checks": [{{"id": "{chk}", "level": 3, "label": "Alpha Check"}}]}}, {{"name": "Alpha Second"}}]'::jsonb, null, gen_random_uuid(), 'advanced')""")
    d.run(f"""create table rls_test.ga_locks as select r.id rubric, c.id criterion, k.id k,
                (select x.id from criterion x where x.rubric_id = '{i['rubric']}' and x.id <> '{crit}') crit_b
                from rubric r join criterion c on c.rubric_id = r.id join criterion_check k on k.criterion_id = c.id where r.id = '{rub2}'""")
    for call in (f"public.upsert_rubric_score('{e1}', '{rub}', '{crit}', 3)", f"public.upsert_rubric_score('{e2}', '{rub}', '{crit}', 3)",
                 f"public.set_rubric_check('{e2}', '{rub}', '{chk}', true)", f"public.set_score_status('{e1}', '{rub}', 'LATE')",
                 f"public.upsert_tag_score('{e2}', '{i['assessment_prof']}', '{i['tag']}', 3)"):
        d.T(call)
    d.run(f"update enrollment set withdrawn_at = now() where id = '{e2}'")

def run_pair(d, x, y, barrier):
    """One run: T0 holds the barrier, T1 starts x, T2 starts y, T0 lets go. Answers the errors x and y met."""
    def session():
        c = connect(d.name)
        c.run("set deadlock_timeout = '50ms'")   # a superuser setting: before the role
        c.run("select set_config('request.jwt.claim.sub', :u, false)", u=A); c.run('set role authenticated')
        c.run('begin'); return c
    t0 = connect(d.name); t0.run('begin'); t0.run(barrier)
    s1, s2 = session(), session()
    pids = [s.run('select pg_backend_pid()')[0][0] for s in (s1, s2)]
    out = [None, None]
    def call(k, s, sql):
        try: s.run(sql); out[k] = 'ok'
        except Exception as e: out[k] = sqlstate(e) or message(e)
    def settled(k, th):
        """Done, or waiting on a lock."""
        for _ in range(300):
            if not th.is_alive(): return
            if t0.run("select wait_event_type = 'Lock' from pg_stat_activity where pid = :p", p=pids[k])[0][0]: return
            time.sleep(0.01)
    th1 = threading.Thread(target=call, args=(0, s1, x)); th1.start(); settled(0, th1)
    th2 = threading.Thread(target=call, args=(1, s2, y)); th2.start(); settled(1, th2)
    t0.run('rollback')
    # Each now ends, waits on the other's open transaction, or the deadlock detector breaks a cycle.
    for _ in range(100):
        if not th1.is_alive() and not th2.is_alive(): break
        if th1.is_alive() and th2.is_alive(): time.sleep(0.02); continue
        time.sleep(0.15)   # one is done: the other may only be waiting for its transaction to end
        break
    for s, th in ((s1, th1), (s2, th2)):
        if not th.is_alive():
            try: s.run('rollback')
            except Exception: pass
    th1.join(10); th2.join(10)
    for s in (s1, s2):
        try: s.run('rollback')
        except Exception: pass
        s.close()
    t0.close()
    return out

def lock_matrix(d):
    ops, bars = lock_ops(d), lock_barriers(d)
    found = []
    for xn, x in ops:
        for yn, y in ops:
            for bn, b in bars:
                r = run_pair(d, x, y, b)
                if '40P01' in r: found.append((xn, yn, bn))
    return found, len(ops) * len(ops) * len(bars)

def scenario_mark_locks():
    """Three states: before 2026121004, as live is now (2026121004 applied), and with this file too. All three are
    copies of one seeded database (the first taken back by 2026121004's undo), so every id is the same: a statement
    that locks many rows locks them in an order its ids decide, and two seedings would not compare."""
    def pre():
        d = MCopy('ma_locks_pre')
        assert d.file(UNDO) == 'ok', 'could not take the copy back to before 2026121004'
        return d
    res = {}
    for when, make in (('before 2026121004', pre), ('live', lambda: MCopy('ma_locks_live')),
                       ('with 2026121005', lambda: MCopy('ma_locks_after', applied=True))):
        d = make()
        lock_setup(d)
        before = row_checksums(d.c)
        res[when], n = lock_matrix(d)
        ok(f'locks: {when}, every run rolled back, rows unchanged', row_checksums(d.c) == before)
        d.close()
    pre, live, after = res['before 2026121004'], res['live'], res['with 2026121005']
    by_1004 = [f for f in live if f not in pre]; by_1005 = [f for f in after if f not in live]
    gone = [f for f in live if f not in after]
    print(f'LOCKS {n} runs in each state. Deadlocks: before 2026121004 {len(pre)}, live {len(live)}, with 2026121005 {len(after)}.')
    for f in live: print('LOCKS live:', ' / '.join(f))
    for f in by_1004: print('LOCKS added by 2026121004:', ' / '.join(f))
    for f in gone: print('LOCKS live, not seen with 2026121005:', ' / '.join(f))
    for f in by_1005: print('LOCKS added by 2026121005:', ' / '.join(f))
    ok('locks: 2026121005 adds no deadlock (every pair, both orders, paused before each shared resource)', not by_1005, by_1005)

def scenario_stop_locks():
    """Both fast stops and both undos (2026121005's and 2026121004's) under an open transaction: a reader holding
    ACCESS SHARE, or a writer holding ROW EXCLUSIVE, on the table they change. Meanwhile a third session reads it."""
    for label, stop, undo, table, applied_file in (('mark', MA_FAST, MA_UNDO, 'rubric_score', MA), ('grade', GA_FAST, UNDO, 'score', None)):
        for path, what, holder in ((stop, 'fast stop', 'select count(*) from {t}'), (stop, 'fast stop', "update {t} set updated_at = updated_at where false"),
                                   (undo, 'undo', 'select count(*) from {t}')):
            d = MCopy(f'ma_stop_{label}', applied=applied_file is not None)
            cat0 = catalog(d.c)
            h = connect(d.name); h.run('begin'); h.run(holder.format(t='public.' + table))
            kind = 'a reader' if holder.startswith('select') else 'a writer'
            out = {}
            def run_file():
                t = time.perf_counter(); out['r'] = d.file(path); out['took'] = time.perf_counter() - t
            th = threading.Thread(target=run_file); th.start(); time.sleep(0.3)
            r = connect(d.name)
            t = time.perf_counter(); r.run(f'select count(*) from public.{table}'); read_ms = (time.perf_counter() - t) * 1000
            r.close(); th.join(15)
            h.run('rollback'); h.close()
            changed = catalog(d.c) != cat0
            if what == 'fast stop' and kind == 'a reader':
                ok(f'stop locks: {label} fast stop with {kind} open: done at once, and a read is not held up',
                   out['r'] == 'ok' and out['took'] < 1 and read_ms < 200 and changed, (out, read_ms))
            elif what == 'fast stop':
                ok(f'stop locks: {label} fast stop with {kind} open: stops at its 2 s lock timeout, nothing changed, and a read meanwhile is not held up',
                   out['r'].startswith('STOPPED') and 'lock timeout' in out['r'] and 1.8 < out['took'] < 4 and read_ms < 200 and not changed,
                   (out, read_ms))
            else:
                ok(f'stop locks: {label} undo with {kind} open: stops at its 2 s lock timeout, nothing changed; a read meanwhile waits at most that long',
                   out['r'].startswith('STOPPED') and 'lock timeout' in out['r'] and 1.8 < out['took'] < 4 and read_ms < 2500 and not changed,
                   (out, read_ms))
                print(f'STOP {label} undo with a reader open: a plain read waited {read_ms:.0f} ms behind it')
            d.close()

SCENARIOS = {'same': scenario_same, 'direct': scenario_direct, 'refused': scenario_refused, 'restore': scenario_restore,
             'race': scenario_race, 'apply': scenario_apply, 'undo': scenario_undo,
             'mark_marks': scenario_marks, 'mark_restore': scenario_mark_restore, 'mark_clears': scenario_mark_clears,
             'mark_cost': scenario_mark_cost, 'mark_race': scenario_mark_race, 'mark_lock': scenario_mark_lock,
             'mark_apply': scenario_mark_apply, 'mark_undo': scenario_mark_undo, 'mark_locks': scenario_mark_locks,
             'stop_locks': scenario_stop_locks}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']: fingerprints(); sys.exit(0)
    if args == ['fingerprints', 'marks']: fingerprints_marks(); sys.exit(0)
    for name in args or SCENARIOS:
        try: SCENARIOS[name]()
        except Exception as e: ok(f'{name}: ran to the end', False, repr(e))
    for name in SEEDED.values(): admin('drop database if exists "%s" with (force)' % name)
    finish()
