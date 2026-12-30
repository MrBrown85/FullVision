/**
 * Writes Later (quiz slice H2; migrations/2026120801_quiz_writes_later.sql; docs/decisions/2026-12-08-quiz-writes-later.md):
 *
 * 1. Demo Mode, on the sample Plant Growth Quick Check (closed to the class two days ago, No after the due date),
 *    where Ethan, who sent nothing, writes it the day after today: his day, the window the server would give him, who
 *    the answers wait for, Mark Missing passing him by, the Return's words, and "Writes Nov 10" as the new app reads it.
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
import { noteChoice } from '../data-api/changes.ts';
import { readQuiz } from '../data-api/quizzes.ts';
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
  // What the new app says beside him.
  const writes = () => {
    noteChoice();
    return readQuiz(cid, PLANT).students.find(({ id }) => id === ethan).writesLater;
  };
  // A day set before it passed (a day before today cannot be set now), as the piece holds it.
  const passed = d => (getAssessments(cid).find(a => a.id === PLANT).quizLater = { [ethan]: d });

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

  it('a day is today or later: one before today is refused', async () => {
    expect((await QuizLater.set(cid, PLANT, ethan, day(-1))).ok).toBe(false);
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(1));
    expect((await QuizLater.set(cid, PLANT, ethan, day(0))).ok).toBe(true);
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(0));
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
      expect(writes()).toBe('');
    }
    setAssignmentStatus(cid, ethan, PLANT, null);
    expect(QuizLater.day(cid, PLANT, ethan)).toBe(day(1));
    // The day after FROZEN_AT, which is the sample's today.
    expect(writes()).toBe('Writes Nov 10');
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
