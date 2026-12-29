// What a teacher changes in today's app after their class moved, as the phone app will for a while: the new side gets it, and
// the copy back never puts the old over it. Changed on both sides, the newer stands. Deleted on either, it stays deleted.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

const TEACHER = '00000000-0000-4000-8000-00000000000a';
let [stop, classId, student, work, bulletin, page] = [() => {}, '', '', '', '', ''];

before(async () => {
  stop = makeBoth();
  [classId] = await makeClasses();
  await ask(`select fv_move.move('${classId}')`);
  await keep();
  [student, work, bulletin, page] = (
    await ask(`select concat_ws(' ', (select id from public.enrollment where course_id = '${classId}' and withdrawn_at is null order by id limit 1),
      (select id from public.assessment where course_id = '${classId}' and deleted_at is null and score_mode = 'points' order by id limit 1),
      (select id from public.bulletin where course_id = '${classId}' and posted_at is not null limit 1),
      (select f.id from public.submission_file f join public.submission s on s.id = f.submission_id where s.course_id = '${classId}' and s.state = 'sent' order by f.id limit 1))`)
  ).split(' ');
});
after(() => stop());

/** By the clock. Whatever went wrong fails the test. */
async function keep(isWhole = false) {
  if (isWhole) await ask('update fv_move.watch set looked_at = null');
  await ask('call fv_move.keep_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
}
const onToday = call => askAs(TEACHER, `select public.${call}`);
async function onNew(edits, inClass = classId) {
  const change = quoted(JSON.stringify([{ id: randomUUID(), age: 0, edits }]));
  const said = JSON.parse(
    await askAs(TEACHER, `select public.exchange('${randomUUID()}', '${inClass}', null, ${change}::jsonb)`),
  );
  assert.equal(said.outcomes[0].is, 'done', JSON.stringify(said.outcomes));
}
const observed = words =>
  onToday(
    `create_observation('${classId}', '${words}', null, null, null, array['${student}']::uuid[], null, null, gen_random_uuid())`,
  );
const reworded = (id, words) => onToday(`update_observation('${id}', '{"body": "${words}"}', null, null, null)`);
/** What each side says, today's first. Nothing: it is not there, or deleted. */
const sides = async (today, id, now, column) =>
  (
    await ask(`select coalesce((select to_jsonb(t) ->> '${column[0]}' from public.${today} t where id = '${id}'), 'gone') || ' | '
      || coalesce((select to_jsonb(n) ->> '${column[1]}' from fv.${now} n where id = '${id}' and gone_at is null), 'gone')`)
  ).split(' | ');
const observation = id => sides('observation', id, 'observation', ['body', 'words']);

test('an observation, a piece of work, a bulletin and a page changed in today’s app are changed on both sides, and stay so', async () => {
  const id = await observed('First words');
  await keep();
  await reworded(id, 'Said again');
  await onToday(`update_assessment('${work}', '{"title": "Renamed", "due_date": "2027-02-03"}', null)`);
  await keep();
  // Each of these alone: no other save tells the class of it.
  await onToday(`edit_bulletin('${bulletin}', '{"body": "Room 12 instead"}', gen_random_uuid())`);
  await keep();
  await onToday(`rotate_submission_page('${page}', 180, gen_random_uuid())`);
  await keep();
  const all = async () => [
    await observation(id),
    await sides('assessment', work, 'assessment', ['title', 'title']),
    await sides('assessment', work, 'assessment', ['due_date', 'due']),
    await sides('bulletin', bulletin, 'bulletin', ['body', 'words']),
    await sides('submission_file', page, 'file', ['rotation', 'rotation']),
  ];
  const both = ['Said again', 'Renamed', '2027-02-03', 'Room 12 instead', '180'].map(each => [each, each]);
  assert.deepEqual(await all(), both);
  await keep(true);
  assert.deepEqual(await all(), both);
});

test('changed on both sides before the clock comes round, the newer stands, and the rest of each is kept', async () => {
  const [one, two] = [await observed('One'), await observed('Two')];
  await keep();
  await reworded(one, 'Older, on today’s');
  await onNew([{ thing: 'observation', id: one, part: 'words', put: 'Newer, on the new' }]);
  await onNew([
    { thing: 'observation', id: two, part: 'words', put: 'Older, on the new' },
    { thing: 'observation', id: two, part: 'type', put: 'strength' },
  ]);
  await reworded(two, 'Newer, on today’s');
  await keep();
  assert.deepEqual(await observation(one), ['Newer, on the new', 'Newer, on the new']);
  assert.deepEqual(await observation(two), ['Newer, on today’s', 'Newer, on today’s']);
  assert.deepEqual(await sides('observation', two, 'observation', ['sentiment', 'type']), ['strength', 'strength']);
});

test('deleted on one side it goes from both, and a change waiting on the other does not bring it back', async () => {
  const [onTodays, onTheNew] = [await observed('Deleted on today’s'), await observed('Deleted on the new')];
  await onToday(
    `post_bulletin('${classId}', '{"kind": "announcement", "body": "By itself"}', null, gen_random_uuid())`,
  );
  await keep();
  const posted = await ask(`select id from fv.bulletin where class_id = '${classId}' and words = 'By itself'`);
  assert.notEqual(posted, '', 'a bulletin posted by itself came over');
  await onToday(`delete_observation('${onTodays}')`);
  await onToday(`delete_bulletin('${posted}', gen_random_uuid())`);
  await reworded(onTheNew, 'Changed as it went');
  await onNew([{ thing: 'observation', id: onTheNew, part: 'here', put: false }]);
  await keep();
  await keep(true);
  const gone = ['gone', 'gone'];
  assert.deepEqual([await observation(onTodays), await observation(onTheNew)], [gone, gone]);
  assert.deepEqual(await sides('bulletin', posted, 'bulletin', ['body', 'words']), gone);
});

test('a phone that has the class open is given what was made in the new app, and is not sent for its own saves', async () => {
  const load = async version =>
    JSON.parse(await askAs(TEACHER, `select public.get_class_bundle('${classId}', ${version})`));
  const id = await observed('Seen on the phone');
  await keep();
  // The phone's own save was the last one there.
  await ask(`update public.course_sync_cursor set last_client = 'this phone' where course_id = '${classId}'`);
  const { version } = await load(null);
  await onNew([{ thing: 'observation', id, part: 'words', put: 'Said in the new app' }]);
  await keep();
  const given = await load(version);
  assert.match(JSON.stringify(given), /Said in the new app/);
  assert.equal(await ask(`select last_client from public.course_sync_cursor where course_id = '${classId}'`), '');
  await reworded(id, 'Said on the phone');
  const own = await load(null);
  await keep();
  assert.equal((await load(null)).version, own.version);
});

test('a photo waiting to be copied holds back only itself: marks and comments cross, and none is lost', async () => {
  const [marked, essay] = (
    await ask(`select concat_ws(' ', (select file_id from public.markup where course_id = '${classId}' and jsonb_array_length(working->'marks') > 0 limit 1),
      (select w.submission_id from public.writing_comments w join public.submission s on s.id = w.submission_id where s.course_id = '${classId}' limit 1))`)
  ).split(' ');
  const [photo, id] = [randomUUID(), await observed('While it waits')];
  await ask(`insert into public.submission_file select (jsonb_populate_record(f, jsonb_build_object('id', '${photo}', 'page', 90,
    'path', '${classId}/${photo}.jpg', 'thumb_path', '${classId}/${photo}-thumb.jpg'))).* from public.submission_file f where f.id = '${marked}'`);
  const add = (table, key, home, list) =>
    ask(`update public.${table} set working = jsonb_set(working, '{${list}}', (working->'${list}') || (working->'${list}'->0 || '{"id": "added"}')),
      working_rev = working_rev + 1, working_at = now() where ${key} = '${home}'`);
  await add('markup', 'file_id', marked, 'marks');
  await add('writing_comments', 'submission_id', essay, 'comments');
  const counts = async () =>
    JSON.parse(
      await ask(`select jsonb_build_object(
        'page', array[(select jsonb_array_length(working->'marks') from public.markup where file_id = '${marked}'),
                      (select count(*) from fv.markup where file_id = '${marked}' and gone_at is null)],
        'writing', array[(select jsonb_array_length(working->'comments') from public.writing_comments where submission_id = '${essay}'),
                         (select count(*) from fv.markup where handin_id = '${essay}' and file_id is null and gone_at is null and not put ? 'at')],
        'photo', array[(select count(*) from public.submission_file where id = '${photo}'), (select count(*) from fv.file where id = '${photo}')])`),
    );
  const { page: onPage, writing } = await counts();
  const all = { page: [onPage[0], onPage[0]], writing: [writing[0], writing[0]] };
  assert.ok(onPage[0] > onPage[1] && writing[0] > writing[1]);
  await keep();
  assert.deepEqual(await counts(), { ...all, photo: [1, 0] });
  assert.deepEqual(await observation(id), ['While it waits', 'While it waits']);
  await ask(`insert into fv_move.stored (bucket, path, bytes, sha256)
    select bucket, path, 100, sha256 from fv_move.to_copy('${classId}') on conflict do nothing`);
  await keep(true);
  assert.deepEqual(await counts(), { ...all, photo: [1, 1] });
});
