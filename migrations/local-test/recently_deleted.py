"""Recently Deleted: migrations/2026121710 to 2026121716 on a database rebuilt from the repo and proved equal to the
baseline (scripts/db-rebuild.mjs --check; sections/2026-12-17-recently-deleted.md). Never against gradebook-prod.

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 recently_deleted.py fingerprints   write the md5 lists,
                                                                                             the undo files and checks
    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 recently_deleted.py [scenario ...]
    FV_NONSUPER=<role>   every scenario as a role that is not a superuser, as live's postgres
    FV_RACE_RUNS=<n>     rounds of the race (60)

PGDATABASE is only a template, without the seven files: every scenario runs on its own copy, with teachers A and B
seeded by tests/db/seed.sql. If the template holds them, they are taken back with their undo files first.

  history  score_audit: a cleared score, Clear Row, Clear Column, a move and a piece deleted for good keep their history
           (2 years); a student and a class deleted take it; another teacher reads none of it.
  hide     Delete and Restore: what is hidden, what comes back (every mark, status, comment, return, Take Back, the
           class version), the newer change wins both ways, a repeat keeps its 30 days, a week-old delete gets its
           full 30, one key twice, a mark, a Return and a Take Back that land on a hidden piece, Restore after the
           purge, Delete Forever with an old date, another teacher, the list.
  writes   Clear Row, a report comment, a bulletin, a category, a duplicate: a hidden piece is left whole.
  purge    The nightly cleanup: a piece over 30 days goes, with its linked observations; its files are queued; its
           history is kept; one under 30 days stays; a purge that fails leaves the rest of the cleanup.
  race     Delete, Restore, Delete Forever and the purge against score saves, Clear Row, Return, Take Back and a
           student's send: no error but the expected ones, no deadlock.
  apply    The pre-check; a guard stop; each file in order; only what they name changes; no row changes but the
           history's three columns; a second run; the post-check.
  undo     The fast stop and each file's undo in reverse: as before, refusing while a piece is hidden; the files
           apply again after.
"""
import json, os, re, sys, threading, uuid
from step3_common import *
from take_back_return import World, json_of

FILES = ['../2026121710_score_history_stands_alone.sql', '../2026121711_assessment_deleted_at.sql',
         '../2026121712_hidden_from_class_load.sql', '../2026121713_hidden_from_class_reads.sql',
         '../2026121714_hidden_from_lists.sql', '../2026121715_writes_leave_hidden_whole.sql',
         '../2026121716_assessment_recently_deleted.sql']
NUM = [f[3:13] for f in FILES]
UNDO = lambda n: 'recently-deleted-%s-undo.sql' % n[-2:]
STOP, PRE, POST = 'recently-deleted-stop.sql', 'recently-deleted-live-precheck.sql', 'recently-deleted-live-postcheck.sql'
RELIES = {
    '2026121710': ['fv_private.same_teacher()', 'public.fv_owns_enrollment(uuid)', 'fv_private.mark_audit_gone()'],
    '2026121711': ['fv_private.score_audit_row()', 'public._grade_return_lock_first(uuid)', 'student_submit._session_class(text,uuid)'],
    '2026121712': ['student_submit._listed(public.assessment,date)'],
    '2026121713': ['public.get_class_bundle(uuid,bigint)'],
    '2026121714': ['public.get_observations(uuid,jsonb,integer,integer)'],
    '2026121715': ['public.list_course_dibels(uuid)', 'fv_private.class_lock_first(uuid[])'],
    '2026121716': ['public.duplicate_assessment(uuid,uuid)', 'fv_private.change_time(bigint)', 'fv_private.delete_lock_first(text,uuid)',
                   'public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'public.fv_owns_course(uuid)',
                   'public._grade_return_lock(uuid)'],
}
RENAMED = {'public.delete_assessment(uuid)': 'public.delete_assessment(uuid,uuid,bigint)'}
MAKES_NOTE = {'fv_private.score_audit_gone()': 'the trigger function that deletes a student\'s score history'}

# What each undo does to the tables, after its functions are put back (in the file, after OLD-FUNCTIONS-END).
UNDO_DDL = {
    '2026121710': '''drop trigger if exists score_audit_gone on public.enrollment;
drop function if exists fv_private.score_audit_gone();
drop trigger if exists grade_audit on public.score;
create trigger grade_audit after insert or update on public.score for each row execute function fv_private.score_audit_row();
-- The history of a score no longer there (cleared, or its piece deleted for good) goes: the key to score is back.
delete from public.score_audit h where h.score_id is null or not exists (select 1 from public.score s where s.id = h.score_id);
alter table public.score_audit alter column score_id set not null;
do $key$
begin
    if not exists (select 1 from pg_constraint where conname = 'score_audit_score_id_fkey') then
        alter table public.score_audit add constraint score_audit_score_id_fkey foreign key (score_id) references public.score(id) on delete cascade;
    end if;
end
$key$;
drop trigger if exists same_teacher on public.score_audit;
create trigger same_teacher before insert or update of score_id, changed_by on public.score_audit
    for each row execute function fv_private.same_teacher('score_id:score', 'changed_by:teacher');
drop policy if exists score_audit_read on public.score_audit;
create policy score_audit_read on public.score_audit for select to public
    using ((exists (select 1 from public.score s where ((s.id = score_audit.score_id) and public.fv_owns_enrollment(s.enrollment_id)))));
drop index if exists public.score_audit_cell_idx;
alter table public.score_audit drop column if exists enrollment_id;
alter table public.score_audit drop column if exists assessment_id;
alter table public.score_audit drop column if exists course_id;
''',
    '2026121711': '''drop index if exists public.assessment_deleted_idx;
alter table public.assessment drop column if exists deleted_changed_at;
alter table public.assessment drop column if exists deleted_at;
''',
    '2026121716': "notify pgrst, 'reload schema';\n",
}
# Undo files that refuse while a piece is hidden: without 2026121716 nothing restores it, without 2026121711 it shows.
REFUSE_HIDDEN = {'2026121711', '2026121716'}

def sigs_now(d):
    """Every function in the app's schemas: signature -> (md5, definition), the definition as the files see it
    (search_path public, as each file sets it), the signature with every schema named."""
    d.run('set search_path = pg_catalog')
    names = dict((r[0], r[1]) for r in d.all("""select p.oid::text, p.oid::regprocedure::text
                      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                     where n.nspname in ('public', 'student_submit', 'fv_private') and p.prokind = 'f'"""))
    d.run('set search_path = public')
    rows = d.all("select p.oid::text, md5(pg_get_functiondef(p.oid)), pg_get_functiondef(p.oid) from pg_proc p where p.oid::text = any(cast(:o as text[]))",
                 o=list(names))
    return {names[r[0]]: (r[1], r[2]) for r in rows}
def may(d, sig):
    return ', '.join(r[0] for r in d.all(
        "select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end "
        "from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a "
        "where p.oid = to_regprocedure(:s) and a.grantee <> p.proowner and a.grantee is distinct from to_regrole('fv_student_submit') "
        "order by 1", s=sig))
def strip_checks(text):
    for tag in ('guard', 'final'):
        a = text.index('do $%s$' % tag); b = text.index('$%s$;' % tag, a + 10) + len('$%s$;' % tag)
        text = text[:a] + text[b:]
    return text

ALL_UNDO = 'recently-deleted-undo-all.sql'
class RD:
    prefix = 'rd'; file = FILES[0]; undo = ALL_UNDO   # the seven undo files, newest first, in one
    def applied(self, d): return md5(d, 'public.list_deleted_assessments(uuid)') != 'absent' or md5(d, 'fv_private.score_audit_gone()') != 'absent'
SPEC = RD()

def take_back_all(d):
    """The template with the files: each undo, newest first."""
    d.run('set search_path = public')
    for n in reversed(NUM):
        if os.path.exists(os.path.join(HERE, UNDO(n))): d.file(UNDO(n))

# ── The md5 lists, the undo files and the two checks ──
def scen_fingerprints():
    d = Copy(SPEC, 'fp', template_only=True)
    try:
        take_back_all(d)
        start = sigs_now(d); post, pre = [], {}
        for n, f in zip(NUM, FILES):
            p = os.path.join(HERE, f); text = open(p).read()
            relies = {s: md5(d, s) for s in RELIES[n]}
            if 'absent' in relies.values(): sys.exit('%s: the template lacks %s' % (n, [k for k, v in relies.items() if v == 'absent']))
            before = sigs_now(d)
            r = d.statements(split(strip_checks(text)))
            if r != 'ok': sys.exit('%s without its checks did not apply: %s' % (f, r))
            d.run('set search_path = public')
            after = sigs_now(d)
            gone = [s for s in before if s not in after]; made = [s for s in after if s not in before and s not in RENAMED.values()]
            changed = [s for s in before if s in after and before[s][0] != after[s][0]]
            repl = [(s, s) for s in changed] + [(s, RENAMED[s]) for s in gone]
            if any(s not in RENAMED for s in gone): sys.exit('%s dropped %s' % (n, gone))
            rows_r = [tup(o, before[o][0], w, after[w][0]) for o, w in repl]
            text = put_list(text, 'relies', [tup(s, relies[s]) for s in RELIES[n]])
            text = put_list(text, 'replaces', rows_r)
            rows_a = [tup(w, after[w][0], o if o != w else '', may(d, w)) for o, w in repl] + [tup(s, after[s][0], '', may(d, s)) for s in made]
            text = put_list(text, 'after', rows_a); open(p, 'w').write(text); post += rows_a
            for s in RELIES[n] + [o for o, _ in repl]:
                if s in start and s not in pre: pre[s] = start[s][0]
            write_undo(n, repl, made, before, after, d)
            print('written:', n, len(repl), 'replaced,', len(made), 'made')
        open(os.path.join(HERE, PRE), 'w').write(precheck_text(pre))
        open(os.path.join(HERE, POST), 'w').write(postcheck_text(post))
        write_stop(start, sigs_now(d), d)
        open(os.path.join(HERE, ALL_UNDO), 'w').write(
            '-- The seven undo files of 2026121710 to 16, newest first, one after another. Each is its own transaction.\n\n'
            + '\n'.join(open(os.path.join(HERE, UNDO(n))).read() for n in reversed(NUM)))
    finally: d.close()

UNDO_HEAD = '''-- Undo of %(file)s. %(order)s
-- Puts back the functions as they were before it%(ddl_note)s. Safe without the file and safe twice.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
declare
    _f record;
    _h boolean;
begin
    for _f in
        select * from (values
            -- FINGERPRINTS-BEGIN undo
%(rows)s
            -- FINGERPRINTS-END
        ) as v(old_sig, old_md5, new_sig, new_md5)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_f.old_sig))) is distinct from _f.old_md5
           and md5(pg_get_functiondef(to_regprocedure(_f.new_sig))) is distinct from _f.new_md5 then
            raise exception '%% is neither as the file left it nor as it was before it. Nothing was changed.', _f.new_sig;
        end if;
    end loop;
%(refuse)send
$guard$;

-- OLD-FUNCTIONS-BEGIN
%(defs)s-- OLD-FUNCTIONS-END
%(ddl)scommit;
'''
REFUSE = '''    if exists (select 1 from pg_attribute where attrelid = 'public.assessment'::regclass and attname = 'deleted_at' and not attisdropped) then
        execute 'select exists (select 1 from public.assessment where deleted_at is not null)' into _h;
        if _h then
            raise exception 'An assessment is in Recently Deleted: restore or delete it for good first (or use recently-deleted-stop.sql). Nothing was changed.';
        end if;
    end if;
'''
def old_defs(repl, made, before, d):
    out = ''
    for o, w in repl:
        if o != w: out += 'drop function if exists %s;\n' % w
        out += before[o][1].rstrip('\n') + ';\n'
        if o != w:
            m = may_before.get(o, 'authenticated, service_role')
            out += 'revoke all on function %s from public, anon, authenticated, service_role;\n' % o
            if m: out += 'grant execute on function %s to %s;\n' % (o, m)
        out += '\n'
    return out
may_before = {'public.delete_assessment(uuid)': 'authenticated, service_role'}
def write_undo(n, repl, made, before, after, d):
    order = 'Run the undo files newest first: %s.' % ', '.join(UNDO(x) for x in reversed(NUM)) if n == NUM[0] else \
            'Run it before %s.' % UNDO(NUM[NUM.index(n) - 1])
    rows = ',\n'.join('            ' + tup(o, before[o][0], w, after[w][0]) for o, w in repl)
    ddl = UNDO_DDL.get(n, '')
    ddl = ''.join('drop function if exists %s;\n' % s for s in made if s not in ddl) + ddl
    t = UNDO_HEAD % {'file': FILES[NUM.index(n)][3:], 'order': order, 'rows': rows,
                     'ddl_note': ' and the tables as they were (the history of scores deleted since goes)' if n == '2026121710' else
                                 ', and drops the two columns; it refuses while any piece is in Recently Deleted' if n == '2026121711' else
                                 ' and drops the four functions it made; it refuses while any piece is in Recently Deleted' if n == '2026121716' else '',
                     'refuse': REFUSE if n in REFUSE_HIDDEN else '', 'defs': old_defs(repl, made, before, d), 'ddl': ddl}
    open(os.path.join(HERE, UNDO(n)), 'w').write(t)
def write_stop(start, end, d):
    o, w = 'public.delete_assessment(uuid)', RENAMED['public.delete_assessment(uuid)']
    t = '''-- The fast stop for 2026121716: delete_assessment deletes again, at once, as before the file. A piece already in
-- Recently Deleted stays there, and restore_assessment, the list and the purge still work for it. Safe without the file
-- and safe twice. The full undo is recently-deleted-16-undo.sql.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
do $guard$
begin
    if md5(pg_get_functiondef(to_regprocedure('%(o)s'))) is distinct from '%(om)s'
       and md5(pg_get_functiondef(to_regprocedure('%(w)s'))) is distinct from '%(wm)s' then
        raise exception 'delete_assessment is neither as 2026121716 left it nor as it was before it. Nothing was changed.';
    end if;
end
$guard$;
drop function if exists %(w)s;
%(def)s;
revoke all on function %(o)s from public, anon, authenticated, service_role;
grant execute on function %(o)s to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
''' % {'o': o, 'w': w, 'om': start[o][0], 'wm': end[w][0], 'def': start[o][1].rstrip('\n')}
    open(os.path.join(HERE, STOP), 'w').write(t)
def precheck_text(pre):
    rows = ',\n'.join('    ' + tup(s, pre[s]) for s in sorted(pre))
    return '''-- Before 2026121710 to 2026121716 (Recently Deleted). Read-only. Expected: no rows.
-- A row names a function that is not as the files were written against, or a thing they make that is already there.
with expected(fn, md5) as (values
    -- FINGERPRINTS-BEGIN precheck
%s
    -- FINGERPRINTS-END
)
select fn, coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') as found, md5 as expected
  from expected where coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') <> md5
union all
select 'public.assessment.deleted_at', 'already there', 'absent'
 where exists (select 1 from pg_attribute where attrelid = 'public.assessment'::regclass and attname = 'deleted_at' and not attisdropped)
union all
select 'public.score_audit.enrollment_id', 'already there', 'absent'
 where exists (select 1 from pg_attribute where attrelid = 'public.score_audit'::regclass and attname = 'enrollment_id' and not attisdropped)
union all
-- Every history row has its score (the key cascades): the first file fills its three columns from it.
select 'score_audit rows without a score', count(*)::text, '0'
  from public.score_audit h where not exists (select 1 from public.score s where s.id = h.score_id) having count(*) > 0;
-- The counts the first file's header reports (read-only):
--   select count(*) as history_rows from public.score_audit;
''' % rows
def postcheck_text(post):
    rows = ',\n'.join('    ' + r for r in post)
    return '''-- After 2026121710 to 2026121716 (Recently Deleted). Read-only. Expected: every row ok.
with expected(fn, becomes, old_sig, may) as (values
    -- FINGERPRINTS-BEGIN postcheck
%s
    -- FINGERPRINTS-END
)
select fn, case when coalesce(md5(pg_get_functiondef(to_regprocedure(fn))), 'absent') <> becomes then 'NOT AS TESTED'
                when old_sig <> '' and to_regprocedure(old_sig) is not null then 'THE OLD ONE IS STILL THERE'
                when coalesce((select string_agg(w, ', ' order by w collate "C") from (
                        select distinct case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as w
                          from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                         where p.oid = to_regprocedure(fn) and a.grantee <> p.proowner
                           and a.grantee is distinct from to_regrole('fv_student_submit')) x), '') <> may then 'GRANTS DIFFER'
                else 'ok' end
  from expected
union all
select 'student_submit routes run by fv_student_submit',
       case when not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then 'ok'
            when (select bool_and(has_function_privilege('fv_student_submit', p.oid, 'execute')) from pg_proc p
                   where p.pronamespace = 'student_submit'::regnamespace
                     and p.proname in ('quiz_fix', 'reply', 'revision_start', 'revision_finish', 'revision_unsend', 'seen', 'rec_take_list')) then 'ok'
            else 'A GRANT IS MISSING' end
union all
select 'assessment and score_audit columns', case when count(*) = 5 then 'ok' else 'MISSING' end from pg_attribute
 where not attisdropped and ((attrelid = 'public.assessment'::regclass and attname in ('deleted_at', 'deleted_changed_at'))
    or (attrelid = 'public.score_audit'::regclass and attname in ('enrollment_id', 'assessment_id', 'course_id')))
union all
select 'score_audit: no key to score, its teacher reads it', case when not exists (select 1 from pg_constraint where conname = 'score_audit_score_id_fkey')
             and (select count(*) from pg_policy where polrelid = 'public.score_audit'::regclass) = 1 then 'ok' else 'CHECK IT' end
union all
select 'pieces in Recently Deleted (information)', count(*)::text from public.assessment where deleted_at is not null;
''' % rows

# ── Seeding helpers ──
def copy_with(tag, files=True):
    d = Copy(SPEC, tag)
    # The edge function's login, as live has it, where this server has the role (as take_back_return.py does).
    if d.one("select count(*) from pg_roles where rolname = 'fv_student_submit'"):
        for f in ('quiz_fix', 'reply', 'revision_start', 'revision_finish', 'revision_unsend', 'seen', 'rec_take_list'):
            for s in d.all("select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'student_submit'::regnamespace and p.proname = :f", f=f):
                d.run('grant execute on function %s to fv_student_submit' % s[0])
    if files:
        for f in FILES:
            r = d.file(f)
            if r != 'ok': ok('(setup %s) %s applies' % (tag, f[3:13]), False, r)
    return d
class W(World):
    """A class through the app's functions (take_back_return.World), and Recently Deleted's calls."""
    def delete(self, a, ago=None, key=None, uid=A):
        return json_of(self.d.T('delete_assessment(cast(:a as uuid), cast(:k as uuid), cast(:m as bigint))', uid, a=a, k=key or u4(), m=ago))
    def restore(self, a, ago=None, key=None, uid=A):
        return json_of(self.d.T('restore_assessment(cast(:a as uuid), cast(:k as uuid), cast(:m as bigint))', uid, a=a, k=key or u4(), m=ago))
    def forever(self, a, at, key=None):
        return json_of(self.d.T('delete_assessment_forever(cast(:a as uuid), cast(:t as timestamptz), cast(:k as uuid))', a=a, t=at, k=key or u4()))
    def listed(self, uid=A): return json_of(self.d.T('list_deleted_assessments(cast(:c as uuid))::text', uid, c=self.course))
    def bundle(self): return json_of(self.d.T('get_class_bundle(cast(:c as uuid))::text', c=self.course))
    def hidden(self, a): return self.d.one('select deleted_at is not null from assessment where id = cast(:a as uuid)', a=a)
    def age(self, a, days):
        self.d.run("update assessment set deleted_at = deleted_at - make_interval(days => :n) where id = cast(:a as uuid)", n=days, a=a)
    def under(self, a):
        """Every row under the piece, each table's rows as one md5, to compare before and after."""
        out = {}
        for t in ('score', 'tag_score', 'rubric_score', 'rubric_check_score', 'grade_return', 'submission', 'submission_file', 'markup', 'observation', 'quiz_attempt'):
            where = 'x.submission_id in (select id from submission where assessment_id = cast(:a as uuid))' if t == 'submission_file' else 'x.assessment_id = cast(:a as uuid)'
            out[t] = self.d.one("select count(*) || ':' || coalesce(md5(string_agg(md5(x::text), ',' order by md5(x::text))), '') from %s x where %s" % (t, where), a=a)
        return out
def refusal(fn):
    try: fn(); return None
    except Exception as e: return sqlstate(e)
def piece_ids(b): return [x['id'] for x in b['gradebook']['assessments']]

# ── history ──
def scen_history():
    d = copy_with('history'); w = W(d); e1, e2, e3 = w.e; a = w.piece(); a2 = w.piece()
    n = lambda **k: d.one('select count(*) from score_audit where ' + ' and '.join('%s = cast(:%s as uuid)' % (c, c) for c in k), **k)
    for e in w.e: w.score(e, a, 6); w.score(e, a2, 7)
    ok('history: each score saved leaves a row naming its student, piece and class',
       d.one('select count(*) from score_audit h join score s on s.id = h.score_id where h.enrollment_id = s.enrollment_id and h.assessment_id = s.assessment_id and h.course_id = s.course_id and s.course_id = cast(:c as uuid)', c=w.course) == 6)
    d.T('clear_row_scores(cast(:e as uuid), cast(:c as uuid))', e=e1, c=w.course)
    ok('history: Clear Row writes old -> nothing for each score, and keeps the rows before it',
       n(enrollment_id=e1, assessment_id=a) == 2 and d.one("select count(*) from score_audit where enrollment_id = cast(:e as uuid) and new_value is null and old_value is not null", e=e1) == 2)
    d.T('clear_column_scores(cast(:a as uuid))', a=a2)
    ok('history: Clear Column keeps every student\'s history of the piece', n(assessment_id=a2) == 3 + 1 + 2 and not d.one('select count(*) from score where assessment_id = cast(:a as uuid) and value is not null', a=a2))
    w.score(e2, a, 9); d.run('delete from assessment where id = cast(:a as uuid)', a=a)
    ok('history: a piece deleted for good keeps every row, each score it held logged as removed',
       n(assessment_id=a) == 2 + 2 + 1 + 2 and d.one("select count(*) from score_audit where assessment_id = cast(:a as uuid) and new_value is null and old_value is not null", a=a) == 3, n(assessment_id=a))
    moved = w.piece(); w.score(e2, moved, 4); d.run('update score set enrollment_id = cast(:x as uuid) where enrollment_id = cast(:e as uuid) and assessment_id = cast(:a as uuid)', x=e3, e=e2, a=moved)
    ok('history: a score moved to another student writes the old cell cleared and the new one set',
       n(enrollment_id=e2, assessment_id=moved) == 2 and n(enrollment_id=e3, assessment_id=moved) == 1)
    seen = d.role('authenticated', 'select count(*) from score_audit', uid=A)[0][0]; other = d.role('authenticated', 'select count(*) from score_audit', uid=B)[0][0]
    ok('history: the teacher reads their class\'s history, another teacher none of it', seen == d.one('select count(*) from score_audit where course_id = cast(:c as uuid)', c=w.course) + d.one("select count(*) from score_audit h join course c on c.id = h.course_id where c.teacher_id = cast(:t as uuid) and h.course_id <> cast(:c as uuid)", t=A, c=w.course)
       and other == d.one("select count(*) from score_audit h join course c on c.id = h.course_id where c.teacher_id = cast(:t as uuid)", t=B), (seen, other))
    ok('history: no one writes a history row of their own', refusal(lambda: d.role('authenticated', "insert into score_audit (score_id, enrollment_id, assessment_id, course_id, new_value) values (gen_random_uuid(), cast(:e as uuid), cast(:a as uuid), cast(:c as uuid), 1)", uid=A, e=e1, a=a2, c=w.course)) == '42501')
    d.run('delete from enrollment where id = cast(:e as uuid)', e=e3)
    ok('history: a student deleted for good takes their history', n(enrollment_id=e3) == 0)
    d.run('delete from course where id = cast(:c as uuid)', c=w.course)
    ok('history: a class deleted takes its history', d.one('select count(*) from score_audit where course_id = cast(:c as uuid)', c=w.course) == 0)
    d.run("update score_audit set changed_at = now() - interval '2 years 1 day' where id = (select id from score_audit limit 1)")
    r = json_of(d.one('select fv_retention_cleanup()::text')); ok('history: the 2-year cleanup still takes the old rows', r['score_audit_purged'] == 1, r)
    d.close()

# ── hide ──
def scen_hide():
    d = copy_with('hide'); w = W(d); e1, e2, e3 = w.e; a = w.piece(); keep = w.piece(); s, f = w.page(e1, a)
    for e in w.e: w.score(e, a, 6); w.score(e, keep, 8)
    d.T("set_score_status(cast(:e as uuid), cast(:a as uuid), 'EXC')", e=e3, a=a); d.T("save_score_comment(cast(:e as uuid), cast(:a as uuid), 'Good')", e=e2, a=a)
    obs = d.T("create_observation(cast(:c as uuid), 'Linked', 'strength', null, cast(:a as uuid), cast(:es as uuid[]))", c=w.course, a=a, es='{%s}' % e1)
    w.ret(a, [e1, e2]); w.take(a, [e2])
    under0 = w.under(a); b0 = w.bundle(); v0 = d.one('select version from course_sync_cursor where course_id = cast(:c as uuid)', c=w.course)
    r = w.delete(a)
    b1 = w.bundle(); v1 = d.one('select version from course_sync_cursor where course_id = cast(:c as uuid)', c=w.course)
    ok('hide: delete answers deleted, hides the piece, and moves the class version', r == {'deleted': True} and w.hidden(a) and v1 != v0, (r, v0, v1))
    ok('hide: nothing under the piece changes', w.under(a) == under0)
    ok('hide: the bundle leaves out the piece, its scores, its linked observation, and counts it',
       a not in piece_ids(b1) and keep in piece_ids(b1) and a not in json.dumps(b1) and obs not in json.dumps(b1) and b1['recently_deleted'] == 1)
    lst = w.listed(); ok('hide: the list has it, with its 30 days', len(lst) == 1 and lst[0]['id'] == a and lst[0]['title'] and lst[0]['gone_after'], lst)
    at0 = lst[0]['deleted_at']; r = w.delete(a)
    ok('hide: a repeat delete answers deleted and keeps the first deleted_at (its 30 days do not restart)', r == {'deleted': True} and w.listed()[0]['deleted_at'] == at0)
    r = w.restore(a); b2 = w.bundle()
    ok('hide: restore answers restored, the piece is back, and the bundle is as before (but the version)',
       r == {'restored': True} and not w.hidden(a) and {k: v for k, v in b2.items() if k not in ('version', 'recently_deleted')} == {k: v for k, v in b0.items() if k not in ('version', 'recently_deleted')} and b2['recently_deleted'] == 0, r)
    ok('hide: every row under it is as before', w.under(a) == under0, (w.under(a), under0))
    ok('hide: a taken-back student is still taken back', w.state(e2, a) == 'draft' and w.row(e2, a)['taken_back_at'])
    w.delete(a)
    w.score(e2, a, 9); ok('hide: a mark saved to a hidden piece lands, hidden', d.one('select value from score where enrollment_id = cast(:e as uuid) and assessment_id = cast(:a as uuid)', e=e2, a=a) == 9 and w.hidden(a))
    t = w.take(a, [e1]); ok('hide: a Take Back lands on a hidden piece', t['taken_back'] == 1, t)
    rr = w.ret(a, [e1]); ok('hide: a Return lands on a hidden piece', rr.get('returned') == 1, rr)
    r = w.restore(a); ok('hide: and they are there after a restore', r == {'restored': True} and d.one('select value from score where enrollment_id = cast(:e as uuid) and assessment_id = cast(:a as uuid)', e=e2, a=a) == 9 and w.state(e1, a) == 'returned')
    ok('hide: restoring a piece never hidden answers restored', w.restore(keep) == {'restored': True})
    # The newer change wins.
    w.delete(a, ago=0); r = w.restore(a, ago=60000)
    ok('hide: a restore made before the delete that landed changes nothing', r == {'restored': False} and w.hidden(a), r)
    r = w.restore(a); ok('hide: a later restore brings it back', r == {'restored': True} and not w.hidden(a))
    r = w.delete(a, ago=60000); ok('hide: a delete made before the restore that landed changes nothing', r == {'deleted': False} and not w.hidden(a), r)
    r = w.delete(a, ago=7 * 86400000); ok('hide: (and an older one still)', r == {'deleted': False})
    w.d.run('update assessment set deleted_changed_at = null where id = cast(:a as uuid)', a=a)
    r = w.delete(a, ago=7 * 86400000)
    ok('hide: a week-old delete that wins gets its full 30 days from when it landed',
       r == {'deleted': True} and d.one("select deleted_at > now() - interval '1 minute' from assessment where id = cast(:a as uuid)", a=a))
    k = u4(); r1 = w.restore(a, key=k); w.delete(a); r2 = w.restore(a, key=k)
    ok('hide: the same key twice is one restore', r1 == r2 == {'restored': True} and w.hidden(a))
    ok('hide: another teacher cannot delete, restore or list it',
       refusal(lambda: w.delete(a, uid=B)) == 'P0002' and w.restore(a, uid=B) == {'restored': False, 'gone': True}
       and refusal(lambda: w.listed(uid=B)) == 'P0002' and w.hidden(a))
    ok('hide: a piece never there: delete refuses, restore says gone', refusal(lambda: w.delete(u4())) == 'P0002' and w.restore(u4()) == {'restored': False, 'gone': True})
    ok('hide: a visitor runs none of them', all(refusal(lambda q=q: d.role('anon', q)) == '42501' for q in (
        "select public.delete_assessment(gen_random_uuid())", "select public.restore_assessment(gen_random_uuid())",
        "select public.delete_assessment_forever(gen_random_uuid(), now())", "select public.list_deleted_assessments(gen_random_uuid())")))
    ok('hide: the released app\'s call (p_id alone) hides', json_of(d.T('delete_assessment(cast(:a as uuid))', a=keep)) == {'deleted': True} and w.hidden(keep))
    # Delete Forever
    at = w.listed()
    at_a = next(x['deleted_at'] for x in at if x['id'] == a)
    w.restore(a); w.delete(a)
    r = w.forever(a, at_a); ok('hide: Delete Forever with the date of an older delete does nothing', r == {'deleted': False} and w.hidden(a), r)
    at_a = next(x['deleted_at'] for x in w.listed() if x['id'] == a)
    w.restore(a); r = w.forever(a, at_a); ok('hide: Delete Forever after a restore does nothing', r == {'deleted': False} and not w.hidden(a), r)
    w.delete(a); at_a = next(x['deleted_at'] for x in w.listed() if x['id'] == a)
    hist = d.one('select count(*) from score_audit where assessment_id = cast(:a as uuid)', a=a)
    r = w.forever(a, at_a)
    ok('hide: Delete Forever with the listed date deletes it, its linked observation and its files (queued)',
       r == {'deleted': True} and not d.one('select count(*) from assessment where id = cast(:a as uuid)', a=a)
       and not d.one('select count(*) from observation where id = cast(:o as uuid)', o=obs)
       and d.one("select count(*) from submission_file_removal where path like :p", p='%' + f + '%') >= 1, r)
    ok('hide: its score history is kept, each score logged as removed', d.one('select count(*) from score_audit where assessment_id = cast(:a as uuid)', a=a) > hist)
    ok('hide: restore after Delete Forever says gone', w.restore(a) == {'restored': False, 'gone': True})
    ok('hide: Delete Forever of a piece gone refuses (P0002)', refusal(lambda: w.forever(a, at_a)) == 'P0002')
    d.close()

# ── writes ──
def scen_writes():
    d = copy_with('writes'); w = W(d); e1, e2, _ = w.e; a = w.piece('competencies'); b = w.piece()
    for x in (a, b): w.score(e1, x, 5)
    d.T('upsert_tag_score(cast(:e as uuid), cast(:a as uuid), cast(:t as uuid), 3)', e=e1, a=a, t=w.t['t1'])
    w.delete(a)
    d.T('clear_row_scores(cast(:e as uuid), cast(:c as uuid))', e=e1, c=w.course)
    ok('writes: Clear Row leaves a hidden piece\'s marks', d.one('select count(*) from score where assessment_id = cast(:a as uuid)', a=a) == 1
       and d.one('select count(*) from tag_score where assessment_id = cast(:a as uuid)', a=a) == 1 and not d.one('select count(*) from score where assessment_id = cast(:a as uuid)', a=b))
    obs = d.T("create_observation(cast(:c as uuid), 'Linked', 'strength', null, cast(:a as uuid), cast(:es as uuid[]))", c=w.course, a=a, es='{%s}' % e1)
    w.restore(a)
    d.T("save_term_rating(cast(:e as uuid), 1, cast(:p as jsonb))", e=e1, p=json.dumps({'narrative_html': 'x', 'mention_assessments': [a, b], 'mention_observations': [obs]}))
    w.delete(a)
    d.T("save_term_rating(cast(:e as uuid), 1, cast(:p as jsonb))", e=e1, p=json.dumps({'narrative_html': 'y', 'mention_assessments': [b], 'mention_observations': []}))
    tr = "select %s from term_rating_%s x join term_rating t on t.id = x.term_rating_id where t.enrollment_id = cast(:e as uuid) and t.term = 1"
    ok('writes: a report comment saved without the hidden piece keeps its mention, and of its linked observation',
       sorted(r[0] for r in d.all(tr % ('x.assessment_id::text', 'assessment'), e=e1)) == sorted([a, b]) and [r[0] for r in d.all(tr % ('x.observation_id::text', 'observation'), e=e1)] == [obs])
    ok('writes: the bundle does not send those mentions', a not in json.dumps(w.bundle()['term_ratings']) and obs not in json.dumps(w.bundle()['term_ratings']))
    w.restore(a); bl = d.one("insert into bulletin (course_id, kind, body, assessment_id, posted_at) values (cast(:c as uuid), 'reminder', 'Due', cast(:a as uuid), now()) returning id", c=w.course, a=a)
    w.delete(a)
    d.T("edit_bulletin(cast(:b as uuid), cast(:p as jsonb))", b=bl, p=json.dumps({'body': 'Due Friday', 'assessment_id': None}))
    ok('writes: a bulletin saved with no piece chosen keeps its link to the hidden piece', d.one('select assessment_id::text from bulletin where id = cast(:b as uuid)', b=bl) == a)
    ok('writes: the teacher\'s bulletin list shows no link while it is hidden', a not in json.dumps(json_of(d.T('list_bulletins(cast(:c as uuid))::text', c=w.course))))
    d.T("edit_bulletin(cast(:b as uuid), cast(:p as jsonb))", b=bl, p=json.dumps({'kind': 'announcement', 'assessment_id': None}))
    ok('writes: made an announcement in the same save, the link goes', d.one('select assessment_id from bulletin where id = cast(:b as uuid)', b=bl) is None)
    d.T("upsert_category(null, cast(:c as uuid), 'Tests', 100, 0, cast(:k as uuid))", c=w.course, k=u4())
    cat = d.T("upsert_category(null, cast(:c as uuid), 'Labs', 0, 1, cast(:k as uuid))", c=w.course, k=u4())
    d.run('update assessment set category_id = cast(:k as uuid) where id = cast(:a as uuid)', k=cat, a=a)
    ok('writes: a category used only by a hidden piece can be deleted', refusal(lambda: d.T('delete_category(cast(:k as uuid))', k=cat)) is None)
    ok('writes: duplicate_assessment refuses a hidden piece', refusal(lambda: d.T('duplicate_assessment(cast(:a as uuid))', a=a)) == 'P0002')
    ok('writes: get_assessment_detail and list_quiz refuse it', refusal(lambda: d.T('get_assessment_detail(cast(:a as uuid))', a=a)) is not None
       and refusal(lambda: d.T('list_quiz(cast(:a as uuid))', a=a)) == 'P0002')
    d.close()

# ── purge ──
def scen_purge():
    d = copy_with('purge'); w = W(d); e1, e2, _ = w.e; old = w.piece(); new = w.piece(); s, f = w.page(e1, old)
    for x in (old, new): w.score(e1, x, 5)
    obs = d.T("create_observation(cast(:c as uuid), 'Linked', 'strength', null, cast(:a as uuid), cast(:es as uuid[]))", c=w.course, a=old, es='{%s}' % e1)
    w.delete(old); w.delete(new); w.age(old, 31); w.age(new, 29)
    hist = d.one('select count(*) from score_audit where assessment_id = cast(:a as uuid)', a=old)
    r = json_of(d.one('select fv_retention_cleanup()::text'))
    ok('purge: a piece hidden over 30 days goes; one under stays; the answer counts it',
       r['assessments_purged'] == 1 and not d.one('select count(*) from assessment where id = cast(:a as uuid)', a=old) and w.hidden(new) and r['assessments_purge_error'] is None, r)
    ok('purge: its linked observation goes and its files are queued', not d.one('select count(*) from observation where id = cast(:o as uuid)', o=obs)
       and d.one("select count(*) from submission_file_removal where path like :p", p='%' + f + '%') >= 1)
    ok('purge: its score history is kept', d.one('select count(*) from score_audit where assessment_id = cast(:a as uuid)', a=old) == hist + 1)
    w.age(new, 2)
    d.run("create function pg_temp.no() returns trigger language plpgsql as $$ begin raise exception 'test'; end $$")
    d.run('create trigger no_purge before delete on assessment for each row execute function pg_temp.no()')
    d.run("update score_audit set changed_at = now() - interval '3 years' where assessment_id = cast(:a as uuid)", a=old)
    r = json_of(d.one('select fv_retention_cleanup()::text'))
    ok('purge: a purge that fails is reported and the rest of the cleanup runs', r['assessments_purged'] == 0 and 'test' in (r['assessments_purge_error'] or '') and r['score_audit_purged'] >= 1 and w.hidden(new), r)
    d.run('drop trigger no_purge on assessment')
    d.close()

# ── race ──
def scen_race():
    runs = int(os.environ.get('FV_RACE_RUNS', '60')); d = copy_with('race'); w = W(d); e1, e2, _ = w.e
    d.run("update course set student_page_enabled = true where id = cast(:c as uuid)", c=w.course)
    pieces = [w.piece() for _ in range(3)]
    other = W.__new__(W); other.d = d
    for a in pieces:
        for e in (e1, e2): w.score(e, a, 5)
    def session():
        x = W.__new__(W); x.d = Copy.__new__(Copy); from card_codes_common import connect
        x.d.name = d.name; x.d.c = connect(d.name); x.d.in_tx = False; x.d.run('set search_path = public'); x.d.run("set lock_timeout = '20s'")
        x.course = w.course; x.token = w.token; x.e = w.e; return x
    s = [session() for _ in range(7)]; bad = []
    expected = ('P0002',)
    for i in range(runs):
        a, b = pieces[i % 3], pieces[(i + 1) % 3]
        if w.hidden(a): w.restore(a)
        w.ret(b, [e1, e2])
        if i % 3 == 0:
            w.delete(b); w.age(b, 31)
        jobs = [lambda: s[0].delete(a), lambda: s[1].restore(a, ago=1), lambda: s[2].score(e1, a, 1 + i % 9),
                lambda: s[3].d.T('clear_row_scores(cast(:e as uuid), cast(:c as uuid))', e=e2, c=w.course),
                lambda: s[4].ret(a, [e1, e2]), lambda: s[5].take(a, [e1]),
                lambda: s[6].d.one('select fv_retention_cleanup()::text')]
        out = together(*jobs)
        for n, x in enumerate(out):
            if x and x[0] not in expected and not (n == 5 and 'not_holding' in str(x)): bad.append((i, n, x))
        if not d.one('select count(*) from assessment where id = cast(:a as uuid)', a=b):
            pieces[(i + 1) % 3] = w.piece()
            for e in (e1, e2): w.score(e, pieces[(i + 1) % 3], 5)
    ok('race: delete, restore, a score, Clear Row, Return, Take Back and the purge at once, %d rounds: no error' % runs, bad == [], bad[:3])
    ok('race: PostgreSQL counted no deadlock', d.one('select deadlocks from pg_stat_database where datname = :n', n=d.name) == 0)
    # Delete Forever and the purge against a score save on the same piece.
    bad = []
    for i in range(runs // 2):
        a = w.piece(); w.score(e1, a, 5); w.delete(a)
        at = next(x['deleted_at'] for x in w.listed() if x['id'] == a)
        if i % 2: w.age(a, 31)
        out = together(lambda: s[0].forever(a, at), lambda: s[1].score(e1, a, 7), lambda: s[2].d.one('select fv_retention_cleanup()::text'))
        for n, x in enumerate(out):
            # A save that waited for a piece deleted for good meanwhile is refused by row security, as today's delete
            # refuses it: the piece is gone.
            if x and x[0] not in expected and not (n == 1 and x[0] == '42501'): bad.append((i, n, x))
    ok('race: Delete Forever, a score save and the purge on one piece, %d rounds: no error but the piece gone' % (runs // 2), bad == [], bad[:3])
    ok('race: (still) no deadlock', d.one('select deadlocks from pg_stat_database where datname = :n', n=d.name) == 0)
    for x in s: x.d.c.close()
    d.close()

# ── the files themselves ──
NAMED = ('deleted_at', 'deleted_changed_at', 'assessment_deleted_idx', 'score_audit', 'grade_audit', 'same_teacher',
         'restore_assessment', 'delete_assessment', 'list_deleted_assessments', 'dropped columns', 'internal triggers score') + \
        tuple('.%s(' % re.split(r'[.(]', l)[1] for l in open(os.path.join(HERE, POST)).read().split('FINGERPRINTS-BEGIN postcheck')[1].split('FINGERPRINTS-END')[0].split("('")[1:]) \
    if os.path.exists(os.path.join(HERE, POST)) else ()
def scen_apply():
    d = copy_with('apply', files=False)
    r = d.file(PRE); ok('apply: the pre-check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    c0 = catalog(d.c); r = d.file(FILES[2]); ok('apply: a later file stops without the ones before, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c0, r)
    sig = 'public.get_gradebook(uuid)'; defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=sig)
    for f in FILES[:2]: d.file(f)
    d.run(defn.replace('AS $function$', 'AS $function$\n-- changed', 1)); c1 = catalog(d.c); r = d.file(FILES[2])
    ok('apply: the guard stops on a changed function, nothing changed', r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1, r)
    d.run(defn); d.file(UNDO(NUM[1])); d.file(UNDO(NUM[0]))
    ok('apply: (the copy is as it was)', quiet(differences(c0, catalog(d.c))) == ([], []), quiet(differences(c0, catalog(d.c)))[:2])
    cols = table_columns(d.c); rows0 = row_checksums(d.c, cols); hist0 = d.one('select count(*) from score_audit')
    for f in FILES: r = d.file(f); ok('apply: %s applies' % f[3:13], r == 'ok', r)
    c2 = catalog(d.c); gone, came = quiet(differences(c0, c2)); odd = [l for l in gone + came if not any(n in l for n in NAMED)]
    ok('apply: only what the files name changes', gone and came and not odd, odd[:6])
    rows1 = row_checksums(d.c, cols)
    ok('apply: no existing row changes but score_audit\'s', all(rows1[t] == rows0[t] for t in rows0 if t != 'public.score_audit'), [t for t in rows0 if rows1[t] != rows0[t]])
    ok('apply: every history row has its student, piece and class, as its score has them', hist0 > 0 and d.one(
        'select count(*) from score_audit h join score s on s.id = h.score_id where (h.enrollment_id, h.assessment_id, h.course_id) = (s.enrollment_id, s.assessment_id, s.course_id)') == hist0)
    ok('apply: the new assessment columns are empty', d.one('select count(*) from assessment where deleted_at is not null or deleted_changed_at is not null') == 0)
    for f in FILES: r = d.file(f); ok('apply: a second run of %s changes nothing' % f[3:13], r == 'ok' and catalog(d.c) == c2, r)
    r = d.file(POST); ok('apply: the post-check says ok on every row', r == 'ok' and len(d.rows) >= 40 and all(x[1] == 'ok' or 'information' in x[0] for x in d.rows), [x for x in d.rows if x[1] != 'ok'][:4])
    for f in FILES + [UNDO(n) for n in NUM] + [STOP, PRE, POST]:
        t = text_of(f); ok('apply: %s has no backslash-u and is under 64 KB' % f, '\\u' not in t and len(t.encode()) < 64000, len(t.encode()))
    for f in FILES:
        t = text_of(f); ok('apply: %s is plain ASCII' % f, all(ord(ch) < 128 for ch in t))
    d.close()

def scen_undo():
    d = copy_with('undo', files=False); c0 = catalog(d.c)
    for n in reversed(NUM): r = d.file(UNDO(n)); ok('undo: %s changes nothing on a database without the files' % UNDO(n), r == 'ok' and catalog(d.c) == c0, r)
    r = d.file(STOP); ok('undo: the stop changes nothing without the files', r == 'ok' and catalog(d.c) == c0, r)
    for f in FILES: d.file(f)
    w = W(d); e1, _, _ = w.e; a = w.piece(); b = w.piece(); w.score(e1, a, 5); w.score(e1, b, 6); d.T('clear_score(cast(:e as uuid), cast(:a as uuid))', e=e1, a=b)
    w.delete(a)
    r = d.file(STOP); ok('undo: the stop runs', r == 'ok', r)
    ok('undo: after the stop a delete deletes at once, a hidden piece stays hidden and can be restored',
       w.hidden(a) and w.restore(a) == {'restored': True} and refusal(lambda: d.T('delete_assessment(cast(:a as uuid))', a=b)) is None
       and not d.one('select count(*) from assessment where id = cast(:a as uuid)', a=b))
    r = d.file(STOP); ok('undo: the stop a second time changes nothing', r == 'ok', r)
    d.file(FILES[-1]); w.delete(a)
    r = d.file(UNDO(NUM[-1])); ok('undo: the full undo refuses while a piece is hidden, nothing changed', r.startswith('STOPPED') and 'Recently Deleted' in r and w.hidden(a), r)
    w.restore(a)
    for n in reversed(NUM): r = d.file(UNDO(n)); ok('undo: %s runs' % UNDO(n), r == 'ok', r)
    ok('undo: the catalog is as before the files', quiet(differences(c0, catalog(d.c))) == ([], []), quiet(differences(c0, catalog(d.c)))[:4])
    ok("undo: the released app's delete works after it", refusal(lambda: d.T('delete_assessment(cast(:a as uuid))', a=a)) is None and not d.one('select count(*) from assessment where id = cast(:a as uuid)', a=a))
    for n in reversed(NUM): r = d.file(UNDO(n)); ok('undo: a second run of %s changes nothing' % UNDO(n), r == 'ok', r)
    for f in FILES: r = d.file(f); ok('undo: %s applies again after it' % f[3:13], r == 'ok', r)
    r = d.file(POST); ok('undo: and the post-check is ok', r == 'ok' and all(x[1] == 'ok' or 'information' in x[0] for x in d.rows), d.rows[:3])
    d.close()

SCENARIOS = {'history': scen_history, 'hide': scen_hide, 'writes': scen_writes, 'purge': scen_purge, 'race': scen_race,
             'apply': scen_apply, 'undo': scen_undo}
if __name__ == '__main__':
    if sys.argv[1:] == ['fingerprints']: scen_fingerprints(); sys.exit()
    try:
        for n in sys.argv[1:] or SCENARIOS: SCENARIOS[n]()
    finally: drop_seeded()
    finish()
