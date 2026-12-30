/* Saved class copies, slice A (docs/plans/class-copies-indexeddb-plan.md, "Sign-out and shared computers"): nothing
   writes the IndexedDB database `fv-class-copies` yet, and every wipe deletes it, so a device is clean even after a
   rollback. The start-up sweep is the real guarantee: it deletes the database unless a class's bundle-meta names a
   store (none does in this build). Each test runs on the fake IndexedDB the outbox's tests use. */
import { appSource } from './helpers/app-source.js';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import * as appLevel from '../shared/app-level.ts';
import * as authCheck from '../shared/auth-check.ts';

// shared/supabase.ts imports these; run as text here, it reads them as globals.
Object.assign(globalThis, appLevel, authCheck);
import { ClassCopies, sweepDatabase } from '../shared/class-copies.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DB = 'fv-class-copies';
let fake;

function open(name) {
  return new Promise((ok, fail) => {
    const req = fake.indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('part');
    req.onsuccess = () => {
      req.result.close();
      ok();
    };
    req.onerror = () => fail(req.error);
  });
}
const names = async () => (await fake.indexedDB.databases()).map(d => d.name);
const gone = async () => {
  for (let i = 0; i < 20 && (await names()).includes(DB); i++) await new Promise(r => setTimeout(r, 5));
  return !(await names()).includes(DB);
};

beforeEach(() => {
  fake = createFakeIndexedDB();
  globalThis.indexedDB = fake.indexedDB;
  localStorage.clear();
});
afterEach(() => {
  delete globalThis.indexedDB;
});

describe('the saved class copies database is deleted', () => {
  it('by ClassCopies.clear()', async () => {
    await open(DB);
    ClassCopies.clear();
    expect(await gone()).toBe(true);
  });

  it('at start-up when no class record names a store, and not when one does', async () => {
    await open(DB);
    localStorage.setItem('gb-bundle-meta-c1', JSON.stringify({ version: 3 }));
    await sweepDatabase();
    expect(await names()).not.toContain(DB);

    await open(DB);
    localStorage.setItem('gb-bundle-meta-c2', JSON.stringify({ version: 3, store: 'idb' }));
    await sweepDatabase();
    expect(await names()).toContain(DB);
  });

  it('quietly when IndexedDB is absent or throws', async () => {
    delete globalThis.indexedDB;
    expect(() => ClassCopies.clear()).not.toThrow();
    await expect(sweepDatabase()).resolves.toBeUndefined();
    globalThis.indexedDB = {
      deleteDatabase() {
        throw new Error('private mode');
      },
    };
    expect(() => ClassCopies.clear()).not.toThrow();
    await expect(sweepDatabase()).resolves.toBeUndefined();
  });
});

describe('shared/supabase.ts', () => {
  const saved = { localStorage: globalThis.localStorage, location: globalThis.location };
  let getUser;

  function load() {
    globalThis.sessionStorage = { clear() {} };
    if (typeof document.cookie !== 'string') document.cookie = '';
    try {
      globalThis.location = { pathname: '/teacher/', hostname: 'fullvision.ca', href: '' };
    } catch {
      globalThis.location.href = '';
    }
    globalThis.__ENV = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_KEY: 'sbp_example_key' };
    globalThis.supabase = {
      createClient: () => ({
        auth: {
          signOut: async () => ({ error: null }),
          getSession: async () => ({ data: { session: null } }),
          getUser: () => getUser(),
          refreshSession: async () => ({ data: { session: null }, error: { status: 400, message: 'Not found' } }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        },
      }),
    };
    runInThisContext(appSource(resolve(root, 'shared/supabase.ts')), { filename: 'shared/supabase.ts' });
  }
  afterEach(() => {
    globalThis.localStorage = saved.localStorage;
  });

  it('on sign-out', async () => {
    load();
    await open(DB);
    globalThis.v2Queue = { stats: () => ({ queued: 0, deadLettered: 0 }), flush: async () => ({}) };
    globalThis.PhotoQueue = { wipe: async () => ({ ok: true }) };
    await window.signOut({ force: true });
    expect(await gone()).toBe(true);
  });

  it('and Sign Out takes this teacher’s saves off the device, but not what another has yet to send', async () => {
    load();
    const anothers = 'fv-outbox-aside-11111111-1111-4111-8111-111111111111';
    for (const key of ['fv-sync-queue-v1', 'gb-owner', 'sb-example-auth-token', anothers])
      localStorage.setItem(key, '{}');
    globalThis.v2Queue = { stats: () => ({ queued: 0, deadLettered: 0 }), flush: async () => ({}) };
    globalThis.PhotoQueue = { wipe: async () => ({ ok: true }) };
    await window.signOut({ force: true });
    expect(Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at))).toEqual([anothers]);
  });

  it('and a sign-in that ended leaves who was here last, for the saves still theirs, and nothing else of their classes', async () => {
    load();
    const [ana, queue] = ['11111111-1111-4111-8111-111111111111', '{"entries":[]}'];
    for (const key of ['gb-courses', 'gb-scores-c1', 'gb_theme']) localStorage.setItem(key, '{}');
    localStorage.setItem('gb-owner', ana);
    localStorage.setItem('fv-sync-queue-v1', queue);
    getUser = async () => ({ data: { user: null }, error: { status: 401, name: 'AuthApiError', message: 'expired' } });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    void window.requireAuth();
    const left = () =>
      Object.fromEntries(Object.keys(localStorage._store).map(key => [key, localStorage.getItem(key)]));
    await vi.waitFor(() => expect(left()).toEqual({ 'gb-owner': ana, 'fv-sync-queue-v1': queue }));
  });

  it('when the session has expired', async () => {
    load();
    await open(DB);
    getUser = async () => ({ data: { user: null }, error: { status: 401, name: 'AuthApiError', message: 'expired' } });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    void window.requireAuth();
    expect(await gone()).toBe(true);
  });
});
