/**
 * What a teacher left on the iPhone and never came back for (docs/decisions/2026-12-30-kept-work-goes-after-30-days.md): the
 * app's own copy of the data layer, run as the phone runs it, on days of its own. The web's are e2e-saves/kept-too-long.spec.js,
 * and that the app asks for it, on a phone whose clock is right, is KeptWorkTests.swift.
 */
import { randomUUID } from 'node:crypto';
import { beforeEach, expect, it } from 'vitest';
import { packForPhone } from '../scripts/build-teacher-pack.mjs';
import { fakeHost, runPack, TEACHER } from './helpers/teacher-pack.js';

const OTHER = { id: 'bbbbbbbb-0000-4000-8000-00000000000b', email: 'other@example.ca' };
let host;

/** A mark and a photo of theirs wait to be sent. */
function leaves({ id }, name) {
  const edits = [{ student: 's1', work: 'a1', part: 'note', put: 'Good' }];
  const change = { id: `c-${name}`, classId: 'k1', madeAt: 1, edits, shows: edits, touched: [] };
  host.rows.write(
    JSON.stringify([{ space: `fullvision ${id} waiting`, key: change.id, value: JSON.stringify(change) }]),
  );
  const photo = host.files.put(Buffer.from('a photo').toString('base64'), 'image/jpeg');
  const meta = { id: `f-${name}`, owner: `fullvision ${id}`, file: { id: `f-${name}`, classId: 'k1' } };
  host.files.keep(JSON.stringify([{ meta, photo, thumb: null }]));
}

const isHere = ({ id }, name) => [
  host.rows.read(`fullvision ${id} waiting`).includes(`c-${name}`),
  host.files.waiting().includes(`f-${name}`),
];
const HERE = [true, true];
const GONE = [false, false];

beforeEach(() => {
  host = fakeHost({ me: () => null, my_classes: () => [] });
  host.storage = new Map();
  // Every save is told to come back later, so nothing goes by being sent.
  const { request } = host;
  host.request = (json, done, file) =>
    json.includes('/rpc/exchange') ? setTimeout(() => done(503, '{}'), 0) : request(json, done, file);
  leaves(TEACHER, 'first');
});

/** FullVision opened so many days on, with `who` signed in, or nobody. */
async function opened(days, who = null) {
  host.session = () => who && JSON.stringify({ access_token: 'token', expires_at: Date.now() / 1000 + 1e8, user: who });
  const now = new Date(2027, 0, 5 + days, 9).toISOString();
  const { ctx, close } = await runPack({ host, storage: host.storage, pack: packForPhone, now });
  ctx.crypto.randomUUID = () => randomUUID();
  if (who) await ctx.FullVisionDoor.openSignedIn();
  await ctx.FullVisionTeacher.letOldWorkGo();
  close();
}

it('keeps it for 30 days from the first one its teacher was found away, and then it goes', async () => {
  await opened(0);
  await opened(30);
  expect(isHere(TEACHER, 'first')).toEqual(HERE);
  await opened(31);
  expect(isHere(TEACHER, 'first')).toEqual(GONE);
});

it('counts a teacher who has been back from the next day they are away', async () => {
  await opened(0);
  await opened(20, TEACHER);
  await opened(40);
  await opened(70);
  expect(isHere(TEACHER, 'first')).toEqual(HERE);
  await opened(71);
  expect(isHere(TEACHER, 'first')).toEqual(GONE);
});

it('never takes the work of the one signed in, however long, and theirs is not the other’s', async () => {
  leaves(OTHER, 'second');
  await opened(0, OTHER);
  await opened(30, OTHER);
  expect([isHere(TEACHER, 'first'), isHere(OTHER, 'second')]).toEqual([HERE, HERE]);
  await opened(31, OTHER);
  await opened(400, OTHER);
  expect([isHere(TEACHER, 'first'), isHere(OTHER, 'second')]).toEqual([GONE, HERE]);
});
