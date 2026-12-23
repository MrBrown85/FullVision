import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { completeFold, feedbackFold } from '../model/folds.ts';
import { ids, madeStudent } from './made.ts';

const named = new Map([[toStudentId('a'), madeStudent('a', 'Ada')]]);

it('says how many have a comment, and who has none (F5)', () => {
  expect(feedbackFold({ written: 3, without: ids('a') }, named)).toMatchObject({
    count: '3 of 4',
    fill: 75,
    show: 'Show the 1 Without Comments',
    students: [{ name: 'Ada' }],
  });
  expect(feedbackFold({ written: 0, without: [] }, named)).toBeNull();
});

it('keeps the names of those who are done folded away (F7)', () => {
  const none = { incomplete: [], unmarked: [], missing: [], excused: [] };
  expect(completeFold({ ...none, complete: ids('a') }, named)).toMatchObject({ count: '1', show: 'Show Names' });
  expect(completeFold({ ...none, complete: [] }, named)).toBeNull();
});
