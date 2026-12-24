import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

/** Said in a sentence, or only to a screen reader. */
const SAID = [
  'draftSaid',
  'scoreCleared',
  'benchmarkWindow',
  'noGrade',
  'rowsApart',
  'quizAnswers',
  'scoreHint',
  'markHint',
  'notSaved',
  'workOpening',
  'nothingIn',
  'onPaper',
  'othersIn',
  'hasOther',
  'mayBeOther',
  'writingOpening',
  'writingFailed',
];

it('writes every label in Title Case, and what it says in plain sentences', () => {
  for (const [name, words] of Object.entries(LABELS)) {
    const isSaid = SAID.includes(name) || name.endsWith('Tip');
    const lower = words.split(' ').filter(word => /^[a-z]/.test(word) && !['a', 'for'].includes(word));
    expect(lower.length > 0, name).toBe(isSaid);
  }
});
