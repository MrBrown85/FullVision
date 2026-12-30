// The clock is stopped, and an old app sends today's tables the work it had waiting. It is brought over, one way: it lands
// once, nothing that was changed or deleted on the new side since is touched, what is left is noted, and today's side stays as it is.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { begin, full, keep, onNew, TEACHER, wide } from './deleting.mjs';

let stop = () => {};
/** In the class with something of everything: work, in order, and students. */
let [work, students, notes] = [[], [], []];

const rows = async sql => JSON.parse(await ask(`select coalesce(jsonb_agg(x), '[]') from (${sql}) x`));
const ids = async sql => (await rows(sql)).map(row => row.id);
/** The job, once. Whatever went wrong fails the test. FV_BRING: another way to do it, to see a test fail. */
const late = async () => {
  await ask(process.env.FV_BRING ? `select fv_move.late('${full}')` : 'call fv_move.late_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
};
const onToday = call => askAs(TEACHER, `select public.${call}`);

before(async () => {
  stop = await begin();
  work =
    await ids(`select a.id from fv.assessment a where a.class_id = '${full}' and a.gone_at is null and not a.is_draft
    order by a.position, a.id`);
  students = await ids(
    `select id from fv.student where class_id = '${full}' and gone_at is null order by position, id`,
  );
  notes = await ids(`select id from fv.observation where class_id = '${full}' and gone_at is null order by id`);
  await late();
});
after(() => stop());

/** Every row of the class on the new side, by what is in it: not its number, nor which change it came with. */
const newSide = async () => {
  const tables = (
    await ask(`select string_agg(c.table_name, ' ' order by c.table_name) from information_schema.columns c
      join information_schema.tables t using (table_schema, table_name) where c.table_schema = 'fv' and c.column_name = 'class_id'
      and t.table_type = 'BASE TABLE' and c.table_name not in ('change', 'field_line', 'mark_line', 'class_log')`)
  ).split(' ');
  const held = {};
  for (const table of tables)
    for (const { row } of await rows(
      `select to_jsonb(k) - 'number' - 'change_id' - 'pages' as row from fv.${table} k where class_id = '${full}'`,
    )) {
      const {
        id,
        student_id,
        assessment_id,
        part,
        criterion_id,
        competency_id,
        checkbox_id,
        period,
        try_id,
        question_id,
      } = row;
      const key = [
        id,
        student_id,
        assessment_id,
        part,
        criterion_id,
        competency_id,
        checkbox_id,
        period,
        try_id,
        question_id,
      ];
      held[[table, ...(id ? [id] : [...key, row.bulletin_id].filter(Boolean))].join(' ')] = JSON.stringify(row);
    }
  return held;
};
const changed = (was, now) =>
  [...new Set([...Object.keys(was), ...Object.keys(now)])]
    .filter(key => was[key] !== now[key])
    .map(key => `${was[key] ? (now[key] ? 'changed' : 'GONE') : 'new'} ${key}`)
    .sort();
/** Today's side, each table by what is in it. */
const todaysSide = () =>
  ask(`select string_agg(c.oid::regclass || ' ' || md5(coalesce((xpath('/row/n/text()', query_to_xml(format(
      'select string_agg(md5(t::text), '''' order by md5(t::text)) as n from %s t', c.oid::regclass), false, true, '')))[1]::text, '')), chr(10) order by c.oid::regclass::text)
    from pg_class c where c.relkind = 'r' and c.relnamespace::regnamespace::text in ('public', 'fv_private', 'student_submit')`);
const left = async () =>
  (
    await rows(
      `select thing || ' ' || id || ' ' || part || ': ' || why as id from fv_move.left_there where done_at is null`,
    )
  )
    .map(row => row.id)
    .sort();

test('a comment that waited is brought over, and nothing else that happened since on the new side is undone', async () => {
  const change = (thing, id, part, put) => onNew([{ thing, id, part, put }]);
  await change('assessment', work[0], 'title', 'Renamed in the new app');
  await change('assessment', work.at(-1), 'here', false);
  await change('observation', notes[0], 'here', false);
  await onNew([{ student: students[0], work: work[0], part: 'comment', put: 'Written in the new app' }]);
  // A student hands in what they were writing, as the page's server does it.
  assert.notEqual(await ask(`select count(*) from fv.draft where class_id = '${full}'`), '0');
  await ask(`delete from fv.draft where class_id = '${full}'`);
  const was = await newSide();
  await onToday(`save_score_comment('${students[0]}', '${work[1]}', 'It waited', p_made_ms_ago => 25200000)`);
  const today = await todaysSide();
  await late();
  assert.deepEqual(changed(was, await newSide()), [`new mark_part ${students[0]} ${work[1]} comment`]);
  assert.equal(await todaysSide(), today);
});

test('a title that waited never covers one typed in the new app since, and is noted', async () => {
  await onNew([{ thing: 'assessment', id: work[1], part: 'title', put: 'Typed in the new app' }]);
  await onToday(`update_assessment('${work[1]}', '{"title": "Typed hours before", "due_date": "2027-03-04"}', null)`);
  await late();
  assert.equal(
    await ask(`select title || ' ' || due from fv.assessment where id = '${work[1]}'`),
    'Typed in the new app 2027-03-04',
  );
  assert.deepEqual(await left(), [`assessment ${work[1]} title: changed here since`]);
});
