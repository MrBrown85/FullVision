/**
 * Demo Mode with the quizCard switch on: most sample quizzes are already confirmed and returned, so To Grade is a
 * believable few (Quiz Answers Board, batch D). Plant Growth (a Text answer waiting) and the Growth Journal
 * (Complete/Incomplete) wait; Light Review and Measuring Growth were marked, confirmed and returned.
 */
import './setup.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

describe('Demo Mode’s sample quizzes with the quizCard switch on', () => {
  let realOn;
  let cid;
  beforeAll(() => {
    realOn = BuildFlags.on;
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard' || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass({ quizzes: true });
    // Demo Mode turns the student page on once, after the class is seeded; the quizzes are returned then.
    _applyDemoStudentPageAndDrafts();
  });
  afterAll(() => {
    vi.useRealTimers();
    BuildFlags.on = realOn;
    localStorage.clear();
  });

  it('only Plant Growth, the Growth Journal and three of Plant Words still wait', () => {
    const pieces = GraderWork.classWorkCounts(cid).pieces.filter(p => /^sci8-quiz-/.test(p.aid));
    // With quizTypes on (Dec 8), the seven samples of the other kinds arrive confirmed and returned (U9), but for the
    // three students whose Short Answers on Plant Words Check its key does not take: they wait To Assess.
    const types = BuildFlags.on('quizTypes') ? [['sci8-quiz-plant-words', 3]] : [];
    expect(pieces.map(p => [p.aid, p.tograde])).toEqual([
      ['sci8-quiz-plant-growth', 18],
      ['sci8-quiz-journal-check', 5],
      ...types,
    ]);
  });
});
