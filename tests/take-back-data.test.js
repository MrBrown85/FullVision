/**
 * Take Back a returned grade: the data layer (shared/data-take-back.ts; docs/decisions/2026-12-16-take-back-a-return.md,
 * the server's side is migrations/2026121701_take_back_return.sql).
 *
 * - Demo Mode: the row changes at once and nothing is sent; the student is given none of the piece; the next Return
 *   shows the grade taken back as its Before, and the same grade again as plain New.
 * - Signed in: one take_back_return per student under the cell's key, with its age; a refused one puts back only its
 *   own change while a Return of the same cell is on its way; a Return and a Take Back share one ChangeAge slot.
 * - The teacher's numbers do not move; the returned-only ones leave the piece out.
 * - Not offered in a class on As Soon As I Save, and nothing is sent there.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), { filename: 'shared/offline-queue.ts' });
const { takeBackReturn, takeBackOffered, canTakeBack } = await loadModule('shared/data-take-back.ts');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
const HELD = { student_page_enabled: true, return_grades: 'on_return' };

describe('Demo Mode', () => {
  const CID = U(1);
  const AVA = U(11);
  const BEN = U(12);
  const ESSAY = U(31);
  const QUESTION = U(41);
  const seed = config =>
    seedClass(CID, {
      students: [
        { id: AVA, firstName: 'Ava', lastName: 'Adams' },
        { id: BEN, firstName: 'Ben', lastName: 'Brown' },
      ],
      learningMaps: {
        subjects: [],
        sections: [{ id: U(51), name: 'Question', tags: [{ id: QUESTION, label: 'Question', text: 'Ask questions' }] }],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      assessments: [{ id: ESSAY, title: 'Essay', tagIds: [QUESTION], date: '2026-10-10', type: 'summative' }],
      courseConfigs: config,
    });
  const state = sid => GradeState.stateOf(CID, sid, ESSAY);
  const row = sid => getGradeReturn(CID, sid, ESSAY);

  beforeEach(() => {
    localStorage.clear();
    seed(HELD);
    Grader.setLevel(CID, AVA, ESSAY, QUESTION, 3, 0);
    Grader.setLevel(CID, BEN, ESSAY, QUESTION, 2, 0);
    Grader.returnGrades(CID, ESSAY, [AVA, BEN]);
  });
  afterEach(() => {
    clearClass(CID);
    localStorage.clear();
  });

  it('takes the piece back at once: a draft for the teacher, nothing for the student, the grade kept', () => {
    expect(_writesEnabled()).toBe(false);
    const scores = JSON.stringify(getScores(CID));
    expect(state(AVA)).toBe('returned');
    const out = takeBackReturn(CID, ESSAY, AVA);
    expect(out.taken_back).toBe(1);
    expect(out.enrollment_ids).toEqual([AVA]);
    expect(state(AVA)).toBe('draft');
    expect(state(BEN)).toBe('returned');
    expect(row(AVA).returned_at).toBeUndefined();
    expect(row(AVA).taken_back_at).toBe(out.taken_back_at);
    expect(row(AVA).previous_copy.tags[QUESTION].value).toBe(3);
    // The teacher's numbers do not move; the returned-only ones leave the piece out.
    expect(JSON.stringify(getScores(CID))).toBe(scores);
    const returned = getReturnedScores(CID);
    expect((returned[AVA] || []).filter(e => e.assessmentId === ESSAY)).toEqual([]);
    expect(returned[BEN].filter(e => e.assessmentId === ESSAY).length).toBeGreaterThan(0);
    // A second Take Back changes nothing.
    expect(takeBackReturn(CID, ESSAY, AVA).taken_back).toBe(0);
    expect(canTakeBack(CID, AVA, ESSAY)).toBe(false);
  });

  it('the next Return shows the grade taken back as its Before; the same grade again is plain New', () => {
    takeBackReturn(CID, ESSAY, [AVA, BEN]);
    Grader.setLevel(CID, AVA, ESSAY, QUESTION, 4, 0);
    // Still taken back after a save: the Before stays.
    expect(row(AVA).taken_back_at).toBeTruthy();
    expect(row(AVA).previous_copy.tags[QUESTION].value).toBe(3);
    expect(Grader.returnGrades(CID, ESSAY, [AVA, BEN]).returned).toBe(2);
    expect(row(AVA).taken_back_at).toBeUndefined();
    expect(row(AVA).previous_copy.tags[QUESTION].value).toBe(3);
    expect(row(AVA).updated_at).toBe(row(AVA).returned_at);
    expect(row(BEN).previous_copy).toBeUndefined();
    expect(row(BEN).updated_at).toBeUndefined();
    expect(state(AVA)).toBe('returned');
  });

  it('a grade cleared after the Take Back still waits for a Return, so Return reaches it', () => {
    takeBackReturn(CID, ESSAY, AVA);
    const essay = getAssessments(CID).find(x => x.id === ESSAY);
    Grader.clearScore(CID, getScores(CID), AVA, essay, [QUESTION]);
    expect(GradeState.copyOf(_revisionWorking(CID, AVA, ESSAY))).toBe(null);
    expect(row(AVA).taken_back_at).toBeTruthy();
    expect(state(AVA)).toBe('draft');
    expect(Grader.returnGrades(CID, ESSAY, [AVA]).returned).toBe(1);
    expect(row(AVA) && row(AVA).taken_back_at).toBeFalsy();
  });

  it('is not offered in a class on As Soon As I Save', () => {
    clearClass(CID);
    seed({ student_page_enabled: true, return_grades: 'on_save' });
    Grader.setLevel(CID, AVA, ESSAY, QUESTION, 3, 0);
    expect(takeBackOffered(CID, ESSAY)).toBe(false);
    expect(takeBackReturn(CID, ESSAY, AVA).taken_back).toBe(0);
    expect(state(AVA)).toBe('returned');
  });
});

describe('ChangeAge', () => {
  // The clock is the test's own: a real one can tick between two sends (issue 2805).
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => {
    vi.useRealTimers();
    ChangeAge.placed.clear();
  });

  it('gives a Return and a Take Back of one cell one slot, whichever of the four calls each is', async () => {
    ChangeAge.placed.clear();
    const sent = [];
    // Each takes 5 seconds to answer, so the server can have placed it up to 5 seconds late.
    const send = (endpoint, payload) => {
      sent.push([endpoint, payload.p_made_ms_ago]);
      vi.setSystemTime(Date.now() + 5000);
      return Promise.resolve({});
    };
    const made = new Date(Date.now() - 60000).toISOString();
    const key = 'cell:s:a';
    for (const endpoint of ['take_back_return', 'return_grades', 'return_work', 'return_for_revision'])
      await ChangeAge.send({ endpoint, created_at: made, key }, {}, null, send);
    expect([...ChangeAge.placed.keys()]).toEqual(['return ' + key]);
    // Alone, each would say 5 seconds more than the last, and could be placed before it.
    expect(sent).toEqual([
      ['take_back_return', 60000],
      ['return_grades', 60000],
      ['return_work', 60000],
      ['return_for_revision', 60000],
    ]);
  });
});

describe('signed in', () => {
  const CID = 'e0000000-0000-4000-8000-000000000001';
  const id = n => 'e0000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const NOOR = id(100);
  const MATEO = id(101);
  const CAUSES = id(300);
  const WEEK1 = id(301);
  const SIGNIFICANCE = id(400);
  const CHANGE = id(402);
  let fake;
  let original;
  let course;
  let takeBack; // what the server answers take_back_return with
  const callsTo = name => fake.calls.filter(c => c.name === name).map(c => c.params);
  const state = (sid, aid) => GradeState.stateOf(CID, sid, aid);
  const level = (sid, aid, tag, value) => Grader.setLevel(CID, sid, aid, tag, value, 0);
  const queued = () => JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{"entries":[]}').entries;

  function forget() {
    Object.keys(_DATA_KEYS).forEach(field => delete _cache[field][CID]);
    delete _classVersion[CID];
    delete _classFresh[CID];
    delete _refreshState[CID];
    delete _loadError[CID];
    delete _gradeReturnsLoadedFor[CID];
    delete _gradeReturnsRefresh[CID];
    if (typeof _gradeReturnsStale !== 'undefined') delete _gradeReturnsStale[CID];
    if (typeof _serverStudentPage !== 'undefined') delete _serverStudentPage[CID];
    delete _localWrites[CID];
    _serverState = {};
    _dirtyMarked = {};
    clearProfCache();
  }
  async function quiet() {
    for (let i = 0; i < 40; i++) {
      await settle();
      const st = _gradeReturnsRefresh[CID];
      const refresh = _refreshState[CID];
      if (!(st && st.running) && !(refresh && refresh.running) && !_hasUnsentWrites()) return;
      await Promise.race([
        Promise.all([st && st.running, refresh && refresh.running]),
        new Promise(r => setTimeout(r, 300)),
      ]);
    }
    throw new Error('the class never went quiet');
  }
  async function sendAll() {
    setOnline(true);
    await window.v2Queue.flush();
    await settle();
  }
  async function openClass() {
    await initData(CID);
    await settle();
  }

  beforeEach(() => {
    original = { getSupabase: globalThis.getSupabase, useSupabase: _useSupabase, teacher: _teacherId };
    _REFRESH_QUIET_MS = 0;
    _useSupabase = true;
    _supabaseDegraded = false;
    _teacherId = 'teacher-a';
    globalThis.__FV_CLASS_BUNDLE = true;
    localStorage.clear();
    forget();
    course = HELD;
    takeBack = p => ({
      data: { taken_back: 1, enrollment_ids: p.p_enrollment_ids, taken_back_at: new Date().toISOString(), skipped: [] },
      error: null,
    });
    fake = makeFakeSupabase();
    fake.on('get_class_bundle', () => {
      const bundle = syntheticClass();
      bundle.version = 1;
      Object.assign(bundle.gradebook.course, course);
      return { data: bundle, error: null };
    });
    fake.on('list_categories', () => ({ data: [], error: null }));
    // The server's triggers keep the rows this device's rule keeps (the shared cases hold the two together).
    fake.on('list_course_grade_returns', () => ({ data: structuredClone(getGradeReturns(CID)), error: null }));
    fake.on('return_grades', p => ({
      data: { returned: 1, enrollment_ids: p.p_enrollment_ids, returned_at: new Date().toISOString(), skipped: [] },
      error: null,
    }));
    fake.on('take_back_return', p => takeBack(p));
    globalThis.getSupabase = () => fake;
    setOnline(true);
    window.v2Queue.clear();
    saveCourses({ [CID]: { id: CID, name: 'History 12' } });
    saveConfig({ activeCourse: CID });
  });
  afterEach(() => {
    if (_loadRetryTimer) clearTimeout(_loadRetryTimer);
    _loadRetryTimer = null;
    _loadRetryCount = 0;
    window.v2Queue.clear();
    forget();
    globalThis.getSupabase = original.getSupabase;
    _useSupabase = original.useSupabase;
    _teacherId = original.teacher;
    globalThis.__FV_CLASS_BUNDLE = false;
    setOnline(true);
    localStorage.clear();
  });

  it('changes the row at once and sends one call per student under the cell, with its key and age', async () => {
    await openClass();
    // A grade from before the switch came on has no row, and the server takes back only rows: none is offered.
    expect(state(MATEO, CAUSES)).toBe('returned');
    expect(getGradeReturn(CID, MATEO, CAUSES)).toBe(null);
    expect(canTakeBack(CID, MATEO, CAUSES)).toBe(false);
    level(NOOR, CAUSES, SIGNIFICANCE, 2);
    level(MATEO, CAUSES, SIGNIFICANCE, 1); // a new grade: a draft, then a returned row
    level(NOOR, WEEK1, CHANGE, 2); // a draft never returned: nothing to take back
    Grader.returnGrades(CID, CAUSES, [NOOR, MATEO]);
    await sendAll();
    await quiet();
    expect(state(NOOR, CAUSES)).toBe('returned');
    expect(canTakeBack(CID, NOOR, WEEK1)).toBe(false);
    fake.calls.length = 0;
    setOnline(false);
    const out = takeBackReturn(CID, CAUSES, [NOOR, MATEO]);
    expect(out.enrollment_ids).toEqual([NOOR, MATEO]);
    expect(takeBackReturn(CID, WEEK1, [NOOR]).taken_back).toBe(0);
    expect(state(NOOR, CAUSES)).toBe('draft');
    expect(getGradeReturn(CID, NOOR, CAUSES).taken_back_at).toBe(out.taken_back_at);
    const mine = queued().filter(e => e.endpoint === 'take_back_return');
    expect(mine.map(e => e.key)).toEqual(['cell:' + NOOR + ':' + CAUSES, 'cell:' + MATEO + ':' + CAUSES]);
    await sendAll();
    await quiet();
    const sent = callsTo('take_back_return');
    expect(sent.map(p => p.p_enrollment_ids)).toEqual([[NOOR], [MATEO]]);
    sent.forEach(p => {
      expect(Object.keys(p).sort()).toEqual([
        'p_assessment_id',
        'p_enrollment_ids',
        'p_idempotency_key',
        'p_made_ms_ago',
      ]);
      expect(p.p_assessment_id).toBe(CAUSES);
      expect(p.p_idempotency_key).toMatch(UUID);
      expect(p.p_made_ms_ago).toBeGreaterThanOrEqual(0);
    });
    expect(state(NOOR, CAUSES)).toBe('draft');
  });

  it('a refused Take Back puts back only its own change, with a Return of the same cell on its way', async () => {
    takeBack = () => ({ data: null, error: { code: 'P0001', message: 'not_holding' } });
    await openClass();
    level(NOOR, CAUSES, SIGNIFICANCE, 2);
    Grader.returnGrades(CID, CAUSES, [NOOR]);
    await sendAll();
    await quiet();
    fake.calls.length = 0;
    setOnline(false);
    level(NOOR, CAUSES, SIGNIFICANCE, 3);
    Grader.returnGrades(CID, CAUSES, [NOOR]); // a Return of the regrade, waiting to go
    const returned = structuredClone(getGradeReturn(CID, NOOR, CAUSES));
    takeBackReturn(CID, CAUSES, [NOOR]);
    expect(state(NOOR, CAUSES)).toBe('draft');
    const cell = queued().filter(e => e.key === 'cell:' + NOOR + ':' + CAUSES);
    expect(cell.map(e => e.endpoint)).toEqual(['upsert_tag_score', 'return_grades', 'take_back_return']);
    await sendAll();
    await quiet();
    // The Return landed and stands; the refused Take Back is undone.
    expect(callsTo('return_grades').length).toBe(1);
    expect(state(NOOR, CAUSES)).toBe('returned');
    expect(getGradeReturn(CID, NOOR, CAUSES)).toEqual(returned);
  });

  it('a queued Take Back shows the student’s open revision cancelled until it lands', async () => {
    await openClass();
    const open = { id: id(900), assessment_id: CAUSES, enrollment_id: NOOR, state: 'open', _live: true };
    const other = { id: id(901), assessment_id: CAUSES, enrollment_id: MATEO, state: 'open', _live: true };
    _fbServer[CID] = { markup: [], reflections: [], revisions: [open, other] };
    level(NOOR, CAUSES, SIGNIFICANCE, 2);
    Grader.returnGrades(CID, CAUSES, [NOOR]);
    await sendAll();
    await quiet();
    setOnline(false);
    takeBackReturn(CID, CAUSES, [NOOR]);
    _fbChanged(CID);
    const now = _fbRevisions(CID);
    expect(now.find(r => r.id === open.id).state).toBe('cancelled');
    expect(now.find(r => r.id === other.id).state).toBe('open');
    delete _fbServer[CID];
  });

  it('a class on As Soon As I Save takes nothing back and sends nothing', async () => {
    course = { student_page_enabled: true, return_grades: 'on_save' };
    await openClass();
    level(NOOR, CAUSES, SIGNIFICANCE, 2);
    await sendAll();
    await quiet();
    fake.calls.length = 0;
    expect(takeBackReturn(CID, CAUSES, [NOOR]).taken_back).toBe(0);
    await sendAll();
    expect(callsTo('take_back_return')).toEqual([]);
  });
});

describe('Take Back while the grader is open', () => {
  const CID = U(1);
  const AVA = U(11);
  const BEN = U(12);
  const ESSAY = U(31);
  const QUESTION = U(41);

  it("draws the grader's foot and panel again after the grades are taken back", async () => {
    localStorage.clear();
    seedClass(CID, {
      students: [
        { id: AVA, firstName: 'Ava', lastName: 'Adams' },
        { id: BEN, firstName: 'Ben', lastName: 'Brown' },
      ],
      learningMaps: {
        subjects: [],
        sections: [{ id: U(51), name: 'Question', tags: [{ id: QUESTION, label: 'Question', text: 'Ask' }] }],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      assessments: [{ id: ESSAY, title: 'Essay', tagIds: [QUESTION], date: '2026-10-10', type: 'summative' }],
      courseConfigs: HELD,
    });
    Grader.setLevel(CID, AVA, ESSAY, QUESTION, 3, 0);
    Grader.setLevel(CID, BEN, ESSAY, QUESTION, 2, 0);
    Grader.returnGrades(CID, ESSAY, [AVA, BEN]);
    const refreshed = [];
    window.AssignGraderParts = { _refreshGraderChrome: () => refreshed.push(1) };
    globalThis._invalidateAndRerender = () => {};
    globalThis.showConfirm = (t, m, ok, kind, go) => go();
    const { takeBackPressed } = await loadModule('teacher/take-back-ui.ts');
    expect(takeBackPressed(CID, ESSAY, [AVA, BEN], true)).toBe(true);
    expect(refreshed.length).toBe(1);
    clearClass(CID);
    localStorage.clear();
  });
});
