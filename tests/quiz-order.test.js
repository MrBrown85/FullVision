/**
 * Ordering (Quiz Answers Board, Stage 4, slice T4; docs/decisions/2026-12-05-quiz-type-storage.md, 5): the items and
 * key as save_quiz checks them (shared/data-quiz-kinds.js), Count As Right's form, an order in words, how the
 * student's page reads, draws and moves it (Move Up and Move Down, the place said, the try's order until the first
 * move), and Demo Mode's sample quizzes with their rows and Class Results' most missed step. The marking:
 * tests/quiz-overrides-golden.test.js. The edge function: tests/student-submit-quiz-routes.test.js. The Quiz Creator:
 * tests/quiz-creator.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const id = n => String(n).padStart(8, '0') + '-0000-4000-8000-000000000000';
const [A, B, C, D] = [1, 2, 3, 4].map(id);
const CHOICES = [
  { id: A, text: 'Arrest' },
  { id: B, text: 'Charge laid' },
  { id: C, text: 'Trial' },
  { id: D, text: 'Sentencing' },
];
const KEY = { answer: [A, B, C, D], tolerance: null, why: null, rules: { score: 'steps' } };
const Q = { kind: 'order', choices: CHOICES };

describe('the items and key, as save_quiz checks them', () => {
  const quiz = q => ({
    updated_at: null,
    shuffle_questions: false,
    shuffle_choices: false,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    add_total: false,
    after_due: 'keep',
    accept_until: null,
    questions: [
      {
        kind: 'order',
        prompt: 'Put the steps of Sam’s case in order.',
        multiple: false,
        points: 2,
        tag_id: null,
        choices: CHOICES,
        key: KEY,
        ...q,
      },
    ],
  });
  const detail = q => (QuizData.problem(quiz(q), []) || {}).detail || null;

  it('takes 2 to 20 items, the key their ids in the order they are listed, Partial Credit or All or Nothing', () => {
    expect(detail({})).toBeNull();
    expect(detail({ key: { ...KEY, rules: { score: 'all' } } })).toBeNull();
    expect(detail({ choices: CHOICES.slice(0, 2), key: { ...KEY, answer: [A, B] } })).toBeNull();
  });

  it('refuses each wrong shape, naming the field', () => {
    for (const answer of [[B, A, C, D], [A, B, C], [A, B, C, D, D], null, { [A]: B }]) {
      expect(detail({ key: { ...KEY, answer } }), JSON.stringify(answer)).toBe('Question 1: answer');
    }
    for (const rules of [null, { score: 'each' }, { score: 'steps', more: 1 }]) {
      expect(detail({ key: { ...KEY, rules } })).toBe('Question 1: rules');
    }
    expect(detail({ body: { items: [] } })).toBe('Question 1: body');
    expect(detail({ choices: CHOICES.slice(0, 1), key: { ...KEY, answer: [A] } })).toBe('Question 1: choices');
  });

  it('Count As Right takes the order as the server keeps it: every item once', () => {
    expect(_qoAcceptedForm(Q, [D, C, B, A])).toEqual([D, C, B, A]);
    for (const bad of [[A, B, C], [A, B, C, C], [A, B, C, 'x'], {}, null]) expect(_qoAcceptedForm(Q, bad)).toBeNull();
  });
});

describe('an order in words', () => {
  it('place by place; the key reads the same way', () => {
    expect(quizOrderWords(Q, [B, A, D, C])).toBe('1. Charge laid; 2. Arrest; 3. Sentencing; 4. Trial');
    expect(quizOrderWords(Q, KEY.answer)).toBe('1. Arrest; 2. Charge laid; 3. Trial; 4. Sentencing');
    expect(QuizResults.parts.answerText({ ...Q, key: KEY }, { answer: [B, A, D, C] })).toBe(
      '1. Charge laid; 2. Arrest; 3. Sentencing; 4. Trial',
    );
  });
});

describe('quizOrderRight: the right order’s neighbouring pairs an answer keeps', () => {
  it('a pair counts wherever it stands; only the right order has every one', () => {
    expect(quizOrderRight(Q, [A, B, C, D], KEY)).toEqual({ right: 3, of: 3, ids: [A, B, C] });
    expect(quizOrderRight(Q, [D, A, B, C], KEY)).toEqual({ right: 2, of: 3, ids: [A, B] });
    expect(quizOrderRight(Q, [B, A, D, C], KEY)).toEqual({ right: 0, of: 3, ids: [] });
    expect(quizOrderRight(Q, null, KEY)).toEqual({ right: 0, of: 3, ids: [] });
    expect(quizOrderRight(Q, [B, A, D, C], { ...KEY, accepted: [[B, A, D, C]] })).toEqual({
      right: 3,
      of: 3,
      ids: [A, B, C],
    });
  });
});

describe('an Ordering on the student’s page', () => {
  runInThisContext(appSource('s/quiz-model.js') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
  const M = globalThis.StudentQuizModel;
  const raw = { id: 'q1', number: 1, kind: 'order', prompt: 'Put the steps in order.', points: 2, multiple: false };
  const TRY = [CHOICES[2], CHOICES[0], CHOICES[3], CHOICES[1]];
  const reply = answers => M.fromReply({ ok: true, questions: [{ ...raw, choices: TRY }], answers: answers || {} });

  it('reads the items as they come, keeps an answer only of every item once, and has no body', () => {
    const m = reply({ q1: [B, A, C, D] });
    expect(m.questions[0].choices).toEqual(TRY);
    expect(m.questions[0].body).toBeNull();
    expect(m.answers.q1).toEqual([B, A, C, D]);
    expect(reply({ q1: [B, A] }).answers).toEqual({});
    expect(M.fromReply({ ok: true, questions: [{ ...raw, choices: TRY.slice(0, 1) }] })).toBeNull();
  });

  const draw = (q, v) => parseHTML(`<div id="app"><div data-qbox="q1">${StudentQuizOrder.body(q, v)}</div></div>`);
  const words = document => [...document.querySelectorAll('.sp-quiz-ord-t')].map(x => x.textContent);

  it('starts in the try’s order, not answered; each item has Move Up and Move Down named by it', () => {
    const m = reply();
    const q = m.questions[0];
    expect(M.isAnswered(q, m.answers.q1)).toBe(false);
    const { document } = draw(q, m.answers.q1);
    expect(words(document)).toEqual(['Trial', 'Arrest', 'Sentencing', 'Charge laid']);
    const list = document.querySelector('ol.sp-quiz-order');
    expect(list.getAttribute('aria-labelledby')).toBe('q-q1-p');
    expect(document.getElementById('q-q1-p').textContent).toBe('Put the steps in order.');
    const moves = [...document.querySelectorAll('[data-act="quiz-move"]')];
    expect(moves.map(b => b.getAttribute('aria-label')).slice(0, 4)).toEqual([
      'Move Trial up',
      'Move Trial down',
      'Move Arrest up',
      'Move Arrest down',
    ]);
    // Each a button with its icon; the one at each end stays focusable, marked aria-disabled.
    expect(moves.every(b => b.tagName === 'BUTTON' && b.querySelector('svg'))).toBe(true);
    expect(moves.map(b => b.getAttribute('aria-disabled'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
      'false',
      'false',
      'true',
    ]);
    expect(document.querySelector('.sp-quiz-said').getAttribute('role')).toBe('status');
  });

  it('a move makes the order the answer; at an end nothing moves', () => {
    const m = reply();
    const press = (i, d) => {
      const { document } = draw(m.questions[0], m.answers.q1);
      return StudentQuizOrder.pressed(m, m.answers, document.querySelector(`[data-i="${i}"][data-d="${d}"]`));
    };
    const down = press(C, '1');
    expect(down).toMatchObject({ id: C, from: 0, to: 1, value: [A, C, D, B] });
    m.answers.q1 = down.value;
    expect(M.isAnswered(m.questions[0], m.answers.q1)).toBe(true);
    expect(press(A, '-1')).toMatchObject({ from: 0, to: 0, value: null });
    expect(press(B, '-1').value).toEqual([A, C, B, D]);
    expect(StudentQuizOrder.pressed(m, m.answers, { getAttribute: () => 'other' })).toBeNull();
  });

  it('a move in place: the neighbour steps round, the ends are marked again, the new place is said', () => {
    const m = reply();
    const { document } = draw(m.questions[0], undefined);
    const el = document.querySelector(`[data-i="${A}"][data-d="-1"]`);
    const mv = StudentQuizOrder.pressed(m, m.answers, el);
    StudentQuizOrder.place(document.getElementById('app'), mv);
    expect(words(document)).toEqual(['Arrest', 'Trial', 'Sentencing', 'Charge laid']);
    expect(el.isConnected).toBe(true);
    expect(el.getAttribute('aria-disabled')).toBe('true');
    expect(document.querySelector(`[data-i="${C}"][data-d="-1"]`).getAttribute('aria-disabled')).toBe('false');
    expect(document.querySelector('.sp-quiz-said').textContent).toBe('Arrest moved to 1 of 4.');
    // Up again at the top: nothing moves, its place is said.
    StudentQuizOrder.place(document.getElementById('app'), StudentQuizOrder.pressed(m, { q1: mv.value }, el));
    expect(words(document)).toEqual(['Arrest', 'Trial', 'Sentencing', 'Charge laid']);
    expect(document.querySelector('.sp-quiz-said').textContent).toBe('Arrest is 1 of 4.');
  });

  it('drawn again from an answer: the student’s order', () => {
    const { document } = draw(reply().questions[0], [D, C, B, A]);
    expect(words(document)).toEqual(['Sentencing', 'Trial', 'Charge laid', 'Arrest']);
  });

  it('a returned one: your order, the right one and one counted right, place by place', () => {
    const res = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...raw,
          choices: TRY,
          your_answer: [B, A, C, D],
          result: 'partly',
          note: null,
          answer: KEY.answer,
          accepted: [[A, C, B, D]],
        },
      ],
    });
    const one = res.questions[0];
    expect(M.describe(one, one.yours)).toBe('1. Charge laid; 2. Arrest; 3. Trial; 4. Sentencing');
    expect(M.describe(one, one.answer)).toBe('1. Arrest; 2. Charge laid; 3. Trial; 4. Sentencing');
    expect(one.accepted.map(a => M.describe(one, a))).toEqual(['1. Arrest; 2. Trial; 3. Charge laid; 4. Sentencing']);
  });

  it('the sample starts in a mixed order, not the right one, and its returned try keeps two of four steps', () => {
    const { question, key, answer } = StudentQuizOrder.SAMPLE;
    expect(question.choices.map(c => c.id)).not.toEqual(key.answer);
    const marked = quizSuggestions(
      [{ ...question, tag_id: null, key: { ...key, rules: { score: 'steps' } } }],
      null,
      [{ attempt_id: 't', try: 1, sent_at: 'x', reviews: [], answers: [{ question_id: 'dq9', answer }] }],
      { scoreMode: 'points', tries: 1, counts: 'best' },
    ).marked.questions.dq9;
    expect(marked).toEqual({ earned: 1, result: 'partly' });
  });
});

describe('Demo Mode’s sample quiz with Ordering', () => {
  const AID = 'sci8-quiz-how-we-see';
  let realOn;
  let wasDemo;
  beforeAll(() => {
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => ['quizzes', 'quizCard', 'quizTypes'].includes(name) || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    loadDemoClass({ quizzes: true });
    saveReturnSettings('sci8', { student_page_enabled: true });
  });
  afterAll(() => {
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  it('is made with the switch on; Partial Credit earns a share for each step kept, All or Nothing only the order', () => {
    const quiz = QuizData.get('sci8', AID);
    expect(quiz.questions.map(x => x.kind)).toEqual(['order', 'order', 'choice']);
    expect(quiz.questions.map(x => quizKeyProblem(x))).toEqual([null, null, null]);
    const m = QuizResults.model('sci8', AID);
    const [see, waves] = quiz.questions.map(x => x.id);
    const got = first => {
      const s = m.students.find(x => x.first === first).sug.counted.questions;
      return [s[see].earned, s[waves].earned];
    };
    expect(got('Cece')).toEqual([2, 1]);
    expect(got('Noor')).toEqual([0.5, 1]);
    expect(got('Sam')).toEqual([0.5, 0]);
    expect(got('Liam')).toEqual([1, 0]);
    expect(got('Mateo')).toEqual([0, 0]);
    expect(got('Priya')).toEqual([2, 1]);
  });

  it('each try carries its items in the order its seed draws, never saved in the right order', () => {
    const quiz = QuizData.get('sci8', AID);
    const tries = getQuizTries('sci8', AID).students.flatMap(s => s.tries || []);
    expect(tries.length).toBeGreaterThan(5);
    for (const t of tries) {
      for (const q of quiz.questions.filter(x => x.kind === 'order')) {
        const ids = q.choices.map(c => c.id);
        expect(t.question_order.choices[q.id]).toEqual(quizItemOrder(ids, [], t.question_order.seed));
      }
    }
  });

  it('By Question folds the same order into one row and reads it place by place', () => {
    const m = QuizResults.model('sci8', AID);
    const q = m.questions[0];
    const rows = QuizCardGroups.layout(m, q).rows;
    const right = rows.find(r => r.right);
    expect(right.who.map(x => x.s.first).sort()).toEqual(['Cece', 'Priya']);
    expect(right.text).toBe(
      '1. Light reflects off the object; 2. Light enters the cornea; 3. The lens focuses the light; ' +
        '4. The retina detects the light; 5. The optic nerve carries the signal to the brain',
    );
    const swapped = rows.find(r => r.who && r.who.length === 2 && !r.right);
    expect(swapped.who.map(x => x.s.first).sort()).toEqual(['Noor', 'Sam']);
    const ids = q.choices.map(c => c.id);
    expect(QuizCardGroups.formOf(q, { answer: ids.slice().reverse() })).toEqual(ids.slice().reverse());
    expect(QuizCardGroups.formOf(q, { answer: ids.slice(1) })).toBeNull();
  });

  it('Class Results names the wrong neighbour placed most', () => {
    const rows = ClassResultsQuiz.stats(QuizResults.model('sci8', AID));
    expect(rows.map(r => [r.right, r.partly, r.wrong])).toEqual([
      [2, 3, 1],
      [3, 0, 3],
      [4, 0, 2],
    ]);
    // Noor and Sam put the lens before the cornea, and Mateo, who has the order backwards, does too.
    expect(rows[0].top).toEqual({ text: 'The lens focuses the light → Light enters the cornea', count: 3 });
  });
});
