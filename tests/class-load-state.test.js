/**
 * Whether a class has loaded (data-api/classes.ts, readClassState): a page may say "none" only once the server has said
 * so, and hears when it has. Observations and Class Settings' Details are asked too.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onChange } from '../data-api/changes.ts';
import { readClassDetails, readEveryClass } from '../data-api/classDetails.ts';
import { readClassState } from '../data-api/classes.ts';
import { feedOf } from '../features/observations/model/feed.ts';
import { _classUnavailable } from '../shared/class-state.ts';
import { _clearLoadError } from '../shared/data-class-loading.ts';

const CID = 'c0000000-0000-4000-8000-000000000001';
const LOCAL = 'cabc123';
const before = { getSupabase, _useSupabase, noteClassOpenedSoon };
let answer;
let stop;

/** What Observations says in a class with no notes. */
const observations = () => {
  const none = { mayHaveOlder: false, notes: [], students: [], terms: [], map: [], today: '2026-12-23' };
  return feedOf({ ...none, state: readClassState(CID) }, { limit: 50, uncovered: new Set() }).empty?.title;
};
/** Opens the class from its saved copy, which holds these students. The server answers when `answer` is called. */
const openSaved = async students => {
  _cache.students[CID] = students;
  _classVersion[CID] = 7;
  await initData(CID);
};
/** As the outbox reports it. Something waits to be sent, so the check of a class waits too. */
const setOnline = online => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  vi.spyOn(v2Queue, 'stats').mockReturnValue({ queued: online ? 0 : 1, online });
};

beforeEach(() => {
  vi.useFakeTimers();
  setOnline(true);
  saveCourses({ [CID]: { id: CID, name: 'Science 8' } });
  setActiveCourse(CID);
  noteClassOpenedSoon = () => {}; // the day's first opening is a save, which would tell the page by luck
  _useSupabase = true;
  __FV_CLASS_BUNDLE = true;
  const answered = new Promise(resolve => (answer = resolve));
  // Nothing but the class answers: what comes in after it would tell the page by luck.
  globalThis.getSupabase = () => ({
    rpc: async name => (name === 'get_class_bundle' ? answered : { data: null, error: { message: 'no answer' } }),
  });
});
afterEach(async () => {
  stop?.();
  setOnline(true);
  _supabaseDegraded = false;
  answer({ data: { not_modified: true }, error: null });
  await vi.runOnlyPendingTimersAsync();
  _clearLoadError(CID);
  for (const kept of [_cache.students, _classVersion, _classFresh, _classLoads, _classUnavailable]) delete kept[CID];
  _pageLocks.checking = 0;
  Object.assign(window, before);
  __FV_CLASS_BUNDLE = false;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('never calls a slow answer none: not in Observations, nor in Class Settings', async () => {
  await openSaved([]);
  expect(readClassState(CID)).toBe('coming');
  expect(observations()).toBeUndefined();
  await vi.advanceTimersByTimeAsync(3100);
  expect(readClassState(CID)).toBe('unchecked');
  expect(observations()).toBe('Checking for updates…');
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: null });
});

it('still shows what the saved copy holds while it waits', async () => {
  await openSaved([{ id: 'ana', firstName: 'Ana', lastName: 'Ruiz' }]);
  expect(readClassDetails(CID)?.students).toBe(1);
  await vi.advanceTimersByTimeAsync(3100);
  expect(readClassDetails(CID)?.students).toBe(1);
});

it('says so when the late answer is that the saved copy was current', async () => {
  await openSaved([]);
  await vi.advanceTimersByTimeAsync(3100);
  expect(readEveryClass()[0].students).toBeNull();
  await Promise.resolve();
  const heard = vi.fn();
  stop = onChange(heard);
  answer({ data: { not_modified: true }, error: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(heard).toHaveBeenCalledWith(expect.objectContaining({ data: true }));
  expect(readClassState(CID)).toBe('here');
  expect(observations()).toBe('No Observations Yet');
  expect(readEveryClass()[0]).toMatchObject({ students: 0, problem: null });
});

it('says an open class with no saved copy did not load when it did not, until a retry works', async () => {
  answer({ data: null, error: { message: 'no answer' } });
  await initData(CID);
  expect(readClassState(CID)).toBe('failed');
  expect(observations()).toBe('Observations Didn’t Load');
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: 'failed' });
  await Promise.resolve();
  _classFresh[CID] = true;
  _clearLoadError(CID); // told as `saving` only
  await Promise.resolve();
  expect(readClassDetails(CID)).toMatchObject({ students: 0, problem: null });
});

it('says an empty saved copy with no internet could not be checked', async () => {
  setOnline(false);
  await openSaved([]);
  expect(readClassState(CID)).toBe('offline');
  expect(observations()).toBe('Observations Didn’t Load');
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: 'failed' });
  setOnline(true);
  _updateSyncIndicator();
  await Promise.resolve();
  expect(readClassState(CID)).toBe('unchecked');
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: null });
});

it('says the same of a start with no connection, which leaves the server out', () => {
  _cache.students[CID] = [];
  _useSupabase = false;
  _supabaseDegraded = true;
  expect(readClassState(CID)).toBe('unchecked');
  setOnline(false);
  expect(readClassState(CID)).toBe('offline');
});

it('knows a class not read yet, and one made here, before and after the server names it', () => {
  expect(readClassState(CID)).toBe('coming');
  saveCourses({ [LOCAL]: { id: LOCAL, name: 'Drama', __pendingLocalId: LOCAL } });
  _classLoads[LOCAL] = true;
  expect(readClassState(LOCAL)).toBe('here');
  saveCourses({ [CID]: { id: CID, name: 'Drama', __pendingLocalId: LOCAL } });
  expect(readClassState(CID)).toBe('here');
  delete _classLoads[LOCAL];
});

it('takes Demo Mode’s class as it is', () => {
  _useSupabase = false;
  expect(readClassState(CID)).toBe('here');
});
