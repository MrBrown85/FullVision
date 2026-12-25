/**
 * A comment pinned to a student's writing in the new Grader when another device saved first (docs/plans/grader-parity.md,
 * G13), against a stand-in for the server that refuses a save made on an old list. Which words are kept is
 * tests/writing-comments-other-device.test.js's.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runInThisContext } from 'node:vm';
import { openPins } from '../data-api/pins.ts';
import { COURSES } from '../shared/data.ts';
import { signIn, U } from './helpers/pin-save-paths.js';

const sub = vi.hoisted(() => ({ id: 'aaaaaaaa-0000-4000-8000-000000000001' }));
vi.mock('../data-api/writing.ts', () => ({ writingFor: () => sub }));
runInThisContext(appSource('shared/offline-queue.ts'), { filename: 'shared/offline-queue.ts' });

const CID = U(1);
const note = (id, start, text) => ({ id, start, end: start + 5, text });
let session, server;
beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  localStorage.clear();
  window.v2Queue.clear();
  COURSES[CID] = {};
  Object.assign(sub, { assessment_id: U(31), enrollment_id: U(11), writing: { chars: 100 } });
  server = { rev: 1, comments: [note('first', 0, 'Clear claim.')] };
  session = signIn();
  session.fake.on('get_submission_writing', () => ({ data: { body: {}, ...server }, error: null }));
  session.fake.on('save_writing_comments', p => {
    if (p.p_base_rev !== server.rev) return { data: { result: 'changed', ...server }, error: null };
    server = { rev: server.rev + 1, comments: p.p_comments };
    return { data: { result: 'saved', rev: server.rev, given_rev: null }, error: null };
  });
});
afterEach(() => {
  delete COURSES[CID];
  window.v2Queue.clear();
  session.signOut();
});

it('keeps both devices’ comments, shows both, and goes on saving on top of them (G13)', async () => {
  const pins = await openPins({ classId: CID, studentId: U(11), assessmentId: U(31) }, sub.id, 100);
  const words = list => list.map(({ text }) => text);
  // The phone's lands while this one is open.
  server = { rev: 2, comments: [...server.comments, note('phone', 20, 'From the phone.')] };
  await pins.change(all => [...all, note('laptop', 40, 'From the laptop.')]);
  const both = ['Clear claim.', 'From the phone.', 'From the laptop.'];
  expect([words(server.comments), words(pins.now())]).toEqual([both, both]);

  await pins.change(all => all.map(each => (each.id === 'phone' ? { ...each, text: 'Said better.' } : each)));
  expect(words(server.comments)).toEqual(['Clear claim.', 'Said better.', 'From the laptop.']);
});
