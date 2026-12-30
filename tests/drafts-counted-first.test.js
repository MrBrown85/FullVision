/**
 * Who can see what: a class that stops keeping grades back gives its students every one it holds, those made on the
 * teacher's other device too. So the teacher is asked about all of them first, and with no server to ask nothing changes
 * (docs/plans/class-settings-parity.md, H9). Two devices of one teacher, on the live app's layer (door/pageSwitches.ts).
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';
import { demoServer } from '../layer/demo/server.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { openFullVision } from '../door/open.ts';
import { putTogether } from '../door/parts.ts';
import { changePage, countDrafts, readPageSwitches } from '../door/pageSwitches.ts';
import { sendNow, stopSending } from '../door/sending.ts';
import { standFor } from '../door/session.ts';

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
const DRAFT = { student: 's1', work: 'a1', part: 'level', put: { level: 3, sign: 0 } };

let isOut, tablet;
beforeEach(async () => {
  stopSending();
  isOut = false;
  vi.stubGlobal('reportError', failure => Promise.reject(failure)); // Node has none
  const answers = demoServer({
    now: () => Date.now(),
    classIds: () => ['art'],
    classOf: id => (id === 'art' ? CLASS : id === TEACHER ? { things: [] } : undefined),
    isOwn: id => id === TEACHER,
  });
  standFor({
    teacher: TEACHER,
    async ask(name, { p_device: device, p_class: classId, p_since: since, p_changes: changes }) {
      if (isOut) throw new TypeError('Failed to fetch');
      if (name === 'exchange') return answers.exchange({ device, classId, since, changes });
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
