import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { footAgain, undoneSaid, withdrawnIn } from '../model/importWords.ts';

const nobody = {
  added: [],
  asked: [],
  returning: [],
  renamed: [],
  updated: [],
  missing: [],
  same: 0,
  troubles: [],
  unnamed: [],
};

it('has nothing to save with nothing ticked (G30)', () => {
  expect(footAgain(nobody)).toMatchObject({ main: 'Nothing to change.', mayGo: false });
});

it('names who an undo leaves in the class (G25)', () => {
  expect(undoneSaid(2, ['Rowan Fairweather'])).toBe(
    '2 students were withdrawn. Rowan Fairweather stays: they already have a card, work, scores or observations.',
  );
});

it('says the month a student left (decision 1)', () => {
  const student = { id: toStudentId('s'), name: 'Rowan Fairweather', number: '11' };
  expect(withdrawnIn({ ...student, when: '2026-10-14T20:00:00Z' })).toBe('Withdrawn in October');
  expect(withdrawnIn({ ...student, when: '' })).toBe('Withdrawn');
});
