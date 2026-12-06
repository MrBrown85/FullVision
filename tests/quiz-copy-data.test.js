/**
 * A quiz in a grade's copy (shared/data-quiz-copy.js, GradeState.copyOf; G7c of docs/plans/quiz-board-build-plan.md;
 * migration 2026120505), in Demo Mode on its sample quiz (Plant Growth Quick Check), as
 * migrations/local-test/quiz_returned_copy.py runs the server's: where grades wait for Return, a changed marking or
 * For the Student note waits as a draft that keeps the quiz as returned; put back, the draft ends; an Only Me note,
 * or the same marking again, is no change; a score changed keeps the returned quiz; a class that returns at once
 * returns it. Two quiz parts with their keys in another order are the same copy; while a quiz's tries are not read on
 * the page, a score write keeps the quiz a draft holds.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const AID = 'sci8-quiz-plant-growth';

describe('GradeState.copyOf', () => {
  const grade = { value: null, modifier: 0, comment: null, tags: { t1: { value: 3, modifier: 0 } }, criteria: {} };
  const quiz = { try: 'a1', notes: { q1: 'Look again.' }, marked: { earned: 1, possible: 2, questions: {} } };
  it('keeps a quiz beside a grade, and a quiz alone is no copy', () => {
    expect(GradeState.copyOf({ ...grade, quiz }).quiz).toEqual(quiz);
    expect(GradeState.copyOf({ ...grade }).quiz).toBeUndefined();
    expect(GradeState.copyOf({ tags: {}, quiz })).toBeNull();
    expect(GradeState.sameCopy({ ...grade, quiz }, { ...grade, quiz: { ...quiz, notes: {} } })).toBe(false);
  });
  it('is the same copy with the keys of a quiz in any order, at any depth', () => {
    const reordered = { marked: { questions: {}, possible: 2, earned: 1 }, notes: { q1: 'Look again.' }, try: 'a1' };
    expect(GradeState.sameCopy({ ...grade, quiz }, { ...grade, quiz: reordered })).toBe(true);
    expect(JSON.stringify(GradeState.copyOf({ ...grade, quiz: reordered }).quiz)).toBe(
      JSON.stringify(GradeState.copyOf({ ...grade, quiz }).quiz),
    );
  });
});

describe('in Demo Mode, where grades wait for Return', () => {
  let wasDemo;
  let realOn;
  let cid;
  let snapshot;
  beforeAll(() => {
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => name === 'quizzes' || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass({ quizzes: true });
    saveReturnSettings(cid, { student_page_enabled: true });
    saveReturnSettings(cid, { return_grades: 'on_return' });
    snapshot = { ...localStorage._store };
  });
  // Each test starts from the sample as seeded: the device's store, and nothing of the last test held in memory.
  beforeEach(() => {
    localStorage.clear();
    Object.entries(snapshot).forEach(([k, v]) => localStorage.setItem(k, v));
    Object.values(_cache).forEach(field => field && typeof field === 'object' && delete field[cid]);
    delete _returnedSets[cid];
    clearProfCache();
  });
  afterAll(() => {
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  const cece = () => getStudents(cid).find(s => s.firstName === 'Cece').id;
  const attempt = () => QuizTries.get(cid, AID).students.find(s => s.enrollment_id === cece()).tries[0];
  const question = () => QuizData.get(cid, AID).questions[0].id;
  const row = () => getGradeReturn(cid, cece(), AID);
  const marking = earned => ({ earned, possible: 2, questions: { [question()]: { earned, result: 'right' } } });
  // Cece's try confirmed, a level set, and returned.
  const returned = async () => {
    await QuizTries.confirm(cid, AID, [{ attempt_id: attempt().attempt_id, marked: marking(1) }]);
    Grader.setLevel(cid, cece(), AID, getAssessments(cid).find(a => a.id === AID).tagIds[0], 3, 0);
    returnGrades(cid, AID, [cece()]);
    expect(row()).toMatchObject({ is_draft: false });
  };

  it('a For the Student note waits as a draft that keeps the quiz as returned; put back, it ends', async () => {
    await returned();
    await QuizOverrides.note(cid, AID, attempt().attempt_id, question(), 'Look at the light again.');
    expect(row().is_draft).toBe(true);
    expect(row().returned_copy.quiz).toEqual({ try: attempt().attempt_id, notes: {}, marked: marking(1) });
    await QuizOverrides.note(cid, AID, attempt().attempt_id, question(), '');
    expect(row().is_draft).toBe(false);
  });

  it('an Only Me note, and the same marking again, are no change', async () => {
    await returned();
    await QuizOverrides.note(cid, AID, attempt().attempt_id, question(), 'Ask about the tray.', true);
    await QuizTries.confirm(cid, AID, [{ attempt_id: attempt().attempt_id, marked: marking(1) }]);
    expect(row().is_draft).toBe(false);
  });

  it('a changed marking waits; Return gives it', async () => {
    await returned();
    await QuizTries.confirm(cid, AID, [{ attempt_id: attempt().attempt_id, marked: marking(0) }]);
    expect(row().is_draft).toBe(true);
    expect(row().returned_copy.quiz.marked).toEqual(marking(1));
    returnGrades(cid, AID, [cece()]);
    expect(row()).toMatchObject({ is_draft: false });
    expect(row().previous_copy.quiz.marked).toEqual(marking(1));
  });

  it('a level changed after Return keeps the returned quiz in the returned copy', async () => {
    await returned();
    Grader.setLevel(cid, cece(), AID, getAssessments(cid).find(a => a.id === AID).tagIds[0], 4, 0);
    expect(row().is_draft).toBe(true);
    expect(row().returned_copy.quiz.marked).toEqual(marking(1));
  });

  it('tries not read on the page: a level put back ends the draft, the quiz it keeps standing in', async () => {
    await returned();
    const tag = getAssessments(cid).find(a => a.id === AID).tagIds[0];
    Grader.setLevel(cid, cece(), AID, tag, 4, 0);
    expect(row().is_draft).toBe(true);
    const notRead = vi.spyOn(globalThis, 'getQuizTries').mockReturnValue(null);
    try {
      Grader.setLevel(cid, cece(), AID, tag, 3, 0);
    } finally {
      notRead.mockRestore();
    }
    expect(row().is_draft).toBe(false);
  });

  it('a class that returns at once: a note is returned with no draft', async () => {
    await returned();
    saveReturnSettings(cid, { return_grades: 'on_save' });
    await QuizOverrides.note(cid, AID, attempt().attempt_id, question(), 'Look at the light again.');
    expect(row().is_draft).toBe(false);
  });
});
