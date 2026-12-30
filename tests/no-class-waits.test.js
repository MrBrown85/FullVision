/**
 * One class's trouble holds up no other's marks (S13): the server answers for one of a teacher's classes, and for the other
 * it gives no answer, or never says a thing. The words on the sync dot are the app's own (CLAUDE.md, rule 5). The door's own
 * files, on a pretend server, with the clock in the test's hands.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { memoryStore } from '../layer/memory-store.ts';

const [GOOD, BAD] = ['good', 'bad'];
const OFFLINE = 'Offline — changes are saved on this device';

let door;
let answer; // what becomes of a request for the class that fails
let landed;
beforeEach(async () => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  const [session, parts, sending, saving] = await Promise.all(
    ['session', 'parts', 'sending', 'saving'].map(name => import(`../door/${name}.ts`)),
  );
  landed = [];
  const good = ({ p_class: classId, p_changes: changes }) => {
    landed.push(...changes.map(() => classId));
    const outcomes = changes.map(({ id }) => ({ id, is: 'done', passedOver: [] }));
    return { number: 1, whole: false, outcomes, things: [], marks: [], returns: [] };
  };
  answer = good;
  session.standFor({
    teacher: 'teacher',
    ask: async (name, asks) => (name !== 'exchange' ? [] : asks.p_class === BAD ? answer(asks) : good(asks)),
  });
  const layer = parts.putTogether({
    teacher: 'teacher',
    server: session.server,
    store: memoryStore('made-up'),
    door: session.files,
    changed: sending.sendSoon,
  });
  parts.openFor({ ...layer, classes: { read: () => [], refresh: async () => {} } });
  for (const id of [BAD, GOOD]) await layer.changes.open(id);
  sending.startSending();
  await vi.advanceTimersByTimeAsync(100);
  door = {
    good,
    mark: classId => layer.changes.add(classId, [{ student: 'ada', work: 'lab', part: 'comment', put: 'Seen' }]),
    dot: () => saving.readSaving().words,
    leave: sending.stopSending,
  };
});
afterEach(async () => {
  answer = door.good;
  await vi.advanceTimersByTimeAsync(200_000);
  door.leave();
  vi.useRealTimers();
});

const marksIn = classId => landed.filter(each => each === classId).length;
const never = () => new Promise(() => {});
const seconds = many => vi.advanceTimersByTimeAsync(many * 1000);

it('a request that never ends is given up after half a minute: the mark behind it goes, and the dot says why one waits', async () => {
  answer = never;
  door.mark(BAD);
  await seconds(1);
  door.mark(GOOD);
  await seconds(27);
  expect([marksIn(GOOD), door.dot()]).toEqual([0, 'Syncing...']);
  await seconds(4);
  expect([marksIn(GOOD), door.dot()]).toEqual([1, OFFLINE]);
  answer = door.good;
  await seconds(100); // the one on its way is given a minute
  expect([marksIn(BAD), door.dot()]).toEqual([1, 'All changes saved']);
});

it('a class that takes over a minute to come, on slow internet, comes in the end', async () => {
  const slowly = asks => new Promise(resolve => setTimeout(() => resolve(door.good(asks)), 70_000));
  answer = slowly;
  door.mark(BAD);
  await seconds(300);
  expect(door.dot()).toBe('All changes saved');
});
