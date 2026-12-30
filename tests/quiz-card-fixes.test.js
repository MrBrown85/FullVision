/**
 * The quiz card's fixes before it turns on (batch A of the Dec 5 QA, .claude/quiz-qa-dec5.md), in Demo Mode with the
 * quizCard build switch on: a confirmed score read as a number, the Undo after a return, each student's own total,
 * Complete/Incomplete quizzes leaving To Grade, students with an answer still to assess left out of Confirm and
 * Return, a changed returned answer, Update with nothing moved, the comment saved as typed, and the Undo's words.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

describe('Quiz card fixes (batch A)', () => {
  let wasDemo;
  let realOn;
  let cid;
  let stubDocument;
  let realConfirm;
  let doc;
  let asked;
  let realEvent;
  beforeAll(() => {
    stubDocument = globalThis.document;
    doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.document = doc;
    globalThis.CSS = { escape: s => String(s) };
    // The card's own events (the comment's change after a pause) are made on the page's document.
    realEvent = globalThis.Event;
    globalThis.Event = doc.defaultView.Event;
    Object.assign(doc.defaultView.HTMLInputElement.prototype, { setCustomValidity() {}, reportValidity() {} });
    realConfirm = globalThis.showConfirm;
    globalThis.showConfirm = (title, message, ok, style, go) => {
      asked = { title, message, ok };
      go();
    };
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
    globalThis.showConfirm = realConfirm;
    globalThis.Event = realEvent;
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
    asked = null;
    document.body.innerHTML = '';
  });

  const piece = aid => getAssessments(cid).find(a => a.id === aid);
  const read = aid => QuizCardGrade.read(cid, aid);
  const who = (aid, first) => read(aid).m.students.find(s => s.first === first);
  const open = (aid, first) => {
    document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece(aid));
    if (first) document.querySelector('[data-qg="student"][data-sid="' + who(aid, first).sid + '"]').click();
    return document.querySelector('.quiz-grade');
  };
  const sent = aid =>
    read(aid)
      .m.students.filter(s => s.sug.tries.length && !s.locked)
      .map(s => s.sid);

  it('calc.js marks an answer from its points and keeps given points to half points within the question', () => {
    expect([quizResult(null, 2), quizResult(2, 2), quizResult(1, 2), quizResult(0, 2)]).toEqual([
      'waiting',
      'right',
      'partly',
      'wrong',
    ]);
    expect([quizGivenPoints(2.3, 2), quizGivenPoints(1.3, 2), quizGivenPoints(1.2, 2), quizGivenPoints(-1, 2)]).toEqual(
      [2, 1.5, 1, 0],
    );
  });
});
