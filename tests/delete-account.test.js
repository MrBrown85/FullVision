/**
 * Delete Account, and Restore after it. What waits is sent first, or the teacher is told what would be lost; nothing is
 * signed out unless the server took it; and a Restore that is too late never opens classes that go that night.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import { movedTo, sampleOf } from '../layer/demo/sample.ts';
import { demoServer } from '../layer/demo/server.ts';
import { packTeacherPack } from '../scripts/build-teacher-pack.mjs';
import { promptRestoreAccount } from '../shared/sign-in.ts';
import { fakeHost, runPack, settle, TEACHER } from './helpers/teacher-pack.js';

const sample = movedTo(JSON.parse(readFileSync('data-api/sampleClass.json', 'utf8')), Date.now());
const classId = sample.id;
let server, host, ctx, door, copy, goneAt, wasThereWhenDeleted;

beforeEach(async () => {
  [goneAt, wasThereWhenDeleted] = [null, null];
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
    soft_delete_teacher: async () => {
      wasThereWhenDeleted = await isOnServer();
      goneAt = new Date().toISOString();
      return null;
    },
  });
  ({ ctx } = await runPack({ host, storage: new Map(), pack: packTeacherPack }));
  ctx.crypto.randomUUID = () => randomUUID(); // as the app gives it
  ctx.FullVisionTeacher.setOnline(true);
  door = ctx.FullVisionDoor;
  await door.openSignedIn();
  for (let i = 0; i < 100 && door.readSaving().state !== 'saved'; i++) await settle(50);
  const { things } = await server.exchange({ device: 'other', classId, since: null, changes: [] });
  const seen = things.find(({ thing, goneAt: gone, fields }) => thing === 'observation' && !gone && fields.student);
  copy = { classId, studentId: seen.fields.student, id: seen.id };
});

async function isOnServer() {
  const { things } = await server.exchange({ device: 'other', classId, since: null, changes: [] });
  return things.some(({ id, goneAt: gone }) => id === copy.id && !gone);
}

const plain = value => JSON.parse(JSON.stringify(value));

it('sends what waits first, then deletes the account and signs out', async () => {
  door.deleteObservation(copy);
  expect(plain(await door.deleteAccount(false))).toEqual({ lost: null, problem: null });
  expect(wasThereWhenDeleted).toBe(false);
  expect(goneAt).not.toBeNull();
  expect(host.signedIn).toBe(false);
});

it('says what would be lost when it can’t be sent, and deletes nothing', async () => {
  host.online = false;
  ctx.FullVisionTeacher.setOnline(false);
  door.deleteObservation(copy);
  expect(plain(await door.deleteAccount(false))).toEqual({
    lost: '1 change hasn’t reached the server yet. If you delete your account now, it will be lost.',
    problem: null,
  });
  // Told, and going on all the same: with no connection the account can't be deleted, so nothing is lost.
  expect((await door.deleteAccount(true)).problem).toContain('Check your internet');
  expect([goneAt, host.signedIn]).toEqual([null, true]);
  host.online = true;
  ctx.FullVisionTeacher.setOnline(true);
  expect(plain(await door.deleteAccount(false))).toEqual({ lost: null, problem: null });
  expect(wasThereWhenDeleted).toBe(false);
});

it('stays signed in when the server turns it down', async () => {
  const request = host.request;
  host.request = (json, done, file) =>
    JSON.parse(json).path.endsWith('/soft_delete_teacher')
      ? setTimeout(() => done(500, '{"code":"XX000","message":"broken"}'), 0)
      : request(json, done, file);
  expect((await door.deleteAccount(false)).problem).toContain('is not deleted');
  expect(host.signedIn).toBe(true);
});

it('names the day that is 30 days on', async () => {
  // January 1 and 30 days is January 31 (Colin's own words, Jan 1 2027).
  const { ctx: app, close } = await runPack({ now: '2027-01-01T15:00:00', pack: packTeacherPack });
  const words = app.FullVisionDoor.deletionWords();
  close?.();
  expect(words).toBe(
    'Your account, your classes and your students’ records will be permanently deleted on January 31. Until then, sign in to restore them. First, check that your grades are saved where your district requires.',
  );
});

/** A server that turns Restore down, as it does from 30 days on. `then` is what it says of the account after. */
function refusing(then) {
  const asked = [];
  let hasRefused = false;
  const rpc = async name => {
    asked.push(name);
    if (name === 'restore_teacher') {
      hasRefused = true;
      return { data: null, error: { code: 'P0002', message: 'no pending deletion found for this teacher' } };
    }
    return { data: { deleted_at: hasRefused ? then : '2026-12-01T12:00:00Z' }, error: null };
  };
  const signOut = async () => void asked.push('signOut');
  globalThis.getSupabase = () => ({ rpc, auth: { signOut } });
  return asked;
}

it('a Restore that is too late says so and signs out', async () => {
  const asked = refusing('2026-12-01T12:00:00Z');
  const said = [];
  const isIn = await promptRestoreAccount(
    { email: 't@example.ca' },
    words => said.push(words),
    async () => true,
  );
  expect(isIn).toBe(false);
  expect(asked.at(-1)).toBe('signOut');
  expect(said).toEqual([expect.stringContaining('can’t be restored')]);
});

it('one already restored on another device opens', async () => {
  const asked = refusing(null);
  expect(
    await promptRestoreAccount(
      { email: 't@example.ca' },
      () => {},
      async () => true,
    ),
  ).toBe(true);
  expect(asked).not.toContain('signOut');
});

it('the app is told the same', async () => {
  let isClosed = true;
  host.answers.bootstrap_teacher = () => ({ deleted_at: isClosed ? '2026-12-01T12:00:00Z' : null });
  const request = host.request;
  host.request = (json, done, file) =>
    JSON.parse(json).path.endsWith('/restore_teacher')
      ? setTimeout(() => done(404, '{"code":"P0002","message":"no pending deletion found"}'), 0)
      : request(json, done, file);
  expect(await door.restoreAccount()).toContain('can’t be restored');
  isClosed = false;
  expect(await door.restoreAccount()).toBeNull();
  host.online = false;
  await expect(door.restoreAccount()).rejects.toBeTruthy();
});
