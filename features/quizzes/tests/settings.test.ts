import { expect, it } from 'vitest';
import { newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import { withCorrections, withRightAndWrong, withRightAnswers } from '../model/settings.ts';

it('never lets students fix answers without seeing which were wrong (I7 I8 I9)', () => {
  const { settings } = newQuiz(newQuestion('choice', null));
  const off = withRightAndWrong(settings, false);
  expect(off.shows).toBe('grade');
  const fixing = withCorrections(off, true);
  expect([fixing.shows, fixing.corrections]).toEqual(['right', 'half']);
  expect(withRightAndWrong(fixing, false).corrections).toBeNull();
  expect(withRightAnswers(off, true).shows).toBe('answers');
});
