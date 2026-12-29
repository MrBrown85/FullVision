/**
 * The saved class copies in IndexedDB, through the data layer (docs/plans/class-copies-indexeddb-plan.md, slice B): a
 * class download writes the 14 parts and commits them with its record, a reload opens from them and asks the server
 * only whether anything changed, and a load that fails with no usable copy draws no class. On the fake IndexedDB.
 */
import './setup.js';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClassCopies } from '../shared/class-copies.ts';
import { ClassCache } from '../shared/class-copies-idb.ts';
import { CACHED_CLASS_COPIES, CACHED_PARTS_NAME } from '../shared/storage-kinds.ts';
import { _classStateText, _classUnavailable } from '../shared/class-state.ts';
import { _saveClassMeta, _makeClassUnopenable } from '../shared/data-class-bundle.ts';
import { _hasLocalCopy } from '../shared/data-class-loading.ts';
import { _evictOldestSavedCopy, _purgeStaleSavedCopies } from '../shared/saved-copy-cleanup.ts';

const DB = 'fv-class-copies';
const idOf = n => `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let CID; // each test's own: a check the last test set going is still asking about its class
let made = 100;
const OTHER = 'c0000000-0000-4000-8000-000000000002';
const SID = 'c0000000-0000-4000-8000-000000000011';
const EID = 'c0000000-0000-4000-8000-000000000021';
const TEACHER = 'teacher-1';

const bundle = version => ({
  bundle_schema: 2,
  version,
  gradebook: {
    course: { id: CID },
    students: [{ enrollment_id: EID, student_id: SID, first_name: 'Ada', last_name: 'Lovelace', roster_position: 1 }],
    assessments: [],
    categories: [],
    modules: [],
    tag_index: [],
    criterion_index: [],
    score_rows: [],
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

let fake, calls, answer;
const supabase = () => ({
  rpc(name, payload) {
    if (payload?.p_course_id && payload.p_course_id !== CID)
      return Promise.resolve({ data: name === 'get_class_bundle' ? { not_modified: true } : null, error: null });
    calls.push([name, payload && payload.p_if_version]);
    if (name === 'get_class_bundle') return Promise.resolve(answer(payload));
    return Promise.resolve({ data: null, error: null });
  },
});
const meta = cid => JSON.parse(localStorage.getItem('gb-bundle-meta-' + cid) || 'null');
const reload = () => {
  ClassCache.reset();
  CACHED_CLASS_COPIES.forEach(part => {
    const field = Object.keys(_DATA_KEYS).find(f => _DATA_KEYS[f] === part);
    delete _cache[field][CID];
  });
  _classVersion = {};
  _classFresh = {};
  _loadError = {};
  _refreshState = {};
};

describe('a class downloaded into the saved copies in IndexedDB', () => {
  let was;
  beforeEach(async () => {
    CID = idOf((made += 1));
    fake = createFakeIndexedDB();
    globalThis.indexedDB = fake.indexedDB;
    localStorage.clear();
    localStorage.setItem('fv-build-classCopiesIdb', '1');
    calls = [];
    answer = () => ({ error: null, data: bundle(7) });
    was = { getSupabase: globalThis.getSupabase, use: _useSupabase, teacher: _teacherId };
    globalThis.getSupabase = supabase;
    globalThis.__FV_CLASS_BUNDLE = true;
    _useSupabase = true;
    _teacherId = TEACHER;
    ClassCache.reset();
    ClassCopies.enable(ClassCache);
    saveCourses({ [CID]: { id: CID, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' } });
    reload();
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
    vi.restoreAllMocks();
    reload();
  });

  it('writes each of the 14 parts, commits them with the stamp, and leaves the old keys alone', async () => {
    const written = new Set();
    const set = ClassCopies.set;
    vi.spyOn(ClassCopies, 'set').mockImplementation((part, cid, text) => {
      written.add(part);
      return set(part, cid, text);
    });
    await initData(CID);
    await fake.settle();
    CACHED_CLASS_COPIES.forEach(part => expect(written.has(part), part).toBe(true));
    expect(fake.dumpKeys(DB, 'part').filter(k => k[0] === CID)).toHaveLength(14);
    expect(fake.dump(DB, 'stamp')).toEqual([{ owner: TEACHER, version: 7 }]);
    const m = meta(CID);
    expect(m.store).toEqual({ parts: CACHED_PARTS_NAME, owner: TEACHER, version: 7 });
    expect(m.owner).toBeUndefined();
    expect(m.version).toBeUndefined();
    expect(
      Object.keys(localStorage._store).filter(k => k.startsWith('gb-scores-') || k.startsWith('gb-students-')),
    ).toEqual([]);
  });

  it('opens after a reload from the copy and asks the server only whether it changed', async () => {
    await initData(CID);
    await fake.settle();
    reload();
    calls = [];
    answer = () => ({ error: null, data: { not_modified: true } });
    await initData(CID);
    expect(getStudents(CID).map(s => s.firstName)).toEqual(['Ada']);
    expect(calls[0]).toEqual(['get_class_bundle', 7]);
    expect(_classUnavailable[CID]).toBeUndefined();
  });

  it('commits nothing and writes no store, stamp or owner when writes are unsent', async () => {
    window.v2Queue = { stats: () => ({ queued: 1, loaded: true }), ready: () => Promise.resolve() };
    await initData(CID);
    await fake.settle();
    const m = meta(CID);
    expect(m.store).toBeUndefined();
    expect(m.owner).toBeUndefined();
    expect(m.version).toBeUndefined();
    expect(fake.dump(DB, 'stamp')).toEqual([]);
    expect(fake.dumpKeys(DB, 'part')).toEqual([]);
    expect(getStudents(CID)).toHaveLength(1); // the open class has it in memory
  });

  it('commits nothing when the download throws', async () => {
    answer = () => ({ error: null, data: { ...bundle(7), profiles: 5 } });
    await initData(CID);
    await fake.settle();
    expect(fake.dump(DB, 'stamp')).toEqual([]);
    expect((meta(CID) || {}).store).toBeUndefined();
    expect(ClassCache.state(CID).downloading).toBe(false);
  });

  it('shows one plain sentence and draws no class when an online load fails with no copy', async () => {
    answer = () => ({ error: { message: 'boom' }, data: null });
    await initData(CID);
    expect(_classUnavailable[CID]).toBe('failed');
    expect(_cache.students[CID]).toBeUndefined();
    expect(ClassCopies.has('students', CID)).toBe(false);
    expect(_classStateText(CID)).toMatch(/could not be loaded/);
  });

  it('says the class needs a connection when the load fails offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    try {
      answer = () => ({ error: { message: 'offline' }, data: null });
      await initData(CID);
      expect(_classUnavailable[CID]).toBe('offline');
      expect(_classStateText(CID)).toBe('This class needs a connection to open the first time after the update.');
      expect(_cache.students[CID]).toBeUndefined();
    } finally {
      delete navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    }
  });

  it('clears the sentence when a later load works', async () => {
    answer = () => ({ error: { message: 'boom' }, data: null });
    await initData(CID);
    expect(_classUnavailable[CID]).toBe('failed');
    answer = () => ({ error: null, data: bundle(8) });
    await initData(CID);
    expect(_classUnavailable[CID]).toBeUndefined();
    expect(getStudents(CID)).toHaveLength(1);
  });

  it('draws the class from memory after its store dropped, and the next download writes no owner or version', async () => {
    fake.failCommits('QuotaExceededError');
    await initData(CID);
    await new Promise(r => setTimeout(r, 50));
    await fake.settle();
    fake.failCommits(null);
    expect((meta(CID) || {}).store).toBeUndefined();
    expect(getStudents(CID)).toHaveLength(1);
    delete _cache.students[CID];
    delete _classVersion[CID];
    answer = () => ({ error: null, data: bundle(8) });
    await initData(CID);
    await fake.settle();
    const m = meta(CID);
    expect(m.store).toBeUndefined();
    expect(m.owner).toBeUndefined();
    expect(m.version).toBeUndefined();
  });

  it('keeps the cache when room is made in localStorage, and drops it when the class is stale', async () => {
    await initData(CID);
    await fake.settle();
    localStorage.setItem('gb-scores-' + CID, '{"old":1}');
    localStorage.setItem('gb-bundle-meta-' + OTHER, JSON.stringify({ lastOpenedAt: 5, owner: TEACHER, version: 1 }));
    localStorage.setItem('gb-scores-' + OTHER, '{"old":1}');
    _saveClassMeta(CID, { lastOpenedAt: 1 });
    const open = getActiveCourse;
    getActiveCourse = () => OTHER; // another class is on screen
    window.v2Queue = { stats: () => ({ queued: 0, deadLettered: 0, loaded: true }) };
    _evictOldestSavedCopy('someone');
    getActiveCourse = open;
    expect(localStorage.getItem('gb-scores-' + CID)).toBeNull();
    expect(meta(CID).store).toBeTruthy(); // the cache still backs the class
    expect(fake.dumpKeys(DB, 'part').filter(k => k[0] === CID)).toHaveLength(14);

    _purgeStaleSavedCopies();
    await fake.settle();
    expect(meta(CID).store).toBeUndefined();
    expect(fake.dumpKeys(DB, 'part').filter(k => k[0] === CID)).toHaveLength(0);
  });

  it('with the switch off, a record that names a store is no local copy: stale old keys are never opened', async () => {
    await initData(CID);
    await fake.settle();
    ClassCopies.enable(null); // the switch turned off after a session that cached the class
    reload();
    localStorage.setItem('gb-students-' + CID, JSON.stringify([{ id: 'old', firstName: 'Stale' }]));
    expect(_hasLocalCopy(CID)).toBe(false);
    answer = () => ({ error: { message: 'boom' }, data: null });
    await initData(CID);
    expect(_classUnavailable[CID]).toBe('failed');
    expect(_cache.students[CID]).toBeUndefined();
  });

  it('with the switch off, a download replaces the record and the class opens from the new copy', async () => {
    await initData(CID);
    await fake.settle();
    ClassCopies.enable(null);
    reload();
    await initData(CID);
    expect(meta(CID).store).toBeUndefined();
    expect(meta(CID).version).toBe(7);
    expect(getStudents(CID).map(s => s.firstName)).toEqual(['Ada']);
  });
});
