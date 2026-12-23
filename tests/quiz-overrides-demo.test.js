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

  it('by competencies: Full Points, a dropped question, an accepted answer, the reviews, one Excused', () => {
    const qs = QuizData.get(cid, 'sci8-quiz-light-review').questions;
    expect(qs.map(q => q.for_everyone)).toEqual([
      null,
      null,
      null,
      'full_points',
      null,
      null,
      null,
      null,
      null,
      'dropped',
    ]);
    expect(qs[1].key.accepted).toEqual([12]);
    const m = model('sci8-quiz-light-review');
    // Out of 12: question 10 (1 point) is dropped for everyone.
    expect(who(m, 'Cece').sug.total).toMatchObject({ possible: 12 });
    // Mateo: Count As Right on question 7, with a note For the Student.
    const mateo = who(m, 'Mateo');
    expect(mateo.sug.counted.questions[qs[6].id]).toEqual({ earned: 1, result: 'right' });
    expect(mateo.row.tries[0].reviews[0]).toMatchObject({ reason: 'right', note_only_me: false });
    // Fatima: question 1 doesn't count for her (Only Me note): out of 11.
    const fatima = who(m, 'Fatima');
    expect(fatima.sug.counted.questions[qs[0].id]).toEqual({ earned: 0, result: 'out' });
    expect(fatima.sug.total.possible).toBe(11);
    expect(fatima.row.tries[0].reviews[0]).toMatchObject({ reason: 'out', note_only_me: true });
    // Sam wrote 12 on question 2: the accepted answer.
    expect(who(m, 'Sam').sug.counted.questions[qs[1].id]).toEqual({ earned: 2, result: 'right' });
    // Everyone earns question 4's two points.
    expect(m.students.filter(s => s.sug.counted).every(s => s.sug.counted.questions[qs[3].id].earned === 2)).toBe(true);
    // Noor's short answer: Points for This Answer, 2 of 2.
    expect(who(m, 'Noor').sug.counted.questions[qs[7].id]).toEqual({ earned: 2, result: 'right' });
    // Jordan sent it and is Excused: out of the Sent count.
    expect(who(m, 'Jordan').status).toBe('EXC');
    expect(m.sent).toBe(17);
  });

  // Colin, Dec 5: the score is out of the student's own total (12 / 12), not
  // scaled back to the whole quiz (13 / 13), which this case first pinned.
  it('by points: the score is out of the student’s own total when a question is out', () => {
    const m = model('sci8-quiz-points-check');
    expect(m.points).toBe(true);
    const qs = m.questions;
    expect(qs[2].for_everyone).toBe('dropped');
    // Question 3 is dropped, so the piece is out of 12 for everyone. Liam answered everything right: 12 of 12, no own total.
    expect(who(m, 'Liam').sug.total).toMatchObject({ earned: 12, possible: 12, state: 'level', level: 4 });
    expect(who(m, 'Liam').sug.score).toBe(12);
    expect(who(m, 'Liam').sug.outOf).toBeNull();
    // Ines: question 5 doesn't count for her as well, so 11 possible, and her own total is 11, from her own Doesn't Count alone.
    expect(who(m, 'Ines').sug.total.possible).toBe(11);
    expect(who(m, 'Ines').sug.outOf).toBe(11);
    // Raj: question 6 changed to half a point.
    expect(who(m, 'Raj').sug.counted.questions[qs[5].id]).toEqual({ earned: 0.5, result: 'partly' });
    expect(who(m, 'Olivia').status).toBe('EXC');
  });

  it('Complete/Incomplete: Complete with nothing blank that counts', () => {
    const m = model('sci8-quiz-journal-check');
    const said = Object.fromEntries(m.students.filter(s => s.sug.tries.length).map(s => [s.first, s.sug.complete]));
    expect(said).toEqual({ Cece: true, Maya: false, Aiden: false, Ines: true, Priya: true, Sofia: true });
    expect(who(m, 'Cece').sug.score).toBe(1);
    expect(who(m, 'Maya').sug.score).toBe(0);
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

  // Colin, Dec 5 (docs/decisions/2026-12-05-quiz-grading-math.md): Confirm writes each student's own total with
  // the score; Demo Mode keeps it; the gradebook reads 12 / 12; Undo takes both back.
  it('Confirm writes the score with the student’s own total, Demo Mode keeps it, and Undo takes it back', () => {
    const aid = 'sci8-quiz-points-check';
    const a = getAssessments(cid).find(x => x.id === aid);
    const m = model(aid);
    const liam = who(m, 'Liam');
    const ines = who(m, 'Ines');
    const plan = GraderWork.quizConfirmPlan(cid, aid, QuizResults.confirmRows(m));
    const done = Grader.confirmQuiz(cid, aid, plan);
    expect([getPointsScore(cid, liam.sid, aid), pointsOwnTotal(cid, liam.sid, a)]).toEqual([12, null]);
    expect([getPointsScore(cid, ines.sid, aid), pointsOwnTotal(cid, ines.sid, a)]).toEqual([ines.sug.score, 11]);
    expect(assessmentCellValue(cid, liam.sid, a)).toMatchObject({ kind: 'points', value: 12, level: 4 });
    // Every entry for the piece holds it, in this device's saved copy too.
    const saved = JSON.parse(localStorage.getItem('gb-scores-' + cid));
    const mine = saved[liam.sid].filter(e => e.assessmentId === aid);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every(e => e.outOf == null)).toBe(true);
    // The screen reads it back as what Confirm wrote: nothing is Newer.
    const again = model(aid);
    expect(who(again, 'Liam').heldPoints).toMatchObject({ value: 12 });
    expect(who(again, 'Liam').cells.every(c => !c.newer)).toBe(true);
    // A score typed by hand afterwards keeps the own total.
    Grader.setPoints(cid, liam.sid, aid, 11);
    expect(pointsOwnTotal(cid, liam.sid, a)).toBeNull();
    Grader.setPoints(cid, liam.sid, aid, 12);
    Grader.undoConfirmQuiz(cid, aid, done);
    expect([getPointsScore(cid, liam.sid, aid), pointsOwnTotal(cid, liam.sid, a)]).toEqual([null, null]);
    expect([getPointsScore(cid, ines.sid, aid), pointsOwnTotal(cid, ines.sid, a)]).toEqual([null, null]);
  });
});
