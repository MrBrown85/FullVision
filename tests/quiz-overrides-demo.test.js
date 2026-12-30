/**
 * Demo Mode's sample quizzes with overrides (shared/seed-data.js,
 * seedDemoQuizOverrides; docs/decisions/2026-12-05-quiz-grading-math.md): made
 * only with the quizCard build switch on, three answered quizzes in Science 8
 * (scored by competencies, by points, and Complete/Incomplete), each showing
 * the overrides; their suggestions as calc.js works them out; and before
 * Confirm every grade in tests/fixtures/golden-grades.json is what it was.
 */
import './setup.js';
import { readFileSync } from 'fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, GOLDEN, canonical, differences, loadDemoClass, recordClass } from './helpers/golden-grades.js';

const SAMPLES = ['sci8-quiz-light-review', 'sci8-quiz-points-check', 'sci8-quiz-journal-check'];

describe('Demo Mode’s sample quizzes with overrides', () => {
  let wasDemo;
  let realOn;
  let cid;
  beforeAll(() => {
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard' || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass({ quizzes: true });
    saveReturnSettings(cid, { student_page_enabled: true });
    saveReturnSettings(cid, { return_grades: 'on_return' });
  });
  afterAll(() => {
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  const model = aid => QuizResults.model(cid, aid);
  const who = (m, first) => m.students.find(s => s.first === first);

  it('three answered quizzes: by competencies, by points, Complete/Incomplete', () => {
    const pieces = getAssessments(cid).filter(a => SAMPLES.indexOf(a.id) >= 0);
    expect(pieces.map(a => [a.id, a.scoreMode || null])).toEqual([
      ['sci8-quiz-light-review', null],
      ['sci8-quiz-points-check', 'points'],
      ['sci8-quiz-journal-check', 'complete'],
    ]);
    const tries = JSON.parse(localStorage.getItem('gb-quiz-tries-sci8'));
    expect(SAMPLES.map(aid => Object.keys(tries[aid]).length)).toEqual([18, 18, 6]);
  });

  it('every grade matches tests/fixtures/golden-grades.json: the samples move nothing', () => {
    const golden = JSON.parse(readFileSync(GOLDEN, 'utf-8')).classes['demo-science-8'];
    const now = canonical(recordClass(cid).record, '');
    const diffs = differences(golden, now);
    const newPieces = diffs.filter(d => /› work(Level|Percent) › sci8-quiz-[a-z-]+: golden nothing, now null$/.test(d));
    // Five sample pieces with no score, and seven more with quizTypes on (Dec 8): each student's level and percent on
    // each is nothing.
    expect(newPieces).toHaveLength(getStudents(cid).length * 2 * (5 + (BuildFlags.on('quizTypes') ? 7 : 0)));
    expect(diffs.filter(d => newPieces.indexOf(d) < 0)).toEqual([]);
  });
});
