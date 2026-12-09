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

  it('with quizTypes on, the seven samples confirmed and returned, but Plant Words’ three still To Assess', () => {
    expect(BuildFlags.on('quizTypes')).toBe(true);
    [
      'sci8-quiz-plant-words',
      'sci8-quiz-plant-cells',
      'sci8-quiz-cell-parts',
      'sci8-quiz-how-we-see',
      'sci8-quiz-measuring',
      'sci8-quiz-bean-trial',
      'sci8-quiz-growth-explain',
    ].forEach(aid => {
      const m = QuizResults.model(cid, aid);
      const sent = m.students.filter(s => s.sug.tries.length && s.status !== 'EXC');
      const waits = aid === 'sci8-quiz-plant-words' ? 3 : 0;
      expect(sent).toHaveLength(6);
      expect(sent.filter(s => !s.confirmed)).toHaveLength(waits);
      // Nothing left to return; only the students still waiting are To Grade. (A sample whose competencies have too
      // few questions for a level gives a confirmed student no grade to return: the card says Too Few Questions.)
      const w = GraderWork.workCounts(cid, aid);
      expect([w.tograde, w.toreturn]).toEqual([waits, 0]);
    });
    // A Text answer assessed by level was given Proficient.
    const level = QuizResults.model(cid, 'sci8-quiz-growth-explain');
    expect(level.toAssess).toBe(0);
  });

  it('the gradebook counts a quiz piece in To Grade as the Dashboard and Assignments do', () => {
    const work = { total: 0, byAid: {}, bySid: {}, n: {} };
    const ids = getStudents(cid).map(s => s.id);
    getAssessments(cid).forEach(a => GradebookChrome.recountPiece(null, work, cid, a, ids));
    expect(work.total).toBe(GraderWork.classWorkCounts(cid).tograde);
    expect(work.n['sci8-quiz-plant-growth']).toBe(18);
  });

  it('the other two are confirmed, with every student who sent one returned', () => {
    ['sci8-quiz-light-review', 'sci8-quiz-points-check'].forEach(aid => {
      const m = QuizResults.model(cid, aid);
      const sent = m.students.filter(s => s.sug.tries.length && s.status !== 'EXC');
      expect(sent.length).toBeGreaterThan(10);
      expect(sent.every(s => s.confirmed)).toBe(true);
      expect(GraderWork.workCounts(cid, aid).returned).toBe(sent.length);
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
