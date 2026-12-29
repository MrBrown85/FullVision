/**
 * The iPhone teacher app updated on a phone whose app, from before FullVision moved, still had a mark and a page of work to
 * send. The updated app sends each once to today's tables, whence the move brings them over. Where those take nothing any
 * more, the dot and Sign Out say so however often the app is opened, and what was refused is still on the phone.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { movedTo, sampleOf } from '../layer/demo/sample.ts';
import { demoServer } from '../layer/demo/server.ts';
import { packForPhone, packTeacherPack } from '../scripts/build-teacher-pack.mjs';
import { syntheticClass } from './eval-fixture.js';
import { openApp, runPack, serverWith, settle, TEACHER } from './helpers/teacher-pack.js';

const NOT_SAVED = { state: 'problem', words: "Some changes couldn't be saved" };
const SAVED = { state: 'saved', words: 'All changes saved' };
const SUBMISSION = 'bbbbbbbb-0000-4000-8000-000000000001';
const FILE = 'cccccccc-0000-4000-8000-000000000001';
const bundle = syntheticClass();
const classId = bundle.gradebook.course.id;

let packs;
beforeAll(async () => {
  packs = [await packTeacherPack(), await packForPhone()];
}, 60000);
const before = () => packs[0]; // on today's layer
const updated = () => packs[1];

let host, storage, cell;
let close = () => undefined;

/** Both databases behind one address, as they are. */
function bothDatabases() {
  const sample = movedTo(JSON.parse(readFileSync('door/sampleClass.json', 'utf8')), Date.now());
  const moved = demoServer({
    now: () => Date.now(),
    classIds: () => [sample.id],
    classOf: id => (id === sample.id ? sampleOf(sample) : id === TEACHER.id ? { things: sample.own } : undefined),
    isOwn: id => id === TEACHER.id,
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

/** From now on today's tables take no save, as once they are locked. */
function lockTodays() {
  const { request } = host;
  host.request = (json, done, file) => {
    const { path } = JSON.parse(json);
    if (!host.online || !/\/rpc\/(upsert_|create_|start_|finish_|note_)/.test(path)) return request(json, done, file);
    host.requests.push(JSON.parse(json));
    setTimeout(() => done(403, JSON.stringify({ code: '42501', message: 'permission denied' })), 0);
  };
}

/** The app as it was: `then` with a class open, and the app closed. */
async function usedBefore(then) {
  const { ctx, close: closeIt } = await runPack({ host, storage, pack: before });
  ctx.FullVisionTeacher.setOnline(true);
  await openApp(ctx, classId);
  const work = ctx.getAssessments(classId).find(each => !each.rubricId && !ctx.isPointsScored(each));
  cell = { sid: ctx.getStudents(classId)[0].id, aid: work.id, tid: work.tagIds[0] };
  await then(ctx);
  await settle(50);
  closeIt();
}
/** `then` was refused, and the app closed before it tried it once more. */
const refusedBefore = (then, names, after = () => undefined) =>
  usedBefore(async ctx => {
    then(ctx);
    const refused = () => ctx.v2Queue.deadLetter().map(({ endpoint }) => endpoint);
    await expect.poll(refused, { timeout: 8000 }).toEqual(expect.arrayContaining(names));
    after(ctx);
  });
const mark = (ctx, level) =>
  ctx.upsertScore(classId, cell.sid, cell.aid, cell.tid, level, '2026-12-19', 'summative', '');
function goOffline(ctx) {
  host.online = false;
  ctx.FullVisionTeacher.setOnline(false);
}

beforeEach(() => {
  [host, storage] = [bothDatabases(), new Map()];
});
/** With no internet, a mark of 3 and a page of work. */
const markAndPage = async ctx => {
  goOffline(ctx);
  mark(ctx, 3);
  const [blob, thumb] = ['the page', 'small'].map(words =>
    ctx.FullVisionTeacher.file(host.files.put(Buffer.from(words).toString('base64'), 'image/jpeg'), words.length, ''),
  );
  ctx.addStudentWorkPages(classId, cell.sid, cell.aid, [{ blob, thumb, hash: '1'.repeat(64), width: 10, height: 10 }]);
};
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
/** What the phone still holds of it. */
const kept = name =>
  JSON.parse(host.rows.read(`fullvision ${TEACHER.id} from before`)).flatMap(([, { endpoint, payload }]) =>
    endpoint === name ? [payload] : [],
  );
const sent = name => host.requests.filter(({ path }) => path.endsWith('/rpc/' + name)).map(({ body }) => body);

it('sends the mark and the page once, and says all is saved only then', async () => {
  await usedBefore(markAndPage);
  // The first opening needs the internet: this phone has nothing of the new database's yet.
  host.online = true;
  let answer = () => undefined;
  const slow = new Promise(resolve => (answer = resolve));
  host.answers.upsert_tag_score = () => slow;
  const ctx = await open();
  await settle(500);
  expect(saving(ctx)).toMatchObject({ state: 'saving' });
  answer(null);
  await expect.poll(() => saving(ctx), { timeout: 8000 }).toEqual(SAVED);

  await settle(100);
  const again = await open();
  await settle(500);
  const { sid: p_enrollment_id, aid: p_assessment_id, tid: p_tag_id } = cell;
  expect(sent('upsert_tag_score')).toEqual([
    expect.objectContaining({ p_enrollment_id, p_assessment_id, p_tag_id, p_value: 3 }),
  ]);
  const pages = host.requests.filter(({ path }) => path.startsWith('/storage/v1/object/student-photos/'));
  expect(pages.map(({ file }) => file)).toEqual(['the page', 'small']);
  expect(sent('finish_work_upload')).toHaveLength(1);
  expect(await again.FullVisionDoor.signOut(false)).toBe(null);
});

it('goes on saying they are not saved, and keeps them, where today’s tables take nothing any more', async () => {
  await usedBefore(markAndPage);
  host.online = true;
  lockTodays();
  // Today's outbox tries twice, once each time it is opened, then lets go.
  for (let time = 0; time < 3; time++) {
    const ctx = await open();
    await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(NOT_SAVED);
    await settle(1000);
    expect(saving(ctx)).toEqual(NOT_SAVED);
  }
  const ctx = await open();
  expect(kept('upsert_tag_score')).toMatchObject([{ p_value: 3 }]);
  expect(host.files.waiting()).not.toBe('[]');
  expect(await ctx.FullVisionDoor.signOut(false)).toMatch(/will be lost/);
  // Said, and signed out all the same: nothing of a student's stays.
  expect(await ctx.FullVisionDoor.signOut(true)).toBe(null);
  expect(host.rows.read(`fullvision ${TEACHER.id} from before`)).toBe('[]');
});

it('goes on saying so for what was already refused before the update, a new observation too', async () => {
  lockTodays();
  await refusedBefore(
    ctx => {
      mark(ctx, 3);
      ctx.addQuickOb(classId, cell.sid, 'Led the lab', [], 'strength', 'whole-class');
    },
    ['upsert_tag_score', 'create_observation'],
  );
  let ctx;
  for (let time = 0; time < 3; time++) {
    ctx = await open();
    await settle(1000);
    expect(saving(ctx)).toEqual(NOT_SAVED);
  }
  expect(kept('upsert_tag_score')).toMatchObject([{ p_value: 3 }]);
  expect(kept('create_observation')).toMatchObject([{ p_body: 'Led the lab' }]);
  expect(String(await ctx.FullVisionDoor.signOut(false))).toMatch(/will be lost/);
});

it('does not go on about a refused mark once a newer one in its place is saved', async () => {
  const { request } = host;
  lockTodays();
  await refusedBefore(
    ctx => mark(ctx, 2),
    ['upsert_tag_score'],
    ctx => {
      goOffline(ctx);
      mark(ctx, 3);
    },
  );
  [host.online, host.request] = [true, request];
  host.requests.length = 0;
  const ctx = await open();
  await expect.poll(() => sent('upsert_tag_score').map(({ p_value }) => p_value), { timeout: 4000 }).toEqual([3]);
  await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(SAVED);
  expect(kept('upsert_tag_score')).toEqual([]);
});
