import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { footWords, printedWords, standWords } from '../model/words.ts';

const blair = { id: toStudentId('b'), name: 'Blair Lee', isScored: true, day: 'Oct 30', printedAt: '2' } as const;

it('says how many were printed, and who has changed since (V8)', () => {
  const avery = { ...blair, name: 'Avery Chen', day: 'Oct 29', printedAt: '1', stands: 'printed' } as const;
  expect(printedWords([avery, { ...blair, stands: 'changed' }])).toBe(
    '2 rubrics printed, most recently Oct 30. 1 has changed since then: Blair Lee.',
  );
  expect(printedWords([{ ...blair, stands: 'unscored' }])).toBe('');
  expect(standWords({ ...blair, stands: 'changed' }, true)).toBe('changed since Oct 30');
});

it('warns of a sheet that won’t fit, and says how small the text went (V14)', () => {
  expect(footWords(2, false, 'rubric', { scale: 0.85, cutOff: 0 })).toBe('2 rubrics · Text at 85% to fit');
  expect(footWords(2, false, 'rubric', { scale: 0.65, cutOff: 1 })).toMatch(
    /^1 sheet does not fit and will be cut off/,
  );
});
