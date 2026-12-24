import { expect, it } from 'vitest';
import type { Replaced } from '../model/replaceQuestion.ts';
import { replaceQuestion } from '../model/replaceQuestion.ts';

const one = (more: Partial<Replaced> = {}): Replaced => ({
  shortName: 'Maple',
  ownPhotos: 2,
  addedBefore: 0,
  newPages: 2,
  ...more,
});

// Colin approved each, Dec 23 2026.
it('asks before a student’s own photos are deleted, in the approved words', () => {
  expect(replaceQuestion([one()])).toEqual({
    title: 'Replace Maple’s Photos?',
    message:
      'The 2 photos Maple handed in will be deleted, and the pages you added will take their place. Deleted photos can’t come back.',
    yes: 'Replace Photos',
  });
  expect(replaceQuestion([one({ ownPhotos: 1 })])?.message).toContain(
    'The photo Maple handed in will be deleted, and the pages you added will take its place.',
  );
  expect(replaceQuestion([one({ newPages: 1 })])?.message).toContain('and the page you added will take their place.');
  expect(replaceQuestion([one({ addedBefore: 1 })])?.message).toContain(
    'The 2 photos Maple handed in and the pages you added before will be deleted, and the new pages will take their place.',
  );
});

it('names three students at most, and leaves out those with no photos of their own', () => {
  const named = (...names: readonly string[]) => replaceQuestion(names.map(shortName => one({ shortName })));
  expect(named('Maple', 'Ash', 'River')).toMatchObject({ title: 'Replace Photos for 3 Students?' });
  expect(named('Maple', 'Ash', 'River')?.message).toContain('The photos Maple, Ash and River handed in will be');
  expect(named('Maple', 'Ash', 'River', 'Fern', 'Oak')?.message).toContain('Maple, Ash, River and 2 more');
  expect(replaceQuestion([one(), one({ shortName: 'Ash', ownPhotos: 0 })])?.title).toBe('Replace Maple’s Photos?');
  expect(replaceQuestion([one({ ownPhotos: 0, addedBefore: 3 })])).toBeNull();
});
