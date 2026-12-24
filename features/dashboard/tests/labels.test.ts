import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

const SMALL = ['a', 'the', 'or', 'at', 'and', 'in', 'these', 'for', 'from', 'on', 'to'];

/** Words said in a sentence, and what a screen reader hears, are plain. The rest are labels. */
it('writes every label in Title Case', () => {
  const said =
    /^(Inbox shows|Pick|Previous|Next|Search|Sort|Show|Clear|Flag|Unflag|Counted|No matches|No one|Shared|Not assessed|No report)|[.…]$/;
  for (const [name, words] of Object.entries(LABELS)) {
    const lower = words.split(' ').filter(word => /^[a-z]/.test(word) && !SMALL.includes(word));
    if (lower.length) expect(words, name).toMatch(said);
  }
  expect(LABELS.show).toBe('Show');
});
