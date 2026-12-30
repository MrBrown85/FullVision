/**
 * The iPhone teacher app updated on a phone whose app, from before FullVision moved, still had a mark and a page of work to
 * send. The updated app sends each once to today's tables, where they are counted (ios/README.md). Where those take nothing
 * any more, the dot and Sign Out say so however often the app is opened, and what was refused is still on the phone.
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

/** Today's tables refuse the saves `isBad` says, as one of their own rules does, and take the rest. */
function refuse(isBad) {
  const { request } = host;
  host.request = (json, done, file) => {
    const asked = JSON.parse(json);
    if (!host.online || !isBad(asked)) return request(json, done, file);
    host.requests.push(asked);
    setTimeout(() => done(400, JSON.stringify({ code: '22023', message: 'refused' })), 0);
  };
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
const fileFor = (ctx, words) =>
  ctx.FullVisionTeacher.file(host.files.put(Buffer.from(words).toString('base64'), 'image/jpeg'), words.length, '');
/** With no internet, a mark of 3 and a page of work. */
const markAndPage = async ctx => {
  goOffline(ctx);
  mark(ctx, 3);
  const [blob, thumb] = ['the page', 'small'].map(words => fileFor(ctx, words));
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
/** Another teacher signs in. What it gives back is the first one in again. */
function anotherSignsIn() {
  const { session } = host;
  const user = { id: 'bbbbbbbb-0000-4000-8000-00000000000b', email: 'b@example.ca' };
  host.session = () => JSON.stringify({ access_token: 't', expires_at: Date.now() / 1000 + 3600, user });
  return () => Object.assign(host, { session, signedIn: true });
}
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

it('goes on saying so for a refused mark when the same work’s other competency is saved', async () => {
  let work;
  await usedBefore(ctx => {
    goOffline(ctx);
    work = ctx.getAssessments(classId).find(each => !each.rubricId && !ctx.isPointsScored(each) && each.tagIds[1]);
    [2, 3].forEach((level, i) =>
      ctx.upsertScore(classId, cell.sid, work.id, work.tagIds[i], level, '2026-12-19', 'summative', ''),
    );
  });
  host.online = true;
  refuse(({ path, body }) => path.endsWith('/upsert_tag_score') && body.p_tag_id === work.tagIds[0]);
  for (let time = 0; time < 2; time++) {
    const ctx = await open();
    await expect.poll(() => sent('upsert_tag_score').length, { timeout: 4000 }).toBe(2 + time);
    await settle(200);
    expect(saving(ctx)).toEqual(NOT_SAVED);
    expect(kept('upsert_tag_score')).toMatchObject([{ p_tag_id: work.tagIds[0], p_value: 2 }]);
  }
});

// The next one names the same student or class, and is another thing.
it.each([
  [
    'observation when the student’s next one',
    'create_observation',
    (ctx, words) => ctx.addQuickOb(classId, cell.sid, words, [], 'strength', 'whole-class'),
  ],
  [
    'bulletin when the class’s next one',
    'post_bulletin',
    (ctx, words) =>
      ctx._writeRpc('post_bulletin', {
        p_course_id: classId,
        p_bulletin: { body: words },
        p_files: null,
        p_idempotency_key: randomUUID(),
      }),
  ],
])('goes on saying so for a refused %s is saved', async (_, endpoint, write) => {
  refuse(({ path, body }) => path.endsWith(`/${endpoint}`) && JSON.stringify(body).includes('Led the lab'));
  await usedBefore(ctx => {
    goOffline(ctx);
    write(ctx, 'Led the lab');
    write(ctx, 'Cleaned up');
  });
  host.online = true;
  const ctx = await open();
  await expect.poll(() => JSON.stringify(sent(endpoint))).toContain('Cleaned up');
  await settle(500);
  expect(saving(ctx)).toEqual(NOT_SAVED);
  expect(kept(endpoint)).toHaveLength(1);
  expect(JSON.stringify(kept(endpoint))).toContain('Led the lab');
});

it('keeps a refused comment that a newer level for the same work left alone', async () => {
  refuse(({ body }) => body?.p_comment === 'Show your working');
  const save = (ctx, p_value, p_comment) =>
    ctx._writeRpc('upsert_tag_score', {
      p_enrollment_id: cell.sid,
      p_assessment_id: cell.aid,
      p_tag_id: cell.tid,
      p_value,
      p_modifier: 0,
      p_comment,
    });
  await refusedBefore(
    ctx => save(ctx, 2, 'Show your working'),
    ['upsert_tag_score'],
    ctx => {
      goOffline(ctx);
      save(ctx, 3, null);
    },
  );
  host.online = true;
  const ctx = await open();
  await expect.poll(() => sent('upsert_tag_score').some(each => each.p_value === 3)).toBe(true);
  await settle(500);
  expect(saving(ctx)).toEqual(NOT_SAVED);
  expect(kept('upsert_tag_score')).toMatchObject([{ p_comment: 'Show your working' }]);
});

it.each([
  ['level once it is cleared', 'upsert_tag_score', { p_value: 2, p_modifier: 0, p_comment: null }, { p_value: null }],
  ['status once it is taken off', 'set_score_status', { p_status: 'LATE' }, { p_status: null }],
])('does not go on about a refused %s', async (_, endpoint, first, after) => {
  let isLocked = true;
  refuse(({ path }) => isLocked && path.endsWith('/' + endpoint));
  const save = (ctx, sets) => {
    const tag = endpoint === 'upsert_tag_score' ? { p_tag_id: cell.tid } : {};
    ctx._writeRpc(endpoint, { p_enrollment_id: cell.sid, p_assessment_id: cell.aid, ...tag, ...sets });
  };
  await refusedBefore(
    ctx => save(ctx, first),
    [endpoint],
    ctx => {
      goOffline(ctx);
      save(ctx, { ...first, ...after });
    },
  );
  [isLocked, host.online] = [false, true];
  const ctx = await open();
  await expect.poll(() => sent(endpoint).at(-1), { timeout: 4000 }).toMatchObject(after);
  await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(SAVED);
  expect(kept(endpoint)).toEqual([]);
});

/** Its own total of 25 refused with an 18, then `after` with nothing said of the total, which leaves it as it was. */
async function afterItsOwnTotal(after) {
  const save = (ctx, sets) =>
    ctx._writeRpc('upsert_score', { p_enrollment_id: cell.sid, p_assessment_id: cell.aid, ...sets });
  refuse(({ path, body }) => path.endsWith('/upsert_score') && body.p_out_of === 25);
  await refusedBefore(
    ctx => save(ctx, { p_value: 18, p_out_of: 25 }),
    ['upsert_score'],
    ctx => {
      goOffline(ctx);
      save(ctx, after);
    },
  );
  host.online = true;
  const ctx = await open();
  await expect.poll(() => sent('upsert_score').at(-1), { timeout: 4000 }).toMatchObject(after);
  await settle(500);
  return ctx;
}

it('goes on saying so for a refused score’s own total when the next score leaves it alone', async () => {
  const ctx = await afterItsOwnTotal({ p_value: 20 });
  expect(saving(ctx)).toEqual(NOT_SAVED);
  expect(kept('upsert_score')).toMatchObject([{ p_value: 18, p_out_of: 25 }]);
});

it('does not go on about a refused score’s own total once the score is cleared', async () => {
  const ctx = await afterItsOwnTotal({ p_value: null });
  expect(saving(ctx)).toEqual(SAVED);
  expect(kept('upsert_score')).toEqual([]);
});

it('opens on a phone that is full, still says the mark waits, and sends it', async () => {
  await usedBefore(ctx => {
    goOffline(ctx);
    mark(ctx, 3);
  });
  host.online = true;
  const { request } = host;
  host.request = (json, done, file) =>
    JSON.parse(json).path.endsWith('/upsert_tag_score')
      ? setTimeout(() => done(503, '{}'), 0) // today's server is down, so it goes on waiting
      : request(json, done, file);
  // The first time, the new layer has no class kept and no room for one. The app says it couldn't open, and nothing is lost.
  host.rows.isFull = true;
  await expect(open()).rejects.toMatchObject({ name: 'QuotaExceededError' });
  host.rows.isFull = false;
  await open();
  host.rows.isFull = true;
  const ctx = await open();
  await settle(200);
  expect(saving(ctx)).toMatchObject({ state: 'saving' });
  host.request = request;
  await ctx.FullVisionDoor.trySavingAgain();
  await expect.poll(() => sent('upsert_tag_score'), { timeout: 4000 }).toMatchObject([{ p_value: 3 }]);
});

it.each(['upsert_tag_score', 'submit_support_report'])(
  'never says all is saved, nor signs out without a word, while only the %s waits',
  async endpoint => {
    await usedBefore(ctx => {
      goOffline(ctx);
      mark(ctx, 3);
    });
    host.online = true;
    const { request } = host;
    host.request = (json, done, file) =>
      JSON.parse(json).path.endsWith('/' + endpoint)
        ? setTimeout(() => done(503, '{}'), 0) // today's server is in trouble with this one, so it goes on waiting
        : request(json, done, file);
    const ctx = await open();
    if (endpoint === 'submit_support_report') {
      await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(SAVED);
      ctx.submitSupportReport({ page: 'Grades', message: 'Sideways', browser: '', appVersion: '' });
    }
    await settle(300);
    expect(saving(ctx)).toMatchObject({ state: 'saving' });
    expect(String(await ctx.FullVisionDoor.signOut(false))).toMatch(/^1 change hasn’t reached the server yet/);

    host.signedIn = false; // the server ended the sign-in
    host.request = (_json, done) =>
      setTimeout(() => done(401, JSON.stringify({ code: 'PGRST301', message: 'JWT expired' })), 0);
    ctx.FullVisionDoor.trySavingAgain();
    const ended = { state: 'problem', words: 'Signed out — changes are waiting until you sign in' };
    await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(ended);
    expect(String(await ctx.FullVisionDoor.signOut(false))).toMatch(/^1 change hasn’t reached the server yet/);
  },
);

it('counts a mark just made and one from before while a class hangs, and sends each once when that teacher is back', async () => {
  await usedBefore(ctx => {
    goOffline(ctx);
    mark(ctx, 3);
  });
  host.online = true;
  const { request } = host;
  const landed = [];
  let [isDown, isHung] = [true, false];
  host.request = (json, done, file) => {
    const { path, body } = JSON.parse(json);
    if (isDown && path.endsWith('/upsert_tag_score')) return setTimeout(() => done(503, '{}'), 0);
    if (path.endsWith('/exchange') && body.p_class === 'sci8') {
      if (isHung) return setTimeout(() => done(0, ''), 400); // the app gives up on it, after 30 seconds (Network.swift)
      landed.push(...body.p_changes.map(({ id }) => id));
    }
    return request(json, done, file);
  };
  const ctx = await open();
  await expect.poll(() => host.requests.some(({ body }) => body?.p_class === 'sci8'), { timeout: 4000 }).toBe(true);
  await settle(200);
  expect(saving(ctx)).toMatchObject({ state: 'saving' });
  isHung = true;
  const at = { classId: 'sci8', studentId: 'st2', assessmentId: 'sci8a1' };
  const [row, { level }] = Object.entries(ctx.FullVisionDoor.readMark(at).levels)[0];
  ctx.FullVisionDoor.setLevel(at, row, { level: level === 1 ? 2 : 1, plusMinus: 0 });
  // On the very next line, so the mark has not begun to go.
  expect(String(await ctx.FullVisionDoor.signOut(false))).toMatch(/^2 changes haven’t reached the server yet/);

  // They leave it, and the sign-in ends. The next teacher's app sends neither.
  [isDown, isHung] = [false, false];
  close();
  const firstAgain = anotherSignsIn();
  host.requests.length = 0;
  const theirs = await open();
  await settle(500);
  expect(saving(theirs)).toEqual(SAVED);
  expect([landed, sent('upsert_tag_score')]).toEqual([[], []]);

  firstAgain();
  const again = await open();
  await expect.poll(() => saving(again), { timeout: 4000 }).toEqual(SAVED);
  await settle(300);
  expect(landed).toHaveLength(1);
  expect(sent('upsert_tag_score')).toMatchObject([{ p_value: 3 }]);
});

it('keeps what one teacher left apart from the next one’s, and sends it when they are back', async () => {
  await usedBefore(markAndPage);
  host.online = true;
  const firstAgain = anotherSignsIn();
  const theirs = await open();
  await settle(1000);
  expect(saving(theirs)).toEqual(SAVED);
  expect(sent('upsert_tag_score')).toEqual([]);
  expect(await theirs.FullVisionDoor.signOut(false)).toBe(null);

  // Demo Mode begun and left in between, with nobody signed in.
  host.session = () => null;
  const demo = await runPack({ host, storage, pack: updated });
  demo.ctx.crypto.randomUUID = () => randomUUID();
  await demo.ctx.FullVisionDoor.openDemo();
  await demo.ctx.FullVisionDoor.signOut(true);
  demo.close();

  firstAgain();
  const ctx = await open();
  await expect.poll(() => sent('finish_work_upload').length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(SAVED);
  expect(sent('upsert_tag_score')).toMatchObject([{ p_value: 3 }]);
});

it('sends what one teacher left when the next one’s sign-in ended with no sign-out', async () => {
  await usedBefore(markAndPage);
  host.online = true;
  const firstAgain = anotherSignsIn();
  await open();
  await settle(500);
  storage.set('gb-students-theirs', '[]');
  firstAgain();
  const ctx = await open();
  await expect.poll(() => sent('finish_work_upload').length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(SAVED);
  expect(sent('upsert_tag_score')).toMatchObject([{ p_value: 3 }]);
  expect(storage.has('gb-students-theirs')).toBe(false);
});

it('puts one teacher’s bulletin and handout back too, with no internet', async () => {
  await usedBefore(async ctx => {
    goOffline(ctx);
    const page = () => ({ blob: fileFor(ctx, 'a page'), thumb: fileFor(ctx, 'small'), width: 10, height: 10 });
    await ctx._bltQueuedPost(classId, { body: 'Lab today' }, [{ kind: 'photo', title: 'Lab', pages: [page()] }]);
    const resource = ctx._resLocalId();
    const pages = await ctx.PhotoQueue.addHandout({ course: classId, assessment: cell.aid, resource }, [page()]);
    expect(pages).toMatchObject({ ok: true });
    ctx._handoutStart(classId, cell.aid, resource, 'Lab', pages);
  });
  const theirs = [`gb-bulletins-pending-${classId}`, 'gb-handout-uploads'].map(name => [name, storage.get(name)]);
  for (const [name, text] of theirs) expect(text, name).toContain('Lab');
  const firstAgain = anotherSignsIn();
  ({ close } = await runPack({ host, storage, pack: updated }));
  close();
  for (const [name] of theirs) expect(storage.has(name), name).toBe(false);
  firstAgain();
  const { ctx, close: closeIt } = await runPack({ host, storage, pack: updated });
  close = closeIt;
  await settle(200);
  for (const [name, text] of theirs) expect(storage.get(name), name).toBe(text);
  expect(ctx.PhotoQueue.stats().queued).toBe(2);
});

it('does not open for the next teacher on a full phone that has no room to put the first one’s work aside', async () => {
  await usedBefore(markAndPage);
  [host.online, host.rows.isFull] = [true, true];
  const firstAgain = anotherSignsIn();
  await expect(open()).rejects.toMatchObject({ name: 'QuotaExceededError' });

  host.rows.isFull = false;
  firstAgain();
  const ctx = await open();
  await expect.poll(() => sent('finish_work_upload').length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => saving(ctx), { timeout: 4000 }).toEqual(SAVED);
  expect(sent('upsert_tag_score')).toMatchObject([{ p_value: 3 }]);

  // With nothing to put aside, it is not kept from opening.
  host.rows.isFull = true;
  anotherSignsIn();
  close();
  ({ close } = await runPack({ host, storage, pack: updated }));
});

it('sends what waited when the phone says it is online only as it opens', async () => {
  await usedBefore(ctx => {
    goOffline(ctx);
    mark(ctx, 3);
  });
  host.online = true;
  const { ctx, close: closeIt } = await runPack({ host, storage, pack: updated });
  close = closeIt;
  ctx.crypto.randomUUID = () => randomUUID();
  await settle(50);
  ctx.navigator.onLine = true; // as Teacher.open() sets it, with no event
  await ctx.FullVisionDoor.openSignedIn();
  ctx.FullVisionTeacher.opened();
  await expect.poll(() => sent('upsert_tag_score').length, { timeout: 4000 }).toBe(1);
});
