/**
 * Demo Mode left while its class is being made (shared/data-demo.ts). Safari fails the curriculum bank's request as the
 * page goes, and still runs what waits on it, so the class is made from the built-in map: six competencies and no quizzes.
 * The next open makes it again, whole.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';
let was;

/** Opens Demo Mode, with the bank or with its request failing. */
async function open(bank) {
  CURRICULUM_INDEX = bank ? newBankIndex(['SCI8']) : null;
  await window.loadSeedIfNeeded();
}

const quizzes = () => getAssessments(CID).filter(a => a.id.startsWith('sci8-quiz-'));

/** What the browser holds, without the ids made at random. */
const kept = () => ({
  keys: Object.keys(localStorage).sort(),
  assessments: getAssessments(CID).map(a => [a.id, a.tagIds]),
  competencies: getSections(CID).map(s => s.id),
  scores: Object.entries(getScores(CID)).map(([sid, list]) => [sid, list.map(s => [s.assessmentId, s.tagId, s.score])]),
  observations: getQuickObs(CID),
  statuses: getAssignmentStatuses(CID),
  config: getCourseConfig(CID),
  course: COURSES[CID],
});

beforeAll(() => {
  was = { isDemoMode: window.isDemoMode, fetch: globalThis.fetch };
  window.isDemoMode = () => true;
  globalThis.fetch = () => Promise.reject(new TypeError('Load failed'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
});

beforeEach(() => {
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
});

afterAll(() => {
  window.isDemoMode = was.isDemoMode;
  globalThis.fetch = was.fetch;
  CURRICULUM_INDEX = null;
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('Demo Mode left while its class is being made', () => {
  it('has its whole class on the next open, as if it had never been left', async () => {
    await open(true);
    const whole = kept();
    expect(quizzes()).toHaveLength(12);
    Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
    localStorage.clear();

    await open(false);
    expect(quizzes()).toHaveLength(0);
    await open(true);
    expect(quizzes()).toHaveLength(12);
    expect(kept()).toEqual(whole);
  });

  it('keeps what a visitor did in a whole class', async () => {
    await open(true);
    saveAssessments(CID, getAssessments(CID).slice(0, 5));
    await open(true);
    expect(getAssessments(CID).filter(a => !quizzes().includes(a))).toHaveLength(5);
  });

  it('keeps a class made without the bank while the bank still fails', async () => {
    await open(false);
    saveAssessments(CID, getAssessments(CID).slice(0, 5));
    await open(false);
    expect(getAssessments(CID)).toHaveLength(5);
  });

  it('keeps a class whose competencies the visitor has changed', async () => {
    await open(false);
    const map = getLearningMap(CID);
    map.sections[0].name = 'Mine';
    saveLearningMap(CID, map);
    await open(true);
    expect(getSections(CID)[0].name).toBe('Mine');
    expect(quizzes()).toHaveLength(0);
  });
});
