/**
 * The review's findings on the quiz card's batch C (#2458), in Demo Mode with the quizCard build switch on: the sample
 * quizzes confirmed and returned when the teacher's phone turned Demo Mode's student page on first; an answer row
 * under Full Points marked by the key, never by its first student's review; a Short Answer given points by hand
 * written and read the same way By Student and By Question, and kept with the answers given once; By Competency
 * naming the waiting question on the try that matters under Best of N; the lasting Full Points row not a live region;
 * and the links and − / + on each answer named with their question. One sample class for the file: each part works
 * on its own quiz, question or student and puts back what it changed.
 */
import './setup.js';
import { readFileSync } from 'fs';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const PLANT = 'sci8-quiz-plant-growth';
const WORDS = 'sci8-quiz-plant-words';
const LIGHT = 'sci8-quiz-light-review';
const POINTS = 'sci8-quiz-points-check';

let wasDemo;
let realOn;
let cid;
let stubDocument;
let realConfirm;
beforeAll(() => {
  stubDocument = globalThis.document;
  const doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
  globalThis.document = doc;
  globalThis.CSS = { escape: s => String(s) };
  Object.assign(doc.defaultView.HTMLInputElement.prototype, { setCustomValidity() {}, reportValidity() {} });
  ['quiz-card-grade', 'quiz-card-question'].forEach(f =>
    runInThisContext(readFileSync('teacher/' + f + '.js', 'utf-8'), { filename: 'teacher/' + f + '.js' }),
  );
  realConfirm = globalThis.showConfirm;
  globalThis.showConfirm = (t, m, ok, s, go) => go();
  wasDemo = window.isDemoMode;
  realOn = BuildFlags.on;
  BuildFlags.on = name => ['quizzes', 'quizCard', 'quizTypes'].includes(name) || realOn(name);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  cid = loadDemoClass({ quizzes: true });
});
afterAll(() => {
  globalThis.document = stubDocument;
  globalThis.showConfirm = realConfirm;
  delete globalThis.CSS;
  vi.useRealTimers();
  BuildFlags.on = realOn;
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
  clearProfCache();
  document.body.innerHTML = '';
});
beforeEach(() => {
  document.body.innerHTML = '';
});

const piece = aid => getAssessments(cid).find(a => a.id === aid);
const model = aid => QuizResults.model(cid, aid);
const keyQ = (aid, n) => QuizCardKit.keyOrder(model(aid))[n - 1];
const draw = (aid, view, more) => {
  QuizCardGrade.read(cid, aid); // makes the card's state
  Object.assign(QuizCardGrade.state(aid), { view: view }, more || {});
  document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(aid));
  return document.querySelector('.quiz-grade');
};
const confirmed = aid => model(aid).students.filter(s => s.sug.tries.length && s.status !== 'EXC' && s.confirmed);

// First, while the class is as Demo Mode seeds it.
describe('Demo Mode’s sample quizzes when the phone turned the student page on first', () => {
  it('the desktop’s first load confirms and returns two of them, once', () => {
    // The phone's Demo Mode: the student page on and marked done, with no sample quiz confirmed (it makes none).
    applyDemoStudentPage();
    expect(localStorage.getItem('gb-demo-student-page')).toBe('on');
    expect(confirmed(LIGHT)).toEqual([]);
    // The desktop's first load.
    _applyDemoStudentPageAndDrafts();
    const pieces = GraderWork.classWorkCounts(cid).pieces.filter(p => /^sci8-quiz-/.test(p.aid));
    expect(pieces.map(p => [p.aid, p.tograde])).toEqual([
      [PLANT, 18],
      ['sci8-quiz-journal-check', 5],
      [WORDS, 6],
      // Fill in the Blanks (T2): six students' answers, all marked by the key, wait for Confirm.
      ['sci8-quiz-plant-cells', 6],
      // Matching (T3): six students' answers, all marked by the key, wait for Confirm.
      ['sci8-quiz-cell-parts', 6],
      // Ordering (T4): six students' answers, all marked by the key, wait for Confirm.
      ['sci8-quiz-how-we-see', 6],
      // Number With a Unit (T5): six students' answers, two To Assess (no unit, another unit), wait for Confirm.
      ['sci8-quiz-measuring', 6],
      // Passage (T7): six students' answers, their Text answers waiting to be assessed.
      ['sci8-quiz-bean-trial', 6],
      // Text Assessed by Level (T8): six students' answers, some written ones still to be given a level.
      ['sci8-quiz-growth-explain', 6],
    ]);
    [LIGHT, POINTS].forEach(aid => {
      const n = confirmed(aid).length;
      expect(n).toBeGreaterThan(10);
      expect(GraderWork.workCounts(cid, aid).returned).toBe(n);
    });
    // A later load leaves what the visitor did alone.
    const before = JSON.stringify(getScores(cid));
    _applyDemoStudentPageAndDrafts();
    expect(JSON.stringify(getScores(cid))).toBe(before);
  });
});

describe('Give Everyone Full Points marks each answer row by the key', () => {
  const putBack = async (q, attempt) => {
    await QuizOverrides.forEveryone(cid, PLANT, q.id, null);
    await QuizOverrides.review(cid, PLANT, attempt, q.id, null, null);
  };

  it('the key’s row reads right and comes first though its first student’s answer Doesn’t Count', async () => {
    const q = keyQ(PLANT, 4);
    const right = QuizCardGroups.layout(model(PLANT), q).rows.find(r => r.right);
    expect(right.who.length).toBeGreaterThan(1);
    await QuizOverrides.review(cid, PLANT, right.who[0].attempt, q.id, 'out', null);
    await QuizOverrides.forEveryone(cid, PLANT, q.id, 'full_points');
    const rows = QuizCardGroups.layout(model(PLANT), keyQ(PLANT, 4)).rows;
    expect(rows[0].who.map(x => x.s.sid)).toEqual(right.who.map(x => x.s.sid));
    expect(rows[0].plain).toBe('right');
    expect(rows.slice(1).every(r => r.plain === 'wrong')).toBe(true);
    // Drawn: the key's row has the Right mark, the rest Not Right.
    const mount = draw(PLANT, 'question', { qid: q.id });
    const marks = [...mount.querySelectorAll('.qq-group .quiz-mk')].map(x => x.getAttribute('aria-label'));
    expect(marks[0]).toBe('Right');
    expect(marks.slice(1).every(x => x === 'Not Right')).toBe(true);
    await putBack(q, right.who[0].attempt);
  });

  it('a wrong answer whose first student was counted right still reads not right', async () => {
    const q = keyQ(PLANT, 4);
    const wrong = QuizCardGroups.layout(model(PLANT), q).rows.find(r => !r.right && r.form !== null);
    await QuizOverrides.review(cid, PLANT, wrong.who[0].attempt, q.id, 'right', null);
    await QuizOverrides.forEveryone(cid, PLANT, q.id, 'full_points');
    const rows = QuizCardGroups.layout(model(PLANT), keyQ(PLANT, 4)).rows;
    expect(rows.find(r => r.id === wrong.id).plain).toBe('wrong');
    expect(rows[0].plain).toBe('right');
    await putBack(q, wrong.who[0].attempt);
  });
});

describe('a Short Answer given points by hand', () => {
  const once = (q, first) => {
    const sid = model(WORDS).students.find(s => s.first === first).sid;
    return QuizCardGroups.layout(model(WORDS), q).once.find(r => r.who[0].s.sid === sid);
  };

  it('By Question’s box writes the points By Student gives, so the box and the mark agree', async () => {
    const q = keyQ(WORDS, 1);
    const row = once(q, 'Noor');
    expect(row.text).toBe('chlorophyl');
    // By Student: 0 by hand.
    await QuizTries.mark(cid, WORDS, row.who[0].attempt, q.id, 0, null);
    expect(once(q, 'Noor').e).toBe(0);
    // By Question, Answers Given Once: 1.
    await QuizCardOverride.points(model(WORDS), q, once(q, 'Noor').who, 1);
    const after = once(q, 'Noor');
    expect(after.e).toBe(1);
    expect(after.who[0].a.given_points).toBe(1);
    expect(after.who[0].v).toBeNull(); // no Points for This Answer review beside it
    expect(after.who[0].r).toEqual({ earned: 1, result: 'right' });
    // The Undo puts back what By Student gave.
    await QuizCardOverride.undo(WORDS);
    expect(once(q, 'Noor').who[0].a.given_points).toBe(0);
  });

  it('given full points in By Student, it stays with the answers given once, not the key’s row', async () => {
    const q = keyQ(WORDS, 1);
    const row = once(q, 'Mateo');
    expect(row.text).toBe('green stuff');
    await QuizTries.mark(cid, WORDS, row.who[0].attempt, q.id, Number(q.points), null);
    const lay = QuizCardGroups.layout(model(WORDS), q);
    const kept = once(q, 'Mateo');
    expect(kept.e).toBe(Number(q.points));
    const key = lay.rows.find(r => r.right);
    expect(key.who.map(x => x.s.sid)).not.toContain(kept.who[0].s.sid);
    expect(key.text).not.toContain('green stuff');
    // Back to the Key takes the points given by hand away.
    await QuizCardOverride.back(model(WORDS), q, kept.who);
    expect(once(q, 'Mateo').who[0].a.given_points).toBeNull();
  });
});

describe('By Competency under Best of 2 Tries', () => {
  it('names the waiting question on the try the best waits on, and By Student shows that try', async () => {
    const sam = model(PLANT).students.find(s => s.first === 'Sam');
    expect(sam.sug.tries.length).toBe(2);
    const q8 = keyQ(PLANT, 8);
    expect(q8.kind).toBe('text');
    // Try 1's short answer waits again: the best cannot be told until it is assessed.
    const first = sam.row.tries.find(t => t.try === 1);
    const was = first.answers.find(a => a.question_id === q8.id).given_points;
    await QuizTries.mark(cid, PLANT, first.attempt_id, q8.id, null, null);
    expect(model(PLANT).students.find(s => s.sid === sam.sid).sug.counted).toBeNull();
    const mount = draw(PLANT, 'competency');
    const row = [...mount.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes(sam.name));
    const jumps = [...row.querySelectorAll('.quiz-grade-jump')].map(b => b.textContent.trim());
    expect(jumps.length).toBeGreaterThan(0);
    expect(jumps.every(t => t === 'Assess Question 8')).toBe(true);
    // By Student shows the try with the answer to assess.
    QuizCardGrade.state(PLANT).sid = sam.sid;
    const shown = QuizCardGrade.read(cid, PLANT);
    expect(shown.attempt).toBe(first.attempt_id);
    expect(shown.firstWait).toBe(8);
    await QuizTries.mark(cid, PLANT, first.attempt_id, q8.id, was, null);
  });
});

describe('for screen readers', () => {
  it('the lasting Full Points row is not a live region', async () => {
    const q = keyQ(PLANT, 1);
    await QuizOverrides.forEveryone(cid, PLANT, q.id, 'full_points');
    const mount = draw(PLANT, 'question', { qid: q.id });
    const state = mount.querySelector('.qq-state');
    expect(state.textContent).toContain('Full Points for Everyone');
    expect(state.hasAttribute('role')).toBe(false);
    expect(state.closest('[role="status"], [aria-live]')).toBeNull();
    await QuizOverrides.forEveryone(cid, PLANT, q.id, null);
  });

  it('each answer’s links and − / + are named with their question', () => {
    const s = model(WORDS).students.find(x => x.first === 'Sam');
    const mount = draw(WORDS, 'student', { sid: s.sid });
    const names = [...mount.querySelectorAll('.quiz-grade-answers button')].map(b => b.getAttribute('aria-label'));
    expect(names).toContain('Add a Comment for Question 1');
    expect(names).toContain('Half a Point Less for Question 1');
    expect(names).toContain('Half a Point More for Question 1');
    expect(names).toContain('Change Points for Question 3');
    expect(names).toContain('Doesn’t Count for ' + s.first + ' on Question 3');
    // No two buttons on the student's answers share a name.
    const named = names.filter(Boolean);
    expect(new Set(named).size).toBe(named.length);
    // By Question: a row's box and its − / +, and an answer given once with its comment.
    const q = draw(WORDS, 'question', { qid: keyQ(WORDS, 1).id });
    const all = [...q.querySelectorAll('[aria-label]')].map(b => b.getAttribute('aria-label'));
    expect(all).toContain('Points for ' + s.name + ' on Question 1');
    expect(all).toContain('Half a Point More for Question 1');
    expect(all).toContain('Add a Comment for ' + s.name + ' on Question 1');
  });
});
