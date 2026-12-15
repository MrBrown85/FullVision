"""Idempotency keys kept 30 days, not 24 hours: migrations/2026121502_idempotency_keys_keep_30_days.sql on a database
rebuilt from the repo and proved equal to the baseline (scripts/db-rebuild.mjs --check;
sections/2026-12-15-idempotency-keys-keep-30-days.md).

    PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres PGDATABASE=<db> PG8000_PATH=<dir> python3 idempotency_keys_keep_30_days.py
    ... python3 idempotency_keys_keep_30_days.py cleanup apply        or some

PGDATABASE is only a template: every scenario runs on its own copy, made and dropped here. The rebuilt database has
pg_cron's tables as stand-ins (migrations/baseline/00-supabase-stubs.sql) and no job in them, so each copy is given
the job as live has it: 20260423_write_path_idempotency.sql's section 3, run as written, with pg_cron's owner and
active columns (username, active) as live's cron.job has them. Never against gradebook-prod.

  cleanup   The job's command, run as pg_cron runs it (its own connection, the command alone): before the file it keeps a
            key 23 hours old and removes one 25 hours old; after it, the command is the one the migrations schedule
            last (as nightly_jobs.py reads them), and it keeps keys 25 hours, 29 days and 29 days 23 hours old and
            removes one 30 days and an hour old and one 31 days old, for every teacher; nothing else in the table
            changes. A keyed call finds a 29-day key's answer (fv_idem_check reads no age).
  apply     The fingerprint check returns no rows; the pre-check one row, "size", whose numbers match the table; each
            guard stops with the job and the catalog unchanged (no job, two jobs of the name, another command, another
            schedule, another owner, pg_cron missing) and the pre-check names each it can; the file applies; only the
            job's command changes (same id, schedule, owner, active; in the catalog only the job's line; every app table's
            rows as before);
            a second run changes nothing; the post-check says ok on every row; plain ASCII, no backslash.
  undo      On a database without the file it changes nothing; after it, the 24-hour command is back on the same job;
            the next run then removes a 25-hour key; a second run changes nothing; the file applies again.
  stubshape With cron.job as the stand-in has it (no username or active column): the file, a second run and the undo.
  both      M1 (2026121501) and this file in either order: each applies, and a keyed call of M1's then works.
"""
import os, re, subprocess, sys, uuid
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import Db, ok, finish, split, text_of, admin
from catalog import catalog, differences, row_checksums, table_columns

FILE = '../2026121502_idempotency_keys_keep_30_days.sql'
UNDO = 'idempotency-keys-keep-30-days-undo.sql'
PRE = 'idempotency-keys-keep-30-days-live-precheck.sql'
POST = 'idempotency-keys-keep-30-days-live-postcheck.sql'
FPS = 'idempotency-keys-keep-30-days-live-fingerprints.sql'
M1 = '../2026121501_idempotency_keys_seven.sql'
M1_UNDO = 'idempotency-keys-seven-undo.sql'
SEED = os.path.join(HERE, '..', '..', 'tests', 'db')
A = '00000000-0000-4000-8000-00000000000a'; B = '00000000-0000-4000-8000-00000000000b'
OLD_CMD = "delete from public.fv_idempotency where created_at < now() - interval '24 hours'"
NEW_CMD = "delete from public.fv_idempotency where created_at < now() - interval '30 days'"

def scheduled(upto=None):
    """The fv_idempotency_cleanup command the migrations schedule last (the newest file naming it wins), read the way
    nightly_jobs.py reads every job: cron.schedule('<name>', '<when>', '<command>' or $tag$<command>$tag$)."""
    pat = re.compile(r"cron\.schedule\(\s*'(fv_[a-z_]+)'\s*,\s*'[^']*'\s*,\s*(?:'((?:[^']|'')*)'|\$(\w*)\$(.*?)\$\3\$)", re.S)
    out = None
    mig = os.path.join(HERE, '..')
    for f in sorted(os.listdir(mig)):
        if not f.endswith('.sql') or (upto and f > upto): continue
        for m in pat.finditer(open(os.path.join(mig, f)).read()):
            if m.group(1) == 'fv_idempotency_cleanup':
                out = m.group(2).replace("''", "'") if m.group(2) is not None else m.group(4)
    return out

def as_cron(d, command):
    """One run of the job as pg_cron runs it: its own connection, autocommit, the command alone."""
    args = ['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', os.environ.get('PGHOST', '127.0.0.1'), '-p', os.environ['PGPORT'],
            '-U', os.environ.get('PGUSER', 'postgres'), '-d', d.name, '-c', command]
    r = subprocess.run(args, capture_output=True, text=True)
    return r.returncode == 0, r.stderr.strip()

SEEDED = {}
def seeded():
    """Once: teachers A and B seeded by tests/db/seed.sql (fv_idempotency's rows need a teacher), and the job as live
    has it: section 3 of 20260423_write_path_idempotency.sql, run as written."""
    if 'd' in SEEDED: return SEEDED['d']
    d = Db('k30_seeded'); d.run('set search_path = public')
    for f in ('helpers.sql', 'seed.sql'):
        for st in split(open(os.path.join(SEED, f)).read()): d.run(st)
    d.run('select rls_test.seed_shared()')
    d.run(f"select rls_test.seed('{A}', 'alpha@example.test', 'Alpha'), rls_test.seed('{B}', 'bravo@example.test', 'Bravo')")
    d.c.close()
    SEEDED['d'] = d.name
    return d.name

def live_job(d, shape='live'):
    """The job as live has it. 'live': cron.job with pg_cron's owner and active columns; 'stub': as the stand-in."""
    if shape == 'live':
        d.run('alter table cron.job add column if not exists username text not null default current_user, '
              'add column if not exists active boolean not null default true, add column if not exists database text')
    sec3 = re.search(r'(do \$\$\nbegin\n    if not exists \(select 1 from cron\.job where jobname = \'fv_idempotency_cleanup\'\).*?\nend;\n\$\$;)',
                     text_of('../20260423_write_path_idempotency.sql'), re.S).group(1)
    d.run(sec3)

class Copy(Db):
    def __init__(self, tag, shape='live'):
        Db.__init__(self, 'k30_' + tag, seeded())
        self.run('set search_path = public')
        live_job(self, shape)
    def file(self, rel):
        r = self.statements(split(text_of(rel)))
        self.run('set search_path = public')
        return r
    def job(self):
        cols = [r[0] for r in self.all("select attname from pg_attribute where attrelid = 'cron.job'::regclass and attnum > 0 "
                                       "and not attisdropped and attname in ('jobid', 'jobname', 'schedule', 'command', 'username', 'active') order by attname")]
        return self.all('select %s from cron.job where jobname = %s order by jobid' % (', '.join(cols), "'fv_idempotency_cleanup'"))
    def command(self): return self.one("select command from cron.job where jobname = 'fv_idempotency_cleanup'")
    def jobid(self): return self.one("select jobid from cron.job where jobname = 'fv_idempotency_cleanup'")
    def keys(self, ages):
        """One key a teacher for each age (a Postgres interval), newest first. Gives {age: [key of A, key of B]}."""
        out = {}
        for age in ages:
            out[age] = []
            for t in (A, B):
                k = str(uuid.uuid4())
                self.run("insert into fv_idempotency (key, teacher_id, endpoint, result, created_at) "
                         "values (cast(:k as uuid), cast(:t as uuid), 'upsert_goal', jsonb_build_object('id', cast(:k as text)), now() - cast(:a as interval))",
                         k=k, t=t, a=age)
                out[age].append(k)
        return out
    def left(self, keys):
        return {age: [self.one('select count(*) from fv_idempotency where key = cast(:k as uuid)', k=k) for k in ks] for age, ks in keys.items()}

def ascii_clean(rel):
    t = text_of(rel); return all(ord(ch) < 128 for ch in t) and '\\' not in t

# == cleanup ==
def scen_cleanup():
    d = Copy('cleanup')
    ok('cleanup: the job is live\'s 24-hour delete, every 15 minutes', d.command() == OLD_CMD and
       d.one("select schedule from cron.job where jobname = 'fv_idempotency_cleanup'") == '*/15 * * * *', d.job())
    ok('cleanup: before the file the migrations schedule the 24-hour delete', scheduled('2026121501_') == OLD_CMD, scheduled('2026121501_'))
    keys = d.keys(['1 hour', '23 hours', '25 hours', '29 days', '31 days'])
    good, msg = as_cron(d, d.command())
    ok('cleanup: before the file the job runs', good, msg)
    got = d.left(keys)
    ok('cleanup: before the file it keeps 1 and 23 hours, removes 25 hours, 29 and 31 days (both teachers)',
       got == {'1 hour': [1, 1], '23 hours': [1, 1], '25 hours': [0, 0], '29 days': [0, 0], '31 days': [0, 0]}, got)
    d.run('delete from fv_idempotency')
    r = d.file(FILE); ok('cleanup: the file applies', r == 'ok', r)
    ok('cleanup: the job\'s command is the one the migrations schedule last', d.command() == scheduled() == NEW_CMD, (d.command(), scheduled()))
    keys = d.keys(['1 hour', '25 hours', '29 days', '29 days 23 hours', '30 days 1 hour', '31 days'])
    other = d.one("select count(*) from fv_idempotency")
    good, msg = as_cron(d, d.command())
    ok('cleanup: after the file the job runs', good, msg)
    got = d.left(keys)
    ok('cleanup: after the file it keeps 1 hour, 25 hours, 29 days and 29 days 23 hours, removes 30 days 1 hour and 31 days (both teachers)',
       got == {'1 hour': [1, 1], '25 hours': [1, 1], '29 days': [1, 1], '29 days 23 hours': [1, 1], '30 days 1 hour': [0, 0], '31 days': [0, 0]}, got)
    ok('cleanup: it removed those four rows and no other', d.one('select count(*) from fv_idempotency') == other - 4, (other, d.one('select count(*) from fv_idempotency')))
    k29 = keys['29 days'][0]
    ans = d.teacher("fv_idem_check(cast(:k as uuid), 'upsert_goal')", A, k=k29)
    ok('cleanup: a keyed call finds a 29-day key\'s answer (fv_idem_check reads no age)', ans == {'id': k29}, ans)
    good, msg = as_cron(d, d.command()); got2 = d.left(keys)
    ok('cleanup: a second run removes nothing more', good and got2 == got, (msg, got2))
    d.close()

# == apply ==
def scen_apply():
    d = Copy('apply')
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], (r, d.rows))
    d.keys(['1 hour', '2 hours', '3 hours', '20 hours', '30 hours'])
    r = d.file(PRE); pre = d.rows
    ok('apply: the pre-check returns one row, "size", and no problem', r == 'ok' and [x[0] for x in pre] == ['size'], (r, pre))
    now, day = d.all("select count(*), count(*) filter (where created_at > now() - interval '1 day') from fv_idempotency")[0]
    ok('apply: the size row counts the table (rows now, rows of the last day, and 30 times those)',
       pre and day == now - 2 and ('rows now %d ' % now) in pre[0][2] and ('rows in the last day %d;' % day) in pre[0][2]
       and ('about %d rows' % (day * 30)) in pre[0][2], (now, day, pre))
    cat0 = catalog(d.c); rows0 = row_checksums(d.c, table_columns(d.c)); job0 = d.job(); id0 = d.jobid()
    def stops(label, setup, undo_sql, precheck=True):
        d.run(setup)
        c1 = catalog(d.c); j1 = d.job()
        r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label,
           r.startswith('STOPPED') and 'Nothing was changed' in r and catalog(d.c) == c1 and d.job() == j1, r)
        if precheck:
            r = d.file(PRE); ok('apply: the pre-check names %s' % label, r == 'ok' and 'problem' in [x[0] for x in d.rows], (r, d.rows))
        d.run(undo_sql)
    stops('no job', "delete from cron.job where jobname = 'fv_idempotency_cleanup'",
          "insert into cron.job (jobid, jobname, schedule, command, username, active) values (%s, 'fv_idempotency_cleanup', '*/15 * * * *', '%s', current_user, true)"
          % (id0, OLD_CMD.replace("'", "''")))
    con = d.one("select conname from pg_constraint where conrelid = 'cron.job'::regclass and contype = 'u'")
    stops('two jobs of the name', 'alter table cron.job drop constraint %s; '
          "insert into cron.job (jobname, schedule, command) values ('fv_idempotency_cleanup', '*/15 * * * *', 'select 1')" % con,
          "delete from cron.job where jobname = 'fv_idempotency_cleanup' and command = 'select 1'; "
          'alter table cron.job add constraint %s unique (jobname)' % con)
    stops('another command', "update cron.job set command = 'select 1' where jobname = 'fv_idempotency_cleanup'",
          "update cron.job set command = '%s' where jobname = 'fv_idempotency_cleanup'" % OLD_CMD.replace("'", "''"))
    stops('another schedule', "update cron.job set schedule = '*/5 * * * *' where jobname = 'fv_idempotency_cleanup'",
          "update cron.job set schedule = '*/15 * * * *' where jobname = 'fv_idempotency_cleanup'")
    stops('another owner', "update cron.job set username = 'someone_else' where jobname = 'fv_idempotency_cleanup'",
          "update cron.job set username = current_user where jobname = 'fv_idempotency_cleanup'")
    stops('pg_cron missing (no cron.schedule)', 'alter function cron.schedule(text, text, text) rename to schedule_gone',
          'alter function cron.schedule_gone(text, text, text) rename to schedule')
    ok('apply: after the stops the catalog and the job are as they were', catalog(d.c) == cat0 and d.job() == job0, (d.job(), job0))
    r = d.file(FILE); ok('apply: the file applies', r == 'ok', r)
    job1 = d.job()
    names = [r[0] for r in d.all("select attname from pg_attribute where attrelid = 'cron.job'::regclass and attnum > 0 and not attisdropped "
                                   "and attname in ('jobid', 'jobname', 'schedule', 'command', 'username', 'active') order by attname")]
    i = names.index('command')
    ok('apply: only the job\'s command changes (same id, name, schedule, owner, active)',
       len(job1) == 1 and job1[0][i] == NEW_CMD and [v for n, v in enumerate(job1[0]) if n != i] == [v for n, v in enumerate(job0[0]) if n != i], (job0, job1))
    cat1 = catalog(d.c); gone, came = differences(cat0, cat1)
    ok('apply: in the catalog only the job\'s line changes, 24 hours to 30 days',
       len(gone) == 1 and len(came) == 1 and gone[0].startswith('cron job fv_idempotency_cleanup |')
       and gone[0].replace(OLD_CMD, NEW_CMD) == came[0], (gone, came))
    ok('apply: no app table\'s row changes', row_checksums(d.c, table_columns(d.c)) == rows0)
    r = d.file(FILE); ok('apply: a second run changes nothing', r == 'ok' and d.job() == job1 and catalog(d.c) == cat1, r)
    r = d.file(POST); post = d.rows
    ok('apply: the post-check says ok on every row', r == 'ok' and len(post) == 5 and all(x[1] == 'ok' for x in post), post)
    r = d.file(PRE); ok('apply: the pre-check after a run still has no problem (a second run is safe)', r == 'ok' and [x[0] for x in d.rows] == ['size'], d.rows)
    r = d.file(FPS); ok('apply: the fingerprint check now names the changed command', r == 'ok' and len(d.rows) == 1 and d.rows[0][2] == NEW_CMD, d.rows)
    for f in (FILE, UNDO, PRE, POST, FPS):
        ok('apply: %s is plain ASCII, with no backslash' % f, ascii_clean(f))
    d.close()

# == undo ==
def scen_undo():
    d = Copy('undo')
    job0 = d.job()
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and d.job() == job0, (r, d.job()))
    r = d.file(FILE); ok('undo: the file applies', r == 'ok' and d.command() == NEW_CMD, r)
    keys = d.keys(['1 hour', '25 hours'])
    r = d.file(UNDO); ok('undo: it puts the 24-hour command back on the same job', r == 'ok' and d.job() == job0, (r, d.job(), job0))
    good, msg = as_cron(d, d.command()); got = d.left(keys)
    ok('undo: the next run removes the 25-hour key and keeps the 1-hour one', good and got == {'1 hour': [1, 1], '25 hours': [0, 0]}, (msg, got))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and d.job() == job0, r)
    r = d.file(FILE); ok('undo: the file applies again', r == 'ok' and d.command() == NEW_CMD, r)
    d.close()

# == stubshape ==
def scen_stubshape():
    d = Copy('stubshape', shape='stub')
    ok('stubshape: cron.job has no username or active column', d.one(
        "select count(*) from pg_attribute where attrelid = 'cron.job'::regclass and attname in ('username', 'active') and not attisdropped") == 0)
    job0 = d.job(); id0 = d.jobid()
    r = d.file(FILE); ok('stubshape: the file applies', r == 'ok' and d.command() == NEW_CMD and d.jobid() == id0, (r, d.job()))
    r = d.file(FILE); ok('stubshape: a second run', r == 'ok', r)
    r = d.file(UNDO); ok('stubshape: the undo', r == 'ok' and d.job() == job0, (r, d.job()))
    d.close()

# == both ==
def scen_both():
    for order in ((M1, FILE), (FILE, M1)):
        d = Copy('both_' + ('m1_first' if order[0] == M1 else 'm1b_first'))
        if d.one("select to_regprocedure('public.upsert_goal(uuid,uuid,text,uuid)') is not null"):
            r = d.file(M1_UNDO)
            if r != 'ok': sys.exit('could not take the template back to before M1: ' + r)
        rs = [d.file(f) for f in order]
        label = ' then '.join('M1' if f == M1 else 'this file' for f in order)
        ok('both: %s: each applies' % label, rs == ['ok', 'ok'], rs)
        ok('both: %s: the job keeps 30 days and the keyed upsert_goal is there' % label,
           d.command() == NEW_CMD and d.one("select to_regprocedure('public.upsert_goal(uuid,uuid,text,uuid)') is not null"))
        d.close()

SCENARIOS = {'cleanup': scen_cleanup, 'apply': scen_apply, 'undo': scen_undo, 'stubshape': scen_stubshape, 'both': scen_both}
if __name__ == '__main__':
    try:
        for name in (sys.argv[1:] or SCENARIOS):
            SCENARIOS[name]()
    finally:
        for name in SEEDED.values():
            admin('drop database if exists "%s" with (force)' % name)
    finish()
