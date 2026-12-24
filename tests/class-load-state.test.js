/**
 * Whether a class has loaded (data-api/classes.ts, readClassState): a page may say "none" only once the server has said
 * so, and hears when it has. Observations, My Sentence Starters, Class Settings' Details and the Dashboard are asked too.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { feedOf } from '../features/observations/model/feed.ts';
import { NO_FILTERS } from '../features/observations/model/filters.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { _classUnavailable } from '../shared/class-state.ts';
import { _clearLoadError } from '../shared/data-class-loading.ts';

// What the door hears when the internet is back. The test page keeps no listeners of its own.
const whenOnline = [];
const { addEventListener } = globalThis;
globalThis.addEventListener = (type, listener) => type === 'online' && whenOnline.push(listener);
const { onChange } = await import('../data-api/changes.ts');
const { readClassDetails, readEveryClass } = await import('../data-api/classDetails.ts');
const { readClassState } = await import('../data-api/classes.ts');
const { readStartersPage } = await import('../features/observations/model/myStarters.ts');
const { readDashboard } = await import('../features/dashboard/model/dashboard.ts');
const { readClassAgain } = await import('../data-api/readAgain.ts');
const { trySavingAgain } = await import('../data-api/saving.ts');
globalThis.addEventListener = addEventListener;

const CID = 'c0000000-0000-4000-8000-000000000001';
const LOCAL = 'cabc123';
const before = { getSupabase, _useSupabase, noteClassOpenedSoon };
let answer;
let answered;
let asks = [];
let stop;

/** What Observations says in a class with no notes. */
const observations = () => {
  const none = {
    mayHaveOlder: false,
    isOlderComing: false,
    notes: [],
    students: [],
    terms: [],
    map: [],
    today: '2026-12-23',
  };
  return feedOf({ ...none, state: readClassState(CID) }, { limit: 50, uncovered: [], filters: NO_FILTERS }).empty
    ?.title;
};
/** Opens the class from its saved copy, which holds these students. The server answers when `answer` is called. */
const openSaved = async students => {
  ClassCopies.set('students', CID, JSON.stringify(students));
  _cache.students[CID] = students;
  _classVersion[CID] = 7;
  await initData(CID);
};
/** The server's next answer about the class is not here yet. */
const ask = () => (answered = new Promise(resolve => (answer = resolve)));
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
  ask();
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
  asks.forEach(left => left.answer(NO_ANSWER)); // one left out would hold up the next test
  await vi.runOnlyPendingTimersAsync();
  _clearLoadError(CID);
  for (const kept of [_cache.students, _classVersion, _classFresh, _classLoads, _classUnavailable]) delete kept[CID];
  ClassCopies.remove('students', CID);
  _pageLocks.checking = 0;
  Object.assign(window, before);
  __FV_CLASS_BUNDLE = false;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('never calls a slow answer none: not in Observations, nor in My Sentence Starters, Class Settings or the Dashboard', async () => {
  await openSaved([]);
  expect(readClassState(CID)).toBe('coming');
  expect(observations()).toBeUndefined();
  await vi.advanceTimersByTimeAsync(3100);
  expect(readClassState(CID)).toBe('unchecked');
  expect(observations()).toBe('Checking for updates…');
  expect(readStartersPage(CID)).toMatchObject({ suggested: [], isChecking: true, isLost: false, canAdd: false });
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: null });
  expect(readDashboard(CID)).toMatchObject({ problem: 'Checking for updates…', hasNoStudents: false });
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
  expect(observations()).toBe('No Observations Yet'); // as today: the offline bar and the dot say the rest
  expect(readClassDetails(CID)).toMatchObject({ students: 0, problem: null }); // every tab can be reached
  setOnline(true);
  _updateSyncIndicator();
  await Promise.resolve();
  expect(readClassState(CID)).toBe('unchecked');
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: null });
});

it('says a check that ended with no answer failed, and Try Again checks again', async () => {
  await openSaved([]);
  await vi.advanceTimersByTimeAsync(3100);
  expect(observations()).toBe('Checking for updates…');
  const heard = vi.fn();
  stop = onChange(heard);
  answer({ data: { gradebook: {} }, error: null }); // no version, so it can't be taken as the server's
  await vi.advanceTimersByTimeAsync(0);
  expect([_classFresh[CID], heard.mock.calls.length > 0]).toEqual([false, true]);
  expect(readClassState(CID)).toBe('failed');
  expect(readClassDetails(CID)).toMatchObject({ students: 0, problem: null }); // the saved copy, as today
  ask();
  trySavingAgain();
  await Promise.resolve();
  expect(readClassState(CID)).toBe('unchecked');
  answer({ data: { not_modified: true }, error: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(readClassState(CID)).toBe('here');
});

const NO_ANSWER = { data: null, error: { message: 'no answer' } };
it.each([
  ['its load failed', false, NO_ANSWER],
  ['the check of its saved copy failed', true, NO_ANSWER],
  ['that check got no version', true, { data: { gradebook: {} }, error: null }],
])('reads a class again after %s, and is done when the server answers', async (_, isSaved, first) => {
  answer(first);
  await (isSaved ? openSaved([]) : initData(CID));
  await vi.advanceTimersByTimeAsync(0);
  expect(readClassState(CID)).toBe('failed');
  ask();
  const done = vi.fn();
  readClassAgain(CID).then(done);
  await vi.advanceTimersByTimeAsync(3100);
  expect([done.mock.calls.length, _pageLocks.checking]).toEqual([0, 0]);
  answer({ data: isSaved ? { not_modified: true } : { version: 8, gradebook: {} }, error: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toHaveBeenCalled();
  expect(readClassState(CID)).toBe('here');
});

it.each(['the server never answers', 'a save is stuck'])('stops waiting after 30 seconds when %s', async why => {
  answer(NO_ANSWER);
  await openSaved([]);
  await vi.advanceTimersByTimeAsync(0);
  ask();
  if (why === 'a save is stuck') vi.spyOn(v2Queue, 'stats').mockReturnValue({ queued: 1, online: true });
  const done = vi.fn();
  readClassAgain(CID).then(done);
  await vi.advanceTimersByTimeAsync(29_000);
  expect(done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  expect(done).toHaveBeenCalled();
  // What it asked goes on.
  setOnline(true);
  answer({ data: { not_modified: true }, error: null });
  await vi.advanceTimersByTimeAsync(250);
  expect(readClassState(CID)).toBe('here');
});

it('reads a class again when the app started with no connection and left the server out', async () => {
  ClassCopies.set('students', CID, '[]');
  _cache.students[CID] = [];
  _useSupabase = false;
  _supabaseDegraded = true;
  const asked = [];
  globalThis.getSupabase = () => ({
    rpc: async name => (asked.push(name), { data: null, error: { message: 'no answer' } }),
    auth: { getSession: async () => (asked.push('sign-in'), { data: { session: null }, error: null }) },
  });
  const again = readClassAgain(CID);
  await vi.advanceTimersByTimeAsync(60_000);
  await again;
  expect(asked.length).toBeGreaterThan(0);
  expect(readClassState(CID)).toBe('failed');
});

/** A class with no saved copy whose load failed. Each ask for a class waits in `asks` until the test answers it. */
const failedAndAsking = async () => {
  answer(NO_ANSWER);
  await initData(CID);
  asks = [];
  globalThis.getSupabase = () => ({
    rpc: (name, { p_course_id: id } = {}) =>
      name === 'get_class_bundle'
        ? new Promise(resolve => asks.push({ id, answer: resolve }))
        : Promise.resolve({ data: null, error: { message: 'no answer' } }),
  });
};
const ARRIVED = { data: { version: 8, gradebook: {} }, error: null };
/** Asks again, and says when that ends. */
const again = (id = CID) => {
  const done = vi.fn();
  readClassAgain(id).then(done);
  return done;
};
const wait = ms => vi.advanceTimersByTimeAsync(ms);

it('asks the server once for a class asked for twice, and both end with its answer', async () => {
  await failedAndAsking();
  const both = [again(), again()];
  await wait(100);
  expect(asks.length).toBe(1);
  asks[0].answer(ARRIVED);
  await wait(0);
  expect(both.map(done => done.mock.calls.length)).toEqual([1, 1]);
});

it('asks nothing new after 30 seconds while the first is still out, and waits its own 30 seconds', async () => {
  await failedAndAsking();
  const first = again();
  await wait(30_000);
  expect(first).toHaveBeenCalled();
  const second = again();
  await wait(29_000);
  expect([asks.length, second.mock.calls.length]).toEqual([1, 0]);
  await wait(1000);
  expect([asks.length, second.mock.calls.length]).toEqual([1, 1]);
  asks[0].answer(ARRIVED);
  await wait(0);
});

const OTHER = CID.replace(/1$/, '2');
it('asks once for each class, and nothing new for the first after another has loaded', async () => {
  await failedAndAsking();
  const [first, other] = [again(), again(OTHER)];
  await wait(100);
  expect(asks.map(({ id }) => id)).toEqual([CID, OTHER]);
  asks[1].answer(ARRIVED);
  await wait(0);
  expect([first.mock.calls.length, other.mock.calls.length]).toEqual([0, 1]);
  const back = again();
  await wait(100);
  expect(asks.length).toBe(2);
  asks[0].answer(ARRIVED);
  await wait(0);
  expect([first.mock.calls.length, back.mock.calls.length]).toEqual([1, 1]);
  delete _cache.students[OTHER];
});

it.each([
  ['worked', ARRIVED],
  ['failed', NO_ANSWER],
])('asks the server again once the first has %s', async (_, first) => {
  await failedAndAsking();
  const before = again();
  await wait(100);
  asks[0].answer(first);
  await wait(0);
  expect(before).toHaveBeenCalled();
  const next = again();
  await wait(100);
  expect(asks.length).toBe(2);
  asks[1].answer(ARRIVED);
  await wait(0);
  expect(next).toHaveBeenCalled();
});

it('is checking a copy too old to trust, kept while changes wait to be sent, until they are sent', async () => {
  vi.spyOn(v2Queue, 'stats').mockReturnValue({ queued: 1, online: true });
  ClassCopies.set('students', CID, '[]'); // nothing says when it was saved (_savedCopyUsable)
  await initData(CID);
  expect(_classFresh[CID]).toBeUndefined();
  await vi.advanceTimersByTimeAsync(60000);
  expect(readClassState(CID)).toBe('unchecked');
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: null });
  answer({ data: { not_modified: true }, error: null });
  setOnline(true); // the outbox is empty
  await vi.advanceTimersByTimeAsync(250);
  expect(readClassState(CID)).toBe('here');
});

it('leaves nothing running or listening for a class nobody reads any more', async () => {
  await openSaved([]);
  await vi.advanceTimersByTimeAsync(3100);
  const timers = vi.getTimerCount();
  for (let i = 0; i < 5; i += 1) readClassState(CID);
  expect(vi.getTimerCount()).toBe(timers);
  await Promise.resolve();
  const told = [];
  stop = onChange(({ data }) => data && told.push('data'));
  answer({ data: { not_modified: true }, error: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(told).toHaveLength(1); // the check it had asked about has ended
  _courseLoadFailed(CID, { message: 'later' });
  await Promise.resolve();
  await Promise.resolve();
  told.length = 0; // and what it last read has gone out of date, once
  _clearLoadError(CID);
  for (const listener of whenOnline) listener();
  await vi.advanceTimersByTimeAsync(600000);
  expect(told).toEqual([]);
});

it('hears of the check that being back online starts', async () => {
  setOnline(false);
  await openSaved([]);
  await vi.advanceTimersByTimeAsync(3100);
  expect(readClassState(CID)).toBe('offline');
  const heard = vi.fn();
  stop = onChange(heard);
  setOnline(true);
  for (const listener of whenOnline) listener();
  await vi.advanceTimersByTimeAsync(0);
  expect(heard).toHaveBeenCalledWith(expect.objectContaining({ data: true }));
  expect(readClassState(CID)).toBe('unchecked');
});

it('leaves an empty class as it is when its load fails, with no internet or with it: there is a saved copy', async () => {
  await openSaved([]);
  answer({ data: null, error: { message: 'no answer' } });
  await vi.advanceTimersByTimeAsync(0);
  expect(readClassState(CID)).toBe('failed');
  expect(readClassDetails(CID)).toMatchObject({ students: 0, problem: null });
  setOnline(false);
  _updateSyncIndicator();
  await Promise.resolve();
  expect(readClassState(CID)).toBe('offline');
  expect(readClassDetails(CID)).toMatchObject({ students: 0, problem: null });
});

it('says a class with no saved copy needs the internet when there is none', async () => {
  setOnline(false);
  answer({ data: null, error: { message: 'no internet' } });
  await initData(CID);
  expect(readClassState(CID)).toBe('failed');
  expect(readClassDetails(CID)).toMatchObject({ students: null, problem: 'offline' });
});

it('says the same of a start with no connection, which leaves the server out', () => {
  ClassCopies.set('students', CID, '[]');
  _cache.students[CID] = [];
  _useSupabase = false;
  _supabaseDegraded = true;
  expect(readClassState(CID)).toBe('failed'); // and Try Again asks the server (retrySupabaseRecovery)
  setOnline(false);
  expect(readClassState(CID)).toBe('offline');
});

it('knows a class not read yet, and one made here, before and after the server names it', () => {
  expect(readClassState(CID)).toBe('coming');
  saveCourses({ [LOCAL]: { id: LOCAL, name: 'Drama', __pendingLocalId: LOCAL } });
  _classLoads[LOCAL] = true;
  expect(readClassState(LOCAL)).toBe('here');
  _courseLoadFailed(LOCAL, { message: 'no such class' }); // the server has not named it
  expect(readClassDetails(LOCAL)).toMatchObject({ students: 0, problem: null });
  _clearLoadError(LOCAL);
  saveCourses({ [CID]: { id: CID, name: 'Drama', __pendingLocalId: LOCAL } });
  expect(readClassState(CID)).toBe('here');
  delete _classLoads[LOCAL];
});

it('takes Demo Mode’s class as it is', () => {
  _useSupabase = false;
  expect(readClassState(CID)).toBe('here');
});
