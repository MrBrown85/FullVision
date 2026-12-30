/**
 * The factored score (2026-11-18): points work at a Factor other than 1×
 * can show students its score times the Factor ("20 / 24" for 5 / 6 at 4×).
 * Display only: the score entered stays the stored one and the course % is
 * unchanged (DECISIONS, "The factored score").
 *
 *   constants.js    factoredPoints(a, points, max)
 *   factor-field.js the form's Show Students the Factored Score switch, and
 *                   the grader's "= 20 / 24" chip beside the score box
 *   data layer      create_assessment's p_students_see_factored (only when
 *                   on), update_assessment's students_see_factored, the
 *                   class load's students_see_factored read back
 *   student page    tests/student-view.test.js
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
});

const CID = '11111111-1111-4111-8111-111111111111';
const AID = '44444444-4444-4444-8444-444444444444';

describe('factoredPoints', () => {
  const quiz = { scoreMode: 'points', maxPoints: 6, weight: 4 };

  it('multiplies the score and the most by the Factor', () => {
    expect(factoredPoints(quiz, 5)).toEqual({ points: 20, outOf: 24, factor: 4 });
    expect(factoredPoints(quiz, 0)).toEqual({ points: 0, outOf: 24, factor: 4 });
    expect(factoredPoints(quiz, '5', 10)).toEqual({ points: 20, outOf: 40, factor: 4 });
    // The server's names work too (the student page's rows).
    expect(factoredPoints({ score_mode: 'points', max_points: 6, weight: 0.5 }, 3)).toEqual({
      points: 1.5,
      outOf: 3,
      factor: 0.5,
    });
  });

  it('keeps the percent the same', () => {
    const fp = factoredPoints(quiz, 5);
    expect(formatPointsPercent(fp.points, fp.outOf)).toBe(formatPointsPercent(5, 6));
  });

  it('is written as people write points', () => {
    const fp = factoredPoints({ scoreMode: 'points', maxPoints: 6, weight: 0.7 }, 3.5);
    expect(formatPoints(fp.points) + ' / ' + formatPoints(fp.outOf)).toBe('2.45 / 4.2');
  });

  it('means nothing at 1×, off points work, or with no score', () => {
    expect(factoredPoints({ scoreMode: 'points', maxPoints: 6, weight: 1 }, 5)).toBe(null);
    expect(factoredPoints({ scoreMode: 'points', maxPoints: 6 }, 5)).toBe(null);
    expect(factoredPoints({ scoreMode: 'complete', weight: 4 }, 1)).toBe(null);
    expect(factoredPoints({ scoreMode: 'proficiency', weight: 4 }, 3)).toBe(null);
    expect(factoredPoints(quiz, null)).toBe(null);
    expect(factoredPoints(quiz, '')).toBe(null);
    expect(factoredPoints(quiz, 'abc')).toBe(null);
    expect(factoredPoints(null, 5)).toBe(null);
  });
});

describe('the switch on the write path', () => {
  var fake;
  var originalGetSupabase;
  var originalUseSupabase;

  function seed(value) {
    _cache.assessments[CID] = value;
    localStorage.setItem('gb-' + _DATA_KEYS.assessments + '-' + CID, JSON.stringify(value));
  }

  beforeEach(() => {
    localStorage.clear();
    _cache.assessments = {};
    _assessmentSaveQueue = {};
    _assessmentDispatchQueue = {};
    _serverState = {};
    fake = makeFakeSupabase();
    originalGetSupabase = globalThis.getSupabase;
    originalUseSupabase = _useSupabase;
    globalThis.getSupabase = () => fake;
    _useSupabase = true;
    _supabaseDegraded = false;
    _teacherId = 'teacher-uuid';
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    window.v2Queue.clear();
  });

  afterEach(() => {
    globalThis.getSupabase = originalGetSupabase;
    _useSupabase = originalUseSupabase;
    window.v2Queue.clear();
  });

  const quiz = extra =>
    Object.assign({ title: 'Quiz', tagIds: [], scoreMode: 'points', maxPoints: 6, weight: 4 }, extra);

  it('sends it with a new assessment when it is on', async () => {
    seed([]);
    saveAssessments(CID, [quiz({ id: 'local-1', studentsSeeFactored: true })]);
    await settle();
    expect(fake.committed.find(c => c.name === 'create_assessment').params.p_students_see_factored).toBe(true);
  });

  it('leaves the parameter out when it is off', async () => {
    seed([]);
    saveAssessments(CID, [quiz({ id: 'local-1' })]);
    await settle();
    const call = fake.committed.find(c => c.name === 'create_assessment');
    expect('p_students_see_factored' in call.params).toBe(false);
  });

  it('sends a change in the update patch, and only the change', async () => {
    _persistLoadedField(CID, 'assessments', [quiz({ id: AID })]);
    saveAssessments(
      CID,
      getAssessments(CID).map(a => Object.assign({}, a, { studentsSeeFactored: true })),
    );
    await settle();
    expect(fake.committed.find(c => c.name === 'update_assessment').params.p_patch).toEqual({
      students_see_factored: true,
    });
  });

  it('sends it off when it is turned off', async () => {
    _persistLoadedField(CID, 'assessments', [quiz({ id: AID, studentsSeeFactored: true })]);
    saveAssessments(
      CID,
      getAssessments(CID).map(a => Object.assign({}, a, { studentsSeeFactored: undefined })),
    );
    await settle();
    expect(fake.committed.find(c => c.name === 'update_assessment').params.p_patch).toEqual({
      students_see_factored: false,
    });
  });

  it('sends nothing when it did not change', async () => {
    _persistLoadedField(CID, 'assessments', [quiz({ id: AID, studentsSeeFactored: true })]);
    saveAssessments(
      CID,
      getAssessments(CID).map(a => Object.assign({}, a)),
    );
    await settle();
    expect(fake.calls.filter(c => c.name === 'update_assessment')).toHaveLength(0);
  });

  it('is read back from the class load, and from an older server as off', () => {
    _v2GradebookToCache(CID, {
      course: { id: CID },
      students: [],
      assessments: [
        { id: AID, title: 'Quiz', score_mode: 'points', max_points: 6, weight: 4, students_see_factored: true },
        { id: 'b2', title: 'Old', score_mode: 'points', max_points: 6, weight: 4 },
      ],
      categories: [],
      modules: [],
      cells: {},
    });
    const byId = Object.fromEntries(getAssessments(CID).map(a => [a.id, a]));
    expect(byId[AID].studentsSeeFactored).toBe(true);
    expect(byId.b2.studentsSeeFactored).toBe(false);
    const next = _assessmentFromDetail(
      { id: AID, title: 'Quiz', studentsSeeFactored: true },
      { assessment: { id: AID, students_see_factored: false }, linked_tags: [] },
    );
    expect(next.studentsSeeFactored).toBe(false);
  });
});
