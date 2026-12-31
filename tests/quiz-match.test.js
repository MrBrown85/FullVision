/**
 * Matching (Quiz Answers Board, Stage 4, slice T3; docs/decisions/2026-12-05-quiz-type-storage.md, 4): the matches,
 * body and key as save_quiz checks them (shared/data-quiz-kinds.ts), Count As Right's form, Demo Mode's store and a
 * copied quiz keeping them, an answer in words, how the student's page reads and draws it (Matches Can Repeat off: a
 * match picked twice leaves the first item), and Demo Mode's sample quiz with its rows and Class Results' most missed
 * pair. The marking: tests/quiz-overrides-golden.test.js. The edge function: tests/student-submit-quiz-routes.test.js.
 * The Quiz Creator: tests/quiz-creator.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';

const id = n => String(n).padStart(8, '0') + '-0000-4000-8000-000000000000';
const [I1, I2, I3, M1, M2, M3, M4] = [1, 2, 3, 4, 5, 6, 7].map(id);
const CHOICES = [
  { id: M1, text: 'Length' },
  { id: M2, text: 'Temperature' },
  { id: M3, text: 'Mass' },
  { id: M4, text: 'Volume' },
];
const BODY = {
  items: [
    { id: I1, text: 'Ruler' },
    { id: I2, text: 'Thermometer' },
    { id: I3, text: 'Balance' },
  ],
  reuse: false,
};
const KEY = { answer: { [I1]: M1, [I2]: M2, [I3]: M3 }, tolerance: null, why: null, rules: { score: 'each' } };
const Q = { kind: 'match', choices: CHOICES, body: BODY };

describe('a matching answer in words', () => {
  it('item by item, a dash for an item not matched; the key reads the same way', () => {
    expect(quizMatchWords(Q, { [I2]: M2, [I1]: M4 })).toBe('Ruler → Volume; Thermometer → Temperature; Balance → —');
    expect(quizMatchWords(Q, KEY.answer)).toBe('Ruler → Length; Thermometer → Temperature; Balance → Mass');
  });
});

describe('a Matching on the student’s page', () => {
  runInThisContext(appSource('s/quiz-model.ts') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
  const M = globalThis.StudentQuizModel;
  const raw = { id: 'q1', number: 1, kind: 'match', prompt: 'Match each tool.', points: 2, multiple: false };

  it('reads the matches and the body as it draws them, or not at all', () => {
    const m = M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: BODY }], answers: {} });
    expect(m.questions[0].body).toEqual(BODY);
    expect(m.questions[0].choices).toEqual(CHOICES);
    expect(M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: { items: [] } }] })).toBeNull();
    expect(M.fromReply({ ok: true, questions: [{ ...raw, choices: null, body: BODY }] })).toBeNull();
  });

  it('a drop-down for each item, named by it, the matches in the order given, the answer’s picked', () => {
    const q = M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: BODY }], answers: {} })
      .questions[0];
    const { document } = parseHTML(`<div data-qbox="q1">${StudentQuizMatch.body(q, { [I1]: M2 })}</div>`);
    const picks = [...document.querySelectorAll('select[data-kind="match"]')];
    expect(picks).toHaveLength(3);
    expect(document.querySelector('label[for="' + picks[0].id + '"]').textContent).toBe('Ruler');
    expect([...picks[0].querySelectorAll('option')].map(o => o.textContent)).toEqual([
      'Choose',
      'Length',
      'Temperature',
      'Mass',
      'Volume',
    ]);
    expect(picks[0].value).toBe(M2);
    // Picking reads the drop-downs, and a match picked twice leaves the first item: e2e/quiz-match.spec.js.
  });

  it('each drop-down is described by an empty status under it, for the item that loses its match', () => {
    const q = M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: BODY }], answers: {} })
      .questions[0];
    const { document } = parseHTML(`<div data-qbox="q1">${StudentQuizMatch.body(q, { [I1]: M2 })}</div>`);
    for (const pick of document.querySelectorAll('select[data-kind="match"]')) {
      const line = document.getElementById(pick.getAttribute('aria-describedby'));
      expect(line.getAttribute('role')).toBe('status');
      expect(line.textContent).toBe('');
      expect(line.parentElement).toBe(pick.parentElement);
    }
    // What it says when a match leaves its item: e2e/quiz-match.spec.js (linkedom's drop-downs cannot be picked).
  });

  it('a returned one: your matches, the right ones and those counted right, item by item', () => {
    const res = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...raw,
          choices: CHOICES,
          body: BODY,
          your_answer: { [I1]: M4 },
          result: 'wrong',
          note: null,
          answer: KEY.answer,
          accepted: [{ [I1]: M1, [I2]: M3, [I3]: M2 }],
        },
      ],
    });
    const one = res.questions[0];
    expect(M.describe(one, one.yours)).toBe('Ruler → Volume; Thermometer → —; Balance → —');
    expect(M.describe(one, one.answer)).toBe('Ruler → Length; Thermometer → Temperature; Balance → Mass');
    expect(one.accepted.map(a => M.describe(one, a))).toEqual([
      'Ruler → Length; Thermometer → Mass; Balance → Temperature',
    ]);
  });
});
