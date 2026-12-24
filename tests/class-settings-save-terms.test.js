/**
 * Save Terms for several classes as the server sees it (data-api/saveTerms.ts): what is sent for each, and what happens to one
 * that can't be loaded. Today's page saves that one all the same, and says nothing.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { saveTerms } from '../data-api/saveTerms.ts';
import { termsSavedSays } from '../features/class-settings/model/askTerms.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { _classUnavailable } from '../shared/class-state.ts';
import { _clearLoadError } from '../shared/data-class-loading.ts';
import { makeFakeSupabase } from './helpers/fake-supabase.js';

const [ONE, TWO, THREE] = [1, 2, 3].map(n => `c0000000-0000-4000-8000-00000000000${n}`);
const ALL = [ONE, TWO, THREE];
const OLD = [{ ordinal: 1, label: 'Year', starts_on: '2026-09-08', ends_on: '2027-06-24' }];
const TYPED = [{ number: 1, name: 'Fall', starts: '2026-09-08', ends: '2027-01-29' }];
const SENT = [{ ordinal: 1, label: 'Fall', starts_on: '2026-09-08', ends_on: '2027-01-29' }];
const NOT_LOADED = 'It couldn’t be loaded, so its terms were left as they were.';
const kept = { getSupabase, _useSupabase, noteClassOpenedSoon };
let server;
/** How the server answers for each class. */
let bundle;

const CURRENT = { data: { not_modified: true }, error: null };
const REFUSED = { data: null, error: { code: '22023', message: 'no answer' } };
const setOnline = online => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-10T20:00:00Z') });
  localStorage.clear();
  setOnline(true);
  server = makeFakeSupabase();
  bundle = Object.fromEntries(ALL.map(id => [id, CURRENT]));
  server.on('get_class_bundle', params => bundle[params.p_course_id]);
  globalThis.getSupabase = () => server;
  noteClassOpenedSoon = () => {};
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-uuid';
  __FV_CLASS_BUNDLE = true;
  _serverState = {};
  window.v2Queue.claim(); // its lease was in the storage just cleared
  window.v2Queue.clear();
  saveCourses(Object.fromEntries(ALL.map((id, i) => [id, { id, name: ['Math 8', 'Math 9', 'Math 10'][i] }])));
  setActiveCourse(ONE);
  // This device holds a copy of each, in memory.
  for (const id of ALL) {
    ClassCopies.set('students', id, '[]');
    _cache.students[id] = [];
    _cache.courseConfigs[id] = { calcMethod: 'median', roundPercent: true, reportingTerms: OLD };
    _rememberServerState('courseConfigs', id, _cache.courseConfigs[id]);
    _classVersion[id] = 7;
    _classLoads[id] = true;
  }
  _classFresh[ONE] = true;
  server.calls.length = 0;
});
afterEach(async () => {
  window.v2Queue.clear();
  await vi.runOnlyPendingTimersAsync();
  for (const id of ALL) {
    _clearLoadError(id);
    for (const of of [
      _cache.students,
      _cache.courseConfigs,
      _classVersion,
      _classFresh,
      _classLoads,
      _classUnavailable,
    ])
      delete of[id];
    ClassCopies.remove('students', id);
  }
  Object.assign(window, kept);
  _useSupabase = kept._useSupabase;
  __FV_CLASS_BUNDLE = false;
  setOnline(true);
  vi.useRealTimers();
});

/** Saves to all three, and waits for the server's answers. */
async function saveToAll() {
  const answer = saveTerms(ONE, TYPED, [TWO, THREE]);
  await vi.advanceTimersByTimeAsync(60_000);
  return answer;
}
const patches = () =>
  server.calls.filter(({ name }) => name === 'update_course').map(({ params }) => [params.p_course_id, params.p_patch]);
const termsOf = id => getCourseConfig(id).reportingTerms;

it('sends each class its terms and nothing else', async () => {
  expect(await saveToAll()).toEqual({ saved: ALL, notSaved: [] });
  for (const id of ALL) expect(termsOf(id)).toEqual(SENT);
  expect(patches().map(([id]) => id)).toEqual(ALL);
  for (const [, patch] of patches()) {
    expect(patch.reporting_terms).toEqual(SENT);
    expect(Object.keys(patch).filter(name => !/^_|changed/i.test(name))).toEqual(['reporting_terms']);
  }
});

it.each([
  ['with a copy on this device', false],
  ['never loaded on this device', true],
])('names a class that can’t be loaded, leaves it as it was and still saves the others: %s', async (_, isNew) => {
  bundle[TWO] = REFUSED;
  if (isNew) {
    ClassCopies.remove('students', TWO);
    for (const of of [_cache.students, _cache.courseConfigs, _classVersion, _classLoads]) delete of[TWO];
    delete _serverState.courseConfigs[TWO];
  }
  const before = JSON.stringify(_cache.courseConfigs[TWO] ?? {});
  const answer = await saveToAll();
  expect(answer).toEqual({ saved: [ONE, THREE], notSaved: [{ classId: TWO, why: 'not loaded' }] });
  expect(JSON.stringify(_cache.courseConfigs[TWO] ?? {})).toBe(before);
  expect(patches().map(([id]) => id)).toEqual([ONE, THREE]);
  expect(termsSavedSays(answer)).toEqual(['Saved in Math 8, Math 10.', `Not saved in Math 9. ${NOT_LOADED}`]);
});

it('gives up on a class whose check never ends, and saves the rest', async () => {
  bundle[THREE] = new Promise(() => {});
  const answer = await saveToAll();
  expect(answer).toEqual({ saved: [ONE, TWO], notSaved: [{ classId: THREE, why: 'not loaded' }] });
  expect(termsOf(THREE)).toEqual(OLD);
});

it('saves none until all are read, and asks before the page is left', async () => {
  let answerTwo;
  bundle[TWO] = new Promise(resolve => (answerTwo = resolve));
  const answer = saveTerms(ONE, TYPED, [TWO, THREE]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(ALL.map(termsOf)).toEqual([OLD, OLD, OLD]);
  expect(_autoUpdate.held.size).toBe(1);
  answerTwo(CURRENT);
  await vi.advanceTimersByTimeAsync(5000);
  expect((await answer).saved).toEqual(ALL);
  expect(_autoUpdate.held.size).toBe(0);
});

it('saves nothing anywhere when the app won’t take the terms, or the class isn’t here', async () => {
  const wrong = [{ ...TYPED[0], ends: '2026-01-01' }];
  const why = 'not taken';
  const answer = saveTerms(ONE, wrong, [TWO]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(await answer).toEqual({ saved: [], notSaved: [{ classId: ONE, why }] });
  const nobody = saveTerms('nobody’s', TYPED, [TWO]);
  await vi.advanceTimersByTimeAsync(5000);
  expect((await nobody).saved).toEqual([]);
  expect(patches()).toEqual([]);
});

it('keeps them on this device with no internet, as today', async () => {
  setOnline(false);
  expect((await saveToAll()).saved).toEqual(ALL);
  expect(ALL.map(termsOf)).toEqual([SENT, SENT, SENT]);
});
