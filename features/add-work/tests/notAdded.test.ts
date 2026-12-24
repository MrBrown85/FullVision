import { expect, it } from 'vitest';
import type { NotAdded } from '../model/notAdded.ts';
import { footWords, mayTryAgain, rowWords } from '../model/notAdded.ts';

const no = (why: NotAdded['why'], room = 0): NotAdded => ({ why, room });

// Colin approved each, Dec 23 2026.
it('says why a student’s pages weren’t added, in the approved words', () => {
  const said = [no('not_saved'), no('uploading'), no('already_sent'), no('on_paper'), no('nothing_sent')];
  expect(
    [...said, no('too_many_pages', 4), no('too_many_pages'), no('not_found')].map(why => rowWords(why, 'Maple')),
  ).toEqual([
    "Not added. The photos couldn't be saved.",
    "Not added. Maple's earlier work is still uploading. Try again when it's in.",
    'Not added. Work from Maple came in first.',
    "Not added. Maple's work is in on paper. Choose Replace Them to use these pages.",
    'Not added. The work these pages were for is gone. Try again to add them as new work.',
    'Not added. A piece of work can have 30 pages at most, and there is room for 4 more. Remove some files, then try again.',
    "Not added. A piece of work can have 30 pages at most, and Maple's has 30 already.",
    'Not added. Maple is no longer in this class.',
  ]);
  expect(said.filter(mayTryAgain).map(({ why }) => why)).toEqual(['not_saved', 'uploading', 'nothing_sent']);
});

it('says at the foot how many are in, on their way and not added', () => {
  const two = [no('already_sent'), no('not_saved')];
  expect(footWords(3, 4, two)).toBe(
    'Added work for 3 students. 4 still being added. Not added for 2. Each row says why.',
  );
  expect(footWords(1, 0, two.slice(1))).toBe('Added work for 1 student. Not added for 1. The row says why.');
  expect(footWords(0, 0, two)).toBe('Not added for 2 students. Each row says why.');
  expect(footWords(0, 4, [])).toBe('Adding work for 4 students.');
  expect(footWords(0, 0, [no('storage_full')])).toBe(
    'Not added for 1 student. This computer is full. Free some space, then try again.',
  );
});
