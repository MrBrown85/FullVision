import { expect, it } from 'vitest';
import { noticeSaid, uncategorizedSaid } from '../model/percentWords.ts';

it('says why the categories are not the ones copied, and what counts toward nothing (U21, W23)', () => {
  expect(noticeSaid({ kind: 'copied', from: 'Philosophy 12', isRestCopied: true, typed: [] })).toBe(
    'The categories were not copied from Philosophy 12: they changed on another device first. These are the current ones. Everything else was copied.',
  );
  expect(uncategorizedSaid(1)).toBe('1 assessment has no category, so it doesn’t count toward the letter grade.');
});
