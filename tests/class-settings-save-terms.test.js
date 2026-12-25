/**
 * Save Terms for several classes as the server sees it (data-api/saveTerms.ts): what is sent for each, and what happens to one
 * that can't be loaded. Today's page saves that one all the same, and says nothing.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readPercentSetup, savePercent } from '../data-api/percentSetup.ts';
import { movesOfTerms, planTerms, saveTerms } from '../data-api/saveTerms.ts';
import { askTerms, termsSavedSays } from '../features/class-settings/model/askTerms.ts';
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
  vi.restoreAllMocks();
  window.v2Queue.clear();
  await vi.runOnlyPendingTimersAsync();
  for (const id of ALL) {
    _clearLoadError(id);
    for (const of of [
      _cache.students,
      _cache.courseConfigs,
      _cache.assessments,
      _cache.scores,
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

/** Reads them and works out the question, as far as the server lets it in that time. */
async function planFor(terms, also, ms = 60_000) {
  let plan = 'still reading';
  void planTerms(ONE, terms, also).then(read => (plan = read));
  await vi.advanceTimersByTimeAsync(ms);
  expect(plan).not.toBe('still reading');
  return plan;
}
/** To all three. The teacher says yes. */
const saveToAll = async () => saveTerms(await planFor(TYPED, [TWO, THREE]));
const patches = () =>
  server.calls.filter(({ name }) => name === 'update_course').map(({ params }) => [params.p_course_id, params.p_patch]);
const termsOf = id => getCourseConfig(id).reportingTerms;

it('sends each class its terms and nothing else', async () => {
  expect(await saveToAll()).toEqual({ saved: ALL, notSaved: [], askAgain: null });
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
  if (isNew) forget(TWO);
  const before = JSON.stringify(_cache.courseConfigs[TWO] ?? {});
  const answer = await saveToAll();
  expect(answer).toEqual({ saved: [ONE, THREE], notSaved: [{ classId: TWO, why: 'not loaded' }], askAgain: null });
  expect(JSON.stringify(_cache.courseConfigs[TWO] ?? {})).toBe(before);
  expect(patches().map(([id]) => id)).toEqual([ONE, THREE]);
  expect(termsSavedSays(answer)).toEqual(['Saved in Math 8, Math 10.', `Not saved in Math 9. ${NOT_LOADED}`]);
});

/** This device has never had it. */
function forget(id) {
  ClassCopies.remove('students', id);
  for (const of of [_cache.students, _cache.courseConfigs, _classVersion, _classLoads]) delete of[id];
  delete _serverState.courseConfigs[id];
}

it.each([
  ['with a copy on this device', false],
  ['never loaded on this device', true],
])('gives up on a class that never answers, and saves the rest: %s', async (_, isNew) => {
  bundle[TWO] = new Promise(() => {});
  if (isNew) forget(TWO);
  expect(await saveToAll()).toEqual({
    saved: [ONE, THREE],
    notSaved: [{ classId: TWO, why: 'not loaded' }],
    askAgain: null,
  });
  expect(patches().map(([id]) => id)).toEqual([ONE, THREE]);
  expect(_autoUpdate.held.size).toBe(0);
});

it('doesn’t save a class whose load fails, though it was checked before', async () => {
  _classFresh[TWO] = true;
  vi.spyOn(window.v2Queue, 'ready').mockRejectedValue(new Error('no storage'));
  const answer = saveTerms(await planFor(TYPED, [TWO]));
  expect(answer).toEqual({ saved: [ONE], notSaved: [{ classId: TWO, why: 'not loaded' }], askAgain: null });
  expect(termsOf(TWO)).toEqual(OLD);
});

it('saves nothing until all are read and the teacher is asked, and asks before the page is left', async () => {
  let answerTwo;
  bundle[TWO] = new Promise(resolve => (answerTwo = resolve));
  const plan = planTerms(ONE, TYPED, [TWO, THREE]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(_autoUpdate.held.size).toBe(1);
  answerTwo(CURRENT);
  await vi.advanceTimersByTimeAsync(5000);
  const read = await plan;
  expect(_autoUpdate.held.size).toBe(0);
  expect(ALL.map(termsOf)).toEqual([OLD, OLD, OLD]);
  expect(patches()).toEqual([]);
  expect(saveTerms(read).saved).toEqual(ALL);
});

const ENDED = [{ number: 1, name: 'Fall', starts: '2026-09-08', ends: '2026-12-01' }];
/** One student in a Letter class, at this percent. */
function mark(id, percent) {
  Object.assign(COURSES[id], { gradingSystem: 'letter' });
  _cache.students[id] = [{ id: 's1', firstName: 'Ana', lastName: 'Ruiz', designations: [] }];
  _cache.assessments[id] = [
    { id: 'a1', title: 'Lab', date: '2026-10-01', scoreMode: 'points', maxPoints: 100, tagIds: [], isDraft: false },
  ];
  const score = { assessmentId: 'a1', tagId: UNLINKED_TAG_ID, score: percent, mod: 0, type: 'summative', note: '' };
  _cache.scores[id] = { s1: [{ ...score, date: '2026-10-01' }] };
  clearProfCache();
}

it('works the question out from the marks that came in the read', async () => {
  mark(TWO, 80);
  let answerTwo;
  bundle[TWO] = new Promise(resolve => (answerTwo = resolve));
  const asked = planTerms(ONE, ENDED, [TWO]);
  await vi.advanceTimersByTimeAsync(2000);
  mark(TWO, 40);
  answerTwo(CURRENT);
  await vi.advanceTimersByTimeAsync(2000);
  const { moves } = (await asked).classes[1];
  expect(moves.map(({ from, to }) => [from, to])).toContainEqual(['IE 40%', 'F 40%']);
});

it('saves nothing and asks again when a mark arrives after the question, and saves them all on yes', async () => {
  mark(ONE, 40);
  mark(TWO, 80);
  const plan = await planFor(ENDED, [TWO, THREE]);
  expect(plan.classes.map(({ moves }) => moves.length > 0)).toEqual([true, false, false]);
  mark(TWO, 40);
  const { askAgain, ...first } = saveTerms(plan);
  expect(ALL.map(termsOf)).toEqual([OLD, OLD, OLD]);
  expect(first).toEqual({ saved: [], notSaved: [] });
  expect(askAgain.classes.map(({ moves }) => [...new Set(moves.map(({ name }) => name))])).toEqual([
    ['Ana Ruiz'],
    ['Ana Ruiz'],
    [],
  ]);
  expect(askTerms(askAgain).words.slice(0, -1)).toEqual([
    'Math 8: 1 student’s grade would change.',
    'Math 9: 1 student’s grade would change.',
  ]);
  expect(saveTerms(askAgain)).toEqual({ saved: ALL, notSaved: [], askAgain: null });
  expect(ALL.map(id => termsOf(id)[0].ends_on)).toEqual(ALL.map(() => '2026-12-01'));
});

it('saves without asking again when no grade would change any more', async () => {
  mark(TWO, 40);
  const plan = await planFor(ENDED, [TWO]);
  expect(plan.classes[1].moves.length).toBeGreaterThan(0);
  mark(TWO, 80);
  expect(saveTerms(plan)).toEqual({ saved: [ONE, TWO], notSaved: [], askAgain: null });
});

it('doesn’t save a class that came in after the question was worked out', async () => {
  let answerTwo;
  bundle[TWO] = new Promise(resolve => (answerTwo = resolve));
  const plan = await planFor(TYPED, [TWO]);
  expect(plan.classes[1].moves).toBeNull();
  answerTwo(CURRENT);
  await vi.advanceTimersByTimeAsync(5000);
  expect(movesOfTerms(TWO, TYPED), 'it is here now').toEqual([]);
  expect(saveTerms(plan).notSaved).toEqual([{ classId: TWO, why: 'not loaded' }]);
  expect(termsOf(TWO)).toEqual(OLD);
});

// Today's page says the reason once, with no class: the same terms are refused for them all.
it('saves nothing anywhere when the terms are refused, says why once, and names each other class', async () => {
  const wrong = [{ ...TYPED[0], ends: '2026-01-01' }];
  const answer = saveTerms(await planFor(wrong, [TWO, THREE]));
  expect(answer.saved).toEqual([]);
  expect(answer.notSaved.map(({ classId, why }) => [classId, why])).toEqual([
    [ONE, 'not taken'],
    [TWO, 'not tried'],
    [THREE, 'not tried'],
  ]);
  expect(termsSavedSays(answer)).toEqual([
    'Terms not saved: Fall ends before it starts.',
    'Not saved in Math 9.',
    'Not saved in Math 10.',
  ]);
  expect(patches()).toEqual([]);
  expect(ALL.map(id => getCourseConfig(id).reportingTerms)).toEqual([OLD, OLD, OLD]);
});

it('keeps them on this device with no internet, as today', async () => {
  setOnline(false);
  expect((await saveToAll()).saved).toEqual(ALL);
  expect(ALL.map(termsOf)).toEqual([SENT, SENT, SENT]);
});

it.each([
  ['the list', 'C1', true],
  ['no list when another device changed it first', 'Theirs', false],
])('Save on Grading sends the moved work, then %s, then the % and the markers (U30)', async (_, name, isTaken) => {
  const [labs, tests, lab] = [11, 12, 10].map(n => `c0000000-0000-4000-8000-0000000000${n}`);
  _cache.categories[ONE] = [labs, tests].map((id, at) => ({ id, name: `C${at}`, weight: 50, displayOrder: at }));
  _cache.assessments[ONE] = [{ id: lab, title: 'Lab', categoryId: labs, scoreMode: 'points', maxPoints: 10 }];
  for (const part of ['categories', 'assessments']) _rememberServerState(part, ONE, _cache[part][ONE]);
  const theirs = [
    { id: labs, name: 'C0', weight: 50, display_order: 0 },
    { id: tests, name, weight: 50, display_order: 1 },
  ];
  server.on('list_categories', () => ({ data: theirs, error: null }));
  noteChoice();
  const { categories, scale } = readPercentSetup(ONE);
  const change = { moves: [{ id: lab, categoryId: tests }], isWhole: false, scale };
  const saving = savePercent(ONE, { ...change, categories: [{ ...categories[1], weight: 100 }] });
  await vi.advanceTimersByTimeAsync(10_000);
  await saving;
  await vi.advanceTimersByTimeAsync(10_000);
  const sent = server.calls.map(call => call.name).filter(call => !/^(get|list)_/.test(call));
  expect(sent.slice(0, 2)).toEqual(['update_assessment', isTaken ? 'save_categories' : sent.at(-1)]);
  expect(sent.includes('save_categories')).toBe(isTaken);
  expect(server.calls.find(call => call.name === 'update_assessment').params.p_patch).toMatchObject({
    category_id: tests,
  });
  expect(sent).toHaveLength(isTaken ? 3 : 2);
  expect(getCourseConfig(ONE).roundPercent).toBe(false);
  delete _cache.categories[ONE];
});
