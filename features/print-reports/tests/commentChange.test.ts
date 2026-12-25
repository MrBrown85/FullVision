import { expect, it } from 'vitest';
import { ownSentences } from '../model/commentChange.ts';

it('a sentence typed here is the teacher’s own, and one deleted here no longer is (X12)', () => {
  expect(ownSentences(['Mine.', 'Gone.'], ['Mine.', 'Gone.', 'Built.'], ['Mine.', 'Built.', 'New.'])).toEqual([
    'Mine.',
    'New.',
  ]);
});
