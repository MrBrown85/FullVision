/**
 * Who can see what: a class that stops keeping grades back gives its students every one it holds, those made on the
 * teacher's other device too. So the teacher is asked about all of them first, and with no server to ask nothing changes
 * (docs/plans/class-settings-parity.md, H9). Two devices of one teacher, on the live app's layer (data-api/pageSwitches.ts).
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { openFullVision } from '../data-api/open.ts';
import { layer, putTogether } from '../data-api/parts.ts';
import { changePage, countDrafts, readPageSwitches } from '../data-api/pageSwitches.ts';
import { countWaiting } from '../data-api/saving.ts';
import { sendNow, stopSending } from '../data-api/sending.ts';
import { standFor } from '../data-api/session.ts';

const TEACHER = 'teacher';
vi.mock('../layer/browser-store.ts', () => ({ browserStore: async () => memoryStore('computer') }));

const CLASS = {
  things: [
    {
      ...{ thing: 'class', id: 'art' },
      fields: { name: 'Art', timeZone: 'America/Vancouver', studentPage: true, returns: 'on_return' },
    },
    { thing: 'person', id: 'p1', fields: { firstName: 'Ana', lastName: 'Made' } },
    { thing: 'student', id: 's1', fields: { person: 'p1', position: 0 } },
    { thing: 'assessment', id: 'a1', fields: { title: 'Essay', scoring: 'levels', assigned: '2026-10-01' } },
  ],
};
/** Another class of theirs. */
const OTHER = { things: [{ thing: 'class', id: 'maths', fields: { name: 'Maths', timeZone: 'America/Vancouver' } }] };
const DRAFT = { student: 's1', work: 'a1', part: 'level', put: { level: 3, sign: 0 } };

let isOut, atChange, stuck, tablet;
beforeEach(async () => {
  stopSending();
  isOut = false;
  stuck = null; // the class whose saves the server can't take
  atChange = null; // or the internet goes as a change is sent: 'before' the server has it, 'after', or 'after, for a moment'
  vi.stubGlobal('reportError', failure => Promise.reject(failure)); // Node has none
  const answers = demoServer({
    now: () => Date.now(),
    classIds: () => ['art', 'maths'],
    classOf: id => (id === 'art' ? CLASS : id === 'maths' ? OTHER : id === TEACHER ? { things: [] } : undefined),
    isOwn: id => id === TEACHER,
  });
  standFor({
    teacher: TEACHER,
    async ask(name, { p_device: device, p_class: classId, p_since: since, p_changes: changes }) {
      if (isOut) throw new TypeError('Failed to fetch');
      if (name === 'exchange') {
        if (changes.length && classId === stuck) throw Object.assign(new Error('Turned down'), { code: 'P0001' });
        const goes = changes.length ? atChange : null;
        isOut = goes === 'before' || goes === 'after';
        if (goes === 'before') throw new TypeError('Failed to fetch');
        const answer = await answers.exchange({ device, classId, since, changes });
        if (goes) throw new TypeError('Failed to fetch');
        return answer;
      }
      return name === 'my_classes' ? answers.classes() : null;
    },
  });
  await openFullVision(); // the computer
  const door = { put: async () => {}, arrived: async () => [], get: async () => new Blob([]) };
  tablet = putTogether({ teacher: TEACHER, server: answers, store: memoryStore('tablet'), door, changed: () => {} });
  await tablet.changes.open('art');
  await tablet.changes.send(['art']);
});

/** The tablet gives Ana a level, a draft until it is returned. */
const markOnTablet = async () => {
  tablet.changes.add('art', [DRAFT]);
  await tablet.changes.send(['art']);
};
/** What Ana has been given, by the server's word. */
const anaHas = async () => {
  await tablet.changes.send(['art']);
  return tablet.changes.read('art', 's1/a1').returned.given;
};

const RELEASES = [
  ['Student Page off', { isOn: false }],
  ['Return Grades to As Soon As I Save', { returns: 'on_save' }],
];

it.each(RELEASES)('%s, with no internet: not changed, and nothing held is given', async (_, change) => {
  await markOnTablet();
  isOut = true;
  // As the page asks: only a count lets the change go on.
  const drafts = await countDrafts('art');
  if (drafts !== null) await changePage('art', change);
  isOut = false;
  await sendNow();
  expect(await anaHas()).toBe(undefined);
  expect(readPageSwitches('art')).toMatchObject({ isOn: true, returns: 'on_return' });
  expect(drafts).toBe(null); // which the page says: Could not check for grades waiting to be returned

  // With the server there, the tablet's draft is counted, and given on the teacher's yes.
  expect(await countDrafts('art')).toBe(1);
  expect(await changePage('art', change)).toBe(true);
  await sendNow();
  expect(await anaHas()).toEqual([{ part: 'level', put: DRAFT.put }]);
});

it.each(RELEASES)('%s, the internet gone before the teacher says yes: not changed', async (_, change) => {
  expect(await countDrafts('art')).toBe(0);
  isOut = true;
  await markOnTablet();
  const isChanged = await changePage('art', change);
  isOut = false;
  await sendNow();
  expect(await anaHas()).toBe(undefined);
  expect(readPageSwitches('art')).toMatchObject({ isOn: true, returns: 'on_return' });
  expect(isChanged).toBe(false); // which the page says: Could not change this
});

const backOnline = async () => {
  atChange = null;
  isOut = false;
  await sendNow();
};

it.each(RELEASES)('%s, the internet gone as it is sent: never sent later', async (_, change) => {
  expect(await countDrafts('art')).toBe(0);
  atChange = 'before';
  const isChanged = await changePage('art', change);
  await new Promise(resolve => setTimeout(resolve, 80)); // one that waits is tried soon after
  expect(countWaiting()).toBe(0);
  await markOnTablet();
  await backOnline();
  expect(await anaHas()).toBe(undefined);
  expect(readPageSwitches('art')).toMatchObject({ isOn: true, returns: 'on_return' });
  expect(isChanged).toBe(false);
  // Asked again, it counts the tablet's draft.
  expect(await countDrafts('art')).toBe(1);
});

it.each(RELEASES)('%s, only the answer lost: the switch follows what the server has', async (_, change) => {
  await markOnTablet();
  expect(await countDrafts('art')).toBe(1);
  atChange = 'after';
  expect(await changePage('art', change)).toBe(false); // it can't be known yet
  await backOnline();
  expect(readPageSwitches('art')).toMatchObject(change);
  expect(await anaHas()).toEqual([{ part: 'level', put: DRAFT.put }]);
});

it('Student Page off, its answer lost and the internet back at once: made, and said so', async () => {
  expect(await countDrafts('art')).toBe(0);
  atChange = 'after, for a moment';
  expect(await changePage('art', { isOn: false })).toBe(true);
  expect(readPageSwitches('art').isOn).toBe(false);
});

it.each(RELEASES)('%s, while a save is stuck in another class: counted and changed', async (_, change) => {
  stuck = 'maths';
  await layer().changes.open('maths');
  layer().changes.add('maths', [{ thing: 'class', id: 'maths', part: 'name', put: 'Mathematics' }]);
  await markOnTablet();
  expect(await countDrafts('art')).toBe(1);
  expect(await changePage('art', change)).toBe(true);
  expect(readPageSwitches('art')).toMatchObject(change);
  expect(await anaHas()).toEqual([{ part: 'level', put: DRAFT.put }]);
  expect(countWaiting()).toBe(1);
});

it.each(RELEASES)('%s, while a save is stuck in the class itself: not changed', async (_, change) => {
  expect(await countDrafts('art')).toBe(0);
  stuck = 'art';
  layer().changes.add('art', [{ ...DRAFT, put: { level: 1, sign: 0 } }]);
  expect(await countDrafts('art')).toBe(null);
  expect(await changePage('art', change)).toBe(false);
  expect(readPageSwitches('art')).toMatchObject({ isOn: true, returns: 'on_return' });
  expect(await anaHas()).toBe(undefined);
});
