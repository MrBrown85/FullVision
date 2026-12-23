import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

const SMALL = new Set(['by', 'the', 'on', 'a', 'to', 'of', 'in']);
const SENTENCES = new Set([
  'titleExample',
  'studentsRead',
  'needsCategory',
  'noCategories',
  'dueEarly',
  'findExample',
  'noMatch',
  'fromRubric',
  'countsTowardNone',
  'asLast',
  'noRubrics',
  'lastUsed',
  'eachCompetency',
  'startsAgain',
  'notWhole',
  'notAllowed',
  'notFound',
]);

it('writes names and buttons in Title Case, and hints as sentences', () => {
  for (const [name, words] of Object.entries(LABELS)) {
    const isTitleCase = words.split(' ').every(word => SMALL.has(word) || !/^[a-z]/.test(word));
    expect(isTitleCase, name).toBe(!SENTENCES.has(name));
  }
});
