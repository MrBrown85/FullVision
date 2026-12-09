"""Quiz pictures never saved, swept nightly: migrations/2026120902_quiz_picture_sweep.sql on a database rebuilt from the
repo (scripts/db-rebuild.mjs --check; sections/2026-12-08-quiz-picture-sweep.md).

    PGPORT=<port> PGDATABASE=<db> python3 quiz_picture_sweep.py               every scenario below
    PGPORT=<port> PGDATABASE=<db> python3 quiz_picture_sweep.py fingerprints  write the md5 lists the files carry
    FV_ICU_DB, FV_C_DB   the two templates scenario collations uses (ICU en-US as live, and C)

The database named by PGDATABASE is only a template (live's structure, 2026120804 applied): every scenario runs on its
own copy, made and dropped here. A template that already carries this file is taken back by its undo first. Never
against gradebook-prod: a throwaway PostgreSQL 17 only. The nightly job is run as pg_cron runs it (its exact command
from the migration that schedules it, at the top level of its own psql connection: nightly_jobs.py's as_cron).

  sweep      Before the file the nightly run leaves every picture. After it, as pg_cron runs it: a ready and an
             uploading picture no question names, started 25 hours ago, go; one a question names (ready, and still
             uploading), one only an archived question names, and one started 23 hours ago stay; a picture another
             quiz's question names but its own quiz's does not goes; pictures in another class, another teacher's class
             and a class in the trash go, each class in its own transaction with its own log row (expired,
             {"quiz_pictures": n}); each file is queued once, bucket quiz-pictures, its path, reason
             quiz_picture_unsaved, and the removal worker's batch hands it out; no other table's rows change but the
             class's lock row; a second run changes nothing; the 23-hour picture goes once it is a day old; the job
             runs twice without error.
  hostile    With a hostile search_path (look-alike quiz_picture and quiz_question tables ahead of public, and a
             temporary quiz_picture) the run sweeps only the real table.
  race       Each against the nightly sweep of one class, in both orders, the class's lock held by another session
             first: save_quiz naming the picture (saved first: the picture stays; swept first: the save still saves),
             start_quiz_picture_upload, finish_quiz_picture_upload, set_quiz_picture_description, removing the quiz
             (save_quiz with null) and delete_assessment: all end without a deadlock or error, and each file is queued
             once. A picture row another session holds (without the class's lock) is passed by at once and swept the
             next run. Written with the picture rows locked before the class's lock, the sweep deadlocks with
             start_quiz_picture_upload (40P01); the real one does not.
  apply      The fingerprint check returns no rows; the pre-check no row NOT OK, and its counts; each guard stops with
             the catalog unchanged (a relied-on function changed, the procedure changed, a function of the new name
             with other arguments, the trigger gone, the table's columns, photo_check_log's kinds); only the procedure
             and the new function change, the procedure by exactly the one edit; no row changes; a second run changes
             nothing; the post-check every row ok; plain ASCII, no backslash.
  undo       After a sweep: the undo puts the procedure back byte for byte (live's md5) and drops the function,
             leaving the catalog as before the file and every row (the queued files stay); a second run and a database
             without the file change nothing; a changed procedure stops it; the file applies again.
  collations ICU en-US and C: the same md5s, post-check rows and sweep.
"""
import json, os, re, sys, threading, time
if os.environ.get('PG8000_PATH'): sys.path.insert(0, os.environ['PG8000_PATH'])
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from card_codes_common import ok, finish, sqlstate, text_of, split
from catalog import catalog, differences, row_checksums, table_columns
import quizzes_student as qs
import quiz_pictures as qp
from quizzes_student import T, S, A, B, u4, tf, payload, tsave
from quiz_overrides import md5, put_list, tup
from quiz_writes_later import waits, until
from nightly_jobs import cron_jobs, as_cron

FILE = '../2026120902_quiz_picture_sweep.sql'
UNDO = 'quiz-picture-sweep-undo.sql'
PRE = 'quiz-picture-sweep-live-precheck.sql'
POST = 'quiz-picture-sweep-live-postcheck.sql'
FPS = 'quiz-picture-sweep-live-fingerprints.sql'
FILES = (FILE, UNDO, PRE, POST, FPS)
PROC = 'public.photo_lifecycle_nightly()'
SWEEP = 'public._quiz_picture_sweep_unsaved(uuid,timestamp with time zone)'
LIVE_PROC = '18251ff27e181b468803616208e46931'
RELIED = ['public._grade_return_lock_first(uuid)', 'public._grade_return_lock(uuid)', 'public._photo_log(uuid,text,integer,jsonb)',
          'public._quiz_picture_removed()', 'public._quiz_picture_path(uuid,uuid,uuid,text)', 'public._quiz_picture_bucket()']
FIND = '        commit;\n    end loop;\n'

def applied(d): return d.one("select to_regprocedure('%s') is not null" % SWEEP)
def listed(text, name):
    body = text.split('FINGERPRINTS-BEGIN ' + name)[1].split('FINGERPRINTS-END')[0]
    return [tuple(re.findall(r"'([^']*)'", l)) for l in body.splitlines() if l.strip().startswith(('(', "'"))]

def world(tag, with_file=True, template=None):
    """quizzes_student.py's world (Teacher A's Science 8 with Cece, Dev and Eli, and Socials 9; Teacher B's Bravo 10;
    Science 8's quizzes a, a2 (three questions, in order), au), as live has it (the undo first if the template carries
    this file), then, if asked, this file."""
    keep = qs.applied
    qs.applied = lambda d: False
    try:
        w = qs.world('qps_' + tag, with_file=False, template=template)
    finally:
        qs.applied = keep
    d = w.d
    d.run('set search_path = public')
    d.run('grant select, insert, update, delete on storage.objects to anon, authenticated, service_role')
    d.run('grant select on storage.buckets to anon, authenticated, service_role')
    d.run("insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values "
          "('quiz-pictures', 'quiz-pictures', false, 2097152, array['image/webp', 'image/jpeg']) on conflict do nothing")
    d.run("insert into cron.job (jobname, schedule, command) values ('fv_photo_lifecycle_daily', '27 10 * * *', 'call public.photo_lifecycle_nightly()')")
    d.run("update cron.job set active = true where jobname = 'fv_photo_lifecycle_daily'")
    if applied(d):
        r = d.file(UNDO); ok('(setup %s) the template has this file: its undo runs first' % tag, r == 'ok' and not applied(d), r)
    if md5(d, PROC) != LIVE_PROC: sys.exit('the template\'s photo_lifecycle_nightly is not live\'s')
    if with_file:
        r = d.file(FILE); ok('(setup %s) the file applies' % tag, r == 'ok', r)
    return w

# == Pictures ==
def pic(w, a, status='ready', uid=A):
    """A picture of quiz a through the teacher's own functions: started, and (ready) its file stored and finished."""
    s = qp.start(w, a, uid=uid)
    if status == 'ready':
        qp.store(w.d, s['path']); f = qp.fin(w, s['id'], uid=uid); assert f['status'] == 'ready', f
    return s['id']
def name_on(w, a, i, pid, uid=A):
    """Question i of quiz a names pid (None: none), saved through save_quiz."""
    p = qp.as_payload(w.d, a)
    b = dict(p['questions'][i].get('body') or {}); b.pop('picture', None)
    if pid: b['picture'] = pid
    if b: p['questions'][i]['body'] = b
    else: p['questions'][i].pop('body', None)
    return T(w.d, 'save_quiz(:a, cast(:q as jsonb), null)', uid, a=a, q=json.dumps(p))
def age(d, pid, hours): d.run("update quiz_picture set created_at = now() - make_interval(hours => cast(:h as int)) where id = :p", p=pid, h=hours)
def have(d, *pids): return {p for p in pids if d.one('select count(*) from quiz_picture where id = :p', p=p)}
def path_of(d, pid): return d.one("select course_id::text || '/' || assessment_id::text || '/' || id::text || case when mime = 'image/jpeg' then '.jpg' else '.webp' end from quiz_picture where id = :p", p=pid)
def queue(d):
    return sorted(tuple(x) for x in d.all("select path, reason, course_id::text from submission_file_removal where bucket = 'quiz-pictures'"))
def logs(d, kind=None):
    return sorted((str(x[0]), x[1], x[2], json.dumps(x[3], sort_keys=True) if x[3] is not None else None)
                  for x in d.all("select course_id, kind, n, detail from photo_check_log where cast(:k as text) is null or kind = :k", k=kind))
def nightly(d, options=None, *before):
    """The nightly job's exact command, as pg_cron runs it: (ok, first line of stderr)."""
    return as_cron(d, cron_jobs()['fv_photo_lifecycle_daily'], *before, options=options)
def sums(d): return row_checksums(d.c, table_columns(d.c))
def changed_tables(a, b): return sorted(t for t in set(a) | set(b) if a.get(t) != b.get(t))

def fixtures(w):
    """The pictures the sweep scenario reads, made in the order the app makes them and then dated back."""
    d = w.d; f = {}
    f['ready_unnamed'] = pic(w, w.a2)
    f['up_unnamed'] = pic(w, w.a2, 'uploading')
    f['ready_named'] = pic(w, w.a2); name_on(w, w.a2, 0, f['ready_named'])
    f['up_named'] = pic(w, w.a2, 'uploading'); name_on(w, w.a2, 1, f['up_named'])
    f['young'] = pic(w, w.a2)
    # Named only by an archived question of its own quiz.
    f['archived'] = pic(w, w.au)
    qid = d.one('select id from quiz_question where assessment_id = :a and position is not null order by position limit 1', a=w.au)
    d.run("update quiz_question set body = coalesce(body, '{}'::jsonb) || jsonb_build_object('picture', cast(:p as text)) where id = :q", p=f['archived'], q=qid)
    d.run('update quiz_question set archived_at = now(), position = null where id = :q', q=qid)
    # Named by a question of another quiz only (a2's third question), never by its own.
    f['elsewhere'] = pic(w, w.au)
    d.run("update quiz_question set body = coalesce(body, '{}'::jsonb) || jsonb_build_object('picture', cast(:p as text)) "
          "where assessment_id = :a and position = (select max(position) from quiz_question where assessment_id = :a)", p=f['elsewhere'], a=w.a2)
    f['socials'] = pic(w, w.soc)
    f['bravo'] = pic(w, w.ab, uid=B)
    for k, p in f.items(): age(d, p, 23 if k == 'young' else 25)
    d.run('update course set deleted_at = now() where id = :c', c=w.cb)   # Bravo 10 in the trash
    return f

# == sweep ==
def scen_sweep():
    w = world('sweep', with_file=False); d = w.d
    f = fixtures(w)
    every = set(f.values())
    paths = {k: path_of(d, p) for k, p in f.items()}
    good, msg = nightly(d)
    ok('sweep: before the file the nightly run runs', good, msg)
    ok('sweep: before the file it leaves every picture', have(d, *every) == every and queue(d) == [], (len(have(d, *every)), queue(d)))
    r = d.file(FILE); ok('sweep: the file applies', r == 'ok', r)
    d.run('delete from photo_check_log')
    before = sums(d)
    kept_rows = d.all('select to_jsonb(p)::text from quiz_picture p where id = any(cast(:k as uuid[])) order by id',
                      k=[f[k] for k in ('ready_named', 'up_named', 'young', 'archived')])
    good, msg = nightly(d)
    ok('sweep: the nightly job runs as pg_cron runs it', good, msg)
    gone = {'ready_unnamed', 'up_unnamed', 'elsewhere', 'socials', 'bravo'}
    stay = set(f) - gone
    ok('sweep: a ready and an uploading picture no question names, a day old, go; so does one only another quiz names, '
       'and those in Socials 9, and in Teacher B\'s class in the trash',
       have(d, *[f[k] for k in gone]) == set(), sorted(k for k in gone if have(d, f[k])))
    ok('sweep: a picture a question names (ready, and still uploading), one only an archived question names, and one '
       '23 hours old stay, as they were',
       have(d, *[f[k] for k in stay]) == {f[k] for k in stay}
       and d.all('select to_jsonb(p)::text from quiz_picture p where id = any(cast(:k as uuid[])) order by id',
                 k=[f[k] for k in ('ready_named', 'up_named', 'young', 'archived')]) == kept_rows,
       sorted(k for k in stay if not have(d, f[k])))
    want_q = sorted((paths[k], 'quiz_picture_unsaved', paths[k].split('/')[0]) for k in gone)
    ok('sweep: each file is queued once, bucket quiz-pictures, its path, reason quiz_picture_unsaved, its class', queue(d) == want_q, (queue(d), want_q))
    want_l = sorted([(w.c, 'expired', 3, json.dumps({'quiz_pictures': 3})), (w.c2, 'expired', 1, json.dumps({'quiz_pictures': 1})),
                     (w.cb, 'expired', 1, json.dumps({'quiz_pictures': 1}))])
    ok('sweep: one log row a class, expired with {"quiz_pictures": n}; no error', logs(d) == want_l, logs(d))
    after = sums(d)
    ok('sweep: no other table\'s rows change (the class\'s lock row aside)',
       set(changed_tables(before, after)) <= {'public.quiz_picture', 'public.submission_file_removal', 'public.photo_check_log',
                                              'public.course_sync_cursor'}, changed_tables(before, after))
    ok('sweep: questions and quizzes are as they were',
       before.get('public.quiz_question') == after.get('public.quiz_question') and before.get('public.quiz') == after.get('public.quiz'))
    b = S(d, 'student_submit.removal_batch(100)')
    b = json.loads(b) if isinstance(b, str) else b
    ok('sweep: the removal worker\'s batch hands out each file', sorted(x['path'] for x in b['items'] if x['bucket'] == 'quiz-pictures') == sorted(p[0] for p in want_q), b)
    mid = sums(d)
    good, msg = nightly(d)
    ok('sweep: a second run runs and changes nothing', good and sums(d) == mid, (msg, changed_tables(mid, sums(d))))
    age(d, f['young'], 25)
    good, msg = nightly(d)
    ok('sweep: the 23-hour picture goes once it is a day old', good and not have(d, f['young'])
       and (paths['young'], 'quiz_picture_unsaved', w.c) in queue(d), (msg, queue(d)))
    for name, cmd in sorted(cron_jobs().items()):
        good, msg = as_cron(d, cmd)
        ok('sweep: after the file, the job %s runs' % name, good, msg)
    # Called directly, the function names how many went; no API role may call it.
    p = pic(w, w.a2); age(d, p, 25)
    ok('sweep: called by itself it answers how many went', d.one("select public._quiz_picture_sweep_unsaved(:c, now())", c=w.c) == 1 and not have(d, p))
    for role in ('anon', 'authenticated', 'service_role'):
        ok('sweep: %s may not run it' % role, not d.one("select has_function_privilege('%s', '%s', 'execute')" % (role, SWEEP)))
    d.close()

# == hostile ==
def scen_hostile():
    w = world('hostile'); d = w.d
    p = pic(w, w.a2)
    keep = pic(w, w.a2); name_on(w, w.a2, 0, keep)
    age(d, p, 25); age(d, keep, 25)   # after both starts: a start sweeps its quiz itself (0804)
    d.run('create schema evil')
    d.run('create table evil.quiz_picture (like public.quiz_picture)')
    d.run('create table evil.quiz_question (like public.quiz_question)')
    d.run("insert into evil.quiz_picture select * from public.quiz_picture")
    d.run("create function evil.now() returns timestamptz language sql as $f$ select timestamptz '2100-01-01' $f$")
    temp = 'create temp table quiz_picture as select * from public.quiz_picture'
    good, msg = nightly(d, '-c search_path=evil,pg_temp,public', temp)
    ok('hostile: the run runs with a hostile search_path', good, msg)
    ok('hostile: the real picture no question names went, the named one stayed', have(d, p, keep) == {keep}, have(d, p, keep))
    ok('hostile: the look-alikes were not touched', d.one('select count(*) from evil.quiz_picture') == 2,
       d.all('select id, created_at from evil.quiz_picture'))
    d.close()

# == race ==
def oconn(d):
    """A session as the nightly job is: the owner."""
    c = d.other(); c.run("set deadlock_timeout = '100ms'"); c.run("set statement_timeout = '30s'"); return c
def tconn(d, uid=A):
    c = d.other(); c.run("set deadlock_timeout = '100ms'"); c.run("set statement_timeout = '30s'")
    c.run("select set_config('request.jwt.claim.sub', :u, false)", u=uid); c.run('set role authenticated')
    return c
def held_race(w, first, second):
    """Another session holds the class's lock; first starts and waits, then second; the lock goes. Each is
    (kind, sql, kw), kind 'teacher' or 'owner'. The SQLSTATE each ends with, '' when it commits."""
    d = w.d; out = {}
    h = d.other(); h.run('begin'); h.run('select 1 from course_sync_cursor where course_id = cast(:c as uuid) for update', c=w.c)
    def call(nm, c, sql, kw):
        try: c.run('begin'); c.run('select ' + sql, **kw); c.run('commit'); out[nm] = ''
        except Exception as e:
            out[nm] = sqlstate(e)
            try: c.run('rollback')
            except Exception: pass
        finally: c.close()
    threads = []
    for nm, (kind, sql, kw) in (('first', first), ('second', second)):
        c = tconn(d) if kind == 'teacher' else oconn(d); blocked = waits(d, c)
        th = threading.Thread(target=call, args=(nm, c, sql, kw)); th.start(); threads.append(th)
        ok('race: the %s call waits' % nm, until(blocked))
    h.run('commit'); h.close()
    for th in threads: th.join(40)
    return out
def nightly_call(w): return ('owner', 'public._quiz_picture_sweep_unsaved(cast(:c as uuid), now())', dict(c=w.c))
def save_naming(w, a, i, pid):
    p = qp.as_payload(w.d, a)
    b = dict(p['questions'][i].get('body') or {}); b['picture'] = pid; p['questions'][i]['body'] = b
    return ('teacher', 'save_quiz(cast(:a as uuid), cast(:q as jsonb), null)', dict(a=a, q=json.dumps(p)))
def fresh(w):
    x = str(T(w.d, "create_assessment(:c, 'Race Quiz', p_score_mode => 'proficiency', p_tag_ids => cast(:g as uuid[]), p_is_draft => false)", c=w.c, g=[w.t[0]]))
    tsave(w, x, payload([tf(), tf('Water is wet.')])); return x
def once(d, path): return [x for x in queue(d) if x[0] == path]

def scen_race():
    w = world('race'); d = w.d
    # save_quiz naming the picture, against the sweep, both orders.
    x = fresh(w); p = pic(w, x); age(d, p, 25); path = path_of(d, p)
    r = held_race(w, save_naming(w, x, 0, p), nightly_call(w))
    ok('race: save_quiz naming it, then the sweep: both commit, and the picture stays (named)', r == {'first': '', 'second': ''} and have(d, p) == {p} and not once(d, path), (r, queue(d)))
    x = fresh(w); p = pic(w, x); age(d, p, 25); path = path_of(d, p)
    r = held_race(w, nightly_call(w), save_naming(w, x, 0, p))
    ok('race: the sweep, then save_quiz naming it: both commit; the picture went, its file queued once',
       r == {'first': '', 'second': ''} and not have(d, p) and len(once(d, path)) == 1, (r, queue(d)))
    # start a new picture on the quiz, both orders (start sweeps the quiz itself too: the same rows, each queued once).
    for label in ('start then the sweep', 'the sweep then start'):
        x = fresh(w); p = pic(w, x); age(d, p, 25); path = path_of(d, p)
        st = ('teacher', 'start_quiz_picture_upload(cast(:a as uuid), cast(:p as uuid), :t, :m, cast(:b as int), null)',
              dict(a=x, p=u4(), t='A graph.', m='image/webp', b=1000))
        r = held_race(w, *((st, nightly_call(w)) if label.startswith('start') else (nightly_call(w), st)))
        ok('race: %s: both commit, the old picture went, its file queued once' % label,
           r == {'first': '', 'second': ''} and not have(d, p) and len(once(d, path)) == 1, (r, queue(d)))
    # finish an old upload no question names, both orders.
    for label in ('finish then the sweep', 'the sweep then finish'):
        x = fresh(w); p = pic(w, x, 'uploading'); path = path_of(d, p); qp.store(d, path); age(d, p, 25)
        fn = ('teacher', 'finish_quiz_picture_upload(cast(:p as uuid), null)', dict(p=p))
        r = held_race(w, *((fn, nightly_call(w)) if label.startswith('finish') else (nightly_call(w), fn)))
        ok('race: %s: both commit; the picture went, its file queued once' % label,
           r == {'first': '', 'second': ''} and not have(d, p) and len(once(d, path)) == 1, (r, queue(d)))
    # its description, both orders.
    for label in ('the description then the sweep', 'the sweep then the description'):
        x = fresh(w); p = pic(w, x); age(d, p, 25); path = path_of(d, p)
        ds = ('teacher', 'set_quiz_picture_description(cast(:p as uuid), :t, null)', dict(p=p, t='New words.'))
        r = held_race(w, *((ds, nightly_call(w)) if label.startswith('the description') else (nightly_call(w), ds)))
        ok('race: %s: no deadlock; the picture went, its file queued once' % label,
           r['first'] in ('', 'P0002') and r['second'] in ('', 'P0002') and '40P01' not in r.values()
           and not have(d, p) and len(once(d, path)) == 1, (r, queue(d)))
    # removing the quiz, and deleting the piece, both orders.
    for how in ('removing the quiz', 'delete_assessment'):
        for label in ('first', 'second'):
            x = fresh(w); p = pic(w, x); age(d, p, 25); path = path_of(d, p)
            rm = (('teacher', 'save_quiz(cast(:a as uuid), null, null)', dict(a=x)) if how == 'removing the quiz'
                  else ('teacher', 'delete_assessment(cast(:a as uuid))', dict(a=x)))
            r = held_race(w, *((rm, nightly_call(w)) if label == 'first' else (nightly_call(w), rm)))
            ok('race: %s %s, the sweep the other: both commit; the picture went, its file queued once' % (how, label),
               r == {'first': '', 'second': ''} and not have(d, p) and len(once(d, path)) == 1, (r, queue(d)))
    # A picture row another session holds, without the class's lock: passed by at once, swept the next run.
    x = fresh(w); p = pic(w, x); other = pic(w, x); age(d, p, 25); age(d, other, 25)   # aged after both starts
    h = d.other(); h.run('begin'); h.run('select 1 from quiz_picture where id = cast(:p as uuid) for update', p=p)
    c = oconn(d); t0 = time.time()
    n = c.run('select public._quiz_picture_sweep_unsaved(cast(:c as uuid), now())', c=w.c)[0][0]
    took = time.time() - t0; c.close()
    ok('race: a picture row another session holds is passed by at once; the rest go', n == 1 and took < 2 and have(d, p, other) == {p}, (n, took))
    h.run('commit'); h.close()
    ok('race: the next run takes it', d.one("select public._quiz_picture_sweep_unsaved(:c, now())", c=w.c) == 1 and not have(d, p))
    # The order matters: the picture rows locked before the class's lock deadlock with start_quiz_picture_upload.
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % SWEEP)
    lock = '    perform _grade_return_lock_first(p_course_id);\n'
    bad = defn.replace(lock, '    perform 1 from quiz_picture x where x.course_id = p_course_id and x.created_at < p_now - interval \'1 day\' for update;\n' + lock)
    ok('race: (setup) the class\'s lock moved after the picture rows', bad != defn and defn.count(lock) == 1)
    def start_same(x, p):
        return ('teacher', 'start_quiz_picture_upload(cast(:a as uuid), cast(:p as uuid), :t, :m, cast(:b as int), null)',
                dict(a=x, p=p, t='A graph.', m='image/webp', b=1000))
    x = fresh(w); p = pic(w, x, 'uploading')
    d.run(bad)
    age(d, p, 25)
    r = held_race(w, start_same(x, p), nightly_call(w))
    ok('race: with the picture rows locked first, start and the sweep deadlock (40P01)', '40P01' in r.values(), r)
    d.run(defn)
    x = fresh(w); p = pic(w, x, 'uploading'); age(d, p, 25)
    r = held_race(w, start_same(x, p), nightly_call(w))
    ok('race: as written, start and the sweep both end, no deadlock', '40P01' not in r.values() and r['second'] == '', r)
    d.close()

# == apply ==
def scen_apply():
    w = world('apply', with_file=False); d = w.d
    p = pic(w, w.a2); age(d, p, 25)
    r = d.file(FPS); ok('apply: the fingerprint check returns no rows', r == 'ok' and d.rows == [], d.rows)
    r = d.file(PRE)
    bad = [x for x in d.rows if x[2] == 'NOT OK']
    counts = {x[0]: x[1] for x in d.rows if x[2] == 'count'}
    ok('apply: the pre-check has no row NOT OK', r == 'ok' and not bad and len(d.rows) > 4, (r, d.rows))
    ok('apply: the pre-check counts what the first night sweeps', counts.get('the first night sweeps: pictures') == '1'
       and counts.get('the first night sweeps: classes') == '1' and counts.get('quiz pictures in all') == '1', counts)
    cat0 = catalog(d.c); rows0 = sums(d)
    for sig in RELIED + [PROC]:
        defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % sig)
        d.run(re.sub(r'AS \$(\w+)\$', r'AS $\1$ ', defn, count=1)); c1 = catalog(d.c)
        r = d.file(FILE)
        ok('apply: the guard stops on %s changed, nothing changed' % sig, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        d.run(defn)
    ok('apply: after those stops the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    for label, mk, undo in (
            ('a function of the new name with other arguments', 'create function public._quiz_picture_sweep_unsaved(uuid) returns int language sql as $$ select 1 $$',
             'drop function public._quiz_picture_sweep_unsaved(uuid)'),
            ('the trigger quiz_picture_removed gone', 'alter table public.quiz_picture disable trigger quiz_picture_removed',
             'alter table public.quiz_picture enable trigger quiz_picture_removed'),
            ('quiz_picture with a column renamed', 'alter table public.quiz_picture rename column bytes to size_bytes',
             'alter table public.quiz_picture rename column size_bytes to bytes'),
            ('photo_check_log without the kind expired',
             "alter table public.photo_check_log drop constraint photo_check_log_kind_check; alter table public.photo_check_log add constraint photo_check_log_kind_check check (kind in ('error'))",
             "alter table public.photo_check_log drop constraint photo_check_log_kind_check; alter table public.photo_check_log add constraint photo_check_log_kind_check check (kind = any (array['keep_photos_until', 'expired', 'stray_queued', 'stray_other_name', 'missing_file', 'error']))")):
        for s_ in mk.split('; '): d.run(s_)
        c1 = catalog(d.c); r = d.file(FILE)
        ok('apply: the guard stops on %s, nothing changed' % label, r.startswith('STOPPED') and catalog(d.c) == c1, r)
        for s_ in undo.split('; '): d.run(s_)
    ok('apply: after those the catalog is as it was', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    before_def = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % PROC)
    r = d.file(FILE); ok('apply: it applies', r == 'ok', r)
    gone, new = differences(cat0, catalog(d.c))
    named = [l for l in gone + new if not l.startswith(('depends ', 'comments on pg_proc'))]
    ok('apply: only the procedure and the new function change (and the counts of dependencies and comments a new function adds)',
       gone and new and all(('photo_lifecycle_nightly' in l or '_quiz_picture_sweep_unsaved' in l) for l in named),
       [l for l in named if 'photo_lifecycle_nightly' not in l and '_quiz_picture_sweep_unsaved' not in l])
    text = text_of(FILE)
    add = text.split("_with constant text := '")[1].split("';\n    _def")[0].replace("''", "'")
    ok('apply: the procedure is as it was but for the one edit', d.one("select pg_get_functiondef(to_regprocedure('%s'))" % PROC) == before_def.replace(FIND, add)
       and before_def.count(FIND) == 1)
    ok('apply: no row changes', sums(d) == rows0, changed_tables(rows0, sums(d)))
    want = dict((x[0], x[-1]) for x in listed(text, 'check'))
    ok('apply: the md5s are the header\'s', md5(d, PROC) == want[PROC] and md5(d, SWEEP) == want[SWEEP], (md5(d, PROC), md5(d, SWEEP), want))
    c2 = catalog(d.c); r = d.file(FILE)
    ok('apply: a second run changes nothing', r == 'ok' and catalog(d.c) == c2, r)
    r = d.file(POST)
    ok('apply: the post-check: every row ok', r == 'ok' and len(d.rows) >= 6 and all(x[1] == 'ok' for x in d.rows), d.rows)
    for f in FILES:
        t = text_of(f)
        ok('apply: %s is plain ASCII with no backslash' % f, all(ord(ch) < 128 for ch in t) and '\\' not in t)
    d.close()

# == undo ==
def scen_undo():
    w = world('undo', with_file=False); d = w.d
    cat0 = catalog(d.c)
    r = d.file(UNDO); ok('undo: on a database without the file it changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    r = d.file(FILE); ok('undo: (setup) the file applies', r == 'ok', r)
    p = pic(w, w.a2); age(d, p, 25)
    good, msg = nightly(d); ok('undo: (setup) a sweep ran', good and not have(d, p) and queue(d), msg)
    rows1 = sums(d)
    r = d.file(UNDO)
    ok('undo: it applies', r == 'ok', r)
    ok('undo: the procedure is live\'s, byte for byte', md5(d, PROC) == LIVE_PROC)
    ok('undo: the catalog is as before the file', differences(cat0, catalog(d.c)) == ([], []), differences(cat0, catalog(d.c)))
    ok('undo: every row is kept (the queued file stays)', sums(d) == rows1, changed_tables(rows1, sums(d)))
    r = d.file(UNDO); ok('undo: a second run changes nothing', r == 'ok' and catalog(d.c) == cat0, r)
    good, msg = nightly(d); ok('undo: the nightly run runs after it', good, msg)
    r = d.file(FILE); ok('undo: the file applies again after it', r == 'ok' and applied(d), r)
    defn = d.one("select pg_get_functiondef(to_regprocedure('%s'))" % PROC)
    d.run(defn.replace('declare', 'declare ', 1)); c1 = catalog(d.c)
    r = d.file(UNDO)
    ok('undo: a procedure changed since stops it, nothing changed', r.startswith('STOPPED') and catalog(d.c) == c1, r)
    d.close()

# == collations ==
def scen_collations():
    icu, cdb = os.environ.get('FV_ICU_DB'), os.environ.get('FV_C_DB')
    if not (icu and cdb):
        ok('collations: FV_ICU_DB and FV_C_DB are set', False); return
    seen = {}
    for label, tmpl in (('icu', icu), ('c', cdb)):
        w = world('col_' + label, template=tmpl); d = w.d
        prov = d.one('select datlocprovider from pg_database where datname = current_database()')
        ok('collations: %s is the provider asked for' % label, prov == ('i' if label == 'icu' else 'c'), prov)
        f = fixtures(w)
        good, msg = nightly(d)
        r = d.file(POST)
        seen[label] = (md5(d, PROC), md5(d, SWEEP), sorted(k for k, p in f.items() if have(d, p)), [tuple(x) for x in d.rows], len(queue(d)))
        ok('collations: %s: the run runs and the post-check is every row ok' % label, good and all(x[1] == 'ok' for x in d.rows), (msg, d.rows))
        d.close()
    ok('collations: ICU en-US and C give the same md5s, post-check rows and sweep', seen['icu'] == seen['c'], seen)

# == fingerprints ==
def scen_fingerprints():
    w = world('fp', with_file=False); d = w.d
    try:
        live = {s: md5(d, s) for s in RELIED + [PROC]}
        if None in live.values(): sys.exit('not on the template: %s' % live)
        path = os.path.join(HERE, FILE)
        text = open(path).read()
        text = put_list(text, 'relied', [tup(s, live[s]) for s in RELIED])
        a = text.index('do $guard$'); b = text.index('$guard$;', a + 12) + len('$guard$;')
        c = text.index('do $lastcheck$'); e = text.index('$lastcheck$;', c + 14) + len('$lastcheck$;')
        r = d.statements(split(text[:a] + text[b:c] + text[e:]))
        if r != 'ok': sys.exit('the file without its guard and last check did not apply: ' + r)
        after = {PROC: md5(d, PROC), SWEEP: md5(d, SWEEP)}
        if any(md5(d, s) != live[s] for s in RELIED): sys.exit('the file changed a function it relies on')
        text = put_list(text, 'replaces', [tup(PROC, live[PROC], after[PROC])])
        text = put_list(text, 'new', [tup(SWEEP, after[SWEEP])])
        text = put_list(text, 'patched', [tup(PROC, after[PROC])])
        text = put_list(text, 'check', [tup(SWEEP, after[SWEEP]), tup(PROC, after[PROC])])
        open(path, 'w').write(text)
        for fn, nm in ((FPS, 'live'), (PRE, 'precheck')):
            p = os.path.join(HERE, fn); t = open(p).read()
            open(p, 'w').write(put_list(t, nm, [tup(s, live[s]) for s in RELIED + [PROC]]))
        p = os.path.join(HERE, POST); t = open(p).read()
        rows = ["(%s,\n     md5(pg_get_functiondef(to_regprocedure(%s))) = %s)" % (tup(s + ' is as the file leaves it')[1:-1], tup(s)[1:-1], tup(after[s])[1:-1])
                for s in (PROC, SWEEP)]
        open(p, 'w').write(put_list(t, 'postcheck', rows))
        p = os.path.join(HERE, UNDO); t = open(p).read()
        t = put_list(t, 'undo', ["'%s', '%s'" % (after[PROC], live[PROC])])
        t = put_list(t, 'undo-new', ["'%s', 'absent'" % after[SWEEP]])
        open(p, 'w').write(t)
        print('written: %s' % json.dumps(after))
    finally:
        d.close()

SCENARIOS = {'sweep': scen_sweep, 'hostile': scen_hostile, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo,
             'collations': scen_collations}
if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['fingerprints']:
        scen_fingerprints(); sys.exit(0)
    for nm in (args or SCENARIOS):
        try:
            SCENARIOS[nm]()
        except Exception:
            import traceback
            ok('%s: ran to the end' % nm, False, traceback.format_exc()[-600:])
    finish()
