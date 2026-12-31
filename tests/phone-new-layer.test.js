/**
 * The iPhone teacher app on the new data layer (docs/decisions/2026-12-26-a-new-data-layer-and-database.md),
 * run as the phone runs it, with what the app keeps for it (layer/app/). A teacher marks and adds work with no internet and
 * closes the app; opened again and back online, the server has each once. The server is the one Demo Mode has, which is
 * held to the new database's own tests.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import { movedTo, sampleOf } from '../layer/demo/sample.ts';
import { demoServer } from '../layer/demo/server.ts';
import { packForPhone } from '../scripts/build-teacher-pack.mjs';
import { fakeHost, runPack, settle, TEACHER } from './helpers/teacher-pack.js';

const sample = movedTo(JSON.parse(readFileSync('data-api/sampleClass.json', 'utf8')), Date.now());
const classId = sample.id;
const cell = { classId, studentId: 'st2', assessmentId: 'sci8a1' };
const plain = value => JSON.parse(JSON.stringify(value));

let host, server, sent;
let close = () => undefined;

beforeEach(() => {
  server = demoServer({
    now: () => Date.now(),
    classIds: () => [classId],
    classOf: id => (id === classId ? sampleOf(sample) : id === TEACHER.id ? { things: sample.own } : undefined),
    isOwn: id => id === TEACHER.id,
  });
  sent = [];
  host = fakeHost({
    me: () => null,
    my_classes: () => server.classes(),
    async exchange({ p_device: device, p_class, p_since: since, p_changes: changes }) {
      sent.push(...changes.map(({ id }) => id));
      return server.exchange({ device, classId: p_class, since, changes });
    },
    files_arrived: ({ p_class, p_files }) => server.door.arrived(p_class, p_files),
  });
  host.storage = new Map();
  host.upload = (path, file) => server.door.put(path.replace('/storage/v1/object/work/', ''), new Blob([file]));
});

/** The app opened, the one before it closed first. What it kept is in `host`, as it is on the phone's disk. */
async function open() {
  close();
  const run = await runPack({ host, storage: host.storage, pack: packForPhone });
  const { ctx } = run;
  close = run.close;
  ctx.crypto.randomUUID = () => randomUUID(); // as the app gives it
  ctx.FullVisionTeacher.setOnline(host.online);
  expect(await ctx.FullVisionDoor.openSignedIn()).toBe(classId);
  return ctx;
}

async function comeBackOnline(ctx) {
  host.online = true;
  ctx.FullVisionTeacher.setOnline(true);
  for (let i = 0; i < 100 && ctx.FullVisionDoor.readSaving().state !== 'saved'; i++) await settle(50);
  expect(ctx.FullVisionDoor.readSaving().state).toBe('saved');
}

/** Opened once online, then with the internet gone. */
async function openThenOffline() {
  const ctx = await open();
  await comeBackOnline(ctx);
  host.online = false;
  ctx.FullVisionTeacher.setOnline(false);
  sent.length = 0;
  return ctx;
}

const levelIn = ctx => plain(ctx.FullVisionDoor.readMark(cell)).levels;

it('keeps a mark typed with no internet though the app is closed at once, and sends it once', async () => {
  const first = await openThenOffline();
  const [row] = Object.keys(levelIn(first));
  const level = levelIn(first)[row].level === 1 ? 2 : 1;
  // Closed on the next line: nothing here is waited for.
  first.FullVisionDoor.setLevel(cell, row, { level, plusMinus: 0 });

  const again = await open();
  expect(levelIn(again)[row].level).toBe(level);
  expect(sent).toEqual([]);

  await comeBackOnline(again);
  // Nor again the next time the app is opened.
  await comeBackOnline(await open());
  expect(sent).toHaveLength(1);
  // Another device, with nothing kept on it, has it from the server.
  close();
  host.rows = fakeHost().rows;
  const other = await open();
  await comeBackOnline(other);
  expect(levelIn(other)[row].level).toBe(level);
  expect(sent).toHaveLength(1);
});

it('keeps a page of work added with no internet though the app is closed, and the server has it whole', async () => {
  const first = await openThenOffline();
  const student = plain(first.FullVisionRules.readPhoneNotIn(classId, 'sci8a21'))[0];
  const at = { classId, studentId: student, assessmentId: 'sci8a21' };
  const [photo, thumb] = ['the page', 'small'].map(words => host.files.put(Buffer.from(words).toString('base64'), ''));
  const page = { photo, photoBytes: 8, thumb, thumbBytes: 5, hash: host.files.hash(photo), width: 10, height: 10 };
  expect(plain(await first.FullVisionRules.phoneOneSaved(at, 'new', '', [page]))).toMatchObject({ isSaved: true });

  const again = await open();
  await comeBackOnline(again);
  const { things } = await server.exchange({ device: 'other', classId, since: null, changes: [] });
  const isTheirs = ({ thing, fields }) =>
    thing === 'handin' && fields.student === student && fields.work === at.assessmentId;
  const handin = things.find(isTheirs);
  const file = things.find(({ thing, fields }) => thing === 'file' && fields.handin === handin?.id);
  expect(file?.fields.arrivedAt).toBeTruthy();
  expect(await (await server.stored(`${classId}/${file.id}`)).text()).toBe('the page');
  // The phone lets go of its own copy only now.
  expect(host.files.waiting()).toBe('[]');
});

it('keeps nothing of a class on the phone when its answer comes after the teacher signed out', async () => {
  const ctx = await open();
  await comeBackOnline(ctx);
  expect(host.rows.read(`fullvision ${TEACHER.id} marks ${classId}`)).toContain('sci8a1');
  const answered = host.answers.exchange;
  let answer = () => undefined;
  const signedOut = new Promise(resolve => (answer = resolve));
  let asked = 0;
  host.answers.exchange = async given => {
    const said = await answered(given);
    asked += 1;
    await signedOut;
    return said;
  };
  ctx.FullVisionTeacher.shown(); // the app is looked at again, so it asks for news
  for (let i = 0; i < 100 && !asked; i++) await settle(20);
  expect(asked).toBeGreaterThan(0);
  expect(await ctx.FullVisionDoor.signOut(true)).toBe(null);
  answer();
  await settle(50);
  const spaces = ['about', 'classes', 'waiting', `marks ${classId}`, `marks ${TEACHER.id}`];
  for (const space of spaces) expect(host.rows.read(`fullvision ${TEACHER.id} ${space}`), space).toBe('[]');
});

/** The server ends the sign-in, a mark and a page of work are done after that, and the app puts Sign In up. */
async function endedWithWorkWaiting() {
  const ctx = await open();
  await comeBackOnline(ctx);
  sent.length = 0;
  const [request, refresh] = [host.request, host.refresh];
  host.request = (json, done) => setTimeout(() => done(401, '{"code":"PGRST301","message":"JWT expired"}'), 0);
  host.refresh = done => done(null);
  const [row] = Object.keys(levelIn(ctx));
  const level = levelIn(ctx)[row].level === 1 ? 2 : 1;
  ctx.FullVisionDoor.setLevel(cell, row, { level, plusMinus: 0 });
  const student = plain(ctx.FullVisionRules.readPhoneNotIn(classId, 'sci8a21'))[0];
  const at = { classId, studentId: student, assessmentId: 'sci8a21' };
  const [photo, thumb] = ['the page', 'small'].map(words => host.files.put(Buffer.from(words).toString('base64'), ''));
  const page = { photo, photoBytes: 8, thumb, thumbBytes: 5, hash: host.files.hash(photo), width: 10, height: 10 };
  expect(plain(await ctx.FullVisionRules.phoneOneSaved(at, 'new', '', [page]))).toMatchObject({ isSaved: true });
  await settle(300);
  expect(ctx.FullVisionDoor.readSaving().state).toBe('problem');
  expect(sent).toEqual([]);
  // The last things asked of it (Teacher+Leaving.swift, signInEnded). The class goes from the phone, and what waits doesn't.
  ctx.dispatchEvent(new ctx.Event('pagehide'));
  await ctx.FullVisionDoor.forgetClasses();
  close();
  expect(host.rows.read(`fullvision ${TEACHER.id} marks ${classId}`)).toBe('[]');
  [host.request, host.refresh] = [request, refresh];
  return { row, level, student };
}

/** The mark and the page, as the server has them. */
async function inServer({ row, student }) {
  const { marks, things } = await server.exchange({ device: randomUUID(), classId, since: null, changes: [] });
  const mark = marks.find(each => each.student === cell.studentId && each.work === cell.assessmentId);
  const handins = things.filter(({ thing, fields }) => thing === 'handin' && fields.student === student);
  const mine = new Set(handins.filter(({ fields }) => fields.work === 'sci8a21').map(({ id }) => id));
  const files = things.filter(({ thing, fields }) => thing === 'file' && mine.has(fields.handin));
  return {
    level: JSON.stringify(mark.parts.filter(part => JSON.stringify(part).includes(row))),
    pages: await Promise.all(files.map(async ({ id }) => (await server.stored(`${classId}/${id}`)).text())),
  };
}

it('sends what waited, once, when the same teacher signs in again after the server ended their sign-in', async () => {
  const left = await endedWithWorkWaiting();
  const before = await inServer(left);
  expect(before.pages).toEqual([]);

  // Demo Mode in between, from the same Sign In.
  const session = host.session;
  host.session = () => null;
  const demo = await runPack({ host, storage: host.storage, pack: packForPhone });
  demo.ctx.crypto.randomUUID = () => randomUUID();
  await demo.ctx.FullVisionDoor.openDemo();
  await demo.ctx.FullVisionDoor.signOut(true);
  demo.close();
  [host.session, host.signedIn] = [session, true];

  const again = await open();
  await comeBackOnline(again);
  expect(levelIn(again)[left.row].level).toBe(left.level);
  await comeBackOnline(await open());
  expect(new Set(sent).size).toBe(sent.length);
  const after = await inServer(left);
  expect(after.level).not.toBe(before.level);
  expect(after.pages).toEqual(['the page']);
  expect(host.files.waiting()).toBe('[]');
});

it('shows and sends none of it to another teacher who signs in there, and keeps it through their Sign Out', async () => {
  const left = await endedWithWorkWaiting();
  const before = await inServer(left);
  const session = host.session;
  const other = { id: 'bbbbbbbb-0000-4000-8000-00000000000b', email: 'other@example.ca' };
  host.session = () =>
    host.signedIn
      ? JSON.stringify({ access_token: 'theirs', expires_at: Date.now() / 1000 + 3600, user: other })
      : null;
  const { my_classes: classes, exchange } = host.answers;
  const asked = [];
  host.answers.my_classes = () => [];
  host.answers.exchange = given => {
    asked.push(given);
    return { number: 1, whole: true, outcomes: [], things: [], marks: [], returns: [] };
  };
  host.requests.length = 0;
  const run = await runPack({ host, storage: host.storage, pack: packForPhone });
  run.ctx.crypto.randomUUID = () => randomUUID();
  run.ctx.FullVisionTeacher.setOnline(true);
  expect(await run.ctx.FullVisionDoor.openSignedIn()).toBe(null);
  await comeBackOnline(run.ctx);
  expect(plain(run.ctx.FullVisionDoor.readEveryClass())).toEqual([]);
  expect(asked.flatMap(given => given.p_changes)).toEqual([]);
  expect(asked.filter(given => given.p_class === classId)).toEqual([]);
  expect(host.requests.filter(({ path }) => path.startsWith('/storage/'))).toEqual([]);
  expect(await run.ctx.FullVisionDoor.signOut(true)).toBe(null);
  run.close();
  expect(await inServer(left)).toEqual(before);

  Object.assign(host.answers, { my_classes: classes, exchange });
  [host.session, host.signedIn] = [session, true];
  const back = await open();
  await comeBackOnline(back);
  expect(levelIn(back)[left.row].level).toBe(left.level);
  expect((await inServer(left)).level).not.toBe(before.level);
  expect((await inServer(left)).pages).toEqual(['the page']);
});

it('opens for the teacher who is back though the server can’t take what waited yet, and keeps it', async () => {
  const left = await endedWithWorkWaiting();
  const { request } = host;
  host.request = (json, done, file) =>
    JSON.parse(json).body?.p_changes?.length ? setTimeout(() => done(500, '{}'), 0) : request(json, done, file);
  await open(); // which is on their class
  expect(JSON.parse(host.rows.read(`fullvision ${TEACHER.id} waiting`)).length).toBeGreaterThan(0);
  host.request = request;
  await comeBackOnline(await open());
  expect((await inServer(left)).pages).toEqual(['the page']);
});
