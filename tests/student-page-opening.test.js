/**
 * A student's page whose class has to be opened first (data-api/open.ts, features/student/model/page.ts), when it doesn't
 * open: the page says so, and Try Again, which is `trySavingAgain`, brings it.
 */
import './setup.js';
import { syntheticClass } from './eval-fixture.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readClassState } from '../data-api/classes.ts';
import { couldNotOpen, leaveArchived, openClass, openClassId } from '../data-api/open.ts';
import { readClassAgain } from '../data-api/readAgain.ts';
import { trySavingAgain } from '../data-api/saving.ts';
import { readStudentPage } from '../features/student/model/page.ts';
import { CID, ENR, signIn } from './helpers/signed-in-class.js';

const OTHER = 'e0000000-0000-4000-8000-000000000002';
const page = () => readStudentPage(CID, ENR, { tab: '', observation: '', hadWork: false });
const seen = () => [page().state, page().notice];
/** The press, and what it starts: the dot's own check of a load that failed, or the page's asking again for a class
    that never began to load. */
const tryAgain = async () => {
  trySavingAgain();
  await (_refreshState[CID]?.running ?? readClassAgain(CID));
};
let server;
beforeEach(() => {
  server = signIn();
  delete _classLoads[CID];
  saveCourses({ [CID]: { id: CID, name: 'History 12' }, [OTHER]: { id: OTHER, name: 'Math 9' } });
});
afterEach(() => {
  vi.restoreAllMocks();
  server.signOut();
});

it('says so when the server refuses the class, and Try Again opens it (A5)', async () => {
  let isRefused = true;
  server.fake.on('get_class_bundle', () =>
    isRefused
      ? { data: null, error: { message: 'no', code: '504' } }
      : { data: { ...syntheticClass(), version: 1 }, error: null },
  );
  await openClass(CID);
  expect(seen()).toEqual(['failed', 'failed']);
  isRefused = false;
  await tryAgain();
  expect(seen()).toEqual(['found', null]);
});

it('says so when opening it breaks off before anything is asked, and Try Again opens it (A5)', async () => {
  const ready = vi.spyOn(window.v2Queue, 'ready').mockRejectedValueOnce(new Error('no outbox'));
  await expect(openClass(CID)).rejects.toThrow('no outbox');
  expect(ready).toHaveBeenCalled();
  expect(seen()).toEqual(['failed', 'failed']);
  await tryAgain();
  expect(seen()).toEqual(['found', null]);
});

it('forgets that it broke off once the class is opened again', async () => {
  vi.spyOn(window.v2Queue, 'ready').mockRejectedValueOnce(new Error('no outbox'));
  await expect(openClass(CID)).rejects.toThrow('no outbox');
  const again = openClass(CID);
  expect(seen()).toEqual(['coming', null]);
  await again;
  expect(seen()).toEqual(['found', null]);
  expect([readClassState(CID), couldNotOpen(CID)]).toEqual(['here', false]);
});

it('is never failed when another class is picked before it comes, nor when it is picked again', async () => {
  const states = [];
  const look = () => states.push(readClassState(CID));
  const first = openClass(CID);
  look();
  const other = openClass(OTHER);
  look();
  await Promise.all([first, other]);
  look();
  expect(couldNotOpen(CID)).toBe(false);
  const again = openClass(CID);
  look();
  await again;
  await _refreshState[CID].running; // it shows from what was read before, and is checked
  look();
  expect(states).toEqual(['coming', 'coming', 'here', 'coming', 'here']);
  expect(seen()).toEqual(['found', null]);
});

it('is not a failure when another class is picked before this one comes (A7)', async () => {
  const [first] = await Promise.all([openClass(CID), openClass(OTHER)]);
  expect(first).toBe(false);
  expect(seen()).toEqual(['closed', null]);
});

it('opens an archived class as any other, with the class saved as last open left alone', async () => {
  saveCourses({ [CID]: { id: CID, name: 'History 12', archived: true }, [OTHER]: { id: OTHER, name: 'Math 9' } });
  await openClass(OTHER);
  expect(seen()).toEqual(['closed', null]);
  let isRefused = true;
  server.fake.on('get_class_bundle', () =>
    isRefused
      ? { data: null, error: { message: 'no', code: '504' } }
      : { data: { ...syntheticClass(), version: 1 }, error: null },
  );
  expect(await openClass(CID)).toBe(true);
  expect(seen()).toEqual(['failed', 'failed']);
  isRefused = false;
  await tryAgain();
  expect(seen()).toEqual(['found', null]);
  expect([openClassId(), getActiveCourse(), getConfig().activeCourse]).toEqual([CID, OTHER, OTHER]);
  leaveArchived();
  expect(openClassId()).toBe(OTHER);
  const [archived] = await Promise.all([openClass(CID), openClass(OTHER)]);
  expect([archived, openClassId()]).toEqual([false, OTHER]);
});
