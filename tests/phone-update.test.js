/**
 * The iPhone teacher app updated on a phone whose app, from before FullVision moved, still had a mark and a page of work to
 * send. Nothing sends them now (Colin, Dec 31 2026), so the dot says nothing of them. They stay on the phone until their
 * teacher signs out, and Sign Out counts them first (layer/app/before.ts).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { movedTo, sampleOf } from '../layer/demo/sample.ts';
import { demoServer } from '../layer/demo/server.ts';
import { packForPhone } from '../scripts/build-teacher-pack.mjs';
import { syntheticClass } from './eval-fixture.js';
import { runPack, serverWith, settle, TEACHER } from './helpers/teacher-pack.js';

const SAVED = { state: 'saved', words: 'All changes saved' };
const SUBMISSION = 'bbbbbbbb-0000-4000-8000-000000000001';
const FILE = 'cccccccc-0000-4000-8000-000000000001';
const bundle = syntheticClass();
const classId = bundle.gradebook.course.id;

/** What the app of Dec 29 2026, the last on the old tables, left on a phone: `storage` in every case, and each of `left` with it. */
const KEPT = JSON.parse(readFileSync('tests/fixtures/phone-dec-29.json', 'utf8'));
const { cell } = KEPT;

let pack;
beforeAll(async () => {
  pack = await packForPhone();
}, 60000);
const updated = () => pack;

let host, storage;
let close = () => undefined;

/** Both databases behind one address, as they are. */
function bothDatabases() {
  const sample = movedTo(JSON.parse(readFileSync('data-api/sampleClass.json', 'utf8')), Date.now());
  const moved = demoServer({
    now: () => Date.now(),
    classIds: () => [sample.id],
    classOf: id => (id === sample.id ? sampleOf(sample) : { things: sample.own }),
    isOwn: id => id !== sample.id,
  });
  const both = serverWith(bundle);
  Object.assign(both.answers, {
    me: () => null,
    my_classes: () => moved.classes(),
    exchange: ({ p_device: device, p_class, p_since: since, p_changes: changes }) =>
      moved.exchange({ device, classId: p_class, since, changes }),
    start_work_upload: () => ({
      result: 'ready',
      submission_id: SUBMISSION,
      files: [{ file_id: FILE, page: 1, path: [classId, cell.aid, cell.sid, SUBMISSION, FILE + '.jpg'].join('/') }],
    }),
    finish_work_upload: () => ({ result: 'sent' }),
  });
  return both;
}

/** The phone as the app before left it, closed: by one of the names in the kept file. */
function before(name) {
  const left = KEPT.left[name];
  for (const [key, text] of Object.entries({ ...KEPT.storage, ...left.storage })) storage.set(key, text);
  host.files.fill(left.files);
  host.requests.push(...left.asked);
}

beforeEach(() => {
  [host, storage] = [bothDatabases(), new Map()];
});
afterEach(() => close());

/** The updated app opened, the one before it closed. */
async function open() {
  close();
  const run = await runPack({ host, storage, pack: updated });
  ({ close } = run);
  run.ctx.crypto.randomUUID = () => randomUUID(); // as the app gives it
  run.ctx.FullVisionTeacher.setOnline(host.online);
  await run.ctx.FullVisionDoor.openSignedIn();
  run.ctx.FullVisionTeacher.opened();
  return run.ctx;
}
const saving = ctx => ({ ...ctx.FullVisionDoor.readSaving() });
/** Another teacher signs in. What it gives back is the first one in again. */
function anotherSignsIn() {
  const { session } = host;
  const user = { id: 'bbbbbbbb-0000-4000-8000-00000000000b', email: 'b@example.ca' };
  host.session = () => JSON.stringify({ access_token: 't', expires_at: Date.now() / 1000 + 3600, user });
  return () => Object.assign(host, { session, signedIn: true });
}
/** Asked of the old tables: none of it goes there now. */
const oldSaves = () =>
  host.requests.filter(({ path }) =>
    /\/rpc\/(upsert_|create_|start_|finish_|note_|post_|set_)|student-photos/.test(path),
  );

/** The dot is clear, nothing old was sent, and Sign Out says this many. */
async function warnsOf(ctx, count) {
  await settle(500);
  expect(saving(ctx)).toEqual(SAVED);
  expect(oldSaves()).toEqual([]);
  const said = await ctx.FullVisionDoor.signOut(false);
  if (!count) return expect(said).toBe(null);
  expect(said).toMatch(count === 1 ? /^1 change hasn’t reached/ : new RegExp(`^${count} changes haven’t reached`));
}

it.each([
  ['a mark and a page', 2],
  ['a refused mark and observation', 2],
  ['two bulletins', 2],
])(
  'with %s left from before, the dot is clear and Sign Out counts them, however often it is opened',
  async (left, count) => {
    before(left);
    host.requests.length = 0;
    for (let time = 0; time < 2; time++) await warnsOf(await open(), count);
  },
);

it('takes them off the phone once signed out all the same', async () => {
  before('a mark and a page');
  host.requests.length = 0;
  expect(await (await open()).FullVisionDoor.signOut(true)).toBe(null);
  expect(host.files.waiting()).toBe('[]');
  expect(storage.has('fv-sync-queue-v1')).toBe(false);
  await warnsOf(await open(), 0);
});

it('counts one the app after it had kept in rows of its own, once', async () => {
  before('a mark');
  const [save] = JSON.parse(storage.get('fv-sync-queue-v1')).entries;
  const space = `fullvision ${TEACHER.id} from before`;
  host.rows.write(
    JSON.stringify([save.id, 'refused'].map(key => ({ space, key, value: JSON.stringify({ ...save, id: key }) }))),
  );
  host.requests.length = 0;
  await warnsOf(await open(), 2);
  await (await open()).FullVisionDoor.signOut(true);
  expect(host.rows.read(space)).toBe('[]');
});

it('counts a mark just made with one from before', async () => {
  before('a mark');
  const ctx = await open();
  await settle(300);
  const { request } = host;
  host.request = (json, done, file) =>
    JSON.parse(json).path.endsWith('/exchange') ? setTimeout(() => done(0, ''), 400) : request(json, done, file);
  const at = { classId: 'sci8', studentId: 'st2', assessmentId: 'sci8a1' };
  const [row, { level }] = Object.entries(ctx.FullVisionDoor.readMark(at).levels)[0];
  ctx.FullVisionDoor.setLevel(at, row, { level: level === 1 ? 2 : 1, plusMinus: 0 });
  // On the very next line, so the mark has not begun to go.
  expect(String(await ctx.FullVisionDoor.signOut(false))).toMatch(/^2 changes haven’t reached the server yet/);
});

it('keeps what one teacher left apart from the next one’s, who is not told of it', async () => {
  before('a mark and a page');
  host.requests.length = 0;
  const firstAgain = anotherSignsIn();
  await warnsOf(await open(), 0); // and signs out

  // Demo Mode begun and left in between, with nobody signed in.
  host.session = () => null;
  const demo = await runPack({ host, storage, pack: updated });
  demo.ctx.crypto.randomUUID = () => randomUUID();
  await demo.ctx.FullVisionDoor.openDemo();
  await demo.ctx.FullVisionDoor.signOut(true);
  demo.close();

  firstAgain();
  await warnsOf(await open(), 2);
});

it('does not open for the next teacher on a full phone that has no room to put the first one’s work aside', async () => {
  before('a mark and a page');
  host.requests.length = 0;
  host.rows.isFull = true;
  const firstAgain = anotherSignsIn();
  await expect(open()).rejects.toMatchObject({ name: 'QuotaExceededError' });
  host.rows.isFull = false;
  firstAgain();
  await warnsOf(await open(), 2);
});
