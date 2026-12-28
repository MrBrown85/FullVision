/**
 * The iPhone teacher app on the new data layer (FV_LAYER=new; docs/decisions/2026-12-26-a-new-data-layer-and-database.md),
 * run as the phone runs it, with what the app keeps for it (layer/app/). A teacher marks and adds work with no internet and
 * closes the app; opened again and back online, the server has each once. The server is the one Demo Mode has, which is
 * held to the new database's own tests.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import { movedTo, sampleOf } from '../layer/demo/sample.ts';
import { demoServer } from '../layer/demo/server.ts';
import { packTeacherPack } from '../scripts/build-teacher-pack.mjs';
import { fakeHost, runPack, settle, TEACHER } from './helpers/teacher-pack.js';

async function packOnNewLayer() {
  process.env.FV_LAYER = 'new';
  try {
    return await packTeacherPack();
  } finally {
    delete process.env.FV_LAYER;
  }
}

const sample = movedTo(JSON.parse(readFileSync('door/sampleClass.json', 'utf8')), Date.now());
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
  const run = await runPack({ host, storage: host.storage, pack: packOnNewLayer });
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
