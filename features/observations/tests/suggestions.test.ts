import { expect, it } from 'vitest';
import type { Token } from '../model/shorthand.ts';
import { suggestedFor } from '../model/suggestions.ts';
import { madeStarter, respect, student, TAGS } from './made.ts';

const asked = madeStarter('Asked a question');
const offers = (sign: Token['sign'], sought: string, starters = [asked]) =>
  suggestedFor({ sign, sought, start: 0, end: 0 }, TAGS, starters);

it('offers the starters, the most used first, and the way to edit them', () => {
  expect(offers('/', '')).toEqual({
    heading: 'Most Used',
    note: null,
    lines: [{ does: 'starter', starter: asked }, { does: 'edit' }],
    isReady: true,
  });
  expect(offers('/', 'ask')?.heading).toBeNull();
});

it('leaves Return to add the observation when no starter matches', () => {
  expect(offers('/', 'zebra')).toMatchObject({ note: 'No starter matches “zebra”.', isReady: false });
  expect(offers('/', '', [])).toMatchObject({ note: 'You have no sentence starters yet.', isReady: false });
});

it('offers students only where more can be added', () => {
  const token = { sign: '@', sought: 'zo', start: 0, end: 3 } as const;
  expect(suggestedFor(token, TAGS, [], [student])?.lines).toEqual([{ does: 'student', student }]);
  expect(suggestedFor(token, TAGS, [])).toBeNull();
});

it('offers tags, or to make one', () => {
  expect(offers('#', 'respect')).toMatchObject({ lines: [{ does: 'tag', tag: respect }], isReady: true });
  expect(offers('#', 'zebra')).toEqual({
    heading: null,
    note: 'No tag called “zebra” yet.',
    lines: [{ does: 'newTag', name: 'zebra' }],
    isReady: false,
  });
});

it('offers types, or nothing', () => {
  expect(offers('!', 'g')?.lines).toEqual([{ does: 'type', type: 'growth' }]);
  expect(offers('!', 'zebra')).toBeNull();
});
