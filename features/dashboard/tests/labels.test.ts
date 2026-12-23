import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

/** Said in a sentence. */
const SAID = [
  'noStudents',
  'howToAdd',
  'notLoaded',
  'someNotLoaded',
  'checking',
  'classFailed',
  'loading',
  'elsewhere',
];

it('writes every label in Title Case, and what it says in plain sentences', () => {
  for (const [name, words] of Object.entries(LABELS)) {
    const lower = words.split(' ').filter(word => /^[a-z]/.test(word) && !['a', 'at', 'and', 'in'].includes(word));
    expect(lower.length > 0, name).toBe(SAID.includes(name));
  }
});
