/**
 * A quiz graded in its own card, By Student (teacher/quiz-card-grade.js and its drawing; slice G3 of
 * docs/plans/quiz-board-build-plan.md): what it reads from QuizResults.model for Demo Mode's sample quizzes
 * (by competencies, by points, Complete/Incomplete), and what a click on it writes. A level, a mark or a status
 * is saved at once through Grader; a Text answer's points through QuizTries.mark; a comment through
 * QuizOverrides.note, For the Student unless switched; Confirm leaves a level picked by hand as it is.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const LEVELS = 'sci8-quiz-light-review';
const POINTS = 'sci8-quiz-points-check';
const COMPLETE = 'sci8-quiz-journal-check';
const PLANT = 'sci8-quiz-plant-growth';

describe('A quiz graded in its own card', () => {
  let wasDemo;
  let realOn;
  let cid;
  let stubDocument;
  let doc;
  beforeAll(() => {
    // A real document, and the module loaded again so its listeners are on it.
    stubDocument = globalThis.document;
    doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.document = doc;
    globalThis.CSS = { escape: s => String(s) };
    Object.assign(doc.defaultView.HTMLInputElement.prototype, { setCustomValidity() {}, reportValidity() {} });
    runInThisContext(appSource('teacher/quiz-card-grade.js'), { filename: 'teacher/quiz-card-grade.js' });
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
    globalThis.document = stubDocument;
    delete globalThis.CSS;
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
    document.body.innerHTML = '';
  });

  const change = el => el.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
  const piece = aid => getAssessments(cid).find(a => a.id === aid);
  const who = (v, first) => v.m.students.find(s => s.first === first);
  const open = (aid, first) => {
    document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(aid));
    if (first)
      document
        .querySelector('[data-qg="student"][data-sid="' + who(QuizCardGrade.read(cid, aid), first).sid + '"]')
        .click();
    return document.querySelector('.quiz-grade');
  };
  const held = (sid, aid) => (getScores(cid)[sid] || []).filter(e => e.assessmentId === aid);
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('draws nothing with the quizCard switch off, and nothing for a Draft', () => {
    BuildFlags.on = name => name === 'quizzes';
    expect(QuizCardGrade.bodyHtml(cid, piece(LEVELS))).toBe('');
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard' || realOn(name);
    expect(QuizCardGrade.bodyHtml(cid, Object.assign({}, piece(LEVELS), { isDraft: true }))).toBe('');
  });

  it('reads the quiz as the results screen does: the kind, the student shown, the students either side', () => {
    const v = QuizCardGrade.read(cid, LEVELS);
    expect(v.kind).toBe('levels');
    expect(v.s.sug.tries.length).toBeGreaterThan(0);
    expect(v.prev).toBeNull();
    expect(v.next && v.next.sug.tries.length).toBeGreaterThan(0);
    expect(QuizCardGrade.read(cid, POINTS).kind).toBe('score');
    expect(QuizCardGrade.read(cid, COMPLETE).kind).toBe('mark');
    expect(v.confirm).toBe(QuizCardGrade.read(cid, LEVELS).plan.students);
  });

  it('draws the students, a dashed suggestion in each competency, and the three views', () => {
    const mount = open(LEVELS);
    expect(mount.querySelectorAll('.quiz-grade-row').length).toBe(getStudents(cid).length);
    expect([...mount.querySelectorAll('.quiz-grade-views .seg-btn')].filter(b => !b.disabled)).toHaveLength(3);
    expect(mount.querySelectorAll('.rsg-levels')).toHaveLength(QuizCardGrade.read(cid, LEVELS).m.tags.length);
    expect(mount.querySelector('.rsg-level.is-suggested')).not.toBeNull();
    expect(mount.querySelector('.rsg-level.active')).toBeNull();
  });

  it('a level picked is saved at once through Grader, and picked again it is taken away', () => {
    const mount = open(LEVELS);
    const v = QuizCardGrade.read(cid, LEVELS);
    const cell = v.s.cells.find(c => c.state === 'level');
    const pick = () => mount.querySelector('[data-qg="level"][data-tag="' + cell.tagId + '"][data-level="3"]');
    expect(held(v.s.sid, LEVELS)).toHaveLength(0);
    const spy = vi.spyOn(Grader, 'setLevel');
    pick().click();
    expect(spy).toHaveBeenCalledWith(cid, v.s.sid, LEVELS, cell.tagId, 3, 0);
    expect(held(v.s.sid, LEVELS).find(e => e.tagId === cell.tagId).score).toBe(3);
    expect(mount.querySelector('.rsg-level.active[data-tag="' + cell.tagId + '"]').dataset.level).toBe('3');
    pick().click();
    expect(spy).toHaveBeenLastCalledWith(cid, v.s.sid, LEVELS, cell.tagId, 0, 0);
    expect(held(v.s.sid, LEVELS).filter(e => e.tagId === cell.tagId && Number(e.score) > 0)).toHaveLength(0);
    spy.mockRestore();
  });

  it('Confirm leaves a level picked by hand, and turns the rest solid', () => {
    open(LEVELS);
    const before = QuizCardGrade.read(cid, LEVELS);
    const cell = before.s.cells.find(c => c.state === 'level');
    document.querySelector('[data-qg="level"][data-tag="' + cell.tagId + '"][data-level="1"]').click();
    const plan = QuizCardGrade.read(cid, LEVELS).plan;
    expect(plan.cells.some(c => c.sid === before.s.sid && c.key === cell.tagId)).toBe(false);
    expect(plan.cells.length).toBeGreaterThan(0);
  });

  it('a Text answer’s points are typed or stepped by half a point, through the marking writer', async () => {
    const mount = open(PLANT, 'Noor');
    const box = [...mount.querySelectorAll('.quiz-grade-pts-box')].find(b => !b.value);
    expect(box).not.toBeNull();
    const spy = vi.spyOn(QuizTries, 'mark');
    box.value = '1.5';
    box.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy.mock.calls[0].slice(3)).toEqual([box.dataset.q, 1.5, null]);
    // Over the question's points saves its points; words put the saved points back and save nothing.
    const box2 = () => document.querySelector('.quiz-grade-pts-box[data-q="' + box.dataset.q + '"]');
    const max = Number(box.dataset.max);
    box2().value = '9';
    change(box2());
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1].slice(3)).toEqual([box.dataset.q, max, null]);
    await vi.waitFor(() => expect(box2().value).toBe(String(max)));
    box2().value = 'two';
    change(box2());
    expect(box2().value).toBe(String(max));
    expect(spy).toHaveBeenCalledTimes(2);
    document.querySelector('[data-qg="points"][data-by="-0.5"][data-q="' + box.dataset.q + '"]').click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
    expect(spy.mock.calls[2].slice(3)).toEqual([box.dataset.q, max - 0.5, null]);
    spy.mockRestore();
  });

  it('+ on a blank points box gives half a point, − gives none, and a comma is read as a point', async () => {
    const waits = QuizCardGrade.read(cid, PLANT).m.students.find(x => x.first !== 'Noor' && x.sug.waiting > 0);
    const mount = open(PLANT, waits.first);
    const box = [...mount.querySelectorAll('.quiz-grade-pts-box')].find(b => !b.value);
    const q = box.dataset.q;
    const spy = vi.spyOn(QuizTries, 'mark').mockReturnValue(Promise.resolve({ ok: true }));
    document.querySelector('[data-qg="points"][data-by="0.5"][data-q="' + q + '"]').click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy.mock.calls[0].slice(3)).toEqual([q, 0.5, null]);
    document.querySelector('[data-qg="points"][data-by="-0.5"][data-q="' + q + '"]').click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1].slice(3)).toEqual([q, 0, null]);
    const again = document.querySelector('.quiz-grade-pts-box[data-q="' + q + '"]');
    again.value = '1,5';
    document.querySelector('[data-qg="points"][data-by="0.5"][data-q="' + q + '"]').click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
    expect(spy.mock.calls[2].slice(3)).toEqual([q, Math.min(2, Number(again.dataset.max)), null]);
    spy.mockRestore();
  });

  it('By Student numbers the questions by the key, in its order, whatever order the student saw them in', () => {
    const v = QuizCardGrade.read(cid, PLANT);
    const s = v.s;
    const seen = QuizCardKit.shownTry(s).raw.question_order.questions;
    const key = v.m.questions.map(q => q.id);
    expect(seen).not.toEqual(key); // the sample shuffles each student's order
    open(PLANT);
    const drawn = [...document.querySelectorAll('.quiz-grade-answers .quiz-grade-qtext b')].map(b => b.textContent);
    expect(drawn).toEqual(key.map((_, i) => 'Question ' + (i + 1)));
    const prompts = [...document.querySelectorAll('.quiz-grade-answers .quiz-grade-qtext')].map(x => x.textContent);
    expect(prompts).toEqual(v.m.questions.map((q, i) => 'Question ' + (i + 1) + ' ' + q.prompt));
  });

  it('every worded button in the card has its icon', () => {
    const mount = open(PLANT, 'Noor');
    mount.querySelector('[data-qg="comment"]').click();
    const bare = [...document.querySelectorAll('.quiz-grade button')].filter(
      b => /[A-Za-z]/.test(b.textContent) && !b.querySelector('svg') && !b.matches('.rsg-level, .quiz-grade-row'),
    );
    expect(bare.map(b => b.textContent)).toEqual([]);
  });

  it('a Complete/Incomplete quiz has no points to assess', () => {
    expect(open(COMPLETE).querySelector('.quiz-grade-pts-box')).toBeNull();
  });

  it('a comment is For the Student unless switched to Only Me, and Remove Comment takes it away', async () => {
    const mount = open(LEVELS, 'Cece');
    const link = mount.querySelector('[data-qg="comment"]');
    link.click();
    const box = document.querySelector('.quiz-grade-note textarea');
    expect(document.querySelector('.quiz-grade-note .seg-btn[aria-pressed="true"]').textContent).toBe(
      'For the Student',
    );
    const spy = vi.spyOn(QuizOverrides, 'note');
    box.value = 'Look at the axis again.';
    box.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    expect(spy).toHaveBeenLastCalledWith(
      cid,
      LEVELS,
      box.dataset.attempt,
      box.dataset.q,
      'Look at the axis again.',
      false,
    );
    document.querySelector('.quiz-grade-note [data-only="true"]').click();
    expect(spy).toHaveBeenLastCalledWith(
      cid,
      LEVELS,
      box.dataset.attempt,
      box.dataset.q,
      'Look at the axis again.',
      true,
    );
    await vi.waitFor(() =>
      expect(document.querySelector('.quiz-grade-note .seg-btn[aria-pressed="true"]').textContent).toBe('Only Me'),
    );
    document.querySelector('[data-qg="comment"][aria-expanded="true"]').click();
    await vi.waitFor(() =>
      expect(spy).toHaveBeenLastCalledWith(cid, LEVELS, box.dataset.attempt, box.dataset.q, null, false),
    );
    await vi.waitFor(() => expect(document.querySelector('.quiz-grade-note')).toBeNull());
    spy.mockRestore();
  });

  it('a points quiz has one Score, dashed until confirmed, and no By Competency', () => {
    const mount = open(POINTS);
    expect(mount.querySelector('.quiz-grade-scorebox.is-suggested')).not.toBeNull();
    expect(mount.querySelector('.rsg-levels')).toBeNull();
    expect([...mount.querySelectorAll('.quiz-grade-views .seg-btn')].map(b => b.textContent)).toEqual([
      'By Student',
      'By Question',
    ]);
    // Out of the piece's total for everyone: its Out of less the question dropped for everyone (calc.js pieceTotal),
    // or the student's own total when a question doesn't count for them alone.
    const v = QuizCardGrade.read(cid, POINTS);
    const piece = v.m.a.maxPoints - Number(v.m.questions.find(q => q.for_everyone === 'dropped').points);
    expect(pieceTotal(v.m.a)).toBe(piece);
    const of = v.s.sug.outOf || piece;
    expect(mount.querySelector('.quiz-grade-total').textContent).toBe(
      formatPoints(v.s.sug.score) + ' / ' + of + ' · ' + formatPointsPercent(v.s.sug.score, of),
    );
  });

  it('Complete or Incomplete is saved through Grader, and C and I mark and move on', () => {
    const mount = open(COMPLETE);
    const v = QuizCardGrade.read(cid, COMPLETE);
    expect(mount.querySelector('.cmp-btn.is-suggested')).not.toBeNull();
    mount.querySelector('[data-qg="mark"][data-mark="incomplete"]').click();
    expect(getCompletionMark(cid, v.s.sid, COMPLETE)).toBe('incomplete');
    mount.querySelector('[data-qg="mark"][data-mark="incomplete"]').click();
    expect(getCompletionMark(cid, v.s.sid, COMPLETE)).toBeNull();
    const c = new doc.defaultView.Event('keydown', { bubbles: true });
    c.key = 'c';
    document.querySelector('.quiz-grade-title').dispatchEvent(c);
    expect(getCompletionMark(cid, v.s.sid, COMPLETE)).toBe('complete');
    expect(QuizCardGrade.read(cid, COMPLETE).s.sid).not.toBe(v.s.sid);
  });

  it('Missing and Excused for a student who has not sent it; Excused again takes it off', () => {
    const mount = open(LEVELS);
    const v = QuizCardGrade.read(cid, LEVELS);
    const away = v.m.students.find(s => !s.sug.tries.length && !s.status);
    mount.querySelector('[data-qg="student"][data-sid="' + away.sid + '"]').click();
    expect([...document.querySelectorAll('[data-qg="status"]')].map(b => b.textContent)).toEqual([
      'Missing',
      'Excused',
    ]);
    document.querySelector('[data-qg="status"][data-status="EXC"]').click();
    expect(getAssignmentStatus(cid, away.sid, LEVELS)).toBe('EXC');
    document.querySelector('[data-qg="status"][data-status="EXC"]').click();
    expect(getAssignmentStatus(cid, away.sid, LEVELS)).toBeNull();
  });

  it('Next Student moves to the next who sent it', () => {
    open(LEVELS);
    const top = QuizCardGrade.read(cid, LEVELS).m.students.find(s => s.sug.tries.length);
    document.querySelector('[data-qg="student"][data-sid="' + top.sid + '"]').click();
    const first = QuizCardGrade.read(cid, LEVELS);
    expect(first.prev).toBeNull();
    document.querySelector('[data-qg="step"][data-by="1"]').click();
    const second = QuizCardGrade.read(cid, LEVELS);
    expect(second.s.sid).toBe(first.next.sid);
    expect(second.prev.sid).toBe(first.s.sid);
  });
});
