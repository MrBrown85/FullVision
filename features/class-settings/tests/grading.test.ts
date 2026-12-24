import { expect, it } from 'vitest';
import { methodExample } from '../../../data-api/gradingSetup.ts';
import { countQuestion, countSaid, methodRule } from '../model/grading.ts';

it('works each method’s example out as the class does (S2)', () => {
  const makes = (['mostRecent', 'highest', 'decayingAvg', 'average', 'median', 'mode'] as const).map(method =>
    methodExample([1, 2, 2, 3, 4], method, 65, null),
  );
  expect(makes).toEqual(['4.0', '4.0', '3.5', '2.4', '2.0', '2.0']);
  expect(methodRule('decayingAvg', 70)).toContain('old average × 30% + new score × 70%.');
});

it('asks only when a grade would change, and says whose (S10-S12)', () => {
  const count = { changed: 4, total: 27, example: { name: 'Amara', before: '4.0', after: '2.3' }, isLetter: true };
  expect(countSaid(count)).toEqual([
    'This changes the competency proficiency for 4 of your 27 students.',
    'For example, Amara goes from 4.0 to 2.3.',
    'It does not change the %.',
    'Marks you’ve already copied into MyEd won’t change there.',
  ]);
  expect(countQuestion('Change?', 'Change', { ...count, changed: 0 })).toBeNull();
});
