/**
 * The quiz overrides' data layer (shared/data-quiz-overrides.js; G2 of
 * docs/plans/quiz-board-build-plan.md; migration 2026120501):
 *
 * 1. Demo Mode, on Demo Mode's own Science 8 and its answered sample quiz
 *    (Plant Growth Quick Check): each write changes the device's store as
 *    the server changes its rows, refuses what the server refuses, survives
 *    a save of the quiz, and moves the results screen's suggestions; an
 *    Excused student who sent it is in neither count. Nothing writes a score.
 * 2. Signed in: each write goes out under its own RPC with its parameters
 *    and an idempotency key made on this device, after the held copy changes.
 */
import './setup.js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { U, signIn, seedClass, clearClass, settle, serverSaysStudentPageOn } from './helpers/pin-save-paths.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(readFileSync(resolve(root, 'shared/offline-queue.js'), 'utf-8'), {
  filename: 'shared/offline-queue.js',
});

const AID = 'sci8-quiz-plant-growth';
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('in Demo Mode, on the sample quiz', () => {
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
    // As Demo Mode turns it on for Science 8 (shared/data-demo.js): quizzes are kept where the student page is on.
    saveReturnSettings(cid, { student_page_enabled: true });
    saveReturnSettings(cid, { return_grades: 'on_return' });
    snapshot = { ...localStorage._store };
  });
  // Each test starts from the sample as seeded: the quiz stores are read from the device each time.
  beforeEach(() => {
    localStorage.clear();
    Object.entries(snapshot).forEach(([k, v]) => localStorage.setItem(k, v));
  });
  afterAll(() => {
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  const questions = () => QuizData.get(cid, AID).questions;
  const byKind = kind => questions().find(q => q.kind === kind);
  const student = name => getStudents(cid).find(s => s.firstName === name);
  const triesOf = name => QuizTries.get(cid, AID).students.find(s => s.enrollment_id === student(name).id).tries;
  const scores = () => JSON.stringify(getScores(cid));

  it('a try carries reviews, empty until the teacher says something', () => {
    expect(triesOf('Cece')[0].reviews).toEqual([]);
  });

  it('review: each reason, Back to the Key, and the server’s refusals', async () => {
    const before = scores();
    const t = triesOf('Cece')[0];
    const q = byKind('number');
    expect(await QuizOverrides.review(cid, AID, t.attempt_id, q.id, 'changed', 1.5)).toEqual({ ok: true });
    expect(triesOf('Cece')[0].reviews).toEqual([
      expect.objectContaining({ question_id: q.id, reason: 'changed', points: 1.5, note: null, note_only_me: false }),
    ]);
    expect(await QuizOverrides.review(cid, AID, t.attempt_id, q.id, 'out')).toEqual({ ok: true });
    expect(triesOf('Cece')[0].reviews[0]).toMatchObject({ reason: 'out', points: null });
    expect(await QuizOverrides.review(cid, AID, t.attempt_id, q.id, null)).toEqual({ ok: true });
    expect(triesOf('Cece')[0].reviews).toEqual([]);
    for (const [reason, points] of [
      ['excellent', null],
      ['changed', 101],
      ['answer', -1],
    ])
      expect((await QuizOverrides.review(cid, AID, t.attempt_id, q.id, reason, points)).ok).toBe(false);
    expect((await QuizOverrides.review(cid, AID, t.attempt_id, U(99), 'out')).ok).toBe(false);
    expect((await QuizOverrides.review(cid, AID, U(98), q.id, 'out')).ok).toBe(false);
    expect(triesOf('Cece')[0].reviews).toEqual([]);
    expect(scores()).toBe(before);
  });

  it('note: For the Student by default, Only Me, trimmed; an empty note goes and keeps the reason', async () => {
    const t = triesOf('Noor')[0];
    const q = byKind('text');
    await QuizOverrides.note(cid, AID, t.attempt_id, q.id, '  Good start.  ');
    expect(triesOf('Noor')[0].reviews[0]).toMatchObject({ note: 'Good start.', note_only_me: false, reason: null });
    await QuizOverrides.note(cid, AID, t.attempt_id, q.id, 'Ask about the control tray.', true);
    expect(triesOf('Noor')[0].reviews[0]).toMatchObject({ note: 'Ask about the control tray.', note_only_me: true });
    await QuizOverrides.review(cid, AID, t.attempt_id, q.id, 'answer', 1);
    await QuizOverrides.note(cid, AID, t.attempt_id, q.id, '   ');
    expect(triesOf('Noor')[0].reviews).toEqual([
      expect.objectContaining({ reason: 'answer', points: 1, note: null, note_only_me: false }),
    ]);
    expect((await QuizOverrides.note(cid, AID, t.attempt_id, q.id, 'x'.repeat(1001))).ok).toBe(false);
    // A note of 1000 characters is taken.
    expect((await QuizOverrides.note(cid, AID, t.attempt_id, q.id, 'x'.repeat(1000))).ok).toBe(true);
  });

  it('note: a For the Student note changed after Return makes the grade need Return again; Only Me does not', async () => {
    const sid = student('Noor').id;
    const t = triesOf('Noor')[0];
    const q = byKind('text');
    const scoresWas = scores();
    saveScoreComment(cid, sid, AID, 'Returned grade.');
    const returned = { is_draft: false, returned_at: '2026-12-01T10:00:00.000Z' };
    const put = row => _saveGradeReturns(cid, { [AID]: { [sid]: row } });
    put(returned);
    await QuizOverrides.note(cid, AID, t.attempt_id, q.id, 'Only for me.', true);
    expect(getGradeReturn(cid, sid, AID)).toEqual(returned);
    await QuizOverrides.note(cid, AID, t.attempt_id, q.id, 'Good start.');
    const row = getGradeReturn(cid, sid, AID);
    expect(row).toMatchObject({ is_draft: true, returned_at: returned.returned_at });
    expect(row.returned_copy).toMatchObject({ comment: 'Returned grade.' });
    // Not held: nothing waits.
    put(returned);
    saveReturnSettings(cid, { return_grades: 'on_save' });
    await QuizOverrides.note(cid, AID, t.attempt_id, q.id, 'Better start.');
    expect(getGradeReturn(cid, sid, AID)).toEqual(returned);
    saveReturnSettings(cid, { return_grades: 'on_return' });
    saveScores(cid, JSON.parse(scoresWas));
  });

  it('Full Points and Drop This Question: on the question, kept by a save of the quiz', async () => {
    const q = questions()[0];
    expect(questions().every(x => x.for_everyone === null)).toBe(true);
    expect(await QuizOverrides.forEveryone(cid, AID, q.id, 'dropped')).toEqual({ ok: true });
    expect(questions()[0].for_everyone).toBe('dropped');
    expect((await QuizOverrides.forEveryone(cid, AID, q.id, 'everyone')).ok).toBe(false);
    // A save of the quiz as the Quiz card sends it (no for_everyone) keeps it.
    const quiz = QuizData.get(cid, AID);
    const p = Object.assign({}, quiz.quiz, {
      questions: quiz.questions.map(x => {
        const out = { id: x.id, kind: x.kind, prompt: x.prompt + '', multiple: x.multiple, points: x.points };
        out.tag_id = x.tag_id;
        out.key = { answer: x.key.answer, tolerance: x.key.tolerance, why: x.key.why };
        if (x.kind === 'choice') out.choices = x.choices;
        return out;
      }),
    });
    delete p.assessment_id;
    delete p.created_at;
    expect(_quizDemoSave(cid, AID, p, getAssessments(cid).find(a => a.id === AID).tagIds).ok).toBe(true);
    expect(questions()[0].for_everyone).toBe('dropped');
    await QuizOverrides.forEveryone(cid, AID, q.id, null);
    expect(questions()[0].for_everyone).toBe(null);
  });

  it('accepted: each kind in its stored form, once; Stop Counting; Text refused; 50 at most', async () => {
    const num = byKind('number');
    const tf = byKind('true_false');
    const multi = questions().find(q => q.kind === 'choice' && q.multiple);
    const single = questions().find(q => q.kind === 'choice' && !q.multiple);
    const ids = multi.choices.map(c => c.id);
    expect((await QuizOverrides.accept(cid, AID, num.id, 12, true)).ok).toBe(true);
    expect((await QuizOverrides.accept(cid, AID, num.id, 12.0, true)).ok).toBe(true);
    expect((await QuizOverrides.accept(cid, AID, tf.id, true, true)).ok).toBe(true);
    expect((await QuizOverrides.accept(cid, AID, multi.id, [ids[2], ids[0]], true)).ok).toBe(true);
    expect((await QuizOverrides.accept(cid, AID, multi.id, [ids[0], ids[2]], true)).ok).toBe(true);
    expect(byKind('number').key.accepted).toEqual([12]);
    expect(byKind('true_false').key.accepted).toEqual([true]);
    expect(questions().find(q => q.id === multi.id).key.accepted).toEqual([[ids[0], ids[2]].sort()]);
    // Refused: Text, two on a single answer, a choice not on the question, the wrong shape.
    expect((await QuizOverrides.accept(cid, AID, byKind('text').id, 'More light.', true)).ok).toBe(false);
    expect(
      (
        await QuizOverrides.accept(
          cid,
          AID,
          single.id,
          single.choices.map(c => c.id),
          true,
        )
      ).ok,
    ).toBe(false);
    expect((await QuizOverrides.accept(cid, AID, multi.id, [U(97)], true)).ok).toBe(false);
    expect((await QuizOverrides.accept(cid, AID, num.id, '12', true)).ok).toBe(false);
    // Stop Counting; none left is no list.
    expect((await QuizOverrides.accept(cid, AID, num.id, 12, false)).ok).toBe(true);
    expect('accepted' in byKind('number').key).toBe(false);
    for (let i = 0; i < 50; i++) await QuizOverrides.accept(cid, AID, num.id, i, true);
    expect((await QuizOverrides.accept(cid, AID, num.id, 51, true)).ok).toBe(false);
    expect(byKind('number').key.accepted).toHaveLength(50);
  });

  it('the student’s side never carries them', async () => {
    const t = triesOf('Cece')[0];
    const num = byKind('number');
    await QuizOverrides.accept(cid, AID, num.id, 11.5, true);
    await QuizOverrides.note(cid, AID, t.attempt_id, num.id, 'ONLY-ME-MARK', true);
    const sid = student('Cece').id;
    const seen = JSON.stringify(StudentView.reply(cid, sid));
    expect(seen).toContain('Plant Growth Quick Check');
    expect(seen).not.toMatch(/ONLY-ME-MARK|"accepted"/);
  });

  it('the results screen’s suggestions follow them, and nothing is written', async () => {
    const before = scores();
    const cece = () => QuizResults.model(cid, AID).students.find(s => s.first === 'Cece');
    const was = cece().sug.total;
    expect(was).toMatchObject({ earned: 9, possible: 13 });
    const q = byKind('number');
    // Cece earned Question 2 (Number, 2 points). Doesn't Count: 7 of 11.
    await QuizOverrides.review(cid, AID, triesOf('Cece')[0].attempt_id, q.id, 'out');
    expect(cece().sug.total).toMatchObject({ earned: 7, possible: 11 });
    // Dropped for everyone instead: the same for Cece, and 11 possible for every student.
    await QuizOverrides.review(cid, AID, triesOf('Cece')[0].attempt_id, q.id, null);
    await QuizOverrides.forEveryone(cid, AID, q.id, 'dropped');
    const m = QuizResults.model(cid, AID);
    expect(m.students.filter(s => s.sug.counted).every(s => s.sug.total.possible === 11)).toBe(true);
    expect(scores()).toBe(before);
  });

  it('an Excused student who sent it is in neither the Sent nor the To Assess count', () => {
    const before = QuizResults.model(cid, AID);
    const noor = before.students.find(s => s.first === 'Noor');
    expect(noor.sug.tries.length).toBe(1);
    expect(noor.sug.waiting).toBe(1);
    setAssignmentStatus(cid, noor.sid, AID, 'EXC');
    const after = QuizResults.model(cid, AID);
    expect(after.sent).toBe(before.sent - 1);
    expect(after.toAssess).toBe(before.toAssess - 1);
  });
});

describe('signed in', () => {
  const CID = U(1);
  const AVA = U(11);
  const QID = U(21);
  const ATT = U(22);
  const T1 = U(41);
  const PIECE = U(31);
  let session;
  let teacher;
  let wasDemo;
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    wasDemo = window.isDemoMode;
    teacher = _teacherId;
    _teacherId = 'teacher-a';
    window.isDemoMode = () => false;
    localStorage.clear();
    session = signIn();
    seedClass(CID, {
      students: [{ id: AVA, firstName: 'Ava', lastName: 'Adams' }],
      assessments: [{ id: PIECE, title: 'Food Webs Check', tagIds: [T1], date: '2026-11-10' }],
      courseConfigs: { student_page_enabled: true },
    });
    serverSaysStudentPageOn(CID, true);
    window.v2Queue.clear();
    _quizHeld = {};
    _qtHeld = {};
  });
  afterEach(() => {
    window.v2Queue.clear();
    serverSaysStudentPageOn(CID, false);
    session.signOut();
    _teacherId = teacher;
    clearClass(CID);
    localStorage.clear();
    window.isDemoMode = wasDemo;
  });

  it('each write goes out under its own RPC, with its parameters and a key made here', async () => {
    _qtHeld[PIECE] = {
      students: [{ enrollment_id: AVA, tries: [{ attempt_id: ATT, try: 1, sent_at: '2026-11-18T10:00:00Z' }] }],
    };
    _quizHeld[PIECE] = {
      quiz: {},
      questions: [{ id: QID, kind: 'number', key: { answer: 3, tolerance: null, why: null } }],
      archived: [],
    };
    QuizOverrides.review(CID, PIECE, ATT, QID, 'changed', 1);
    QuizOverrides.note(CID, PIECE, ATT, QID, ' Check the units. ', true);
    QuizOverrides.forEveryone(CID, PIECE, QID, 'full_points');
    QuizOverrides.accept(CID, PIECE, QID, 3.5, true);
    // The held copies changed at once.
    expect(_qtHeld[PIECE].students[0].tries[0].reviews).toEqual([
      expect.objectContaining({ question_id: QID, reason: 'changed', points: 1, note: 'Check the units.' }),
    ]);
    expect(_quizHeld[PIECE].questions[0]).toMatchObject({ for_everyone: 'full_points', key: { accepted: [3.5] } });
    await settle();
    const calls = session.fake.calls.filter(c => /quiz/.test(c.name));
    expect(calls.map(c => c.name)).toEqual([
      'review_quiz_answer',
      'note_quiz_answer',
      'set_quiz_question_for_everyone',
      'set_quiz_accepted',
    ]);
    const params = calls.map(({ params: { p_idempotency_key, ...rest } }) => {
      expect(p_idempotency_key).toMatch(V4);
      return rest;
    });
    expect(params).toEqual([
      { p_attempt_id: ATT, p_question_id: QID, p_reason: 'changed', p_points: 1 },
      { p_attempt_id: ATT, p_question_id: QID, p_note: 'Check the units.', p_only_me: true },
      { p_question_id: QID, p_for_everyone: 'full_points' },
      { p_question_id: QID, p_answer: 3.5, p_accept: true },
    ]);
  });

  it('a refused value is not sent', async () => {
    expect((await QuizOverrides.review(CID, PIECE, ATT, QID, 'bad')).ok).toBe(false);
    expect((await QuizOverrides.forEveryone(CID, PIECE, QID, 'all')).ok).toBe(false);
    await settle();
    expect(session.fake.calls.filter(c => /quiz/.test(c.name))).toEqual([]);
  });
});
