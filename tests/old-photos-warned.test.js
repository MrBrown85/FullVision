/**
 * A teacher is told before a year's silence deletes what students handed in, on the live app's data layer. The words and
 * the 30 days are docs/DECISIONS.md's ("Photos stay with the class", Nov 17 2026). The files go in the first run of
 * fv-clear-out, 03:47 UTC each night, once a class is a year unopened. Which classes the server names:
 * database/tests/clear-out.test.mjs.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openOnDoor, useDoor } from './helpers/class-on-door.js';

const DAY = 86_400_000;
const NOW = Date.parse('2027-12-01T20:00:00Z');
const names = { open: 'Math 8', kites: 'Kites 9', reefs: 'Reefs 10' };

useDoor();
const { lookForOldPhotos, readOldPhotos } = await import('../data-api/oldPhotos.ts');
const { noteChoice } = await import('../data-api/changes.ts');
const { standFor } = await import('../data-api/session.ts');
const { openFor } = await import('../data-api/parts.ts');

let asked, parts;
/** The app as it starts, with the first class open. `answer`: what the server says to photos_going. */
async function start(answer) {
  asked = [];
  standFor({ teacher: 'teacher', ask: async name => (asked.push(name), answer()) });
  parts = await openOnDoor({ id: 'open', fields: { name: names.open }, things: [] });
  const listed = Object.entries(names).map(([id, name]) => ({ id, name, role: 'owner', isArchived: id === 'reefs' }));
  openFor({ ...parts, classes: { read: () => listed, refresh: async () => undefined } });
  noteChoice();
}
const row = (id, daysFromNow) => ({ class: id, goAfter: new Date(NOW + daysFromNow * DAY).toISOString(), files: 3 });
const warned = () => readOldPhotos('open').map(({ classId, words }) => [classId, words]);

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

it('names each class whose photos go within 30 days, the soonest first, with the day they go', async () => {
  // Due at 20:00 UTC on December 21 and 11. The next run is 03:47 UTC, still that evening in BC.
  await start(() => [row('reefs', 20), row('kites', 10), row('open', 5), row('gone', 5)]);
  await lookForOldPhotos();
  const line = (name, day) =>
    `Photos in ${name} will be deleted on ${day} because the class hasn't been opened for a year. Open it to keep them.`;
  expect(warned()).toEqual([
    ['kites', line('Kites 9', 'Dec 11')],
    ['reefs', line('Reefs 10', 'Dec 21')],
  ]);
});

it('says nothing until 30 days before, and never names a night that has passed', async () => {
  await start(() => [row('kites', 31), row('reefs', -3)]);
  await lookForOldPhotos();
  expect(warned().map(([id, words]) => [id, /on (.+) because/.exec(words)[1]])).toEqual([['reefs', 'Dec 1']]);
});

it('drops a class once it is opened, which keeps its photos', async () => {
  await start(() => [row('kites', 10)]);
  await lookForOldPhotos();
  expect(warned()).toHaveLength(1);
  await parts.changes.open('kites');
  noteChoice();
  expect(warned()).toEqual([]);
});

it('says nothing and throws nothing while the server has no such function, and asks it once', async () => {
  const missing = { code: 'PGRST202', message: 'Could not find the function public.photos_going' };
  await start(() => Promise.reject(missing));
  await lookForOldPhotos();
  await lookForOldPhotos();
  expect([warned(), asked]).toEqual([[], ['photos_going']]);
});

it('asks again when no answer came', async () => {
  let isOnline = false;
  await start(() => (isOnline ? [row('kites', 10)] : Promise.reject(new TypeError('Failed to fetch'))));
  await lookForOldPhotos();
  isOnline = true;
  await lookForOldPhotos();
  expect(warned()).toHaveLength(1);
});
