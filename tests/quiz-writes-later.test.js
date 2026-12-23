/**
 * Writes Later (quiz slice H2; migrations/2026120801_quiz_writes_later.sql; docs/decisions/2026-12-08-quiz-writes-later.md):
 *
 * 1. Demo Mode, on the sample Plant Growth Quick Check (closed to the class two days ago, No after the due date),
 *    where Ethan, who sent nothing, writes it the day after today: his day, the window the server would give him, who
 *    the answers wait for, Mark Missing passing him by, the Return's words, and the card: Missing | Excused |
 *    Writes Later, "On <day>", "Writes Nov 10" in the list and "Answers Wait for Ethan" on the bar.
 * 2. The class bundle's quiz_later read onto the piece (QuizPiece.fromBundle).
 * 3. Signed in: a day goes out as set_quiz_write_later with a key made here, and wins over a bundle read before the
 *    server answers.
 * 4. The student's page: a card dated by the student's day and "Opens <day>", and a quiz given back while the answers
 *    wait (s/quiz-later.ts, StudentQuizModel.resultFrom, StudentQuizView), and the same in Preview as Student.
 */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { U, signIn, seedClass, clearClass, settle, serverSaysStudentPageOn } from './helpers/pin-save-paths.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const run = f => runInThisContext(appScript(resolve(root, f)), { filename: f });
run('shared/offline-queue.ts');
run('s/quiz-model.ts');
run('s/quiz-view.ts');
run('s/quiz-later.ts');

const PLANT = 'sci8-quiz-plant-growth';
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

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

  it('his window is the class’s rule with his day as the due date, closed before it', () => {
    // The sample: No after the due date, due two days ago: closed to the class.
    expect(QuizLater.window(cid, PLANT, ethan)).toEqual({
      open: false,
      opensOn: day(1),
      closesOn: day(1),
      day: day(1),
    });
    expect(QuizLater.window(cid, PLANT, ethan, day(1))).toMatchObject({ open: true, opensOn: '' });
    expect(QuizLater.window(cid, PLANT, ethan, day(2))).toMatchObject({ open: false, opensOn: '', closesOn: day(1) });
    const real = globalThis.getQuiz;
    const as = (after, until) => (globalThis.getQuiz = () => ({ quiz: { after_due: after, accept_until: until } }));
    try {
      // An Until day before his day reads as Keep Accepting, as every due date is held to it.
      as('until', day(-1));
      expect(QuizLater.window(cid, PLANT, ethan, day(5))).toMatchObject({ open: true, closesOn: null });
      as('until', day(3));
      expect(QuizLater.window(cid, PLANT, ethan, day(3))).toMatchObject({ open: true, closesOn: day(3) });
      expect(QuizLater.window(cid, PLANT, ethan, day(4))).toMatchObject({ open: false });
      as('keep', null);
      expect(QuizLater.window(cid, PLANT, ethan, day(90))).toMatchObject({ open: true, closesOn: null });
      expect(QuizLater.window(cid, PLANT, ethan, day(0))).toMatchObject({ open: false, opensOn: day(1) });
    } finally {
      globalThis.getQuiz = real;
    }
    expect(QuizLater.window(cid, PLANT, getStudents(cid)[0].id)).toBeNull();
  });

  it('the answers wait for him while he may still write it, and not once he is Missing or Excused or past his day', () => {
    expect(QuizLater.waiting(cid, PLANT)).toEqual([ethan]);
    setAssignmentStatus(cid, ethan, PLANT, 'EXC');
    expect(QuizLater.waiting(cid, PLANT)).toEqual([]);
    setAssignmentStatus(cid, ethan, PLANT, null);
    passed(day(-1));
    expect(QuizLater.waiting(cid, PLANT)).toEqual([]);
    passed(day(0));
    expect(QuizLater.waiting(cid, PLANT)).toEqual([ethan]);
    const real = globalThis.getQuiz;
    globalThis.getQuiz = (c, a) => {
      const q = real(c, a);
      return Object.assign({}, q, { quiz: Object.assign({}, q.quiz, { shows: 'grade' }) });
    };
    try {
      expect(QuizLater.waiting(cid, PLANT)).toEqual([]);
    } finally {
      globalThis.getQuiz = real;
    }
  });

  it('Mark Missing on blank cells passes him by until his day has passed; Excused does not', () => {
    expect(canFillBlank(cid, ethan, PLANT, 'NS')).toBe(false);
    expect(canFillBlank(cid, ethan, PLANT, 'EXC')).toBe(true);
    const tyler = getStudents(cid).find(s => s.firstName === 'Tyler').id;
    expect(canFillBlank(cid, tyler, PLANT, 'NS')).toBe(true);
    passed(day(-1));
    expect(canFillBlank(cid, ethan, PLANT, 'NS')).toBe(true);
    // Dark with the switches off: Mark Missing takes him as anyone.
    passed(day(1));
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard';
    expect(QuizLater.holds(cid, PLANT, ethan)).toBe(false);
    expect(canFillBlank(cid, ethan, PLANT, 'NS')).toBe(true);
  });

  it('a day is today or later: one before today is refused, and the card’s field starts at today', async () => {
    expect((await QuizLater.set(cid, PLANT, ethan, day(-1))).ok).toBe(false);
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(1));
    expect((await QuizLater.set(cid, PLANT, ethan, day(0))).ok).toBe(true);
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(0));
    open('Ethan');
    const input = document.querySelector('[data-ql="day"]');
    expect(input.getAttribute('min')).toBe(courseToday(cid));
    input.value = day(-3);
    input.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(0));
    expect(document.querySelector('[data-ql="day"]').value).toBe(day(0));
  });

  it('Missing or Excused wins over a day wherever it is set: no day, no Writes, no wait, Mark Missing as anyone', () => {
    for (const st of ['NS', 'EXC']) {
      // As the Gradebook, the phone or a bulk Excuse sets it: the status alone, the day left on the piece.
      setAssignmentStatus(cid, ethan, PLANT, st);
      expect(QuizLater.days(cid, PLANT)).toEqual({});
      expect(QuizLater.day(cid, PLANT, ethan)).toBe('');
      expect(QuizLater.waiting(cid, PLANT)).toEqual([]);
      expect(QuizLater.window(cid, PLANT, ethan)).toBeNull();
      expect(quizLaterItem(cid, PLANT, ethan)).toEqual({ writes_on: null, opens_on: null });
      open('Ethan');
      expect(row(ethan)).not.toContain('Writes');
      expect(document.querySelector('[data-ql="day"]')).toBeNull();
    }
    setAssignmentStatus(cid, ethan, PLANT, null);
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(1));
  });

  it('done writing is no try left, the window closed or a confirmed try, not the first try sent', () => {
    const realTries = globalThis.getQuizTries;
    const realQuiz = globalThis.getQuiz;
    const rowOf = r => ({ students: [Object.assign({ enrollment_id: ethan, sent: 0, tries: [] }, r)] });
    let rowNow = {};
    globalThis.getQuizTries = () => rowOf(rowNow);
    let quiz = { shows: 'answers', tries: 2, after_due: 'stop', accept_until: null };
    globalThis.getQuiz = () => ({ quiz: quiz });
    passed(day(0));
    try {
      expect(QuizLater.waiting(cid, PLANT)).toEqual([ethan]);
      rowNow = { sent: 1, tries: [{ attempt_id: 't1' }] };
      expect(QuizLater.waiting(cid, PLANT)).toEqual([ethan]); // one try sent, one left
      rowNow = { sent: 1, tries: [{ attempt_id: 't1' }], in_progress: true };
      expect(QuizLater.waiting(cid, PLANT)).toEqual([ethan]); // the second open
      rowNow = { sent: 2, tries: [{ attempt_id: 't1' }, { attempt_id: 't2' }] };
      expect(QuizLater.waiting(cid, PLANT)).toEqual([]); // no try left
      rowNow = { sent: 2, tries: [{ attempt_id: 't1' }, { attempt_id: 't2' }], reopened: true };
      expect(QuizLater.waiting(cid, PLANT)).toEqual([ethan]); // reopened for him
      rowNow = { sent: 1, tries: [{ attempt_id: 't1', marked: { earned: 1 } }] };
      expect(QuizLater.waiting(cid, PLANT)).toEqual([]); // confirmed
      quiz = Object.assign({}, quiz, { tries: 0 });
      rowNow = { sent: 3, tries: [{}, {}, {}] };
      expect(QuizLater.waiting(cid, PLANT)).toEqual([ethan]); // unlimited, not confirmed
      passed(day(-1));
      expect(QuizLater.waiting(cid, PLANT)).toEqual([]); // No after his day, which has passed: closed
    } finally {
      globalThis.getQuizTries = realTries;
      globalThis.getQuiz = realQuiz;
    }
  });

  it('a Return says whom the answers wait for', () => {
    const all = getStudents(cid).map(s => s.id);
    expect(QuizPiece.leftOut(cid, PLANT, all)).toContain(' Answers wait for Ethan.');
    QuizLater.set(cid, PLANT, ethan, null);
    expect(QuizPiece.leftOut(cid, PLANT, all)).not.toContain('Answers wait');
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

  it('Preview as Student: his card is dated by his day and opens on it; a classmate’s returned quiz waits', () => {
    expect(quizLaterItem(cid, PLANT, ethan)).toEqual({ writes_on: day(1), opens_on: day(1) });
    const cece = getStudents(cid).find(s => s.firstName === 'Cece').id;
    expect(quizLaterItem(cid, PLANT, cece)).toEqual({ writes_on: null, opens_on: null });
    const view = {
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [{ id: 'q1', result: 'right', answer: [1], why: 'w', note: 'n', your_answer: [1], prompt: 'P' }],
    };
    const held = quizLaterHold(cid, PLANT, cece, view);
    expect(held.wait).toBe(true);
    expect(Object.keys(held.questions[0]).sort()).toEqual(
      ['choices', 'id', 'kind', 'multiple', 'number', 'points', 'prompt', 'your_answer'].sort(),
    );
    // Ethan's own view does not wait on himself.
    expect(quizLaterHold(cid, PLANT, ethan, view)).toBe(view);
  });
});

describe('the class bundle', () => {
  it('quiz_later becomes the piece’s quizLater by the bundle’s students; none is {}; no key, no field', () => {
    const gb = { students: [{ enrollment_id: 'e0' }, { enrollment_id: 'e1' }] };
    expect(QuizPiece.fromBundle(gb, { quiz_later: [[1, '2026-12-09']] })).toEqual({ quizLater: { e1: '2026-12-09' } });
    expect(QuizPiece.fromBundle(gb, { quiz_later: null })).toEqual({ quizLater: {} });
    expect(QuizPiece.fromBundle(gb, {})).toEqual({});
  });
});

describe('signed in', () => {
  const CID = U(1);
  const AVA = U(11);
  const PIECE = U(31);
  let session;
  let teacher;
  let wasDemo;
  let realOn;
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard' || name === 'quizBlocks';
    teacher = _teacherId;
    _teacherId = 'teacher-a';
    window.isDemoMode = () => false;
    localStorage.clear();
    session = signIn();
    seedClass(CID, {
      students: [{ id: AVA, firstName: 'Ava', lastName: 'Adams' }],
      assessments: [{ id: PIECE, title: 'Food Webs Check', date: '2026-11-10' }],
      courseConfigs: { student_page_enabled: true },
    });
    serverSaysStudentPageOn(CID, true);
    window.v2Queue.clear();
  });
  afterEach(() => {
    window.v2Queue.clear();
    serverSaysStudentPageOn(CID, false);
    session.signOut();
    _teacherId = teacher;
    clearClass(CID);
    localStorage.clear();
    window.isDemoMode = wasDemo;
    BuildFlags.on = realOn;
  });

  it('shows only once the server sends the days (the bundle’s quiz_later)', () => {
    expect(QuizLater.on(CID)).toBe(false);
    getAssessments(CID).find(a => a.id === PIECE).quizLater = {};
    expect(QuizLater.on(CID)).toBe(true);
  });

  it('a day goes out as set_quiz_write_later with a key made here, and taking it off sends null', async () => {
    getAssessments(CID).find(a => a.id === PIECE).quizLater = {};
    QuizLater.set(CID, PIECE, AVA, '2099-01-01');
    expect(QuizLater.day(CID, PIECE, AVA)).toBe('2099-01-01');
    // A bundle read before the server answered does not take it back.
    getAssessments(CID).find(a => a.id === PIECE).quizLater = {};
    expect(QuizLater.day(CID, PIECE, AVA)).toBe('2099-01-01');
    QuizLater.set(CID, PIECE, AVA, null);
    await settle();
    const calls = session.fake.calls.filter(c => c.name === 'set_quiz_write_later');
    expect(
      calls.map(({ params: { p_idempotency_key, ...rest } }) => (expect(p_idempotency_key).toMatch(V4), rest)),
    ).toEqual([
      { p_assessment_id: PIECE, p_enrollment_id: AVA, p_write_on: '2099-01-01' },
      { p_assessment_id: PIECE, p_enrollment_id: AVA, p_write_on: null },
    ]);
    expect(QuizLater.day(CID, PIECE, AVA)).toBe('');
  });

  it('a day the server refuses comes off, and the day it replaced comes back', async () => {
    getAssessments(CID).find(a => a.id === PIECE).quizLater = { [AVA]: '2099-01-02' };
    session.fake.on('set_quiz_write_later', () => ({ data: null, error: { message: 'day passed', code: '22023' } }));
    QuizLater.set(CID, PIECE, AVA, '2099-03-04');
    expect(QuizLater.day(CID, PIECE, AVA)).toBe('2099-03-04');
    await settle();
    await settle();
    expect(session.fake.calls.filter(c => c.name === 'set_quiz_write_later')).toHaveLength(1);
    expect(QuizLater.day(CID, PIECE, AVA)).toBe('2099-01-02');
    expect(getAssessments(CID).find(a => a.id === PIECE).quizLater).toEqual({ [AVA]: '2099-01-02' });
  });

  it('a day that is not a day is not sent', async () => {
    expect((await QuizLater.set(CID, PIECE, AVA, 'Dec 9')).ok).toBe(false);
    await settle();
    expect(session.fake.calls.filter(c => c.name === 'set_quiz_write_later')).toEqual([]);
  });
});

describe('the student’s page', () => {
  it('a card is dated by the student’s day and says when it opens; a day passed leaves the button', () => {
    const p = { id: 'a', dueDate: '2026-12-04' };
    expect(StudentQuizLater.mark(p, { writes_on: '2026-12-09', opens_on: '2026-12-09' })).toBe(true);
    expect(p).toMatchObject({ dueDate: '2026-12-09', quizOpensOn: '2026-12-09' });
    expect(StudentQuizLater.opensWords(p)).toBe('Opens Dec 9');
    const q = { id: 'b', dueDate: '2026-12-04' };
    expect(StudentQuizLater.mark(q, { writes_on: '2026-12-09', opens_on: null })).toBe(false);
    expect(q).toMatchObject({ dueDate: '2026-12-09', quizOpensOn: '' });
    const r = { id: 'c', dueDate: '2026-12-04' };
    expect(StudentQuizLater.mark(r, { writes_on: null, opens_on: null })).toBe(false);
    expect(r.dueDate).toBe('2026-12-04');
  });

  const WAITING = {
    ok: true,
    returned: true,
    shows: 'answers',
    wait: true,
    questions: [
      {
        id: U(1),
        number: 1,
        kind: 'true_false',
        prompt: 'Plants make food.',
        points: 1,
        multiple: false,
        choices: null,
        your_answer: true,
      },
      {
        id: U(2),
        number: 2,
        kind: 'text',
        prompt: 'Explain why.',
        points: 2,
        multiple: false,
        choices: null,
        your_answer: 'Light.',
      },
    ],
  };

  it('a quiz given back while the answers wait: the student’s own answers, the line above them, no mark', () => {
    const b = StudentQuizModel.resultFrom(WAITING);
    expect(b.wait).toBe(true);
    expect(b.questions.map(q => q.result)).toEqual([null, null]);
    const html = StudentQuizView.html({
      mode: 'returned',
      back: b,
      title: 'Plant Growth',
      course: 'Science 8',
      m: null,
    });
    expect(html).toContain(
      'You will see which were right, and the right answers, after everyone has written the quiz.',
    );
    expect(html).toContain('Light.');
    expect(html).not.toMatch(/Right Answer|Not Right|Look Again|From Your Teacher/);
    const right = StudentQuizModel.resultFrom({ ...WAITING, shows: 'right' });
    expect(StudentQuizView.html({ mode: 'returned', back: right, title: 'T', course: 'C', m: null })).toContain(
      'You will see which were right after everyone has written the quiz.',
    );
    const notWaiting = StudentQuizModel.resultFrom({ ...WAITING, wait: undefined });
    expect(notWaiting.wait).toBe(false);
    expect(
      StudentQuizView.html({ mode: 'returned', back: notWaiting, title: 'T', course: 'C', m: null }),
    ).not.toContain('once everyone has written it');
  });
});
