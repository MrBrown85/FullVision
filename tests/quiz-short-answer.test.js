/**
 * Short Answer (Quiz Answers Board, Stage 4, slice T1; docs/decisions/2026-12-05-quiz-type-storage.md, 2):
 * how calc.js marks one by its Spelling switches and Other Answers, given points and Count As Right; the
 * key's check (shared/data-quiz-kinds.ts) and Count As Right's form; what the edge function sends a student
 * once returned (never the rules) and how the page reads it; and Demo Mode's sample quiz. The student's box:
 * tests/quiz-student.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { resultReply } from '../supabase/functions/student-submit/quiz-routes.ts';

const RULES = { ignore_caps: true, ignore_spaces: true, ignore_accents: false, others: 'assess' };

describe('a returned Short Answer, as the edge function sends it', () => {
  const returned = shows =>
    resultReply({
      returned: true,
      shows,
      total: { earned: 1, possible: 1 },
      questions: [
        {
          id: '91919191-0000-4000-8000-000000000001',
          number: 1,
          kind: 'short',
          prompt: 'The green pigment?',
          points: 1,
          multiple: false,
          choices: null,
          your_answer: 'chlorophyl',
          result: 'right',
          note: null,
          answer: ['chlorophyll', 'Chlorophyll'],
          why: null,
          accepted: ['chlorophyl', ['not', 'one'], 3],
          rules: RULES,
        },
      ],
    }).questions[0];

  it('carries the accepted answers and those counted right, and never the rules', () => {
    const one = returned('answers');
    expect(one).toMatchObject({ kind: 'short', your_answer: 'chlorophyl', answer: ['chlorophyll', 'Chlorophyll'] });
    expect(one.accepted).toEqual(['chlorophyl']);
    expect(JSON.stringify(returned('answers'))).not.toContain('ignore_caps');
    expect(returned('right').answer).toBeUndefined();
  });
});

describe('a returned Short Answer on the student’s page', () => {
  runInThisContext(appSource('s/quiz-model.ts') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
  const M = globalThis.StudentQuizModel;
  const q = {
    id: 'q1',
    number: 1,
    kind: 'short',
    prompt: 'The green pigment?',
    points: 1,
    multiple: false,
    choices: null,
  };

  it('reads its right answers and the ones counted right', () => {
    const res = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      total: { earned: 0, possible: 1 },
      questions: [
        {
          ...q,
          your_answer: 'chlorofil',
          result: 'wrong',
          note: null,
          answer: ['chlorophyll', 'CHL'],
          accepted: ['chlorophyl'],
        },
      ],
    });
    const one = res.questions[0];
    expect(M.describe(one, one.yours)).toBe('chlorofil');
    expect(M.describe(one, one.answer)).toBe('chlorophyll; CHL');
    expect(one.accepted.map(a => M.describe(one, a))).toEqual(['chlorophyl']);
  });
});
