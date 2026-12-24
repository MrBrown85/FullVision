import { expect, it } from 'vitest';
import { footAgain, undoneSaid } from '../model/importWords.ts';

const nobody = { added: [], renamed: [], updated: [], missing: [], same: 0, troubles: [], unnamed: [] };

it('has nothing to save with nothing ticked (G30)', () => {
  expect(footAgain(nobody)).toMatchObject({ main: 'Nothing to change.', mayGo: false });
});

it('names who an undo leaves in the class (G25)', () => {
  expect(undoneSaid(2, ['Rowan Fairweather'])).toBe(
    '2 students were withdrawn. Rowan Fairweather stays: they already have a card, work, scores or observations.',
  );
});
