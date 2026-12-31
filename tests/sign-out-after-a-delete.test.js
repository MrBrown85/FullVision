/**
 * An observation deleted a moment before Sign Out, while its Undo still shows, on the new data layer (data-api/, layer/): it is
 * gone from the server, and Sign Out stops to say so where it could not be sent.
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

const sample = movedTo(JSON.parse(readFileSync('data-api/sampleClass.json', 'utf8')), Date.now());
const classId = sample.id;
let server, host, ctx, door, copy;

beforeEach(async () => {
  server = demoServer({
    now: () => Date.now(),
    classIds: () => [classId],
    classOf: id => (id === classId ? sampleOf(sample) : id === TEACHER.id ? { things: sample.own } : undefined),
    isOwn: id => id === TEACHER.id,
  });
  host = fakeHost({
    me: () => null,
    my_classes: () => server.classes(),
    exchange: ({ p_device: device, p_class, p_since: since, p_changes: changes }) =>
      server.exchange({ device, classId: p_class, since, changes }),
  });
  ({ ctx } = await runPack({ host, storage: new Map(), pack: packOnNewLayer }));
  ctx.crypto.randomUUID = () => randomUUID(); // as the app gives it
  ctx.FullVisionTeacher.setOnline(true);
  door = ctx.FullVisionDoor;
  await door.openSignedIn();
  for (let i = 0; i < 100 && door.readSaving().state !== 'saved'; i++) await settle(50);
  const [seen] = (await onServer()).filter(({ fields }) => fields.student);
  copy = { classId, studentId: seen.fields.student, id: seen.id };
});

/** The observations another device would be given. */
async function onServer() {
  const { things } = await server.exchange({ device: 'other', classId, since: null, changes: [] });
  return things.filter(({ thing, goneAt }) => thing === 'observation' && !goneAt);
}
const isOnServer = async () => (await onServer()).some(({ id }) => id === copy.id);

it('is deleted on the server by the time the teacher is signed out', async () => {
  expect(await isOnServer()).toBe(true);
  door.deleteObservation(copy);
  expect(door.readDeletedObservation()).toMatchObject({ id: copy.id }); // its Undo still shows
  expect(await door.signOut(false)).toBeNull();
  expect(await isOnServer()).toBe(false);
  expect(host.signedIn).toBe(false);
});

it('counts as unsent when it could not be sent, and the teacher stays signed in', async () => {
  host.online = false;
  ctx.FullVisionTeacher.setOnline(false);
  door.deleteObservation(copy);
  expect(await door.signOut(false)).toBe(
    '1 change hasn’t reached the server yet. If you sign out now, it will be lost.',
  );
  expect(host.signedIn).toBe(true);
  expect(await isOnServer()).toBe(true);
});
