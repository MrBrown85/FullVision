import { expect, it } from 'vitest';
import { readWords } from '../model/wordsSession.ts';

it('has no transcript with no recording open', () => {
  expect(readWords(null)).toBe(null);
});
