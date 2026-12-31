/**
 * A mark that isn't reaching the server is said on the sync dot within half a minute, and at once when it never will
 * (LA2: a teacher could mark all day with nothing saved but on that computer). The words are the app's own (CLAUDE.md,
 * rule 5). The door's own files, on a pretend server.
 */
import './setup.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { memoryStore } from '../layer/memory-store.ts';

const [ROOM, ADA, LAB] = ['room', 'ada', 'lab'];
const PROBLEM = "Some changes couldn't be saved";
const OFFLINE = 'Offline — changes are saved on this device';
const SYNCING = 'Syncing...';
const coded = (code, status) => Object.assign(new Error('Turned down by the test'), { code, status });

let door;
let answer;
beforeAll(async () => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  const [session, parts, sending, saving] = await Promise.all(
    ['session', 'parts', 'sending', 'saving'].map(name => import(`../data-api/${name}.ts`)),
  );
  const news = { number: 1, whole: false, outcomes: [], things: [], marks: [], returns: [] };
  const landed = ({ p_changes: changes }) => ({
    ...news,
    outcomes: changes.map(({ id }) => ({ id, is: 'done', passedOver: [] })),
  });
  answer = landed;
  const ask = async (name, asks) => (name === 'exchange' ? answer(asks) : []);
  session.standFor({ teacher: 'teacher', ask });
  const layer = parts.putTogether({
    teacher: 'teacher',
    server: session.server,
    store: memoryStore('made-up'),
    door: session.files,
    changed: sending.sendSoon,
  });
  parts.openFor({ ...layer, classes: { read: () => [], refresh: async () => {} } });
  await layer.changes.open(ROOM);
  sending.startSending();
  await vi.advanceTimersByTimeAsync(100);
  door = {
    landed,
    mark: () => layer.changes.add(ROOM, [{ student: ADA, work: LAB, part: 'comment', put: 'Seen' }]),
    dot: () => saving.readSaving().words,
    waiting: () => saving.countWaiting(),
    ended: () => Promise.reject(new session.Refused('not signed in')),
    leave: sending.stopSending,
  };
});
afterAll(() => {
  door.leave();
  vi.useRealTimers();
});

const silent = async () => {
  throw new Error('Failed to fetch');
};

it.each([
  ['the connection gives no answer', silent, OFFLINE],
  ['the server is in trouble', () => Promise.reject(coded('57014', 500)), PROBLEM],
  ['the database only reads for now', () => Promise.reject(coded('25006', 405)), PROBLEM],
])('%s: the mark waits, the dot says so after half a minute, and not before', async (_what, fault, words) => {
  answer = fault;
  door.mark();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(door.dot()).toBe(SYNCING);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(door.dot()).toBe(words);
  answer = door.landed;
  await vi.advanceTimersByTimeAsync(31_000);
  expect([door.dot(), door.waiting()]).toEqual(['All changes saved', 0]);
});

it('the server won’t answer for the class: the dot says so at once, and the mark is kept', async () => {
  answer = () => Promise.reject(coded('42501', 403));
  door.mark();
  await vi.advanceTimersByTimeAsync(1000);
  expect([door.dot(), door.waiting()]).toEqual([PROBLEM, 1]);
});

it('the sign-in ends after a mark was refused: the dot says Signed out, which the teacher can put right', async () => {
  answer = door.landed;
  await vi.advanceTimersByTimeAsync(31_000);
  answer = asks => {
    const said = door.landed(asks);
    return { ...said, outcomes: said.outcomes.map(({ id }) => ({ id, is: 'refused', why: 'not possible' })) };
  };
  door.mark();
  await vi.advanceTimersByTimeAsync(1000);
  expect([door.dot(), door.waiting()]).toEqual([PROBLEM, 0]);
  answer = door.ended;
  door.mark();
  await vi.advanceTimersByTimeAsync(1000);
  expect([door.dot(), door.waiting()]).toEqual(['Signed out — changes are waiting until you sign in', 1]);
});
