/**
 * Ordering (Quiz Answers Board, Stage 4, slice T4; docs/decisions/2026-12-05-quiz-type-storage.md, 5): the items and
 * key as save_quiz checks them (shared/data-quiz-kinds.ts), Count As Right's form, an order in words, how the
 * student's page reads, draws and moves it (Move Up and Move Down, the place said, the try's order until the first
 * move), and Demo Mode's sample quizzes with their rows and Class Results' most missed step. The marking:
 * tests/quiz-overrides-golden.test.js. The edge function: tests/student-submit-quiz-routes.test.js. The Quiz Creator:
 * tests/quiz-creator.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';

const id = n => String(n).padStart(8, '0') + '-0000-4000-8000-000000000000';
const [A, B, C, D] = [1, 2, 3, 4].map(id);
const CHOICES = [
  { id: A, text: 'Arrest' },
  { id: B, text: 'Charge laid' },
  { id: C, text: 'Trial' },
  { id: D, text: 'Sentencing' },
];
const KEY = { answer: [A, B, C, D], tolerance: null, why: null, rules: { score: 'steps' } };

describe('an Ordering on the student’s page', () => {
  runInThisContext(appSource('s/quiz-model.ts') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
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
});
