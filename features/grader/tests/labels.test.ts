import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

/** Said in a sentence, or only to a screen reader. */
const SAID = [
  'noteReads',
  'noteUnused',
  'rowsApart',
  'draftSaid',
  'scoreCleared',
  'benchmarkWindow',
  'noGrade',
  'rowsUnknown',
  'marksSaid',
  'makingOther',
  'noWords',
  'yourComment',
  'timeRefused',
  'wantFileWhy',
  'askFileFix',
  'addComment',
  'writeNote',
  'marksChanged',
  'marksOff',
  'marksGone',
  'marksFailed',
  'sameAsGroup',
  'quizAnswers',
  'scoreHint',
  'markHint',
  'notSaved',
  'workOpening',
  'nothingIn',
  'onPaper',
  'addWorkHint',
  'youAsked',
  'noChange',
  'pickNew',
  'hasOther',
  'mayBeOther',
  'writingOpening',
  'writingFailed',
  'searchBank',
  'bankEmpty',
  'bankFull',
  'tooLong',
  'momentsFull',
  'momentLong',
];

it('writes every label in Title Case, and what it says in plain sentences', () => {
  for (const [name, words] of Object.entries(LABELS)) {
    const isSaid = SAID.includes(name) || name.endsWith('Tip');
    const lower = words
      .split(' ')
      .filter(
        word =>
          /^[a-z]/.test(word) &&
          !['a', 'and', 'in', 'on', 'at', 'with', 'from', 'it', 'of', 'as', 'by', 'for', 'the', 'to'].includes(word),
      );
    expect(lower.length > 0, name).toBe(isSaid);
  }
});
