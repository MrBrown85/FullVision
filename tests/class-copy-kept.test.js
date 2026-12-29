/**
 * A class downloaded while a save waited is kept on this device once the save has gone (data-api/keptCopy.ts), and what is
 * kept has the mark. On the fake IndexedDB, with the data layer's own load.
 */
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../data-api/open.ts';
import { ClassCache } from '../shared/class-copies-idb.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { tellData } from '../shared/data-heard.ts';

const idOf = n => `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [SID, EID, AID] = [11, 21, 31].map(idOf);
let CID; // each test's own: what is asked for is counted by class
let made = 100;
const TEACHER = 'teacher-1';

let asked, server, queued, fake, was, isDown, isHeld, late;

/** The server's class. The mark reached it at version 8. */
const bundle = version => ({
  bundle_schema: 2,
  version,
  gradebook: {
    course: { id: CID },
    students: [{ enrollment_id: EID, student_id: SID, first_name: 'Ada', last_name: 'Lovelace', roster_position: 1 }],
    assessments: [{ id: AID, title: 'Lab', date_assigned: '2026-10-01', score_mode: 'points', max_points: 10 }],
    categories: [],
    modules: [],
    tag_index: [],
    criterion_index: [],
    score_rows: version >= 8 ? [[0, 0, 7, null, null]] : [],
    tag_rows: [],
    criterion_rows: [],
  },
  learning_map: { competency_groups: [], subjects: [] },
  rubrics: { rubrics: [], criteria: [], criterion_tags: [] },
  observations: { observations: [], total: 0 },
  profiles: [],
  term_ratings: [],
  report_config: null,
  custom_tags: [],
  observation_templates: null,
});
const downloads = () => asked.filter(version => version === null).length;
const keptScores = () => fake.dump('fv-class-copies', 'part').filter(text => text.includes(AID) && text.includes(EID));
const names = () => ClassCopies.namesStore(CID);
const settled = async () => {
  for (let i = 0; i < 20; i++) await new Promise(done => setTimeout(done, 5));
  await fake.settle();
};
/** However long this machine takes. */
const until = isSo => vi.waitFor(() => expect(isSo()).toBe(true), { timeout: 15_000 });

beforeEach(() => {
  CID = idOf((made += 1));
  [isDown, isHeld, late] = [false, null, {}];
  [asked, server, queued, fake] = [[], 7, 1, createFakeIndexedDB()];
  globalThis.indexedDB = fake.indexedDB;
  localStorage.clear();
  was = {
    getSupabase: globalThis.getSupabase,
    use: _useSupabase,
    teacher: _teacherId,
  };
  const live = { on: () => live, subscribe: () => live, unsubscribe() {} };
  globalThis.getSupabase = () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => (await late.live, { data: null }) }) }) }),
    channel: () => live,
    removeChannel() {},
    async rpc(name, { p_course_id: id, p_if_version: version } = {}) {
      if (name !== 'get_class_bundle') return (await late.reads, { data: null, error: null });
      if (id !== CID) return { data: { not_modified: true }, error: null }; // the last test's class, still asking
      asked.push(version ?? null);
      if (isDown) return { data: null, error: { message: 'out of order', status: 500 } };
      if (isHeld && version == null) await isHeld();
      return { error: null, data: version === server ? { not_modified: true } : bundle(server) };
    },
  });
  globalThis.__FV_CLASS_BUNDLE = true;
  _useSupabase = true;
  _teacherId = TEACHER;
  window.v2Queue = { stats: () => ({ queued, loaded: true }), ready: () => Promise.resolve() };
  ClassCache.reset();
  ClassCopies.enable(ClassCache);
  saveCourses({ [CID]: { id: CID, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' } });
});
afterEach(() => {
  globalThis.getSupabase = was.getSupabase;
  _useSupabase = was.use;
  _teacherId = was.teacher;
  globalThis.__FV_CLASS_BUNDLE = false;
  ClassCopies.enable(null);
  ClassCache.reset();
  delete globalThis.indexedDB;
  delete window.v2Queue;
  for (const each of Object.keys(_cache)) if (_cache[each]?.[CID]) delete _cache[each][CID];
  delete _classVersion[CID];
});

it(
  'keeps the class once the mark that waited is saved, with the mark in what is kept',
  { timeout: 40_000 },
  async () => {
    await initData(CID);
    await settled();
    expect(names()).toBe(false); // it lacks the mark, so it is not kept

    // The mark is saved. The page hears of its own save, so the server has nothing new to tell it.
    [server, queued, _classVersion[CID]] = [8, 0, 8];
    tellData('saving');
    await until(names);
    await until(() => keptScores().length === 1);
    expect(keptScores()[0]).toContain('"score":7');
    expect(downloads()).toBe(2);

    // Kept, it is not downloaded again after the next save.
    await save();
    expect(downloads()).toBe(2);
  },
);

// Asked again before the first load had quite ended, the class was answered with that same load, which lacks the mark.
it.each(['reads', 'live'])(
  'keeps the class when the mark is saved while the first load’s last %s are still coming',
  { timeout: 40_000 },
  async last => {
    let ends;
    late[last] = new Promise(done => (ends = done));
    setActiveCourse(CID);
    const opened = initData(CID);
    await until(() => _classVersion[CID] === server);
    await settled();
    [server, queued] = [8, 0];
    tellData('saving');
    await settled();
    ends();
    await opened;
    await until(names);
    expect(keptScores()[0]).toContain('"score":7');
    expect(downloads()).toBe(2);
  },
);

/** The teacher types, and it is saved. */
async function save() {
  for (queued of [1, 0]) {
    tellData('saving');
    await settled();
  }
}

it('asks once for a class whose download fails, however many saves follow', { timeout: 40_000 }, async () => {
  await initData(CID);
  isDown = true;
  queued = 0;
  tellData('saving');
  await until(() => downloads() === 2);
  await settled();
  for (let i = 0; i < 5; i++) await save();
  expect(downloads()).toBe(2);
});

it('does not ask again after every save on a device with no room for a copy', { timeout: 40_000 }, async () => {
  fake.failCommits('QuotaExceededError');
  await initData(CID);
  queued = 0;
  tellData('saving');
  await until(() => downloads() === 2 && _classVersion[CID] === server);
  for (let i = 0; i < 8; i++) await save();
  expect(names()).toBe(false);
  expect(downloads()).toBe(2);
});

it('stops asking when each download ends as the teacher is saving again', { timeout: 40_000 }, async () => {
  // The test ends each download, so how many there are is never a matter of time.
  let land = null;
  isHeld = () => new Promise(done => (land = done));
  /** The saves have gone, and the class is asked for. The teacher saves again, and only then does it land. */
  const landsWhileSaving = async count => {
    queued = 0;
    tellData('saving');
    await until(() => downloads() === count && land !== null);
    queued = 1;
    land();
    land = null;
    await until(() => _classVersion[CID] === server);
    expect(names()).toBe(false);
  };
  const opened = initData(CID);
  await landsWhileSaving(1);
  await opened;
  for (const count of [2, 3, 4]) await landsWhileSaving(count);
  // The first, and three more: that was the last.
  isHeld = null;
  await save();
  expect([downloads(), names()]).toEqual([4, false]);
  // The next whole download, whoever asks, keeps it.
  await vi.waitFor(
    async () => {
      delete _classVersion[CID];
      await initData(CID); // one may be on its way already, which only asks for what is new
      expect(names()).toBe(true);
    },
    { timeout: 15_000 },
  );
});
