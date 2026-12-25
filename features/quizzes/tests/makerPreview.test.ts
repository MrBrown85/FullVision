import { expect, it } from 'vitest';
import { toClassId, toQuestionId } from '../../../data-api/ids.ts';
import type { MadeQuestion, QuizQuestionKind } from '../../../data-api/quizMade.ts';
import { newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import { questionAfter } from '../mac/makerDoes.ts';
import { previewOf } from '../mac/makerPreview.ts';
import type { MadeOn } from '../model/problems.ts';

const classId = toClassId('c1');
const on: MadeOn = { classId, scoring: 'points', competencyIds: [], isAlone: true, due: '', answered: [] };
const made = (kind: QuizQuestionKind, more: Partial<MadeQuestion>) => ({ ...newQuestion(kind, null), ...more });
const base = newQuestion('choice', null);

it('shows a student no right answer in the preview (O)', () => {
  const questions = [
    made('choice', { choices: [{ id: 'KEY-A', text: 'Red' }], right: ['KEY-A'], explanation: 'KEY-WHY' }),
    made('true_false', { isTrue: true }),
    made('short', { short: { ...base.short, answers: ['KEY-SHORT'] } }),
    made('number', { number: { ...base.number, answer: '4242', within: '0.4242' } }),
    made('blanks', {
      blanks: { ...base.blanks, sentence: 'The [KEY-BLANK] sat.', blanks: [{ id: 'b', also: 'KEY-ALSO' }] },
    }),
    made('match', {
      matching: {
        ...base.matching,
        pairs: [{ id: 'p', prompt: 'One', matchId: 'm', match: 'KEY-MATCH', savedMatch: '' }],
      },
    }),
  ];
  // Without the questions' own ids: each is random, and one can hold the digits 4242.
  const isId = (value: unknown) => questions.some(({ key }) => key === value);
  const preview = previewOf({ ...newQuiz(base), questions }, classId);
  const shown = JSON.stringify(preview, (_, value: unknown) => (isId(value) ? undefined : value));
  expect(shown).toContain('Red');
  expect(shown).toContain('The ________ sat.');
  expect(shown).not.toMatch(/KEY|4242|isTrue|right/);
});

it('keeps an answered question’s kind, and its fractions on, so no answer turns wrong (Q)', () => {
  const saved = made('number', { id: base.id, number: { ...base.number, takesFractions: true } });
  const answered = { ...on, answered: [{ ...saved, id: toQuestionId('q1') }] };
  const question = { ...saved, id: toQuestionId('q1') };
  expect(questionAfter('kind', question, 'text', '', answered).kind).toBe('number');
  expect(questionAfter('fractions', question, '', '', answered).number.takesFractions).toBe(true);
  expect(questionAfter('fractions', question, '', '', on).number.takesFractions).toBe(false);
});
