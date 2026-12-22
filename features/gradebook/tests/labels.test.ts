import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

const SMALL = new Set(['by', 'the', 'on', 'a', 'to', 'of']);
const isTitleCase = (words: string): boolean => words.split(' ').every(word => SMALL.has(word) || !/^[a-z]/.test(word));

it('writes every label in Title Case, and every tip as a plain sentence', () => {
  for (const [name, words] of Object.entries(LABELS)) {
    if (name.endsWith('Tip')) expect(words, name).toMatch(/^[A-Z][^A-Z]*$/);
    else expect(isTitleCase(words), name).toBe(true);
  }
});
