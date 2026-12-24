import { expect, it } from 'vitest';
import { moreQuestions } from '../model/questions.ts';

it('says how many more questions there are (J2)', () => {
  expect([moreQuestions(3, 2), moreQuestions(4, 2), moreQuestions(2, 2)]).toEqual([
    '+ 1 More Question',
    '+ 2 More Questions',
    '',
  ]);
  expect([moreQuestions(3, 0), moreQuestions(1, 0), moreQuestions(0, 0)]).toEqual([
    '3 Questions From Students →',
    '1 Question From Students →',
    '',
  ]);
});
