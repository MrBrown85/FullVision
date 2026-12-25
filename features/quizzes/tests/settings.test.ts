import { expect, it } from 'vitest';
import { newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import { toClassId, toCompetencyId } from '../../../data-api/ids.ts';
import {
  afterDueChoices,
  evidenceRows,
  withCorrections,
  withRightAndWrong,
  withRightAnswers,
} from '../model/settings.ts';

it('never lets students fix answers without seeing which were wrong (I7 I8 I9)', () => {
  const { settings } = newQuiz(newQuestion('choice', null));
  const off = withRightAndWrong(settings, false);
  expect(off.shows).toBe('grade');
  const fixing = withCorrections(off, true);
  expect([fixing.shows, fixing.corrections]).toEqual(['right', 'half']);
  expect(withRightAndWrong(fixing, false).corrections).toBeNull();
  expect(withRightAnswers(off, true).shows).toBe('answers');
});

it('says how many more questions a level needs, but never where one is assessed by level (I2)', () => {
  const skill = toCompetencyId('t1');
  const on = {
    classId: toClassId('c1'),
    scoring: 'competencies',
    competencyIds: [skill],
    isAlone: true,
    due: '',
    answered: [],
  } as const;
  const text = newQuestion('text', skill);
  const needs = (...questions: readonly (typeof text)[]) =>
    evidenceRows({ ...newQuiz(text), questions }, on, [{ id: skill, name: 'Patterns' }])[0]?.needs;
  expect([needs(text), needs(text, text, text)]).toEqual([2, 0]);
  expect(needs(text, { ...text, points: '0' })).toBe(2);
  expect(needs({ ...text, text: { ...text.text, isByLevel: true } })).toBe(0);
});

it('offers Open Until the Term Ends only to a quiz that has it (I13)', () => {
  const { settings } = newQuiz(newQuestion('choice', null));
  const ids = (afterDue: typeof settings.afterDue) =>
    afterDueChoices({ ...settings, afterDue }, '').map(({ id }) => id);
  expect(ids('stop')).toEqual(['stop', 'until', 'keep']);
  expect(ids('term')).toContain('term');
});
