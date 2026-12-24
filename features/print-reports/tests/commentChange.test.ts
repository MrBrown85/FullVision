import { expect, it } from 'vitest';
import { changesIn, changeWords, ownSentences } from '../model/commentChange.ts';

it('counts what changed (X2)', () => {
  expect(changeWords('Ava works hard.', 'Ava works very hard.')).toBe('1 word added');
  expect(changeWords('Ava works hard.', 'Ben works.')).toBe('2 words added, 3 words removed');
  expect(changeWords('Ava works.', 'Ava  works.')).toBe('Spacing changed');
  expect(changeWords('Ava works.', 'Ava works. \n')).toBe('No changes');
  expect(changeWords('', 'Ava works hard.')).toBe('3 words');
});

it('gives back both comments whole, whatever changed', () => {
  const [before, after] = ['Ava asks good questions and listens.', 'Ava listens, and asks better questions.'];
  const spans = changesIn(before, after);
  const without = (kind: string) =>
    spans
      .filter(span => span.kind !== kind)
      .map(({ text }) => text)
      .join('');
  expect([without('added'), without('removed')]).toEqual([before, after]);
});

it('a sentence typed here is the teacher’s own, and one deleted here no longer is (X12)', () => {
  expect(ownSentences(['Mine.', 'Gone.'], ['Mine.', 'Gone.', 'Built.'], ['Mine.', 'Built.', 'New.'])).toEqual([
    'Mine.',
    'New.',
  ]);
});
