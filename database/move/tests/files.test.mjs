// A class's stored files, copied before it moves: each is there just as it was, or the class does not move.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { copyFiles, copyFilesBack, supabase } from '../../../scripts/copy-class-files.mjs';
import { openChanges } from '../../../layer/changes.ts';
import { openFiles } from '../../../layer/files.ts';
import { openHandins } from '../../../layer/handins.ts';
import { openHandouts } from '../../../layer/handouts.ts';
import { memoryStore } from '../../../layer/memory-store.ts';
import { openTeams } from '../../../layer/teams.ts';
import { openThings } from '../../../layer/things.ts';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { makeBoth, makeClasses } from './both.mjs';

const KEY = 'a-made-up-key';
const files = new Map(); // "bucket/path" -> its bytes
let [stop, server, door, classId] = [() => {}, null, null, ''];
/** The path of one that is spoiled as it is copied, to the same size. */
let spoiled = '';

const hashOf = (how, bytes) => createHash(how).update(bytes).digest('hex');
async function put(bucket, path, bytes) {
  files.set(`${bucket}/${path}`, bytes);
  const about = JSON.stringify({ size: bytes.length, eTag: `"${hashOf('md5', bytes)}"` });
  await ask(
    `insert into storage.objects (bucket_id, name, metadata) values (${quoted(bucket)}, ${quoted(path)}, ${quoted(about)})`,
  );
}

/** Supabase, as far as the script asks it: copy one, read one, and its two functions. */
async function answer(path, body) {
  const [, name] = /^\/rest\/v1\/rpc\/(\w+)$/.exec(path) ?? [];
  if (name === 'move_files_left') return [200, await ask(`select public.move_files_left(${quoted(body.p_class)})`)];
  if (name === 'move_files_back') return [200, await ask(`select public.move_files_back(${quoted(body.p_class)})`)];
  if (name === 'move_files_came')
    return [200, await ask(`select public.move_files_came(${quoted(JSON.stringify(body.p_files))})`)];
  if (path === '/storage/v1/object/copy') {
    const [from, to] = [`${body.bucketId}/${body.sourceKey}`, `${body.destinationBucket}/${body.destinationKey}`];
    if (!files.has(from)) return [404, '{"error":"not_found"}'];
    if (files.has(to)) return [400, '{"statusCode":"409","error":"Duplicate"}'];
    await put(
      body.destinationBucket,
      body.destinationKey,
      body.sourceKey === spoiled ? Buffer.alloc(files.get(from).length, 'x') : files.get(from),
    );
    return [200, '{}'];
  }
  const found = files.get(decodeURIComponent(path.replace('/storage/v1/object/', '')));
  return found ? [200, found] : [404, '{}'];
}

before(async () => {
  stop = makeBoth();
  [classId] = await makeClasses();
  await ask('truncate fv_move.stored');
  const wanted = JSON.parse(await ask(`select jsonb_agg(c) from fv_move.to_copy(${quoted(classId)}) c`));
  await ask(
    `insert into storage.buckets (id, name) select distinct c.bucket, c.bucket from fv_move.to_copy(${quoted(classId)}) c on conflict do nothing`,
  );
  // Each holds its own path, so no two are alike, and today's rows say what a page's hash is.
  for (const { bucket, path } of wanted) await put(bucket, path, Buffer.from(`the bytes of ${bucket}/${path}`));
  await ask(`update public.submission_file set sha256 = encode(sha256(convert_to('the bytes of student-photos/' || path, 'utf8')), 'hex');
    update public.submission_original set sha256 = encode(sha256(convert_to('the bytes of work-originals/' || path, 'utf8')), 'hex');
    update public.recording_part set sha256 = encode(sha256(convert_to('the bytes of student-audio/' || path, 'utf8')), 'hex')`);
  server = createServer(async (request, reply) => {
    const sent = [];
    for await (const part of request) sent.push(part);
    const isKnown = request.headers.authorization === `Bearer ${KEY}`;
    const [status, said] = isKnown
      ? await answer(request.url, sent.length ? JSON.parse(Buffer.concat(sent)) : null)
      : [401, '{}'];
    reply.writeHead(status).end(said);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  door = supabase(`http://127.0.0.1:${server.address().port}`, KEY);
});
after(() => {
  server?.close();
  stop();
});

test('one that did not arrive as it was is refused, and the class waits for it', async () => {
  const [first] = await door.left(classId);
  spoiled = first.path;
  const { failed } = await copyFiles(door, classId);
  assert.equal(failed, 1);
  assert.deepEqual(
    (await door.left(classId)).map(({ path }) => path),
    [spoiled],
  );
  await assert.rejects(ask(`select fv_move.move(${quoted(classId)})`), /1 of the class's stored files are not copied/);
});

test('run again it copies the rest, and every file the new rows name is there with that hash', async () => {
  // Someone looked, and took the spoiled one away.
  const [{ name }] = await door.left(classId);
  files.delete(`work/${name}`);
  await ask(`delete from storage.objects where bucket_id = 'work' and name = ${quoted(name)}`);
  spoiled = '';
  assert.deepEqual(await copyFiles(door, classId), { copied: 1, failed: 0 });
  await ask(`select fv_move.move(${quoted(classId)})`);
  const rows = JSON.parse(
    await ask(`select jsonb_agg(jsonb_build_object('name', class_id || '/' || coalesce(stored_as, id), 'bytes', bytes, 'sha256', sha256))
    from fv.file where type is not null`),
  );
  assert.ok(rows.length > 8);
  for (const { name: at, bytes, sha256 } of rows) {
    const held = files.get(`work/${at}`);
    assert.equal(held?.length, bytes, at);
    if (sha256) assert.equal(hashOf('sha256', held), sha256, at);
  }
});

test('going back, a page added since the switch is where today’s app looks, with its small copy', async () => {
  // A page a student sent on the new side: its row, and both files as the new app stores them.
  const [handin, position] = (
    await ask(`select handin_id || ' ' || max(position) + 1 from fv.file where class_id = ${quoted(classId)} and kind = 'page' and handin_id is not null
      group by handin_id limit 1`)
  ).split(' ');
  const [id, bytes, small] = [randomUUID(), Buffer.from('a new page'), Buffer.from('small')];
  await put('work', `${classId}/${id}`, bytes);
  await put('work', `${classId}/${id}-small`, small);
  await ask(`insert into fv.file (id, class_id, handin_id, kind, position, type, bytes, small_bytes, sha256, width, height, by_student, arrived_at)
    values ('${id}', ${quoted(classId)}, '${handin}', 'page', ${position}, 'image/jpeg', ${bytes.length}, ${small.length}, '${hashOf('sha256', bytes)}', 10, 10, true, now());
    select fv_move.back(${quoted(classId)})`);
  assert.deepEqual(await copyFilesBack(door, classId), { copied: 2, failed: 0 });
  const [path, thumb] = (
    await ask(
      `select path || ' ' || thumb_path from public.submission_file where id = '${id}' and submission_id = '${handin}'`,
    )
  ).split(' ');
  assert.deepEqual([files.get(`student-photos/${path}`), files.get(`student-photos/${thumb}`)], [bytes, small]);
});

const TEACHER = '00000000-0000-4000-8000-00000000000a';

/** The app itself, open on the class once it has moved, as its teacher has it. */
async function teachersApp() {
  const exchange = async ({ device, since, changes: sent }) => {
    const asked = `public.exchange('${device}', ${quoted(classId)}, ${since ?? 'null'}, ${quoted(JSON.stringify(sent))}::jsonb)`;
    return JSON.parse(await askAs(TEACHER, `select ${asked}`));
  };
  const store = memoryStore(randomUUID());
  const changes = openChanges({ server: { exchange }, store, now: Date.now, newId: randomUUID });
  await changes.open(classId);
  await changes.send();
  const fileDoor = {
    put: async (name, data) => put('work', name, Buffer.from(await data.arrayBuffer())),
    arrived: async (_classId, ids) => {
      await ask(`update fv.file set arrived_at = now() where id = any ('{${ids}}')`);
      return ids;
    },
  };
  const own = {
    changes,
    things: openThings(changes),
    files: openFiles({ changes, store, door: fileDoor }),
    newId: randomUUID,
  };
  return {
    handins: openHandins({ ...own, teams: openTeams(own) }),
    handouts: openHandouts(own),
    send: () => own.files.send(),
  };
}
const photo = says => ({
  data: new Blob([says]),
  type: 'image/jpeg',
  sha256: hashOf('sha256', says),
  width: 10,
  height: 10,
});

test('going back, photos and a handout the teacher added since the switch are there, the first page first', async () => {
  const [work, student] = (
    await ask(`select a.id || ' ' || s.id from fv.assessment a, fv.student s where a.class_id = ${quoted(classId)} and s.class_id = a.class_id
      and a.gone_at is null and s.gone_at is null and not exists (select 1 from fv.handin h where h.assessment_id = a.id) limit 1`)
  ).split(' ');
  const { handins, handouts, send } = await teachersApp();
  await handins.add(classId, { student, work }, [photo('front'), photo('back')], 'new');
  await handouts.addFile(
    { classId, work },
    { title: 'Checklist', file: { ...photo('%PDF'), type: 'application/pdf' }, pages: [photo('one'), photo('two')] },
  );
  await send();
  await ask(`select fv_move.back(${quoted(classId)})`);
  assert.equal((await copyFilesBack(door, classId)).failed, 0);

  const paths =
    await ask(`select f.path from public.submission_file f join public.submission s on s.id = f.submission_id
    where s.enrollment_id = '${student}' and s.assessment_id = '${work}' order by f.page`);
  assert.deepEqual(
    paths.split('\n').map(path => String(files.get(`student-photos/${path}`))),
    ['front', 'back'],
  );
  // Today's app opens a page only where it puts its own: the class, the work, the student, what was handed in, the page.
  for (const path of paths.split('\n'))
    assert.match(path, new RegExp(`^${classId}/${work}/${student}/[0-9a-f-]{36}/[0-9a-f-]{36}\\.jpg$`));
  // Today's app finds a handout's pages by number, from 1.
  const handout = await ask(
    `select id from public.assessment_resource where assessment_id = '${work}' and title = 'Checklist'`,
  );
  const page = n => String(files.get(`student-photos/${classId}/handouts/${handout}/${n}.jpg`));
  assert.deepEqual([page(1), page(2)], ['one', 'two']);
});

test('nobody but the storage key may ask what is left, or say what came', async () => {
  for (const who of ['00000000-0000-4000-8000-00000000000a', null]) {
    await assert.rejects(askAs(who, `select public.move_files_left(${quoted(classId)})`), /permission denied/);
    await assert.rejects(askAs(who, `select public.move_files_came('[]')`), /permission denied/);
    await assert.rejects(askAs(who, `select public.move_files_back(${quoted(classId)})`), /permission denied/);
  }
});
