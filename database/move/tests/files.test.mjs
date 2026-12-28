// A class's stored files, copied before it moves: each is there just as it was, or the class does not move.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { copyFiles, copyFilesBack, supabase } from '../../../scripts/copy-class-files.mjs';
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

test('nobody but the storage key may ask what is left, or say what came', async () => {
  for (const who of ['00000000-0000-4000-8000-00000000000a', null]) {
    await assert.rejects(askAs(who, `select public.move_files_left(${quoted(classId)})`), /permission denied/);
    await assert.rejects(askAs(who, `select public.move_files_came('[]')`), /permission denied/);
    await assert.rejects(askAs(who, `select public.move_files_back(${quoted(classId)})`), /permission denied/);
  }
});
