/**
 * A class written out in tests/fixtures/old-answers/, put in memory as an opened one, and what is sent for it. For the
 * tests that hold the assessment form, its linked copies and Class Backup to the old computer app's recorded answers.
 */
import { makeFakeSupabase } from './fake-supabase.js';
import { noteChoice } from '../../data-api/changes.ts';

const LISTS = ['students', 'categories', 'modules', 'rubrics', 'assessments'];
const MAPS = ['scores', 'statuses', 'rubricChecks', 'courseConfigs'];

/** `row` is the class's own line in the list of classes, and `held` what it holds, by the data layer's names. */
export function openKept(row, held) {
  const cid = row.id;
  COURSES[cid] = structuredClone(row);
  const empty = Object.fromEntries([...LISTS.map(name => [name, []]), ...MAPS.map(name => [name, {}])]);
  for (const [name, value] of Object.entries({ ...empty, ...held })) {
    _cache[name][cid] = structuredClone(value);
    if (_DATA_KEYS[name]) localStorage.setItem(`gb-${_DATA_KEYS[name]}-${cid}`, JSON.stringify(value));
  }
  // What the server has, so a save sends only what it changed.
  for (const name of ['scores', 'statuses', 'assessments'])
    _rememberServerState(name, cid, structuredClone(_cache[name][cid]));
  _classLoads[cid] = true;
  _workRead[cid] = { at: Date.now() };
  clearProfCache();
  noteChoice(); // nothing the pages kept from a class before it
}

export function forgetKept(cid) {
  for (const held of Object.values(_cache)) if (held && typeof held === 'object') delete held[cid];
  delete COURSES[cid];
  delete _classLoads[cid];
  delete _workRead[cid];
  localStorage.clear();
}

/** A teacher signed in to a server that says yes. `sent` is each save asked of it, with no key or time in it. */
export function signedIn() {
  const server = makeFakeSupabase();
  const was = {
    getSupabase: globalThis.getSupabase,
    isDemoMode: window.isDemoMode,
    use: _useSupabase,
    who: _teacherId,
  };
  globalThis.getSupabase = () => server;
  window.isDemoMode = () => false;
  [_useSupabase, _teacherId] = [true, 'teacher'];
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  const isSave = ({ name }) => name !== 'patch_teacher_preferences' && !/^(get|list)_/.test(name);
  return {
    server,
    sent: () => server.calls.filter(isSave).map(({ name, params }) => [name, unnamed(params)]),
    signOut() {
      Object.assign(globalThis, { getSupabase: was.getSupabase });
      window.isDemoMode = was.isDemoMode;
      [_useSupabase, _teacherId] = [was.use, was.who];
    },
  };
}

const NEW_EACH_TIME = /^(id|created|p_created_at|p_idempotency_key)$/;

/** Without what is new each time: a made thing's id, its time and its save's key. */
export const unnamed = value =>
  JSON.parse(JSON.stringify(value, (key, held) => (NEW_EACH_TIME.test(key) ? '<new>' : held)));
