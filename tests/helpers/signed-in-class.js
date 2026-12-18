/* A signed-in teacher with one class on a fake server and the real outbox: the setting of the server-move tests
   (tests/outbox-made-ago.test.js and its neighbours). The server is tests/helpers/fake-supabase.js. */
import { appSource } from './app-source.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { makeFakeSupabase, settle } from './fake-supabase.js';
import { syntheticClass } from '../eval-fixture.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
// Production loads the outbox next to shared/data.ts; so do these tests.
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), { filename: 'shared/offline-queue.ts' });

// The page's toast needs a document these tests do not have; a save cut off by a test's end may raise it.
globalThis.showSyncToast = () => {};

export const CID = 'e0000000-0000-4000-8000-000000000001';
export const ENR = 'e0000000-0000-4000-8000-000000000100';
export const SEC = 'e0000000-0000-4000-8000-000000000700';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const LOCAL = /^[a-z]+_?[0-9a-z]+$/i;

/** The outbox's entries as it stores them (queued() gives copies without what an entry waits on). */
export const stored = name =>
  JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}').entries.filter(e => e.endpoint === name);

export const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });

/** The page's memory of the class, as a reload leaves it: empty. Storage is the caller's to keep or clear. */
export function forgetMemory() {
  Object.keys(_DATA_KEYS).forEach(field => delete _cache[field][CID]);
  [_classVersion, _classFresh, _refreshState, _loadError, _localWrites].forEach(map => delete map[CID]);
  _serverState = {};
  _dirtyMarked = {};
  clearProfCache();
}

/** Starts each test: a fake server whose class download answers `not_modified` when asked about the version it
 * holds, the outbox empty, and the class not loaded yet. `server.bundle` is merged into what the download sends;
 * `server.version` is the class's version. */
export function signIn() {
  const kept = { getSupabase: globalThis.getSupabase, useSupabase: _useSupabase, teacher: _teacherId };
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-a';
  ChangeAge.refused = false;
  ChangeAge.placed.clear();
  globalThis.__FV_CLASS_BUNDLE = true;
  localStorage.clear();
  forgetMemory();
  const fake = makeFakeSupabase();
  const server = { version: 1, bundle: {}, goalDates: {}, coreSelf: {} };
  fake.on('get_class_bundle', p =>
    p.p_if_version === server.version
      ? { data: { not_modified: true, version: server.version }, error: null }
      : { data: Object.assign(syntheticClass(), server.bundle, { version: server.version }), error: null },
  );
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  fake.on('list_course_goal_dates', () => ({ data: server.goalDates, error: null }));
  fake.on('list_course_core_self_assessments', () => ({ data: server.coreSelf, error: null }));
  globalThis.getSupabase = () => fake;
  setOnline(true);
  window.v2Queue.clear();
  saveCourses({ [CID]: { id: CID, name: 'History 12' } });
  saveConfig({ activeCourse: CID });
  const callsTo = name => fake.calls.filter(c => c.name === name).map(c => c.params);
  async function sendAll() {
    setOnline(true);
    await window.v2Queue.flush();
    await settle();
  }
  function signOut() {
    window.v2Queue.clear();
    globalThis.getSupabase = kept.getSupabase;
    _useSupabase = kept.useSupabase;
    _teacherId = kept.teacher;
    globalThis.__FV_CLASS_BUNDLE = false;
    setOnline(true);
    localStorage.clear();
  }
  return { fake, server, callsTo, sendAll, signOut };
}

/** Loads the class from the fake server and forgets the requests that took. */
export async function openClass(fake) {
  await initData(CID);
  await settle();
  fake.calls.length = 0;
}
