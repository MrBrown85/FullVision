"""A class's categories carry a version: migrations/2026121607_categories_version.sql (M15) on a database rebuilt from
the repo and proved equal to the baseline (sections/2026-12-16-categories-version.md). step3_common.py says how the
template, the copies and FV_NONSUPER work.

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 categories_version.py fingerprints   write the md5 lists
    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 categories_version.py                every scenario
    FV_RACE_RUNS=<n>   how many times scenario race runs each pair (default 200)

  version   The version rises by exactly one for a save that deletes two rows, inserts one and updates three; by one
            for each other writer (reorder_categories, upsert_category, delete_category, a direct write); by one for
            an accepted save that changes nothing; course.updated_at never moves; a class being deleted is no error.
  stale     A stale version is refused (PT409) and changes nothing; no version saves as today and still raises the
            version (the released app); the right version saves; the same key twice is one save, one answer, one
            step. reorder_categories the same, and it refuses another class's ids and another teacher.
  race      Two sessions save over the same version at once: exactly one wins, the other is refused, never both,
            never a deadlock. A category save beside a score write and a student's questionnaire answer in the same
            class: no deadlock.
  apply     The pre-checks return no rows; a guard stops with nothing changed; only what the file names changes; no
            existing row changes; a second run changes nothing; the post-check.
  undo      The fast stop and the full removal, each twice, and the file again after each.
"""
import json, os
from step3_common import *

SPEC = Spec('categories-version', '../2026121607_categories_version.sql', ['save_categories', 'reorder_categories'],
            ['public.save_categories(uuid,jsonb)', 'public.reorder_categories(uuid[])'],
            ['public.save_categories(uuid,jsonb,bigint,uuid)', 'public.reorder_categories(uuid[],bigint,uuid)'],
            ['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'public.get_class_bundle(uuid,bigint)'],
            [('fv_private.bump_categories_version()', '')],
            tested=['public.upsert_category(uuid,uuid,text,numeric,integer,uuid)', 'public.delete_category(uuid)',
                    'public.upsert_score(uuid,uuid,numeric,smallint,numeric)', 'student_submit.answer(text,uuid,uuid,jsonb,text)'])

def cats(d, ids):
    return d.all('select id::text, name, weight::float, display_order from category where course_id = :c order by display_order, name', c=ids['course'])
def ver(d, ids): return d.one('select categories_version from course where id = :c', c=ids['course'])
def save(d, ids, rows, version=None, key=None, uid=A):
    extra = ('' if version is None else ', p_if_version => cast(:v as bigint)') + ('' if key is None else ', p_idempotency_key => cast(:k as uuid)')
    kw = dict(({'v': version} if version is not None else {}), **({'k': key} if key is not None else {}))
    return d.T('save_categories(p_course_id => cast(:c as uuid), p_categories => cast(:r as jsonb)%s)' % extra, uid, c=ids['course'], r=json.dumps(rows), **kw)
def six(d, ids):
    """The class with six categories no assessment uses, and nothing else."""
    d.run('update assessment set category_id = null where course_id = :c', c=ids['course'])
    save(d, ids, [{'name': n, 'weight': w} for n, w in (('One', 20), ('Two', 20), ('Three', 20), ('Four', 20), ('Five', 10), ('Six', 10))])
    return cats(d, ids)

def scen_version():
    d = Copy(SPEC, 'version', with_file=True)
    ok('version: every class starts at 0', d.one('select count(*) from course where categories_version <> 0') == 0)
    made = d.one('select updated_at::text from course where id = :c', c=d.a['course'])
    rows = six(d, d.a); v = ver(d, d.a)
    ok('version: the bundle answers the class row with its version',
       json.loads(d.T('get_class_bundle(cast(:c as uuid))::text', c=d.a['course']))['gradebook']['course']['categories_version'] == v, v)
    keep = [{'id': r[0], 'name': r[1] + '!', 'weight': 25 if i < 2 else 20 if i == 2 else 10} for i, r in enumerate(rows[:4])]
    save(d, d.a, keep[:3] + [{'name': 'New', 'weight': 30}])
    ok('version: a save that deletes two rows, inserts one and updates three raises it by exactly one', ver(d, d.a) == v + 1 and len(cats(d, d.a)) == 4, (v, ver(d, d.a)))
    now = cats(d, d.a); v = ver(d, d.a)
    save(d, d.a, [{'id': r[0], 'name': r[1], 'weight': r[2]} for r in now], version=v)
    ok('version: an accepted save that changes nothing raises it by exactly one', ver(d, d.a) == v + 1 and cats(d, d.a) == now, ver(d, d.a))
    d.T('reorder_categories(cast(:i as uuid[]))', i='{' + ','.join(r[0] for r in reversed(now)) + '}')
    ok('version: reorder_categories raises it by one', ver(d, d.a) == v + 2 and [r[0] for r in cats(d, d.a)] == [r[0] for r in reversed(now)])
    d.T("upsert_category(cast(:i as uuid), cast(:c as uuid), 'Renamed', 25, 0)", i=now[0][0], c=d.a['course'])
    ok('version: upsert_category raises it by one, through the trigger', ver(d, d.a) == v + 3)
    d.run('begin'); d.run("update category set weight = weight where course_id = :c", c=d.a['course'])
    d.run("update category set name = name where course_id = :c", c=d.a['course']); d.run('commit')
    ok('version: two statements over every row in one transaction raise it by one', ver(d, d.a) == v + 4, ver(d, d.a))
    d.T('save_categories(cast(:c as uuid), cast(:r as jsonb))', c=d.a['course'], r='[]')
    ok('version: a save of no categories deletes them all and raises it by one', ver(d, d.a) == v + 5 and cats(d, d.a) == [])
    ok('version: none of it moved course.updated_at', d.one('select updated_at::text from course where id = :c', c=d.a['course']) == made)
    ok('version: another teacher\'s class did not move', ver(d, d.b) <= 1, ver(d, d.b))
    e = refused(lambda: d.run('delete from course where id = :c', c=d.b['course']))
    ok('version: a class deleted with its categories is no error', e is None, e)
    d.close()

def scen_stale():
    d = Copy(SPEC, 'stale', with_file=True)
    rows = six(d, d.a); v = ver(d, d.a); body = [{'id': r[0], 'name': r[1], 'weight': r[2]} for r in rows]
    changed = [dict(b, name=b['name'] + ' changed') for b in body]
    e = refused(lambda: save(d, d.a, changed, version=v - 1))
    ok('stale: a save over an older version is refused with PT409', e is not None and e[0] == 'PT409' and 'changed on another device' in e[1], e)
    ok('stale: and changes nothing', cats(d, d.a) == rows and ver(d, d.a) == v)
    save(d, d.a, changed)
    ok('stale: a save with no version (the released app) saves as today and still raises the version', cats(d, d.a)[0][1].endswith('changed') and ver(d, d.a) == v + 1)
    k = u4(); n = d.idem()
    a1 = save(d, d.a, body, version=v + 1, key=k)
    a2 = save(d, d.a, changed, version=v + 1, key=k)
    ok('stale: the right version saves', cats(d, d.a) == rows and ver(d, d.a) == v + 2, ver(d, d.a))
    ok('stale: the same key twice is one save, the same answer, one step', a1 == a2 and d.idem() == n + 1 and cats(d, d.a) == rows and ver(d, d.a) == v + 2, (a1, a2))
    e = refused(lambda: save(d, d.a, body[:5], version=v + 2))
    ok('stale: a save the server refuses for its weights raises nothing', e is not None and e[0] == '23514' and ver(d, d.a) == v + 2, e)
    e = refused(lambda: save(d, d.a, body, version=v + 2, uid=B))
    ok('stale: another teacher is refused (course not found)', e is not None and e[0] == 'P0002', e)
    ids = '{' + ','.join(r[0] for r in reversed(rows)) + '}'
    e = refused(lambda: d.T('reorder_categories(cast(:i as uuid[]), 0)', i=ids))
    ok('stale: reorder_categories over an older version is refused with PT409, nothing moved', e is not None and e[0] == 'PT409' and cats(d, d.a) == rows, e)
    k = u4()
    for _ in (1, 2): d.T('reorder_categories(cast(:i as uuid[]), cast(:v as bigint), cast(:k as uuid))', i=ids, v=v + 2, k=k)
    ok('stale: with the right version it reorders; the same key twice is one step', [r[0] for r in cats(d, d.a)] == [r[0] for r in reversed(rows)] and ver(d, d.a) == v + 3)
    other = d.one('select id::text from category where course_id = :c limit 1', c=d.b['course'])
    e = refused(lambda: d.T('reorder_categories(cast(:i as uuid[]))', i='{%s,%s}' % (rows[0][0], other)))
    ok("stale: reorder_categories refuses another class's id", e is not None and e[0] == 'P0002', e)
    e = refused(lambda: d.T('reorder_categories(cast(:i as uuid[]))', B, i=ids))
    ok('stale: and another teacher', e is not None and e[0] == 'P0002' and ver(d, d.a) == v + 3, e)
    ok('stale: a visitor may run neither', not d.one("select has_function_privilege('anon', 'public.save_categories(uuid,jsonb,bigint,uuid)', 'execute') "
                                                      "or has_function_privilege('anon', 'public.reorder_categories(uuid[],bigint,uuid)', 'execute')"))
    d.close()

def scen_race():
    runs = int(os.environ.get('FV_RACE_RUNS', '200'))
    d = Copy(SPEC, 'race', with_file=True)
    rows = six(d, d.a); body = [{'id': r[0], 'name': r[1], 'weight': r[2]} for r in rows]
    sql = 'save_categories(cast(:c as uuid), cast(:r as jsonb), cast(:v as bigint), cast(:k as uuid))'
    bad = []
    for i in range(runs):
        v = ver(d, d.a); s1, s2 = Raw(d), Raw(d)
        out = together(*[(lambda s=s, n=n: s.T(sql, c=d.a['course'], r=json.dumps([dict(b, name='%s %d%s' % (b['name'][:5], i, n)) for b in body]), v=v, k=u4()))
                         for s, n in ((s1, 'a'), (s2, 'b'))])
        won = [o for o in out if o is None]; lost = [o for o in out if o is not None]
        names = {r[1][-1] for r in cats(d, d.a)}
        if not (len(won) == 1 and len(lost) == 1 and lost[0][0] == 'PT409' and len(names) == 1 and ver(d, d.a) == v + 1): bad.append((i, out, names))
        s1.c.close(); s2.c.close()
    ok('race: two saves over the same version at once, %d times: exactly one wins, the other gets PT409, one list, one step' % runs, bad == [], bad[:3])
    # A category save beside a score write and a student's questionnaire answer, same class.
    import newer_change_wins as m9
    tok, qn, sq, core = m9.student_world(d)
    cores = d.all('select core_ids from question where id = :q', q=sq)[0][0]
    pts = d.one("select id::text from assessment where course_id = :c and score_mode = 'points' limit 1", c=d.a['course'])
    errs = []
    for i in range(runs):
        d.run('delete from response where questionnaire_id = :q', q=qn); d.run('delete from student_submit.write_log')
        s1, s2 = Raw(d), Raw(d); c3 = d.other(); c3.run('set role service_role')
        out = together(
            lambda: s1.T(sql.replace(', cast(:v as bigint), cast(:k as uuid)', ''), c=d.a['course'], r=json.dumps([dict(b, name='%s r%d' % (b['name'][:5], i)) for b in body])),
            lambda: s2.T('upsert_score(cast(:e as uuid), cast(:a as uuid), cast(:n as numeric))', e=d.a['enrollment'], a=pts, n=i % 5),
            lambda: c3.run("select student_submit.answer(:t, cast(:e as uuid), cast(:q as uuid), cast(:a as jsonb), 'ip-1')", t=tok, e=d.a['enrollment'], q=qn,
                           a=json.dumps({sq: {'levels': {c: 2 for c in cores}}})))
        errs += [o for o in out if o is not None]
        for c in (s1.c, s2.c, c3): c.close()
    ok('race: a category save, a score write and a student\'s answer in one class at once, %d times: no deadlock, none refused' % runs, errs == [], errs[:3])
    d.close()

def scen_apply():
    d = Copy(SPEC, 'apply')
    defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=SPEC.old[0])
    SPEC.check_apply(d, named=('.save_categories(', '.reorder_categories(', 'bump_categories_version', 'categories_version', 'category_list_version'),
                     columns_empty='select count(*) from course where categories_version <> 0 or categories_version_xact is not null',
                     guard_stops=[('save_categories changed', defn.replace('begin\n', 'begin\n    -- changed\n', 1), defn),
                                  ('a visitor allowed to run reorder_categories', 'grant execute on function public.reorder_categories(uuid[]) to anon',
                                   'revoke execute on function public.reorder_categories(uuid[]) from anon')])
    d.close()

def scen_undo():
    def use_new(d):
        rows = six(d, d.a); save(d, d.a, [{'id': r[0], 'name': r[1], 'weight': r[2]} for r in rows], version=ver(d, d.a), key=u4())
    def use_old(d, which):
        rows = cats(d, d.a); save(d, d.a, [{'id': r[0], 'name': r[1] + ' after', 'weight': r[2]} for r in rows])
        d.T('reorder_categories(cast(:i as uuid[]))', i='{' + ','.join(r[0] for r in rows) + '}')
        ok("%s: the released app's calls work after it" % which, all(r[1].endswith(' after') for r in cats(d, d.a)))
        e = refused(lambda: save(d, d.a, [], version=0))
        ok('%s: a call with a version is refused as a missing function (42883)' % which, e is not None and e[0] == '42883', e)
    SPEC.check_undo(use_new, use_old)

SCENARIOS = {'version': scen_version, 'stale': scen_stale, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo}
if __name__ == '__main__': main(SCENARIOS, SPEC)
