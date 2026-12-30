/**
 * Fill in the Blanks (Quiz Answers Board, Stage 4, slice T2; docs/decisions/2026-12-05-quiz-type-storage.md, 3):
 * the body and key as save_quiz checks them (shared/data-quiz-kinds.ts), Count As Right's form, Demo Mode's store
 * and a copied quiz keeping the body, the card's rows and Class Results' most missed word, what the edge function
 * passes to a student (the body, the answer object; the key only once returned, never the rules), how the student's
 * page reads it, and Demo Mode's sample quiz. The marking: tests/quiz-overrides-golden.test.js. The Quiz Creator:
 * tests/quiz-creator.test.js. The student's boxes: tests/quiz-student.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { quizReply, rawAnswer, resultReply } from '../supabase/functions/student-submit/quiz-routes.ts';

const B1 = '11111111-1111-4111-8111-111111111111';
const B2 = '22222222-2222-4222-8222-222222222222';
const RULES = { ignore_caps: true, ignore_spaces: true, ignore_accents: false };
const BODY = { parts: ['Plants make food in the ', { id: B1 }, ' of their ', { id: B2 }, '.'] };
const KEY = {
  answer: { [B1]: ['chloroplasts', 'chloroplast'], [B2]: ['cells'] },
  tolerance: null,
  why: null,
  rules: RULES,
};

describe('the body and key, as save_quiz checks them', () => {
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
        kind: 'blanks',
        prompt: 'Fill in the blanks.',
        multiple: false,
        points: 2,
        tag_id: null,
        body: BODY,
        key: KEY,
        ...q,
      },
    ],
  });
  const detail = q => (QuizData.problem(quiz(q), []) || {}).detail || null;

  it('takes a sentence of 1 to 20 blanks, each blank’s 1 to 20 answers, the Word Bank, and the three Spelling switches', () => {
    expect(detail({})).toBeNull();
    expect(detail({ body: { ...BODY, bank: ['cells', 'chloroplasts'] } })).toBeNull();
    const ids = Array.from({ length: 20 }, (_, i) => String(i).padStart(8, '0') + '-0000-4000-8000-000000000000');
    const answer = Object.fromEntries(ids.map(id => [id, Array.from({ length: 20 }, (_, j) => 'w' + j)]));
    expect(detail({ body: { parts: ids.map(id => ({ id })) }, key: { ...KEY, answer } })).toBeNull();
  });

  it('refuses each wrong shape, naming the field', () => {
    for (const body of [
      null,
      { parts: ['No blank.'] },
      { parts: [{ id: B1 }, { id: B1 }] },
      { parts: [{ id: 'not-a-uuid' }] },
      { parts: ['', { id: B1 }] },
      { parts: [{ id: B1, text: 'x' }] },
      { parts: [{ id: B1 }], bank: [] },
      { parts: [{ id: B1 }], bank: [''] },
      { parts: [{ id: B1 }], more: 1 },
      { parts: ['x'.repeat(1001), { id: B1 }] },
    ]) {
      expect(detail({ body, key: { ...KEY, answer: { [B1]: ['x'] } } }), JSON.stringify(body)).toBe('Question 1: body');
    }
    for (const answer of [
      { [B1]: ['chloroplasts'] },
      { [B1]: ['chloroplasts'], [B2]: [] },
      { [B1]: ['chloroplasts'], [B2]: [' cells'] },
      { [B1]: ['chloroplasts'], [B2]: 'cells' },
      { [B1]: ['chloroplasts'], [B2]: ['cells'], other: ['x'] },
      ['cells'],
    ]) {
      expect(detail({ key: { ...KEY, answer } }), JSON.stringify(answer)).toBe('Question 1: answer');
    }
    // No Other Answers on a blank (save_quiz takes the three Spelling switches only).
    for (const rules of [null, { ...RULES, others: 'assess' }, { ...RULES, ignore_caps: 1 }]) {
      expect(detail({ key: { ...KEY, rules } })).toBe('Question 1: rules');
    }
    // A body on another kind.
    expect(detail({ kind: 'text', key: { answer: null, tolerance: null, why: null } })).toBe('Question 1: body');
  });

  it('Count As Right takes the answer as the server keeps it: each blank trimmed, an empty one left out', () => {
    const q = { kind: 'blanks', body: BODY };
    expect(_qoAcceptedForm(q, { [B2]: ' cells ', [B1]: 'chloroplast' })).toEqual({
      [B1]: 'chloroplast',
      [B2]: 'cells',
    });
    expect(Object.keys(_qoAcceptedForm(q, { [B2]: 'cells', [B1]: 'x' }))).toEqual([B1, B2]);
    expect(_qoAcceptedForm(q, { [B1]: '  ', other: 'x' })).toBeNull();
    expect(_qoAcceptedForm(q, { [B1]: 'é'.repeat(201) })).toBeNull();
    expect(_qoAcceptedForm(q, 'cells')).toBeNull();
  });
});

describe('a blanks answer in words', () => {
  it('blank by blank, a dash for an empty one; a key by each blank’s first answer', () => {
    expect(quizBlanksWords(BODY, { [B2]: 'cells', [B1]: ' chloroplast ' })).toBe('chloroplast / cells');
    expect(quizBlanksWords(BODY, { [B2]: 'cells' })).toBe('— / cells');
    expect(quizBlanksWords(BODY, KEY.answer)).toBe('chloroplasts / cells');
  });
});

describe('a returned or open Fill in the Blanks, as the edge function sends it', () => {
  const Q = {
    id: '91919191-0000-4000-8000-000000000001',
    number: 1,
    kind: 'blanks',
    prompt: 'Fill in the blanks.',
    points: 2,
    multiple: false,
    choices: null,
    body: { ...BODY, bank: ['cells', 'chloroplasts'] },
  };

  it('passes the body on a blanks question and a Text one only, and the answer object', () => {
    const r = quizReply({
      quiz: { tries: 1, tries_left: 1, closed: false },
      try: { number: 1, sent: false },
      can_answer: true,
      questions: [
        Q,
        { ...Q, id: '91919191-0000-4000-8000-000000000002', kind: 'true_false', body: { long: true } },
        { ...Q, id: '91919191-0000-4000-8000-000000000003', kind: 'text', body: { long: false, extra: 1 } },
      ],
      answers: { [Q.id]: { [B1]: 'chloroplast' } },
    });
    expect(r.questions[0].body).toEqual({ parts: BODY.parts, bank: ['cells', 'chloroplasts'] });
    expect(r.questions[1]).not.toHaveProperty('body');
    // A Text question's body is its Long Answer and descriptors (slice T8), nothing else.
    expect(r.questions[2].body).toEqual({ long: false });
    expect(r.answers).toEqual({ [Q.id]: { [B1]: 'chloroplast' } });
    // A blank's id that is not one, or a body with no blank, fails the reply.
    expect(() => quizReply({ questions: [{ ...Q, body: { parts: ['x'] } }] })).toThrow();
    expect(() => quizReply({ questions: [{ ...Q, body: { parts: [{ id: 'x' }] } }] })).toThrow();
  });

  it('takes an answer of 1 to 20 blanks’ texts, and nothing else of that shape', () => {
    expect(rawAnswer({ [B1.toUpperCase()]: ' chloroplast ' })).toEqual({ [B1]: ' chloroplast ' });
    expect(rawAnswer({})).toBeUndefined();
    expect(rawAnswer({ x: 'a' })).toBeUndefined();
    expect(rawAnswer({ [B1]: 3 })).toBeUndefined();
    expect(rawAnswer({ [B1]: 'é'.repeat(201) })).toBeUndefined();
  });

  it('once returned, carries the key and those counted right, and never the rules', () => {
    const returned = shows =>
      resultReply({
        returned: true,
        shows,
        questions: [
          {
            ...Q,
            your_answer: { [B1]: 'chloroplast', [B2]: 'leaves' },
            result: 'partly',
            note: null,
            answer: KEY.answer,
            why: null,
            accepted: [{ [B1]: 'chloroplast', [B2]: 'leaves' }, 'cells', ['x']],
            rules: RULES,
          },
        ],
      }).questions[0];
    const one = returned('answers');
    expect(one).toMatchObject({
      kind: 'blanks',
      your_answer: { [B1]: 'chloroplast', [B2]: 'leaves' },
      answer: KEY.answer,
    });
    expect(one.accepted).toEqual([{ [B1]: 'chloroplast', [B2]: 'leaves' }]);
    expect(JSON.stringify(one)).not.toContain('ignore_caps');
    expect(returned('right').answer).toBeUndefined();
  });
});

describe('a Fill in the Blanks on the student’s page', () => {
  runInThisContext(appSource('s/quiz-model.ts') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
  const M = globalThis.StudentQuizModel;
  const raw = { id: 'q1', number: 1, kind: 'blanks', prompt: 'Fill in the blanks.', points: 2, multiple: false };

  it('reads the body as it draws it, or not at all', () => {
    expect(StudentQuizBlanks.bodyFrom({ ...BODY, bank: ['cells'] })).toEqual({ parts: BODY.parts, bank: ['cells'] });
    expect(StudentQuizBlanks.bodyFrom({ parts: ['x'] })).toBeNull();
    expect(StudentQuizBlanks.bodyFrom({ parts: [{ id: B1 }, 3] })).toBeNull();
    expect(M.fromReply({ ok: true, questions: [{ ...raw, body: { parts: ['x'] } }] })).toBeNull();
  });

  it('a returned one: your answer, the right answer and those counted right, blank by blank', () => {
    const res = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...raw,
          body: BODY,
          your_answer: { [B1]: 'chlorophyll' },
          result: 'wrong',
          note: null,
          answer: KEY.answer,
          accepted: [{ [B1]: 'chloroplasts', [B2]: 'leaves' }],
        },
      ],
    });
    const one = res.questions[0];
    expect(M.describe(one, one.yours)).toBe('chlorophyll / —');
    expect(M.describe(one, one.answer)).toBe('chloroplasts / cells');
    expect(one.accepted.map(a => M.describe(one, a))).toEqual(['chloroplasts / leaves']);
    expect(M.describe(one, { [B1]: '   ' })).toBe('');
  });
});
