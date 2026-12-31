/**
 * A class that can't be read says so on every page, and Try Again reads it (data-api/open.ts, the live app's layer). A page
 * keeps what it last read until it is told of a change, so one nobody told said "Loading this class…" for good: a teacher
 * could not see that class's grades, nor that anything was wrong. The page here is one that asked while it was on its way.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { readClassDetails } from '../data-api/classDetails.ts';
import { onChange, onElsewhere } from '../data-api/changes.ts';
import { bring, isLocked, openClass, openClassId, openFullVision } from '../data-api/open.ts';
import { readClassAgain } from '../data-api/readAgain.ts';
import { readSaving, trySavingAgain } from '../data-api/saving.ts';
import { sendNow, stopSending } from '../data-api/sending.ts';
import { standFor } from '../data-api/session.ts';
import { readStudents } from '../data-api/students.ts';

const TEACHER = 'teacher';
let refused, faulty, held, store;
// Node has no IndexedDB. The layer's own store for tests takes its place.
vi.mock('../layer/browser-store.ts', () => ({ browserStore: async () => store }));

/** A class of two. */
const classOf = id => ({
  things: [
    { thing: 'class', id, fields: { name: id, timeZone: 'America/Vancouver', gradingStyle: 'letter' } },
    ...['Ana', 'Ben'].flatMap((firstName, position) => [
      { thing: 'person', id: `${id}-p${position}`, fields: { firstName, lastName: 'Made' } },
      { thing: 'student', id: `${id}-s${position}`, fields: { person: `${id}-p${position}`, position } },
    ]),
  ],
});

beforeEach(async () => {
  stopSending();
  vi.stubGlobal('reportError', failure => Promise.reject(failure)); // Node has none
  refused = new Set(); // no answer comes for these
  faulty = new Set(); // the server answers that it can't
  held = new Map(['music', 'art', 'band'].map(id => [id, classOf(id)]));
  const answers = demoServer({
    now: () => Date.now(),
    classIds: () => [...held.keys()],
    classOf: id => held.get(id) ?? (id === TEACHER ? { things: [] } : undefined),
    isOwn: id => id === TEACHER,
  });
  standFor({
    teacher: TEACHER,
    async ask(name, { p_device: device, p_class: classId, p_since: since, p_changes: changes }) {
      if (refused.has(classId)) throw new TypeError('Failed to fetch');
      if (faulty.has(classId)) throw Object.assign(new Error('canceling statement'), { code: '57014' });
      if (name === 'exchange') return answers.exchange({ device, classId, since, changes });
      return name === 'my_classes' ? answers.classes() : null;
    },
  });
  store = memoryStore('dev');
  await openFullVision(); // on Music
});
afterEach(async () => {
  refused.clear();
  await openClass('music'); // the one open is the page's, not the device's
});

/** What a page shows of a class: read at first, and again only when it is told. */
function pageOn(classId) {
  const page = {};
  const look = () => {
    const { problem, students } = readClassDetails(classId);
    Object.assign(page, { problem, students });
  };
  look();
  page.stop = onChange(({ data }) => data && look());
  return page;
}
const told = () => new Promise(resolve => setTimeout(resolve));

it('a class the server can’t give says it didn’t load, and Try Again reads it', async () => {
  // The internet is known to be out before this class is asked for, so nothing else is news.
  refused.add('band').add('art');
  await bring('band').catch(() => undefined);
  await told();
  const page = pageOn('art');
  expect(page).toMatchObject({ problem: null, students: null }); // on its way
  await bring('art').catch(() => undefined);
  await told();
  expect(page).toMatchObject({ problem: 'failed', students: null });

  // Still out: it says so again, and doesn't go back to loading.
  await readClassAgain('art');
  await told();
  expect(page).toMatchObject({ problem: 'failed', students: null });

  refused.clear();
  await readClassAgain('art');
  await told();
  expect(page).toMatchObject({ problem: null, students: 2 });
  page.stop();
});

it('a class this device has kept shows with no internet', async () => {
  await bring('art');
  stopSending();
  refused.add('band').add('art').add('music');
  await openFullVision(); // opened again later
  await bring('band').catch(() => undefined);
  await told();
  const page = pageOn('art');
  expect(page.students).toBe(null);
  await bring('art');
  await told();
  expect(page).toMatchObject({ problem: null, students: 2 });
  page.stop();
});

/** What the page on screen shows: the class picked, how it went, and whose students. */
const onScreen = () => {
  const id = openClassId();
  const { problem, students } = readClassDetails(id);
  return { id, problem, students, names: readStudents(id, 'firstName').map(({ name }) => name) };
};
const NOT_READ = { id: 'art', problem: 'failed', students: null, names: [] };

it.each([
  ['Try Again', () => trySavingAgain()],
  ['the internet coming back', () => sendNow()], // as data-api/sending.ts does by itself
])('a class picked that can’t be read is the one open, says so, and comes with %s', async (_, again) => {
  expect(onScreen()).toMatchObject({ id: 'music', students: 2 });
  refused.add('art');
  const picked = openClass('art').catch(() => 'failed');
  expect(isLocked()).toBe(true); // nothing is typed into the class before it meanwhile
  expect(await picked).toBe('failed');
  expect(isLocked()).toBe(false);
  expect(onScreen()).toEqual(NOT_READ);
  expect(readSaving()).toEqual({ state: 'problem', words: "Couldn't load this class." });

  refused.clear();
  again();
  await vi.waitFor(() => expect(onScreen()).toMatchObject({ id: 'art', problem: null, students: 2 }));
  expect(readSaving().state).toBe('saved');
});

it('the class before one that can’t be read opens again, and stays', async () => {
  refused.add('art').add('music');
  await openClass('art').catch(() => undefined);
  expect(await openClass('music')).toBe(true); // from this device, with no internet
  expect(onScreen()).toMatchObject({ id: 'music', problem: null, students: 2 });
  expect(onScreen().names).toEqual(['Ana Made', 'Ben Made']);
  refused.clear();
  await sendNow(); // the other comes behind it, and doesn't take its place
  await told();
  expect(openClassId()).toBe('music');
});

it('of two picked quickly the last is open, though the first can’t be read', async () => {
  faulty.add('art');
  const first = openClass('art').catch(() => 'failed');
  const last = openClass('band');
  expect(await first).toBe('failed');
  expect(await last).toBe(true);
  expect(onScreen()).toMatchObject({ id: 'band', problem: null, students: 2 });
});

it('on the phone, a class that didn’t load is drawn once it comes', async () => {
  vi.stubGlobal('__MOBILE', true); // as teacher-mobile's page says of itself
  const redraw = vi.fn();
  onElsewhere(redraw);
  refused.add('art');
  await openClass('art').catch(() => undefined); // the phone stays on it, and says it will try again
  await told();
  redraw.mockClear();
  refused.clear();
  await sendNow(); // as data-api/sending.ts does by itself
  await told();
  expect(redraw).toHaveBeenCalled();
  vi.stubGlobal('__MOBILE', undefined);
});
