// Copies a class's stored files to where the new database keeps them, before the class is moved (database/move/). Each is
// copied inside Supabase and never changed or taken away: only a file with no hash yet is read here, to work one out. Run
// again, it goes on with what is left.
//
//   node scripts/copy-class-files.mjs <class id> [--count | --back]
//
// --back: the other way, for files added since the switch, so today's app finds them if it is opened again.
//
// The storage key is read from the file FV_SERVICE_KEY_FILE names, else ~/.fullvision-service-key, and is never printed.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PROJECT = 'https://novsfeqjhbleyyaztmlh.supabase.co';
const AT_ONCE = 8;
const EACH_TIME = 200;

/** Supabase, asked with the storage key. @param {string} url @param {string} key */
export function supabase(url, key) {
  const headers = { apikey: key, authorization: `Bearer ${key}` };
  const post = async (path, body) => {
    const sent = {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    };
    const answer = await fetch(url + path, sent);
    return { ok: answer.ok, status: answer.status, said: await answer.json().catch(() => null) };
  };
  const call = async (name, body) => {
    const { ok, status, said } = await post(`/rest/v1/rpc/${name}`, body);
    if (!ok) throw new Error(`${name}: ${status} ${said?.message ?? ''}`);
    return said;
  };
  return {
    left: classId => call('move_files_left', { p_class: classId }),
    came: files => call('move_files_came', { p_files: files }),
    leftBack: classId => call('move_files_back', { p_class: classId }),
    /** True: it is there now, by this copy or one before. */
    async copy({ bucket, path, name }, isBack = false) {
      const to = isBack
        ? { bucketId: 'work', sourceKey: name, destinationBucket: bucket, destinationKey: path }
        : { bucketId: bucket, sourceKey: path, destinationBucket: 'work', destinationKey: name };
      const { ok, status, said } = await post('/storage/v1/object/copy', to);
      return ok || status === 409 || said?.statusCode === '409' || said?.error === 'Duplicate';
    },
    async hash({ bucket, path }) {
      const answer = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, { headers });
      if (!answer.ok) throw new Error(`a file could not be read: ${answer.status}`);
      return createHash('sha256')
        .update(Buffer.from(await answer.arrayBuffer()))
        .digest('hex');
    },
  };
}

/** Does `act` to each, so many at once. */
async function each(all, act) {
  const queue = [...all];
  const work = async () => {
    for (let one = queue.shift(); one; one = queue.shift()) await act(one);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}

/** Answers with how many were copied, and how many could not be or did not arrive as they were.
    @param {ReturnType<typeof supabase>} door @param {string} classId */
export async function copyFiles(door, classId, tell = (_done, _all) => {}) {
  const all = await door.left(classId);
  let [copied, failed] = [0, 0];
  for (let at = 0; at < all.length; at += EACH_TIME) {
    const there = [];
    await each(all.slice(at, at + EACH_TIME), async file => {
      try {
        const sha256 = file.sha256 ?? (file.needs_hash ? await door.hash(file) : null);
        if (await door.copy(file)) there.push({ bucket: file.bucket, path: file.path, name: file.name, sha256 });
        else failed += 1;
      } catch {
        failed += 1;
      }
    });
    const changed = there.length ? await door.came(there) : [];
    copied += there.length - changed.length;
    failed += changed.length;
    tell(copied + failed, all.length);
  }
  return { copied, failed };
}

/** The other way. Asked again after, storage itself says what did not arrive.
    @param {ReturnType<typeof supabase>} door @param {string} classId */
export async function copyFilesBack(door, classId) {
  const all = await door.leftBack(classId);
  await each(all, file => door.copy(file, true).catch(() => false));
  const failed = (await door.leftBack(classId)).length;
  return { copied: all.length - failed, failed };
}

async function run([classId, how]) {
  if (!/^[0-9a-f-]{36}$/.test(classId ?? ''))
    throw new Error('Which class? node scripts/copy-class-files.mjs <class id> [--count | --back]');
  const key = readFileSync(
    process.env.FV_SERVICE_KEY_FILE ?? join(homedir(), '.fullvision-service-key'),
    'utf8',
  ).trim();
  const door = supabase(PROJECT, key);
  if (how === '--count') return console.log(`${(await door.left(classId)).length} files left to copy.`);
  const { copied, failed } =
    how === '--back'
      ? await copyFilesBack(door, classId)
      : await copyFiles(door, classId, (done, all) => console.log(`${done} of ${all}`));
  console.log(`${copied} files copied, each just as it was.${failed ? ` ${failed} were not: run it again.` : ''}`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
