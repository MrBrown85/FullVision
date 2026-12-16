"""A class's settings settle by the newer change: migrations/2026121607_class_settings_newer_wins.sql (M16) on a
database rebuilt from the repo and proved equal to the baseline, which holds 2026121601
(sections/2026-12-16-class-settings-newer-wins.md). step3_common.py says how the template, the copies and FV_NONSUPER
work.

    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 class_settings_newer_wins.py fingerprints
    PGPORT=<port> PGDATABASE=<db> PG8000_PATH=<dir> python3 class_settings_newer_wins.py

  rule      Two devices changing different settings both stand. An older change to a setting arriving later does not
            beat a newer one, and is no error. The same instant goes to the later arrival. No age (the released app)
            is now. The same key twice is one save. Another teacher is refused.
  floor     A class last saved three days ago, the file applied a day ago: a change made two days ago lands, one made
            four days ago does not, and the same after another setting's save has moved updated_at (the floor is kept
            in setting_changed._floor, never read from updated_at alone). A class saved after the file: its floor is
            the file's time.
  race      Two sessions change different settings of one class at once: both stand, every time.
  apply     The pre-checks; a guard stop; only what the file names changes; no existing row changes; a second run
            does not move the marker; the post-check.
  undo      The fast stop and the full removal, each twice, and the file again after each.
"""
import datetime, json, os, re
from step3_common import *

SPEC = Spec('class-settings-newer-wins', '../2026121607_class_settings_newer_wins.sql', ['update_course'],
            ['public.update_course(uuid,jsonb,uuid)'], ['public.update_course(uuid,jsonb,uuid,bigint)'],
            ['public.fv_idem_check(uuid,text)', 'public.fv_idem_store(uuid,text,jsonb)', 'fv_private.change_time(bigint)'],
            [('fv_private.class_settings_newer_since()', MAY)])
DAY = 24 * HOUR

def U(d, ids, patch, ago=None, key=None, uid=A):
    return d.T('update_course(cast(:c as uuid), cast(:p as jsonb), cast(:k as uuid)%s)' % ('' if ago is None else ', cast(:m as bigint)'),
               uid, c=ids['course'], p=json.dumps(patch), k=key or u4(), **({} if ago is None else {'m': ago}))
def course(d, ids):
    r = d.all('select name, color, description, round_percent, calc_method, setting_changed::text from course where id = :c', c=ids['course'])[0]
    return dict(zip(('name', 'color', 'description', 'round', 'calc', 'sc'), r[:5] + [json.loads(r[5])]))
def aged(d, ids, days, marker_days):
    """The class last saved `days` ago, the file applied `marker_days` ago."""
    d.quietly('course', "update course set updated_at = now() - make_interval(days => %d), setting_changed = '{}' where id = :c" % days, c=ids['course'])
    d.run("update fv_newer_wins_marker set applied_at = now() - make_interval(days => %d) where name = 'course_settings'" % marker_days)

def scen_rule():
    d = Copy(SPEC, 'rule', with_file=True)
    aged(d, d.a, 30, 20)
    U(d, d.a, {'color': '#111111'}, ago=2 * HOUR)        # the phone, two hours ago
    U(d, d.a, {'description': 'From the laptop'}, ago=3 * HOUR)   # the laptop, three hours ago, arriving later
    c = course(d, d.a)
    ok('rule: two devices changing different settings both stand', c['color'] == '#111111' and c['description'] == 'From the laptop', c)
    ok('rule: each setting keeps its own time, as UTC text, beside the floor',
       set(c['sc']) == {'color', 'description', '_floor'} and all(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z', v) for v in c['sc'].values()), c['sc'])
    n = d.idem()
    e = refused(lambda: U(d, d.a, {'color': '#222222', 'round_percent': True}, ago=5 * HOUR))
    c2 = course(d, d.a)
    ok('rule: an older change to a setting arriving later does not beat the newer one, and is no error', e is None and c2['color'] == '#111111', (e, c2))
    ok('rule: the other setting in the same save lands, and the answer is stored under its key', c2['round'] is True and d.idem() == n + 1, c2)
    ok('rule: the kept time is the newer change\'s', c2['sc']['color'] == c['sc']['color'])
    U(d, d.a, {'color': '#333333'}, ago=1 * HOUR)
    ok('rule: a newer change lands', course(d, d.a)['color'] == '#333333')
    d.run("update course set setting_changed = setting_changed || jsonb_build_object('color', to_char((now() + interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')) where id = :c", c=d.a['course'])
    U(d, d.a, {'color': '#444444'})
    ok('rule: a held time in the future refuses even a change made now', course(d, d.a)['color'] == '#333333')
    d.run("update course set setting_changed = setting_changed - 'color' where id = :c", c=d.a['course'])
    U(d, d.a, {'color': '#555555'})
    ok('rule: no age (the released app) counts as made now', course(d, d.a)['color'] == '#555555')
    k = u4(); U(d, d.a, {'description': 'Once'}, ago=0, key=k); U(d, d.a, {'description': 'Twice'}, ago=0, key=k)
    ok('rule: the same key twice is one save', course(d, d.a)['description'] == 'Once')
    before = course(d, d.a)
    U(d, d.a, {'name': None, 'calc_method': None}, ago=0)
    U(d, d.a, {'calc_method': 'average'}, ago=1 * HOUR)
    c = course(d, d.a)
    ok('rule: a null for a setting that cannot be emptied keeps it and is not counted as a change', c['name'] == before['name'] and c['calc'] == 'average' and 'name' not in c['sc'], c)
    e = refused(lambda: U(d, d.a, {'color': '#000000'}, ago=0, uid=B))
    ok('rule: another teacher is refused (course not found), nothing changed', e is not None and e[0] == 'P0002' and course(d, d.a)['color'] == '#555555', e)
    e = refused(lambda: U(d, d.a, {'grading_system': 'nonsense'}, ago=0))
    ok('rule: a value the table refuses is still refused, and its time is not kept', e is not None and 'grading_system' not in course(d, d.a)['sc'], e)
    d.close()

def scen_floor():
    d = Copy(SPEC, 'floor', with_file=True)
    aged(d, d.a, 3, 1)                                    # last saved "Friday", the file applied "Sunday"
    U(d, d.a, {'color': '#aaaaaa'}, ago=4 * DAY)
    ok('floor: a change made four days ago does not beat a class saved three days ago', course(d, d.a)['color'] != '#aaaaaa')
    aged(d, d.a, 3, 1)
    U(d, d.a, {'round_percent': True}, ago=0)             # any other setting moves updated_at to now
    c = course(d, d.a)
    fl = datetime.datetime.strptime(c['sc']['_floor'], '%Y-%m-%dT%H:%M:%S.%fZ')
    ok('floor: the first write after the file keeps the floor (updated_at before that write) in setting_changed._floor',
       abs((datetime.datetime.now(datetime.UTC).replace(tzinfo=None) - fl).total_seconds() - 3 * 86400) < 60, c['sc'])
    U(d, d.a, {'color': '#bbbbbb'}, ago=2 * DAY)
    ok('floor: so a change made two days ago to another setting still lands (never updated_at alone)', course(d, d.a)['color'] == '#bbbbbb')
    U(d, d.a, {'description': 'Four days old'}, ago=4 * DAY)
    ok('floor: and one made four days ago does not', course(d, d.a)['description'] != 'Four days old')
    ok('floor: the floor is written once and not moved', course(d, d.a)['sc']['_floor'] == c['sc']['_floor'])
    aged(d, d.b, 0, 1)                                    # a class saved after the file: its floor is the file's time
    U(d, d.b, {'color': '#cccccc'}, ago=2 * DAY, uid=B)
    ok('floor: a class saved after the file refuses a change older than the file', course(d, d.b)['color'] != '#cccccc')
    U(d, d.b, {'color': '#dddddd'}, ago=12 * HOUR, uid=B)
    ok('floor: and takes one made after the file but before its last save (the least of the two)', course(d, d.b)['color'] == '#dddddd')
    d.close()

def scen_race():
    runs = int(os.environ.get('FV_RACE_RUNS', '200'))
    d = Copy(SPEC, 'race', with_file=True)
    sql = 'update_course(cast(:c as uuid), cast(:p as jsonb), cast(:k as uuid), cast(:m as bigint))'
    bad = []
    for i in range(runs):
        s1, s2 = Raw(d), Raw(d)
        out = together(lambda: s1.T(sql, c=d.a['course'], p=json.dumps({'color': '#%06d' % i}), k=u4(), m=5),
                       lambda: s2.T(sql, c=d.a['course'], p=json.dumps({'description': 'run %d' % i}), k=u4(), m=7))
        c = course(d, d.a)
        if out != [None, None] or c['color'] != '#%06d' % i or c['description'] != 'run %d' % i: bad.append((i, out, c))
        s1.c.close(); s2.c.close()
    ok('race: two sessions changing different settings of one class at once, %d times: both stand' % runs, bad == [], bad[:3])
    d.close()

def scen_apply():
    d = Copy(SPEC, 'apply')
    defn = d.one('select pg_get_functiondef(to_regprocedure(:s))', s=SPEC.old[0])
    SPEC.check_apply(d, named=('.update_course(', 'class_settings_newer_since', 'setting_changed', 'fv_newer_wins_marker'),
                     columns_empty="select count(*) from course where setting_changed <> '{}'",
                     guard_stops=[('update_course changed', defn.replace('begin\n', 'begin\n    -- changed\n', 1), defn),
                                  ("2026121601's clock changed", "comment on function fv_private.change_time(bigint) is null; create or replace function fv_private.change_time(p_made_ms_ago bigint) returns timestamptz language sql set search_path to 'pg_catalog', 'pg_temp' as $f$ select now() $f$",
                                   d.one("select pg_get_functiondef('fv_private.change_time(bigint)'::regprocedure)"))],
                     adds_rows_to=('public.fv_newer_wins_marker',))
    t = d.one("select applied_at::text from fv_newer_wins_marker where name = 'course_settings'")
    d.file(SPEC.file)
    ok('apply: a second run does not move the marker, and the first row is untouched',
       d.one("select applied_at::text from fv_newer_wins_marker where name = 'course_settings'") == t and d.one('select count(*) from fv_newer_wins_marker') == 2)
    d.close()

def scen_undo():
    def use_new(d): U(d, d.a, {'color': '#123456'}, ago=HOUR)
    def use_old(d, which):
        d.T("update_course(cast(:c as uuid), cast(:p as jsonb), cast(:k as uuid))", c=d.a['course'], p='{"color": "#654321"}', k=u4())
        ok("%s: the released app's call works after it" % which, d.one('select color from course where id = :c', c=d.a['course']) == '#654321')
        e = refused(lambda: U(d, d.a, {'color': '#000000'}, ago=5))
        ok('%s: a call with an age is refused as a missing function (42883), which the app sends again without it' % which, e is not None and e[0] == '42883', e)
        ok('%s: the marker\'s first row stays' % which, d.one("select count(*) from fv_newer_wins_marker where name = 'term_rating'") == 1)
    SPEC.check_undo(use_new, use_old)

SCENARIOS = {'rule': scen_rule, 'floor': scen_floor, 'race': scen_race, 'apply': scen_apply, 'undo': scen_undo}
if __name__ == '__main__': main(SCENARIOS, SPEC)
