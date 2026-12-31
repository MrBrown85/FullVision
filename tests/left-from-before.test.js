/**
 * A save: what the app before Dec 29 2026 had yet to send from this browser is never sent now, and stays where it is.
 * Sign Out deletes it, so Sign Out counts it first, with the photos of every teacher on this computer (layer/before.ts).
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { signOut } from '../data-api/account.ts';
import { readSaving } from '../data-api/saving.ts';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { leftBehind, outboxLeft } from './helpers/left-behind.js';

const [MINE, THEIRS] = ['aaaaaaaa-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-00000000000b'];
const save = (id, owner, endpoint = 'upsert_score') => ({ id, owner, endpoint, payload: { p_value: 3 } });

let databases;
beforeEach(() => {
  databases = createFakeIndexedDB().indexedDB;
  vi.stubGlobal('indexedDB', databases);
  vi.stubGlobal('reportError', failure => Promise.reject(failure)); // Node has none
  localStorage.setItem('sb-app-auth-token', JSON.stringify({ user: { id: MINE } }));
});
afterEach(() => localStorage.clear());

it('counts each save once wherever the old app kept it, and not another teacher’s', async () => {
  await outboxLeft(databases, [save('one', MINE), save('hers', THEIRS)], [save('refused', MINE)]);
  localStorage.setItem('fv-sync-queue-v1', JSON.stringify({ entries: [save('one', MINE), save('two', null)] }));
  expect(await signOut(false)).toMatch(/^3 changes haven’t reached the server yet/);
  expect(readSaving().words).toBe('All changes saved');
  expect(await signOut(false)).toMatch(/^3 changes/); // counting takes nothing away
});

it('counts the photos of every teacher here, since Sign Out deletes them all', async () => {
  await leftBehind(databases, 'fv-photo-queue', {
    meta: { keyPath: 'id', rows: [{ id: 'photo', owner: THEIRS, ids: {}, status: 'queued' }] },
  });
  // What asks where to put it is no second change, and neither is which class was last looked at.
  const asks = ['start_work_upload', 'note_course_opened'].map(endpoint => save(endpoint, MINE, endpoint));
  localStorage.setItem('fv-sync-queue-v1', JSON.stringify({ entries: asks }));
  expect(await signOut(false)).toMatch(/^1 change hasn’t reached the server yet/);
});

it('makes none of the old app’s databases by looking for them', async () => {
  vi.stubGlobal('signOut', async () => undefined);
  expect(await signOut(false)).toBe(null);
  expect((await databases.databases()).map(({ name }) => name).filter(name => name.startsWith('fv-'))).toEqual([]);
});
