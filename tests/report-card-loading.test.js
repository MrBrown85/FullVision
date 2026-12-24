/**
 * A printed report while its class loads (data-api/reportCard.ts): a stand-in server that holds its answer back, one that
 * refuses, and none at all. A report never says a student has no marks because their marks aren't in.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readReportCard } from '../data-api/reportCard.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { _classUnavailable } from '../shared/class-state.ts';
import { _clearLoadError } from '../shared/data-class-loading.ts';

const CID = 'c0000000-0000-4000-8000-000000000001';
const ANA = 'e0000000-0000-4000-8000-000000000001';
const FIRST_ID = 'sabc123'; // what Ana was called before the server named her
const before = { getSupabase, _useSupabase, noteClassOpenedSoon };
const PARTS = {
  students: [{ id: ANA, firstName: 'Ana', lastName: 'Ruiz' }],
  assessments: [
    {
      id: 'lab',
      title: 'Lab',
      date: '2026-10-01',
      type: 'summative',
      scoreMode: 'points',
      maxPoints: 20,
      tagIds: ['t1'],
    },
  ],
  scores: {
    [ANA]: [{ assessmentId: 'lab', tagId: 't1', score: 17, date: '2026-10-01', type: 'summative', note: '' }],
  },
};
let answer;
let answered;

/** Opens the class from the copy saved on this device. The server answers when `answer` is called. */
const openSaved = async (parts = PARTS) => {
  for (const [part, value] of Object.entries(parts)) {
    ClassCopies.set(part, CID, JSON.stringify(value));
    _cache[part][CID] = value;
  }
  _classVersion[CID] = 7;
  await initData(CID);
};
const setOnline = online => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  vi.spyOn(v2Queue, 'stats').mockReturnValue({ queued: online ? 0 : 1, online });
};
/** The report's state, and what it says of the one piece of work: null when there is no report to print. */
const read = (id = ANA) => {
  const { state, card } = readReportCard(CID, id, 1);
  return [state, card && card.work.map(({ title, score, outOf }) => `${title} ${score} / ${outOf}`)];
};
const LAB = ['Lab 17 / 20'];

beforeEach(() => {
  vi.useFakeTimers();
  setOnline(true);
  saveCourses({ [CID]: { id: CID, name: 'Science 8', gradingSystem: 'both' } });
  setActiveCourse(CID);
  noteClassOpenedSoon = () => {}; // a save, which would tell the page by luck
  _useSupabase = true;
  __FV_CLASS_BUNDLE = true;
  answered = new Promise(resolve => (answer = resolve));
  globalThis.getSupabase = () => ({
    rpc: async name => (name === 'get_class_bundle' ? answered : { data: null, error: { message: 'no answer' } }),
  });
});
afterEach(async () => {
  setOnline(true);
  answer({ data: { not_modified: true }, error: null });
  await vi.runOnlyPendingTimersAsync();
  _clearLoadError(CID);
  for (const part of Object.keys(PARTS)) {
    delete _cache[part][CID];
    ClassCopies.remove(part, CID);
  }
  for (const kept of [_classVersion, _classFresh, _classLoads, _classUnavailable, _idRekeys]) delete kept[CID];
  _pageLocks.checking = 0;
  Object.assign(window, before);
  __FV_CLASS_BUNDLE = false;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('a slow answer: the saved copy’s report, and never that it is checked, until the server says so', async () => {
  await openSaved();
  expect(read()).toEqual(['coming', null]);
  await vi.advanceTimersByTimeAsync(3100);
  expect(read()).toEqual(['unchecked', LAB]);
  answer({ data: { not_modified: true }, error: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(read()).toEqual(['here', LAB]);
});

it('a slow answer: a student the saved copy doesn’t have may only be new, so not “not found” yet', async () => {
  await openSaved({ ...PARTS, students: [] });
  await vi.advanceTimersByTimeAsync(3100);
  expect(read()).toEqual(['unchecked', null]);
  answer({ data: { not_modified: true }, error: null });
  await vi.advanceTimersByTimeAsync(0);
  expect(read()).toEqual(['not found', null]);
});

it('no internet, with a saved copy: its report', async () => {
  setOnline(false);
  await openSaved();
  expect(read()).toEqual(['offline', LAB]);
  expect(read('someone-else')).toEqual(['not found', null]);
});

it('a refusal with no saved copy: failed, and nothing to print', async () => {
  answer({ data: null, error: { message: 'no' } });
  await initData(CID);
  expect(read()).toEqual(['failed', null]);
});

it('a refusal with a saved copy: failed, and the copy’s report, as today', async () => {
  await openSaved();
  answer({ data: null, error: { message: 'no' } });
  await vi.advanceTimersByTimeAsync(3100);
  expect(read()).toEqual(['failed', LAB]);
});

it('follows a student just added from their first id to the server’s', async () => {
  await openSaved();
  answer({ data: { not_modified: true }, error: null });
  await vi.advanceTimersByTimeAsync(3100);
  _idRekeys[CID] = { [FIRST_ID]: ANA };
  expect(read(FIRST_ID)).toEqual(['here', LAB]);
});
