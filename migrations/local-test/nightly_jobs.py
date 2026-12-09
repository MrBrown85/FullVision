"""The nightly jobs run again: migrations/2026120107_nightly_jobs_commit.sql on a database rebuilt from the repo and
proved equal to live (scripts/db-rebuild.mjs --check; sections/2026-12-01-nightly-jobs-commit.md).

    PGPORT=<port> PGDATABASE=<db> python3 nightly_jobs.py          every scenario
    PGPORT=<port> PGDATABASE=<db> python3 nightly_jobs.py cron     or some

Why the harnesses before this missed it: 2026112701 added the SET clause and was rehearsed only on the catalog (the
clause was there, the bodies unchanged); nothing called the procedures after it. The lifecycle harnesses that did call
photo_lifecycle_nightly() (handout_files.py, handout_pdf_original.py) were written before it and not run again, and
they called it through pg8000 inside their own test code, not as pg_cron does. This harness runs every fv_* job's
exact command text, read from the migrations that schedule it (cron.schedule), the way pg_cron runs it: a separate
connection, autocommit, the command at the top level, through psql's simple protocol. It fails on main before this
file (the two call jobs stop at their first COMMIT) and passes after it.

  cron      every fv_* job the migrations schedule, by its exact command: before the file the two nightly procedures
            fail with "invalid transaction termination" and every other job runs; after it every job runs, twice.
  hostile   with a hostile search_path (a schema of look-alike tables and a now() that lies, ahead of public) and a
            temporary table of the same name, both procedures touch only the real tables.
  apply     plain ASCII, no backslash; the fingerprints file has no rows before; only the two procedures change, and
            only their SET clause; a second run changes nothing; the postcheck every row ok; a procedure not as
            tested stops it with nothing changed; another procedure with a SET clause stops it; the undo puts the
            catalog back exactly and runs twice.

The database named by PGDATABASE is only a template; each scenario runs on its own copy, first put back as live has it
before the file (migrations/baseline/ is as live will be after it). Never against gradebook-prod.
"""
import os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, text_of
from catalog import catalog, differences

FILE = '../2026120107_nightly_jobs_commit.sql'
UNDO = 'nightly-jobs-undo.sql'
FPS = 'nightly-jobs-live-fingerprints.sql'
POST = 'nightly-jobs-live-postcheck.sql'
PRE = 'nightly-jobs-live-preflight.sql'
PROCS = ['public.photo_lifecycle_nightly()', 'public.grade_return_repair_nightly()']

def cron_jobs():
    """{jobname: command} for every fv_* job a migration schedules: cron.schedule('<name>', '<when>', <command>), the
    command quoted '...' or $tag$...$tag$. The newest migration naming a job wins."""
    jobs = {}
    mig = os.path.join(HERE, '..')
    pat = re.compile(r"cron\.schedule\(\s*'(fv_[a-z_]+)'\s*,\s*'[^']*'\s*,\s*(?:'((?:[^']|'')*)'|\$(\w*)\$(.*?)\$\3\$)", re.S)
    for f in sorted(os.listdir(mig)):
        if not f.endswith('.sql'): continue
        for m in pat.finditer(open(os.path.join(mig, f)).read()):
            jobs[m.group(1)] = m.group(2).replace("''", "'") if m.group(2) is not None else m.group(4)
    return jobs

def as_cron(d, command, *before, options=None):
    """One job as pg_cron runs it: its own connection, autocommit, the command at the top level (psql's simple
    protocol). `before`: statements run first on the same connection, each on its own. Gives (ok, message)."""
    args = ['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', os.environ.get('PGHOST', '127.0.0.1'), '-p', os.environ['PGPORT'],
            '-U', os.environ.get('PGUSER', 'postgres'), '-d', d.name]
    for b in before: args += ['-c', b]
    args += ['-c', command]
    env = dict(os.environ, PGOPTIONS=options or '')
    r = subprocess.run(args, capture_output=True, text=True, env=env)
    return r.returncode == 0, (r.stderr.strip().splitlines() or [''])[0]

def live_before(d):
    """The procedures as live has them before this file. migrations/baseline/ is kept as live will be after it (so
    CI's rebuild matches live once it is applied); the undo puts the SET clause back, byte for byte as before."""
    # Once 2026120902 is in the baseline too, its undo goes first (it puts back the procedure as 2026120108 leaves it).
    if d.one("select to_regprocedure('public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)') is not null"):
        r = d.file('quiz-picture-sweep-undo.sql')
        if r != 'ok': sys.exit('the quiz picture sweep undo did not apply: ' + r)
    # Once 2026120108 is in the baseline too, its undo goes first (it puts back the procedure as this file leaves it).
    if d.one("select to_regclass('public.recording_take') is not null"):
        r = d.file('takes-undo.sql')
        if r != 'ok': sys.exit('the takes undo did not apply: ' + r)
    r = d.file(UNDO)
    if r != 'ok': sys.exit('the undo did not apply: ' + r)
    if d.one("select md5(pg_get_functiondef('public.photo_lifecycle_nightly()'::regprocedure))") != '9d10506d4bfe6b73f412f59b497a6ee1':
        sys.exit('the undo did not give live\'s procedure back')

def scen_cron():
    d = Db('nj_cron')
    live_before(d)
    jobs = cron_jobs()
    ok('cron: the migrations schedule the six fv_* jobs', sorted(jobs) == ['fv_badge_push', 'fv_badge_push_check', 'fv_grade_return_repair_daily',
       'fv_idempotency_cleanup', 'fv_photo_lifecycle_daily', 'fv_photo_removal'], sorted(jobs))
    for name, cmd in sorted(jobs.items()):
        good, msg = as_cron(d, cmd)
        if cmd.startswith('call '):
            ok('cron: before the file, %s fails at its first COMMIT' % name, not good and 'invalid transaction termination' in msg, msg)
        else:
            ok('cron: before the file, %s runs' % name, good, msg)
    if not os.path.exists(os.path.join(HERE, FILE)):
        ok('cron: the file is there (2026120107_nightly_jobs_commit.sql)', False, 'missing: the nightly jobs still fail')
        d.close(); return
    ok('cron: the file applies', d.file(FILE) == 'ok')
    for name, cmd in sorted(jobs.items()):
        for n in (1, 2):
            good, msg = as_cron(d, cmd)
            ok('cron: after the file, %s runs (run %d)' % (name, n), good, msg)
    d.close()

def scen_hostile():
    d = Db('nj_hostile')
    live_before(d)
    ok('hostile: the file applies', d.file(FILE) == 'ok')
    d.run("insert into public.photo_check_log (at, kind, n) values (now() - interval '100 days', 'expired', 1)")
    d.run("insert into public.grade_return_repair_log (at, course_id, sqlstate, message) values (now() - interval '100 days', null, 'x', 'old')")
    d.run('create schema evil')
    d.run('create table evil.photo_check_log (like public.photo_check_log)')
    d.run('create table evil.grade_return_repair_log (like public.grade_return_repair_log)')
    d.run('create table evil.course (like public.course)')
    d.run("insert into evil.photo_check_log (id, at, kind, n) values (1, now() - interval '100 days', 'expired', 1)")
    d.run("insert into evil.grade_return_repair_log (id, at, sqlstate, message) values (1, now() - interval '100 days', 'x', 'old')")
    # A now() that lies, ahead of public on the path: pg_catalog's is found first, as it must be.
    d.run("create function evil.now() returns timestamptz language sql as $f$ select timestamptz '2000-01-01' $f$")
    temp = ("create temp table photo_check_log as select * from public.photo_check_log; "
            "insert into pg_temp.photo_check_log (id, at, kind, n) values (99, now() - interval '100 days', 'expired', 1)")
    for p in PROCS:
        good, msg = as_cron(d, 'call %s' % p, *temp.split('; '), options='-c search_path=evil,pg_temp,public')
        ok('hostile: %s runs with a hostile search_path' % p, good, msg)
    ok('hostile: the real old log rows went', d.one("select count(*) from public.photo_check_log where at < now() - interval '90 days'") == 0
       and d.one("select count(*) from public.grade_return_repair_log where at < now() - interval '90 days'") == 0)
    ok('hostile: the look-alikes were not touched', d.one('select count(*) from evil.photo_check_log') == 1
       and d.one('select count(*) from evil.grade_return_repair_log') == 1,
       (d.one('select count(*) from evil.photo_check_log'), d.one('select count(*) from evil.grade_return_repair_log')))
    d.close()

def scen_apply():
    d = Db('nj_apply')
    live_before(d)
    d.run('alter table cron.job add column if not exists database text, add column if not exists username text, '
          'add column if not exists active boolean')
    text = text_of(FILE)
    ok('apply: plain ASCII, no backslash', all(ord(ch) < 128 for ch in text) and '\\' not in text)
    r = d.file(FPS)
    ok('apply: the fingerprints file has no rows before', r == 'ok' and d.rows == [], (r, d.rows))
    r = d.file(PRE)
    ok('apply: the pre-flight runs read-only, one count a row', r == 'ok' and len(d.rows) == 16 and all(isinstance(x[1], int) for x in d.rows), (r, d.rows[:2]))
    before = catalog(d.c)
    def_before = {p: d.one('select pg_get_functiondef(to_regprocedure(:p))', p=p) for p in PROCS}
    r = d.file(FILE)
    after = catalog(d.c)
    gone, new = differences(before, after)
    ok('apply: it applies', r == 'ok', r)
    ok('apply: only the two procedures change', all('nightly' in l for l in gone + new) and gone and new, (gone[:3], new[:3]))
    for p in PROCS:
        now = d.one('select pg_get_functiondef(to_regprocedure(:p))', p=p)
        ok('apply: %s is as it was but for its SET line' % p,
           now == def_before[p].replace(" SET search_path TO 'public', 'pg_temp'\n", ''), p)
    r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == after, r)
    for st in ("insert into cron.job (jobname, schedule, command) values ('fv_photo_lifecycle_daily', '27 10 * * *', 'call public.photo_lifecycle_nightly()')",
               "insert into cron.job (jobname, schedule, command) values ('fv_grade_return_repair_daily', '47 10 * * *', 'call public.grade_return_repair_nightly()')"):
        d.run(st.replace("(jobname, schedule, command) values (", "(active, jobname, schedule, command) values (true, "))
    r = d.file(POST)
    ok('apply: the postcheck: every row ok', r == 'ok' and d.rows and all(x[1] is True for x in d.rows), d.rows)
    r = d.file(UNDO)
    gone, new = differences(before, catalog(d.c))
    ok('apply: the undo puts the catalog back exactly', r == 'ok' and not [l for l in gone + new if not l.startswith('cron job ')], (gone[:3], new[:3]))
    ok('apply: the undo runs twice', d.file(UNDO) == 'ok')
    d.run("comment on procedure public.photo_lifecycle_nightly() is 'x'")
    d.run("alter procedure public.photo_lifecycle_nightly() set work_mem = '8MB'")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: a procedure not as tested: stopped, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    d.run('alter procedure public.photo_lifecycle_nightly() reset work_mem')
    d.run("create procedure public.other_job() language plpgsql set search_path to 'public' as $p$ begin commit; end $p$")
    mid = catalog(d.c)
    r = d.file(FILE)
    ok('apply: another procedure with a SET clause: stopped, nothing changed', r.startswith('STOPPED') and catalog(d.c) == mid, r)
    d.close()

SCENARIOS = {'cron': scen_cron, 'hostile': scen_hostile, 'apply': scen_apply}

if __name__ == '__main__':
    for name in (sys.argv[1:] or list(SCENARIOS)):
        try:
            SCENARIOS[name]()
        except Exception:
            import traceback
            ok('%s: ran to the end' % name, False, traceback.format_exc()[-400:])
    finish()
