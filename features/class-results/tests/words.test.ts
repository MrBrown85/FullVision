import { expect, it } from 'vitest';
import { completionWords, observeName, scoredWords, strength, withoutName } from '../model/words.ts';
import { ids } from './made.ts';

it('counts students in the right words (F3 F5)', () => {
  expect([scoredWords(1, '8'), scoredWords(3, '5–6')]).toEqual(['1 student scored 8', '3 students scored 5–6']);
  expect(observeName(5)).toBe('Record an Observation for These 5');
  expect(observeName(1)).toBe('Record an Observation for This Student');
  expect([withoutName(24, false), withoutName(24, true)]).toEqual([
    'Show the 24 Without Comments',
    'Hide the 24 Without Comments',
  ]);
  const none = ids();
  expect(
    completionWords({ complete: ids('a', 'b'), incomplete: none, unmarked: none, missing: none, excused: none }),
  ).toBe('2 Complete, 0 Incomplete, 0 Unmarked, 0 Missing, 0 Excused');
});

it('colours the largest count the strongest (D1)', () => {
  expect([strength(16, 16), strength(8, 16), strength(0, 0)]).toEqual([40, 26, 12]);
});
