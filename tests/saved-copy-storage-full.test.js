/**
 * A saved copy with a part that would not fit is never opened from
 * (shared/data.ts, _copyKeysUnsaved).
 *
 * On Nov 18 2026 a teacher's phone (Safari, whose storage is small) could not
 * save History 12's scores. Swiping through students' photos made Safari
 * reload the page; the class reopened from its saved copy, which had every
 * Missing mark and no scores, and the server answered "not modified" to the
 * copy's version. Every student read IE 0% and the class showed 0/30 graded,
 * though every grade was on the server.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
});

let fake;
let original;
let fullFor;
let realSet;
const bundle = syntheticClass();
bundle.version = 7;
const cid = bundle.gradebook.course.id;

async function quiet() {
  for (let i = 0; i < 6; i++) {
    await settle();
    await window.v2Queue.flush();
  }
}

/* Safari reloading the page: memory is gone, browser storage stays. */
function reloadPage() {
  delete _cache.students[cid];
  delete _cache.scores[cid];
  delete _cache.statuses[cid];
  delete _classVersion[cid];
  delete _classLoads[cid];
  _initPromise = null;
  clearProfCache();
}

/* The class's record is there, but names no owner or version: it is never opened from (_makeClassUnopenable). */
const unopenable = () => {
  const meta = _classMeta(cid);
  return !!meta && meta.owner === undefined && meta.version === undefined;
};

const letters = () =>
  getStudents(cid).map(s => {
    const b = studentGradeBadges(cid, s.id).letter;
    return b ? b.text : null;
  });

beforeEach(() => {
  original = { getSupabase: globalThis.getSupabase, useSupabase: _useSupabase, teacher: _teacherId };
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-a';
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  globalThis.__FV_CLASS_BUNDLE = true;
  localStorage.clear();
  window.v2Queue.clear();
  fullFor = null;
  realSet = localStorage.setItem;
  localStorage.setItem = function (k, v) {
    if (fullFor && fullFor.test(k)) {
      const e = new Error('The quota has been exceeded.');
      e.name = 'QuotaExceededError';
      throw e;
    }
    return realSet.call(this, k, v);
  };
  fake = makeFakeSupabase();
  // The server answers "not modified" to a copy's version, as gradebook-prod does.
  fake.on('get_class_bundle', p => ({
    data: p && p.p_if_version != null ? { not_modified: true, version: 7 } : bundle,
    error: null,
  }));
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  fake.on('note_course_opened', () => ({ data: true, error: null }));
  globalThis.getSupabase = () => fake;
  saveCourses({ [cid]: { id: cid, name: 'History 12', gradingSystem: 'letter' } });
  saveConfig({ activeCourse: cid });
});

afterEach(() => {
  localStorage.setItem = realSet;
  if (_loadRetryTimer) clearTimeout(_loadRetryTimer);
  _loadRetryTimer = null;
  window.v2Queue.clear();
  globalThis.getSupabase = original.getSupabase;
  _useSupabase = original.useSupabase;
  _teacherId = original.teacher;
  globalThis.__FV_CLASS_BUNDLE = false;
  _copyKeysUnsaved = {};
  _storageFullKeys.clear();
  localStorage.clear();
  reloadPage();
});

describe('a saved copy missing its scores', () => {
  it('is not opened from after a reload: the class downloads in full and keeps its grades', async () => {
    fullFor = /^gb-scores-/;
    await initData(cid);
    await quiet();
    clearProfCache();
    const before = letters();
    expect(before.filter(t => t && !/ 0%$/.test(t)).length).toBeGreaterThan(0);
    expect(localStorage.getItem('gb-scores-' + cid)).toBeNull();
    expect(unopenable()).toBe(true);

    reloadPage();
    await initData(cid);
    await quiet();
    clearProfCache();

    expect(letters()).toEqual(before);
    const asks = fake.calls.filter(c => c.name === 'get_class_bundle');
    expect(asks[asks.length - 1].params.p_if_version).toBeNull();
  });

  it('a part that fails after the copy was saved makes the record unopenable too', async () => {
    await initData(cid);
    await quiet();
    expect(unopenable()).toBe(false);

    fullFor = /^gb-scores-/;
    saveScores(cid, Object.assign({}, getScores(cid)));
    expect(unopenable()).toBe(true);
    // Opening the class again, or a fresh load, does not make it openable while the part is unsaved.
    _saveClassMeta(cid, { lastOpenedAt: Date.now(), owner: 'teacher-a', version: 9 });
    expect(unopenable()).toBe(true);
  });

  it('a complete copy is still opened from, with only a version check', async () => {
    await initData(cid);
    await quiet();
    clearProfCache();
    const before = letters();

    reloadPage();
    await initData(cid);
    await quiet();
    clearProfCache();

    expect(letters()).toEqual(before);
    const asks = fake.calls.filter(c => c.name === 'get_class_bundle');
    expect(asks[asks.length - 1].params.p_if_version).toBe(7);
  });
});

/* A discarded save locks the class's settings (noSendUp, shared/data-config-settings.ts _discardWrite): until the class
   is read again, a setting only this device holds is not sent up (_applyBundleCourseConfig). Until Dec 15 2026 a part
   that would not fit removed the class's record, and the lock with it, so the next load sent the setting. */
describe('a discarded save’s lock on a full device', () => {
  const SCALE = { A: 86, B: 73, 'C+': 67, C: 60, 'C-': 50, F: 0 };
  const sentScale = () =>
    fake.calls.filter(c => c.name === 'update_course' && c.params.p_patch && 'grading_scale' in c.params.p_patch);
  // A grading scale set only on this device: a load sends it up unless the class is locked.
  const holdScaleHere = () => {
    const config = Object.assign({}, getCourseConfig(cid), { gradingScale: SCALE });
    _cache.courseConfigs[cid] = config;
    _saveCopy('courseconfig', cid, JSON.stringify(config));
  };
  beforeEach(() => delete _cache.courseConfigs[cid]);
  afterEach(() => delete _cache.courseConfigs[cid]);
  const loadAgain = async () => {
    reloadPage();
    holdScaleHere();
    fake.calls.length = 0;
    await initData(cid);
    await quiet();
  };

  it('without the lock, the same load sends the setting up (what the lock stops)', async () => {
    await initData(cid);
    await quiet();
    fullFor = /^gb-scores-/;
    saveScores(cid, Object.assign({}, getScores(cid)));
    expect(unopenable()).toBe(true);
    await loadAgain();
    expect(sentScale().length).toBe(1);
  });

  it('a part that fails after the lock was set keeps it, and the setting is not sent', async () => {
    await initData(cid);
    await quiet();
    _saveClassMeta(cid, { noSendUp: true }); // what _discardWrite sets
    fullFor = /^gb-scores-/;
    saveScores(cid, Object.assign({}, getScores(cid)));
    expect(unopenable()).toBe(true);
    expect(_classMeta(cid).noSendUp).toBe(true);
    await loadAgain();
    expect(sentScale()).toEqual([]);
  });

  it('a lock set while a part is already unsaved is kept too, and the setting is not sent', async () => {
    fullFor = /^gb-scores-/;
    await initData(cid);
    await quiet();
    expect(unopenable()).toBe(true);
    _saveClassMeta(cid, { noSendUp: true }); // what _discardWrite sets
    expect(_classMeta(cid).noSendUp).toBe(true);
    await loadAgain();
    expect(sentScale()).toEqual([]);
  });
});
