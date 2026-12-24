/**
 * Duplicate Class as the server sees it (data-api/makeClass.ts, classActions.ts): what is sent, under whose ids, and what is
 * left when it stops halfway. tests/class-settings-actions-same-as-today.test.js holds what is copied to today's page.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';

const { duplicateClass } = await import('../data-api/classActions.ts');

const CID = '11111111-1111-4111-8111-111111111111';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REFUSED = { data: null, error: { code: '22023', message: 'not taken' } };
const kept = {
  getSupabase: globalThis.getSupabase,
  useSupabase: _useSupabase,
  isClassLoaded: globalThis.isClassLoaded,
  showSyncToast: globalThis.showSyncToast,
};
let server;

const setOnline = value => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });
const others = () => Object.keys(COURSES).filter(id => id !== CID);

beforeEach(() => {
  localStorage.clear();
  server = makeFakeSupabase();
  // Read before a class's categories are saved. Without a list the outbox tries again, and all behind it waits.
  server.on('list_categories', () => ({ data: [], error: null }));
  globalThis.getSupabase = () => server;
  globalThis.isClassLoaded = () => true;
  globalThis.showSyncToast = () => {}; // today's page draws it; the new one has none
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-uuid';
  _classFresh[CID] = true;
  _serverState = {};
  _learningMapSaveQueue = {};
  _learningMapIdRemap = {};
  setOnline(true);
  window.v2Queue.clear();
  saveCourses({
    [CID]: { id: CID, name: 'Science 8', block: 'A', lateWorkPolicy: 'A week.', curriculumTags: ['SCI8'] },
  });
  const tag = { id: 'tag-1', label: 'Question', code: 'Q' };
  _cache.learningMaps[CID] = {
    _customized: true,
    _flatVersion: 2,
    subjects: [{ id: 'sub-1', name: 'Science' }],
    competencyGroups: [],
    sections: [{ id: 'sec-1', subject: 'sub-1', name: 'Questioning', tags: [tag] }],
  };
  _cache.categories[CID] = [{ id: 'cat-1', name: 'Tests', weight: 100, displayOrder: 0 }];
  _cache.courseConfigs[CID] = { roundPercent: true };
});
afterEach(async () => {
  window.v2Queue.clear();
  await settle(5);
  globalThis.getSupabase = kept.getSupabase;
  globalThis.isClassLoaded = kept.isClassLoaded;
  globalThis.showSyncToast = kept.showSyncToast;
  _useSupabase = kept.useSupabase;
  vi.useRealTimers();
});

/** Every id in what was sent: a local one reaching the server is a bug. */
const idsSent = () =>
  server.calls.flatMap(({ params }) =>
    Object.entries(params)
      .filter(([name, value]) => /_id$|^p_id$/.test(name) && value)
      .map(([, value]) => value),
  );

it('sends the whole copy under the server’s ids, and nothing under this device’s own (P9, P11)', async () => {
  const { classId, why } = await duplicateClass(CID, 'B');
  expect(why).toBeNull();
  await settle();
  expect(others()).toEqual([classId]);
  expect(classId).toMatch(ID);
  expect(server.count('create_course')).toBe(1);
  expect(server.calls.find(({ name }) => name === 'create_course').params).toMatchObject({
    p_name: 'Science 8',
    p_block: 'B',
    p_late_work_policy: 'A week.',
  });
  for (const name of ['upsert_subject', 'upsert_section', 'upsert_tag', 'save_categories'])
    expect([name, server.count(name)]).toEqual([name, 1]);
  const patches = server.calls.filter(({ name }) => name === 'update_course').map(({ params }) => params.p_patch);
  expect(Object.assign({}, ...patches)).toMatchObject({ round_percent: true, curriculum_tags: ['SCI8'] });
  expect(idsSent().filter(id => !ID.test(id))).toEqual([]);
  // save_categories takes a key only with the version of the list it replaces, and a new class's has none: sent twice, it
  // replaces the list with itself (shared/data-rpc-wrappers.ts).
  const keyed = server.calls.filter(({ name }) => /^(create_|upsert_)/.test(name));
  expect(keyed.filter(({ params }) => !params.p_idempotency_key)).toEqual([]);
});

it('says so when the server refuses the competencies, and pressing it again finishes that copy (P9)', async () => {
  let isRefusing = true;
  server.on('upsert_tag', params => (isRefusing ? REFUSED : { data: params.p_id, error: null }));
  const first = await duplicateClass(CID, 'B');
  expect(first).toMatchObject({ why: 'competencies not saved' });
  expect(first.classId).toMatch(ID);
  // What is left: the class, with its settings and all its competencies on this device.
  expect(others()).toEqual([first.classId]);
  expect(getLearningMap(first.classId).sections[0].tags).toHaveLength(1);
  isRefusing = false;
  const again = await duplicateClass(CID, 'B');
  expect(again).toEqual({ classId: first.classId, why: null });
  await settle();
  expect(server.count('create_course')).toBe(1);
  // The subject went back under the server's own id: it was never made twice.
  const made = server.calls.filter(({ name, params }) => name === 'upsert_subject' && !params.p_id);
  expect(made).toHaveLength(1);
  expect(others()).toEqual([first.classId]);
  // The next press is a new copy.
  const next = await duplicateClass(CID, 'B');
  expect(next.classId).not.toBe(first.classId);
});

it('makes one copy however often it is pressed', async () => {
  const [one, two] = await Promise.all([duplicateClass(CID, ''), duplicateClass(CID, '')]);
  expect(one).toEqual(two);
  expect(server.count('create_course')).toBe(1);
  expect(COURSES[one.classId].name).toBe('Science 8 (Copy)');
});

it('makes nothing without a connection, or of a class that is not all here (K27)', async () => {
  setOnline(false);
  expect(await duplicateClass(CID, 'B')).toEqual({ classId: null, why: 'needs connection' });
  setOnline(true);
  globalThis.isClassLoaded = () => false;
  expect(await duplicateClass(CID, 'B')).toEqual({ classId: null, why: 'not loaded' });
  expect(await duplicateClass('nobody’s', 'B')).toEqual({ classId: null, why: 'not allowed' });
  expect(others()).toEqual([]);
  expect(server.count('create_course')).toBe(0);
});

it('leaves nothing when the server refuses the class', async () => {
  server.on('create_course', () => REFUSED);
  expect(await duplicateClass(CID, 'B')).toEqual({ classId: null, why: 'not made' });
  expect(others()).toEqual([]);
  expect(server.count('upsert_subject')).toBe(0);
});

it('keeps the whole copy when the connection drops as the class is made, and sends it once it is back', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
  server.on('create_course', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
  const made = duplicateClass(CID, 'B');
  await vi.advanceTimersByTimeAsync(26_000);
  const { classId, why } = await made;
  // Not half a copy: all of it waits here, as the sync dot says.
  expect(why).toBeNull();
  expect(getLearningMap(classId).sections[0].tags).toHaveLength(1);
  expect(getCategories(classId)).toHaveLength(1);
  expect(getCourseConfig(classId).roundPercent).toBe(true);
  expect(idsSent().filter(id => !ID.test(id))).toEqual([]);
  expect(server.count('upsert_subject')).toBe(0);
});
