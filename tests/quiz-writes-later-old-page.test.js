/** Tests of the old computer app (teacher/), from tests/quiz-writes-later.test.js. They go with it. */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const run = f => runInThisContext(appScript(resolve(root, f)), { filename: f });
run('shared/offline-queue.ts');
run('s/quiz-model.ts');
run('s/quiz-view.ts');
run('s/quiz-later.ts');

const PLANT = 'sci8-quiz-plant-growth';

describe('Writes Later in Demo Mode', () => {
  let wasDemo;
  let realOn;
  let cid;
  let snapshot;
  let stubDocument;
  let doc;
  let ethan;
  const flags = name => name === 'quizzes' || name === 'quizCard' || name === 'quizBlocks';
  beforeAll(() => {
    stubDocument = globalThis.document;
    doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.document = doc;
    globalThis.CSS = { escape: s => String(s) };
    run('teacher/quiz-card-grade.ts');
    run('teacher/quiz-card-later.ts');
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = flags;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass({ quizzes: true });
    saveReturnSettings(cid, { student_page_enabled: true });
    saveReturnSettings(cid, { return_grades: 'on_return' });
    ethan = getStudents(cid).find(s => s.firstName === 'Ethan').id;
    snapshot = { ...localStorage._store };
  });
  beforeEach(() => {
    localStorage.clear();
    Object.entries(snapshot).forEach(([k, v]) => localStorage.setItem(k, v));
    clearProfCache();
    BuildFlags.on = flags;
    document.body.innerHTML = '';
    // The class's pieces are held in memory too: the sample's day back on the piece.
    getAssessments(cid).find(a => a.id === PLANT).quizLater = { [ethan]: day(1) };
    setAssignmentStatus(cid, ethan, PLANT, null);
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
  });

  const day = n => {
    const d = new Date(courseToday(cid) + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const open = first => {
    document.body.innerHTML = QuizCardGrade.bodyHtml(
      cid,
      getAssessments(cid).find(a => a.id === PLANT),
    );
    const sid = getStudents(cid).find(s => s.firstName === first).id;
    document.querySelector('[data-qg="student"][data-sid="' + sid + '"]').click();
    return sid;
  };
  const row = sid => document.querySelector('[data-qg="student"][data-sid="' + sid + '"]').textContent;
  // A day set before it passed (a day before today cannot be set now), as the piece holds it.
  const passed = d => (getAssessments(cid).find(a => a.id === PLANT).quizLater = { [ethan]: d });

  it('the sample: Ethan writes it the day after today, and only with both build switches on', () => {
    expect(QuizLater.days(cid, PLANT)).toEqual({ [ethan]: day(1) });
    expect(QuizLater.on(cid)).toBe(true);
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard';
    expect(QuizLater.on(cid)).toBe(false);
    BuildFlags.on = name => name === 'quizzes' || name === 'quizBlocks';
    expect(QuizLater.on(cid)).toBe(false);
  });

  it('the card: Writes Dec in the list, the third segment on with its day, and who the answers wait for', () => {
    open('Ethan');
    expect(row(ethan)).toContain(QuizLater.word(cid, day(1)));
    const later = document.querySelector('[data-ql="later"]');
    expect(later.getAttribute('aria-pressed')).toBe('true');
    expect(later.className).toContain('is-later');
    expect(later.querySelector('svg')).not.toBeNull();
    expect(document.querySelector('[data-ql="day"]').value).toBe(day(1));
    expect(document.querySelector('[data-ql="day"]').getAttribute('aria-label')).toBe('Day Ethan writes it');
    expect(document.querySelector('.quiz-grade-wait').textContent).toBe('Answers Wait for Ethan');
    // Not Sent beside his name, as the Hold artboard has it.
    expect([...document.querySelectorAll('.quiz-grade-head .quiz-tag')].map(t => t.textContent)).toContain('Not Sent');
    // A student who sent it has no Writes Later.
    open('Cece');
    expect(document.querySelector('[data-ql="later"]')).toBeNull();
    expect([...document.querySelectorAll('.quiz-grade-head .quiz-tag')].map(t => t.textContent)).not.toContain(
      'Not Sent',
    );
  });

  // Missing or Excused taking the day off is the card's click in the capture phase, which linkedom does not have: the
  // browser spec (e2e/quiz-writes-later.spec.js) presses it.
  it('the card’s field starts at today, and a day before today typed in it is refused', async () => {
    expect((await QuizLater.set(cid, PLANT, ethan, day(0))).ok).toBe(true);
    open('Ethan');
    const input = document.querySelector('[data-ql="day"]');
    expect(input.getAttribute('min')).toBe(courseToday(cid));
    input.value = day(-3);
    input.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(0));
    expect(document.querySelector('[data-ql="day"]').value).toBe(day(0));
  });

  it('Missing or Excused, however it was set: no Writes in the card’s list and no day field', () => {
    for (const st of ['NS', 'EXC']) {
      setAssignmentStatus(cid, ethan, PLANT, st);
      open('Ethan');
      expect(row(ethan)).not.toContain('Writes');
      expect(document.querySelector('[data-ql="day"]')).toBeNull();
    }
    setAssignmentStatus(cid, ethan, PLANT, null);
  });

  it('Writes Later takes Missing off and gives tomorrow; a day picked; pressed again, no day', () => {
    setAssignmentStatus(cid, ethan, PLANT, 'NS');
    QuizLater.set(cid, PLANT, ethan, null);
    open('Ethan');
    expect(row(ethan)).toContain('Missing');
    expect(document.querySelector('.quiz-grade-wait')).toBeNull();
    expect(document.querySelector('[data-ql="later"]').getAttribute('aria-pressed')).toBe('false');
    document.querySelector('[data-ql="later"]').click();
    expect(getAssignmentStatus(cid, ethan, PLANT)).toBeFalsy();
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(1));
    const input = document.querySelector('[data-ql="day"]');
    input.value = day(4);
    input.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(4));
    expect(row(ethan)).toContain(QuizLater.word(cid, day(4)));
    document.querySelector('[data-ql="later"]').click();
    expect(QuizLater.day(cid, PLANT, ethan)).toBe('');
    expect(row(ethan)).toContain('Not Sent');
    // Kept on the device's copy of the class's pieces.
    expect(JSON.parse(localStorage.getItem('gb-assessments-' + cid)).find(a => a.id === PLANT).quizLater).toEqual({});
  });

  it('the chip opens what releases the answers; each releases them', () => {
    const items = () =>
      [...document.querySelectorAll('.quiz-grade-wait-menu [data-ql="release"]')].map(b => b.textContent);
    for (const how of ['Excuse Ethan', 'Mark Ethan Missing', 'Take Ethan’s Day Off']) {
      passed(day(1));
      setAssignmentStatus(cid, ethan, PLANT, null);
      open('Cece');
      const chip = document.querySelector('[data-ql="wait"]');
      expect(chip.getAttribute('aria-haspopup')).toBe('menu');
      expect(chip.getAttribute('aria-expanded')).toBe('false');
      chip.click();
      expect(document.querySelector('[data-ql="wait"]').getAttribute('aria-expanded')).toBe('true');
      expect(items()).toEqual(['Mark Ethan Missing', 'Excuse Ethan', 'Take Ethan’s Day Off']);
      expect([...document.querySelectorAll('.quiz-grade-wait-menu svg')].length).toBe(3);
      [...document.querySelectorAll('.quiz-grade-wait-menu [data-ql="release"]')]
        .find(b => b.textContent === how)
        .click();
      expect(document.querySelector('.quiz-grade-wait')).toBeNull();
      expect(QuizLater.waiting(cid, PLANT)).toEqual([]);
      // The day comes off too, so taking a status off later does not bring it back.
      expect(getAssessments(cid).find(a => a.id === PLANT).quizLater).toEqual({});
      expect(getAssignmentStatus(cid, ethan, PLANT) || null).toBe(
        how === 'Excuse Ethan' ? 'EXC' : how === 'Mark Ethan Missing' ? 'NS' : null,
      );
    }
    setAssignmentStatus(cid, ethan, PLANT, null);
    // A click elsewhere shuts it.
    passed(day(1));
    open('Cece');
    document.querySelector('[data-ql="wait"]').click();
    expect(document.querySelector('.quiz-grade-wait-menu')).not.toBeNull();
    document.querySelector('.quiz-grade-title').click();
    expect(document.querySelector('.quiz-grade-wait-menu')).toBeNull();
  });

  it('a late writer who sent a try with one left: the menu shows his answers to confirm', () => {
    const real = globalThis.getQuizTries;
    const realModel = QuizResults.model;
    // His row as the card reads it: one try sent.
    QuizResults.model = (c, a) => {
      const m = realModel(c, a);
      const s = m && m.students.find(x => x.sid === ethan);
      if (s) s.sug = Object.assign({}, s.sug, { tries: [{ attempt_id: 't1' }] });
      return m;
    };
    globalThis.getQuizTries = (c, a) => {
      const t = real(c, a);
      return {
        students: t.students.map(r =>
          r.enrollment_id === ethan ? Object.assign({}, r, { sent: 1, tries: [{ attempt_id: 't1' }] }) : r,
        ),
      };
    };
    const realQuiz = globalThis.getQuiz;
    globalThis.getQuiz = (c, a) => {
      const q = realQuiz(c, a);
      return Object.assign({}, q, { quiz: Object.assign({}, q.quiz, { tries: 2, after_due: 'keep' }) });
    };
    try {
      open('Cece');
      document.querySelector('[data-ql="wait"]').click();
      const show = document.querySelector('.quiz-grade-wait-menu [data-how="show"]');
      expect(show.textContent).toBe('Show Ethan’s Answers');
      show.click();
      expect(document.querySelector('.quiz-grade-title').textContent).toBe('Ethan Dubois');
    } finally {
      globalThis.getQuizTries = real;
      globalThis.getQuiz = realQuiz;
      QuizResults.model = realModel;
    }
  });

  it('nothing of it with quizBlocks off', () => {
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard';
    open('Ethan');
    expect(document.querySelector('[data-ql]')).toBeNull();
    expect(row(ethan)).toContain('Not Sent');
    expect(document.querySelector('.quiz-grade-wait')).toBeNull();
  });

  // The old Results Screen says what the card's list says: his day, in the list's own ink, never Not Sent.
  it('the Results Screen: Writes Dec in the Sent column and the By Student list; Not Sent once his day is off', async () => {
    const sentCell = () => {
      const r = [...document.querySelectorAll('table.quiz-rt tbody tr')].find(tr => tr.textContent.includes('Ethan'));
      return r.lastElementChild;
    };
    const listed = () => document.querySelector('.quiz-who-list [data-sid="' + ethan + '"]').nextElementSibling;
    const shows = async () => {
      QuizResults.open(cid, PLANT);
      await vi.waitFor(() => expect(document.querySelector('table.quiz-rt tbody')).not.toBeNull());
    };
    await shows();
    const word = QuizLater.word(cid, day(1));
    expect(sentCell().textContent).toBe(word);
    expect(sentCell().querySelector('.quiz-later').textContent).toBe(word);
    document.querySelector('[data-quiz-view="student"]').click();
    expect(listed().textContent).toBe(word);
    expect(listed().querySelector('.quiz-later')).not.toBeNull();
    // Hannah sent nothing and has no day: Not Sent, as before.
    const hannah = getStudents(cid).find(s => s.firstName === 'Hannah').id;
    expect(document.querySelector('.quiz-who-list [data-sid="' + hannah + '"]').nextElementSibling.textContent).toBe(
      'Not Sent',
    );
    QuizResults.close(true);
    QuizLater.set(cid, PLANT, ethan, null);
    await shows();
    expect(sentCell().textContent).toBe('Not Sent');
    expect(sentCell().querySelector('.quiz-later')).toBeNull();
    // Marked Missing, his day is off and the cell says so as it did.
    QuizResults.close(true);
    QuizLater.set(cid, PLANT, ethan, day(1));
    setAssignmentStatus(cid, ethan, PLANT, 'NS');
    await shows();
    expect(sentCell().textContent).toBe('Not Sent');
    QuizResults.close(true);
  });
});
