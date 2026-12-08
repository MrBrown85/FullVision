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

  it('only Plant Growth, the Growth Journal and Light Review’s two fixes (Corrections, H3) still wait', () => {
    const pieces = GraderWork.classWorkCounts(cid).pieces.filter(p => /^sci8-quiz-/.test(p.aid));
    expect(pieces.map(p => [p.aid, p.tograde])).toEqual([
      ['sci8-quiz-plant-growth', 18],
      ['sci8-quiz-light-review', 2],
      ['sci8-quiz-journal-check', 5],
    ]);
  });

  it('the gradebook counts a quiz piece in To Grade as the Dashboard and Assignments do', () => {
    const work = { total: 0, byAid: {}, bySid: {}, n: {} };
    const ids = getStudents(cid).map(s => s.id);
    getAssessments(cid).forEach(a => GradebookChrome.recountPiece(null, work, cid, a, ids));
    expect(work.total).toBe(GraderWork.classWorkCounts(cid).tograde);
    expect(work.n['sci8-quiz-plant-growth']).toBe(18);
  });

  it('the other two are confirmed, with every student who sent one returned, but the two who sent fixes', () => {
    ['sci8-quiz-light-review', 'sci8-quiz-points-check'].forEach(aid => {
      const m = QuizResults.model(cid, aid);
      const sent = m.students.filter(s => s.sug.tries.length && s.status !== 'EXC');
      expect(sent.length).toBeGreaterThan(10);
      expect(sent.every(s => s.confirmed)).toBe(true);
      // Corrections (H3): on Light Review Cece and Marcus sent fixes after it came back, so their suggestions moved
      // from what was confirmed and they wait to be updated and returned again.
      const fixed = sent.filter(s => s.changedSince).map(s => s.first);
      expect(fixed).toEqual(aid === 'sci8-quiz-light-review' ? ['Cece', 'Marcus'] : []);
      expect(GraderWork.workCounts(cid, aid).returned).toBe(sent.length - fixed.length);
    });
  });

  it('keeps the cases the card shows: a waiting Text answer, a dropped question, Full Points, points, C/I', () => {
    expect(QuizResults.model(cid, 'sci8-quiz-plant-growth').toAssess).toBe(3);
    const light = QuizData.get(cid, 'sci8-quiz-light-review').questions.map(q => q.for_everyone);
    expect(light).toContain('dropped');
    expect(light).toContain('full_points');
    expect(QuizResults.model(cid, 'sci8-quiz-points-check').points).toBe(true);
    expect(QuizResults.model(cid, 'sci8-quiz-journal-check').students.some(s => s.sug.tries.length)).toBe(true);
  });
});
