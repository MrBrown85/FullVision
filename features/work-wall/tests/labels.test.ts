import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

it('has no label that is said twice', () => {
  const words = Object.values(LABELS);
  expect(new Set(words).size).toBe(words.length);
});
