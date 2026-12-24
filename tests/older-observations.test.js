/**
 * Notes older than the newest 500 a class opens with (shared/older-observations.ts): while any never came, no page may
 * say there are none, whatever the number on this device.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  askForOlder,
  readClassObservations,
  readMayHaveOlder,
  readOlderComing,
} from '../data-api/classObservations.ts';
import { _bundleToCache, _loadSavedCopy } from '../shared/data-class-bundle.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { deleteQuickOb } from '../shared/data-observations.ts';
import { forgetOlderHere } from '../shared/older-observations.ts';

const CID = 'c0000000-0000-4000-8000-000000000001';
const [ANA, GONE] = ['e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002'];
const kept = window.v2.getObservations;
let answer;

const row = (id, sid = ANA) => ({ id, body: id, created_at: '2026-11-10T17:00:00Z', enrollment_ids: [sid] });
/** A class the server has `total` notes for, `ofGone` of the newest 500 about a student who has left. */
const load = ({ total, ofGone = 0 }) =>
  _bundleToCache(CID, {
    version: 7,
    withdrawn_students: ofGone ? [{ enrollment_id: GONE, first_name: 'Gus', last_name: 'Gone' }] : [],
    observations: {
      total,
      observations: Array.from({ length: Math.min(total, 500) }, (_, i) => row(`n${i}`, i < ofGone ? GONE : ANA)),
    },
  });
const older = async () => {
  await _olderObservationsLoading[CID];
  return readMayHaveOlder(CID);
};
/** As the next opening has it: only what is saved on the device, and the server says nothing changed. */
const reopen = () => {
  forgetOlderHere();
  delete _cache.observations[CID];
  _loadSavedCopy(CID);
};
const refused = { data: null, error: { message: 'no answer' } };
const came = rows => ({ data: { observations: rows, has_more: false }, error: null });

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  saveCourses({ [CID]: { id: CID, name: 'Science 8' } });
  answer = refused;
  window.v2.getObservations = vi.fn(async () => answer);
});
afterEach(async () => {
  await _olderObservationsLoading[CID];
  window.v2.getObservations = kept;
  forgetOlderHere();
  for (const cached of [_cache.observations, _cache.withdrawn, _classVersion, _refreshState]) delete cached[CID];
  ClassCopies.removeClasses(cid => cid === CID);
  vi.restoreAllMocks();
});

it('knows older ones never came, though a student who left takes some of the 500 away', async () => {
  load({ total: 600, ofGone: 20 });
  expect(readOlderComing(CID)).toBe(true);
  expect(await older()).toBe(true);
  expect(readOlderComing(CID)).toBe(false);
});

it('still knows after a note is added, and after one is deleted', async () => {
  load({ total: 600 });
  await older();
  addQuickOb(CID, ANA, 'One more', [], null, null);
  expect(readMayHaveOlder(CID)).toBe(true);
  deleteQuickOb(CID, ANA, 'n3');
  deleteQuickOb(CID, ANA, 'n4');
  expect(readMayHaveOlder(CID)).toBe(true);
});

it('still knows when the class is opened again from its saved copy', async () => {
  load({ total: 600, ofGone: 20 });
  await older();
  reopen();
  expect(_classVersion[CID]).toBe(7); // the server may answer "not modified"
  expect(readMayHaveOlder(CID)).toBe(true);
});

it('knows they are in once they come, on this device too, even when they add nothing', async () => {
  for (const rows of [[row('old')], [row('old', GONE)], []]) {
    answer = refused;
    load({ total: 600, ofGone: 20 });
    await older();
    answer = came(rows);
    askForOlder(CID);
    expect(await older()).toBe(false);
    expect(readClassObservations(CID).some(({ text }) => text === 'old')).toBe(rows[0]?.enrollment_ids[0] === ANA);
    reopen();
    expect(readMayHaveOlder(CID)).toBe(false);
  }
});

it('asks again only for a class with older ones to come, from the page after what it has', async () => {
  load({ total: 500 });
  expect(readMayHaveOlder(CID)).toBe(false);
  askForOlder(CID);
  expect(window.v2.getObservations).not.toHaveBeenCalled();
  load({ total: 600, ofGone: 20 });
  await older();
  window.v2.getObservations.mockClear();
  askForOlder(CID);
  expect(window.v2.getObservations.mock.calls[0][1].page).toBe(3);
});

it('still owes them when the teacher changed the notes as the class was read again, and has it read again only for those', async () => {
  load({ total: 600 });
  await older();
  const reading = { snapshot: { observations: -1 } }; // a note was written after it started
  _refreshState[CID] = reading;
  answer = came([row('old')]);
  askForOlder(CID);
  expect(await older()).toBe(true);
  expect(reading.skipped).toBe(true);
  delete reading.skipped;
  answer = came([row('n1')]);
  askForOlder(CID);
  expect(await older()).toBe(false);
  expect(reading.skipped).toBeUndefined();
});

it('takes a copy saved before this was kept as one that may owe some, until it has asked and been answered', async () => {
  load({ total: 30 });
  const meta = JSON.parse(ClassCopies.get('bundle-meta', CID));
  delete meta.olderFrom;
  ClassCopies.set('bundle-meta', CID, JSON.stringify(meta));
  const isMarked = () => 'olderFrom' in JSON.parse(ClassCopies.get('bundle-meta', CID));
  reopen();
  expect(_classVersion[CID]).toBe(7); // the server may answer "not modified", as for any other copy
  expect(await older()).toBe(true);
  expect(window.v2.getObservations).not.toHaveBeenCalled(); // reading never asks

  askForOlder(CID);
  expect(await older()).toBe(true);
  expect(isMarked()).toBe(false);
  expect(window.v2.getObservations).toHaveBeenCalledTimes(1);

  reopen();
  answer = came([]);
  askForOlder(CID);
  expect(await older()).toBe(false);
  expect(isMarked()).toBe(true);
  reopen();
  askForOlder(CID);
  expect(window.v2.getObservations).toHaveBeenCalledTimes(2);
});
