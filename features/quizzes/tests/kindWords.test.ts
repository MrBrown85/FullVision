import { expect, it } from 'vitest';
import { newQuestion } from '../../../data-api/quizMade.ts';
import { acceptsText, perBlankText, spellingText } from '../model/kindWords.ts';

it('says exactly which answers earn the points (D7 D13 E2 E9)', () => {
  const { number, short, blanks, ...rest } = newQuestion('number', null);
  const says = (answer: string, within: string, takesFractions = false) =>
    acceptsText({ ...number, answer, within, takesFractions });
  expect([says('12.5', '0.1'), says('2.25', ''), says('2.25', '', true)]).toEqual([
    'Accepts 12.4 to 12.6',
    'Accepts 2.25 Only',
    'Accepts 2.25, 9/4 or 2 1/4',
  ]);
  expect([says('', ''), says('two', '')]).toEqual(['', '']);
  expect(spellingText(short.spelling)).toBe('Ignores Capitals and Extra Spaces');
  const question = { ...rest, number, short, points: '2', blanks: { ...blanks, sentence: '[a] [b] [c]' } };
  expect(perBlankText(question)).toBe('0.67 Points per Blank');
});
