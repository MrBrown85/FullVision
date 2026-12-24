"""Rehearses ../2026122401_rubric_recently_deleted.sql on a throwaway PostgreSQL 17. Never on a Supabase project.

    PG_BIN=~/Applications/Postgres.app/Contents/Versions/17/bin PGPORT=54519 \\
        python3 migrations/local-test/rubric_recently_deleted.py

Run from the repo's root, against an empty local server (postgres, trust). It rebuilds live's structure from the repo
(scripts/db-rebuild.mjs), fills one class through the app's own functions, and works on copies of that.
"""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

BIN = os.path.expanduser(os.environ.get('PG_BIN', '~/Applications/Postgres.app/Contents/Versions/17/bin'))
PORT = os.environ.get('PGPORT', '54519')
URL = f'postgresql://postgres@127.0.0.1:{PORT}/'
HERE = 'migrations/local-test/'
MIGRATION = 'migrations/2026122401_rubric_recently_deleted.sql'
ME = '00000000-0000-4000-8000-000000000001'
OTHER = '00000000-0000-4000-8000-000000000002'
passed = failed = 0


def psql(db, sql=None, file=None, ok=True):
    args = [f'{BIN}/psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', URL + db] + (['-f', file] if file else ['-f', '-'])
    done = subprocess.run(args, input=sql, capture_output=True, text=True)
    if ok and done.returncode:
        raise SystemExit(f'{db}: {done.stderr[:2000]}\n{(sql or file)[:400]}')
    return done.stdout.strip() if ok else (done.stdout.strip(), done.stderr.strip())


def copy(name, source):
    psql('postgres', f'drop database if exists {name} with (force);')
    psql('postgres', f'create database {name} template {source};')
    return name


def as_user(sql, who=ME, role='authenticated'):
    claims = json.dumps({'sub': who, 'role': role}) if who else ''
    return f"begin; select set_config('request.jwt.claims', '{claims}', true) \\g /dev/null\nset local role {role}; {sql} commit;"


def me(db, sql, **how):
    return psql(db, as_user(sql), **how)


def check(name, good, about=''):
    global passed, failed
    passed, failed = passed + bool(good), failed + (not good)
    print(('ok    ' if good else 'FAIL  ') + name + ('' if good else f'\n      {str(about)[:900]}'))


# A class with marks of every kind on the rubric: levels, + and -, comments, ticks; two assessments returned to
# students, one not. "Live" is the assessment that stays, "Gone" the one deleted, "Bare" has the rubric and no marks.
FILL = r"""
begin;
insert into auth.users (id, email) values ('%s', 'a@example.test'), ('%s', 'b@example.test');
select set_config('request.jwt.claims', '{"sub":"%s","role":"authenticated","email":"b@example.test"}', true);
set local role authenticated;
select public.bootstrap_teacher('b@example.test', 'Teacher B');
select set_config('request.jwt.claims', '{"sub":"%s","role":"authenticated","email":"a@example.test"}', true);
select public.bootstrap_teacher('a@example.test', 'Teacher A');
do $$
declare c uuid; subj uuid; cat uuid; sec uuid; tg uuid; rub uuid; other uuid; e uuid; a uuid; r jsonb; n int := 0; cr record; ck record;
begin
    c := public.create_course(p_name => 'Science 9', p_grade_level => '9', p_subjects => array['Science'],
                              p_grading_system => 'both', p_idempotency_key => gen_random_uuid());
    update public.course set student_page_enabled = true, return_grades = 'on_return' where id = c;
    select id into subj from public.subject where course_id = c;
    cat := public.upsert_category(null, c, 'Work', 100, 0, gen_random_uuid());
    sec := public.upsert_section(null, subj, 'Plan', '#336699', null, 1, gen_random_uuid());
    tg := public.upsert_tag(null, sec, 'Plan', 'P1', 'I can plan', 1, gen_random_uuid());
    rub := public.upsert_rubric(null, c, 'Lab Rubric', (select jsonb_agg(jsonb_build_object('name', 'Row ' || i,
              'linked_tag_ids', jsonb_build_array(tg), 'checks', jsonb_build_array(jsonb_build_object('level', 3, 'label', 'Box ' || i))))
              from generate_series(1, 3) i), gen_random_uuid(), gen_random_uuid(), 'advanced', jsonb_build_array(tg));
    other := public.upsert_rubric(null, c, 'Other Rubric', '[{"name":"Only"}]', null, gen_random_uuid());
    for i in 1..9 loop
        r := public.create_student_and_enroll(c, 'S' || i, 'Test', p_student_number => (1000 + i)::text, p_idempotency_key => gen_random_uuid());
    end loop;
    for i in 1..3 loop
        a := public.create_assessment(c, (array['Live', 'Gone', 'Bare'])[i], cat, p_date_assigned => '2026-10-01', p_rubric_id => rub,
                                      p_tag_ids => array[tg], p_idempotency_key => gen_random_uuid());
        continue when i = 3;
        for e in select id from public.enrollment where course_id = c order by id loop
            for cr in select id from public.criterion where rubric_id = rub order by id loop
                n := n + 1;
                perform public.upsert_rubric_score(e, a, cr.id, 1 + n %% 4, (case when n %% 4 in (1, 2) then 1 else 0 end)::smallint,
                                                   case when n %% 5 = 0 then 'Row comment ' || n end, case when n %% 7 = 0 then 'Beyond' end);
            end loop;
            for ck in select k.id from public.criterion_check k join public.criterion x on x.id = k.criterion_id where x.rubric_id = rub order by k.id limit 2 loop
                perform public.set_rubric_check(e, a, ck.id, true);
            end loop;
            perform public.save_score_comment(e, a, 'Overall ' || n);
        end loop;
        perform public.return_grades(a, array(select id from public.enrollment where course_id = c order by id limit 6), gen_random_uuid());
    end loop;
end $$;
commit;
""" % (ME, OTHER, OTHER, ME)

RUB = "(select id from rubric where name = 'Lab Rubric')"


def ids(db):
    return json.loads(psql(db, f"""select jsonb_build_object('course', (select id from course), 'rubric', {RUB},
        'other', (select id from rubric where name = 'Other Rubric'),
        'live', (select id from assessment where title = 'Live'), 'gone', (select id from assessment where title = 'Gone'),
        'bare', (select id from assessment where title = 'Bare'),
        'one', (select id from enrollment order by id limit 1),
        'row', (select id from criterion where rubric_id = {RUB} order by id limit 1),
        'box', (select k.id from criterion_check k join criterion c on c.id = k.criterion_id where c.rubric_id = {RUB} order by k.id limit 1));"""))


# Every row of every table, but for when it was written and the ids of history rows, which differ each run.
CONTENTS = r"""
create or replace function pg_temp.contents(p_skip text[]) returns table (name text, body text) language plpgsql as $$
declare t text;
begin
    for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> all (p_skip) order by 1 loop
        return query execute format($q$select %L, coalesce(string_agg(x, E'\n' order by x collate "C"), '') from
            (select (to_jsonb(r) - array['updated_at','created_at','changed_at','gradebook_version','version','deleted_at','deleted_changed_at'])::text as x from public.%I r) y$q$, t, t);
    end loop;
end $$;
"""


def contents(db, *skip):
    skip = ','.join(f"'{s}'" for s in ('fv_idempotency', 'course_sync_cursor', *skip))
    out = psql(db, CONTENTS + f"select jsonb_object_agg(name, body) from pg_temp.contents(array[{skip}]::text[]);")
    return json.loads(out)


def differs(a, b):
    return {t: (sorted(set(a.get(t, '').split('\n')) - set(b.get(t, '').split('\n')))[:2],
                sorted(set(b.get(t, '').split('\n')) - set(a.get(t, '').split('\n')))[:2])
            for t in sorted(set(a) | set(b)) if a.get(t, '') != b.get(t, '')}


def marks(db, assessment):
    return psql(db, f"""select jsonb_agg(to_jsonb(s) order by s.id) from rubric_score s where assessment_id = '{assessment}';
                        select jsonb_agg(to_jsonb(k) order by k.enrollment_id, k.check_id) from rubric_check_score k where assessment_id = '{assessment}';""")


def bundle(db, course):
    b = json.loads(me(db, f"select public.get_class_bundle('{course}');"))
    b.pop('version', None)
    b.pop('recently_deleted_rubrics', None)
    # A list of rows comes in any order. One row's own values keep theirs.
    def level(x):
        if isinstance(x, dict):
            return {k: level(v) for k, v in x.items()}
        if isinstance(x, list) and any(isinstance(v, (dict, list)) for v in x):
            return sorted((level(v) for v in x), key=lambda v: json.dumps(v, sort_keys=True))
        return x
    return json.dumps(level(b), sort_keys=True)


def grades_state(db, assessment):
    return psql(db, f"""select jsonb_agg(to_jsonb(g) - 'updated_at' order by enrollment_id) from grade_return g
                        where assessment_id = '{assessment}';""")


def delete_as_open_app(db, i):
    """What today's app sends for Delete Rubric: the delete by its id alone, then each assessment without a rubric."""
    me(db, f"select public.delete_rubric('{i['rubric']}');")
    for a in ('live', 'bare'):
        me(db, f"""select public.update_assessment('{i[a]}', '{{"rubric_id": null}}');""")


def main():
    if not psql('postgres', "select 1 from pg_database where datname = 'fv';"):
        psql('postgres', "create database fv template template0 locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8';")
        subprocess.run(['node', 'scripts/db-rebuild.mjs'], check=True, stdout=subprocess.DEVNULL,
                       env={**os.environ, 'PSQL': f'{BIN}/psql', 'DATABASE_URL': URL + 'fv'})
    old = copy('rr_old', 'fv')
    psql(old, FILL)
    i = ids(old)

    # The migration changes no row, and runs twice.
    before = contents(old)
    new = copy('rr_new', old)
    psql(new, file=MIGRATION)
    psql(new, file=MIGRATION)
    after = contents(new)
    after.pop('rubric_deleted_mark')
    check('applying it, twice, changes no row', before == after, differs(before, after))
    one, two = json.loads(bundle(old, i['course'])), json.loads(bundle(new, i['course']))
    check('and no class looks different', one == two, [(k, str(one.get(k))[:200], str(two.get(k))[:200]) for k in one if one[k] != two.get(k)])

    # == The app open now: its delete does what it did ==
    o, n = copy('rr_o', old), copy('rr_n', new)
    for db in (o, n):
        delete_as_open_app(db, i)
    a, b = contents(o, 'rubric', 'criterion', 'criterion_tag', 'criterion_check', 'rubric_tag', 'mark_audit'), \
        contents(n, 'rubric', 'criterion', 'criterion_tag', 'criterion_check', 'rubric_tag', 'mark_audit', 'rubric_deleted_mark')
    check('the open app\'s delete leaves every other table as before the file', a == b, differs(a, b))
    check('and the class it reads is the same, byte for byte', bundle(o, i['course']) == bundle(n, i['course']))
    audit = "select jsonb_agg(to_jsonb(m) - array['id','changed_at'] order by kind, enrollment_id, assessment_id, target_id) from mark_audit m where new_value is null;"
    check('and the same history of marks', psql(o, audit) == psql(n, audit))
    reads = ("select count(*) from rubric where name = 'Lab Rubric';", 'select count(*) from criterion;', 'select count(*) from criterion_tag;',
             'select count(*) from criterion_check;', 'select count(*) from rubric_tag;', f"select * from public.list_rubric_copies(gen_random_uuid());")
    check('and its own reads of the rubric tables the same', all(me(o, q) == me(n, q) for q in reads), [(q, me(o, q), me(n, q)) for q in reads])
    late = [f"select public.upsert_rubric('{i['rubric']}', '{i['course']}', 'Late', '[]');",
            f"select public.upsert_rubric_score('{i['one']}', '{i['live']}', '{i['row']}', 3);",
            f"select public.set_rubric_check('{i['one']}', '{i['live']}', '{i['box']}', true);",
            f"""select public.update_assessment('{i['live']}', '{{"rubric_id": "{i['rubric']}"}}');""",
            f"select public.create_assessment('{i['course']}', 'Late', p_rubric_id => '{i['rubric']}');"]
    said = [[me(db, q, ok=False)[1].split('\n')[0] for q in late] for db in (o, n)]
    check('a late save on the deleted rubric is refused, as before', all('ERROR' in x for both in said for x in both), said)
    print('      before: ' + ' | '.join(x[-90:] for x in said[0]) + '\n      after:  ' + ' | '.join(x[-90:] for x in said[1]))

    # == The fault ==
    for db in (o := copy('rr_o', old), n := copy('rr_n', new)):
        me(db, f"select public.delete_assessment('{i['gone']}', gen_random_uuid(), 0);")
        delete_as_open_app(db, i)
        me(db, f"select public.restore_assessment('{i['gone']}', gen_random_uuid(), 0);")
    kept = marks(old, i['gone'])
    check('the fault, before the file: the restored assessment has no marks', marks(o, i['gone']) == '' and
          psql(o, f"select rubric_id is null from assessment where id = '{i['gone']}';") == 't')
    check('after it: every level, comment and tick is back', marks(n, i['gone']) == kept and kept.count('"value"') == 27)
    check('on its rubric, which is in the class again', me(n, f"select a.rubric_id = r.id from assessment a, rubric r where a.id = '{i['gone']}' and r.name = 'Lab Rubric';") == 't')
    check('and what students were shown is as it was', grades_state(n, i['gone']) == grades_state(old, i['gone']))
    same = contents(new, 'mark_audit', 'grade_return'), contents(n, 'mark_audit', 'grade_return')
    check('and the class is as it was before both deletes', same[0] == same[1] and bundle(n, i['course']) == bundle(new, i['course']), differs(*same))
    states = [psql(db, "select jsonb_agg(to_jsonb(g) - 'updated_at' order by assessment_id, enrollment_id) from grade_return g;") for db in (new, n)]
    check('and every grade is Returned or a draft as it was', states[0] == states[1])

    # == Its own Restore, Delete Forever and the list ==
    n = copy('rr_n', new)
    key = '11111111-1111-4111-8111-111111111111'
    gone = me(n, f"select public.delete_rubric('{i['rubric']}', '{key}', 0); select public.delete_rubric('{i['rubric']}', '{key}', 0);")
    check('a delete sent twice with one key answers the same', gone.split('\n') == ['{"deleted": true}'] * 2, gone)
    row = json.loads(me(n, f"select public.list_deleted_rubrics('{i['course']}');"))[0]
    check('it is in the list for 30 days, needed by nothing', row['name'] == 'Lab Rubric' and row['needed'] is False, row)
    check('and the class says so', json.loads(me(n, f"select public.get_class_bundle('{i['course']}');"))['recently_deleted_rubrics'] == 1)
    me(n, f"select public.restore_rubric('{i['rubric']}', gen_random_uuid(), 0);")
    same = contents(new, 'mark_audit'), contents(n, 'mark_audit')
    check('Restore puts back the rubric, its assessments and every mark', same[0] == same[1], differs(*same))
    check('an old delete landing after a newer restore changes nothing',
          me(n, f"select public.delete_rubric('{i['rubric']}', gen_random_uuid(), 600000);") == '{"deleted": false}')

    n = copy('rr_n', new)
    me(n, f"select public.delete_rubric('{i['rubric']}');")
    me(n, f"""select public.update_assessment('{i['live']}', '{{"rubric_id": "{i['other']}"}}');""")
    me(n, f"select public.upsert_tag_score('{i['one']}', '{i['bare']}', (select id from tag limit 1), 4, 0::smallint);")
    me(n, f"select public.restore_rubric('{i['rubric']}');")
    check('an assessment given another rubric or new levels since keeps them',
          psql(n, f"select string_agg(coalesce(rubric_id::text, 'none'), ',' order by title) from assessment where title in ('Live', 'Bare');") == 'none,' + i['other'])

    # == For good ==
    n = copy('rr_n', new)
    me(n, f"select public.delete_assessment('{i['gone']}');")
    me(n, f"select public.delete_rubric('{i['rubric']}');")
    at = lambda table, x: psql(n, f"select to_json(deleted_at) #>> '{{}}' from {table} where id = '{x}';")
    check('Delete Forever on a rubric an assessment in Recently Deleted needs is refused',
          json.loads(me(n, f"select public.delete_rubric_forever('{i['rubric']}', '{at('rubric', i['rubric'])}');")) == {'deleted': False, 'needed': True})
    mark = me(n, f"select public.upsert_rubric_score('{i['one']}', '{i['gone']}', '{i['row']}', 4, 0::smallint);", ok=False)
    check('a mark made just before both deletes still lands with the assessment', not mark[1], mark)
    psql(n, "update rubric set deleted_at = now() - interval '31 days' where deleted_at is not null;")
    swept = json.loads(psql(n, 'select public.fv_retention_cleanup();'))
    check('the nightly purge keeps it past 30 days while the assessment waits', swept['rubrics_purged'] == 0 and swept['rubrics_purge_error'] is None, swept)
    check('Delete Forever on the assessment', me(n, f"select public.delete_assessment_forever('{i['gone']}', '{at('assessment', i['gone'])}');") == '{"deleted": true}')
    check('then lets the rubric go, that night', json.loads(psql(n, 'select public.fv_retention_cleanup();'))['rubrics_purged'] == 1)
    check('with all it held, and nothing else', psql(n, "select (select count(*) from rubric), (select count(*) from criterion), (select count(*) from rubric_score), (select count(*) from rubric_deleted_mark), (select count(*) from assessment);") == '1|1|0|0|2')
    check('a restore after that says it is gone', me(n, f"select public.restore_rubric('{i['rubric']}');") == '{"gone": true, "restored": false}')
    n = copy('rr_n', new)
    me(n, f"select public.delete_rubric('{i['rubric']}');")
    psql(n, "update rubric set deleted_at = now() - interval '29 days' where deleted_at is not null;")
    check('one deleted 29 days ago stays', json.loads(psql(n, 'select public.fv_retention_cleanup();'))['rubrics_purged'] == 0)
    check('Delete Forever with another time deletes nothing', me(n, f"select public.delete_rubric_forever('{i['rubric']}', now());") == '{"deleted": false}')
    check('with the time in the list it does', me(n, f"select public.delete_rubric_forever('{i['rubric']}', '{at('rubric', i['rubric'])}');") == '{"deleted": true}')

    # == Who may ==
    n = copy('rr_n', new)
    me(n, f"select public.delete_rubric('{i['rubric']}');")
    calls = [f"select public.restore_rubric('{i['rubric']}');", f"select public.delete_rubric('{i['rubric']}');", f"select public.list_deleted_rubrics('{i['course']}');",
             f"select public.delete_rubric_forever('{i['rubric']}', '{at('rubric', i['rubric'])}');", 'select count(*) from rubric_deleted_mark;',
             f"select fv_private.rubric_comes_back('{i['rubric']}', now());"]
    said = [psql(n, as_user(q, None, 'anon'), ok=False)[1] for q in calls]
    check('a visitor can run none of it', all('permission denied' in x for x in said), said)
    said = [''.join(psql(n, as_user(q, OTHER), ok=False)) for q in calls]
    hidden = psql(n, "select count(*) from rubric where deleted_at is not null;")
    check('another teacher reaches nothing', hidden == '1' and all(w in x for w, x in zip(('"gone": true', 'not found', 'not found', 'not found', 'permission denied', ''), said)), said)
    check('nobody can hide or show one by writing the table', me(n, "update rubric set deleted_at = null; select 1;", ok=False)[0] == '1' and
          psql(n, "select count(*) from rubric where deleted_at is not null;") == '1' and
          'row-level security' in me(n, 'update rubric set deleted_at = now();', ok=False)[1])

    # == At once ==
    n = copy('rr_n', new)
    writers = [f"select public.delete_rubric('{i['rubric']}');", f"select public.restore_rubric('{i['rubric']}');",
               f"select public.delete_assessment('{i['gone']}');", f"select public.restore_assessment('{i['gone']}');",
               f"select public.upsert_rubric_score('{i['one']}', '{i['live']}', '{i['row']}', 3);",
               f"select public.set_rubric_check('{i['one']}', '{i['gone']}', '{i['box']}', true);",
               f"""select public.update_assessment('{i['bare']}', '{{"rubric_id": "{i['rubric']}"}}');""",
               f"select public.create_assessment('{i['course']}', 'New', p_rubric_id => '{i['rubric']}');", 'select 1;']
    with ThreadPoolExecutor(8) as pool:
        said = list(pool.map(lambda k: (k % len(writers), me(n, writers[k % len(writers)], ok=False)[1]), range(360)))
    psql(n, 'select public.fv_retention_cleanup();')
    locked = [x for x in said if 'deadlock' in x[1]]
    odd = {x[1].split('\n')[0][-120:] for x in said if x[1] and not any(w in x[1] for w in ('not found', 'foreign key', 'row-level security', 'is not in the rubric', 'deadlock'))}
    check(f'360 deletes, restores and saves, 8 at a time: {len(locked)} deadlocks', not locked, locked[:3])
    check('and only refusals a late save gets', not odd, odd)
    bad = psql(n, """select count(*) from assessment a join rubric r on r.id = a.rubric_id where a.deleted_at is null and r.deleted_at is not null;""")
    check('no assessment in the class is ever left on a deleted rubric', bad == '0', bad)
    me(n, f"select public.restore_rubric('{i['rubric']}'); select public.restore_assessment('{i['gone']}');")
    counts = psql(n, f"select count(*) from rubric_score where assessment_id = '{i['live']}'; select count(*) from rubric_score where assessment_id = '{i['gone']}'; select count(*) from rubric_deleted_mark;")
    check('and no mark is lost', counts.split('\n') == ['27', '27', '0'], counts)

    # == The way back ==
    n = copy('rr_n', new)
    psql(n, file=HERE + 'rubric-recently-deleted-stop.sql')
    psql(n, file=HERE + 'rubric-recently-deleted-stop.sql')
    me(n, f"select public.delete_rubric('{i['rubric']}');")
    check('the fast stop: delete_rubric deletes again', psql(n, f"select count(*) from rubric where id = '{i['rubric']}';") == '0')
    n = copy('rr_n', new)
    me(n, f"select public.delete_rubric('{i['rubric']}');")
    check('the undo refuses while a rubric waits', 'Nothing was changed' in psql(n, file=HERE + 'rubric-recently-deleted-undo.sql', ok=False)[1])
    n = copy('rr_n', new)
    psql(n, file=HERE + 'rubric-recently-deleted-undo.sql')
    proof = subprocess.run([f'{BIN}/pg_dump', '--schema-only', '--no-owner', URL + n], capture_output=True, text=True).stdout
    asked = subprocess.run([f'{BIN}/pg_dump', '--schema-only', '--no-owner', URL + old], capture_output=True, text=True).stdout
    plain = lambda text: sorted(l.rstrip(',') for l in text.split('\n') if not l.startswith(('\\restrict', '\\unrestrict')))
    check('the undo leaves the structure, grants and functions as they were', plain(proof) == plain(asked), set(plain(proof)) ^ set(plain(asked)))
    check('and the rows', contents(n) == before)
    print(f'\n{passed} of {passed + failed} checks pass.')
    sys.exit(failed > 0)


main()
