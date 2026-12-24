import { expect, it } from 'vitest';
import type { ShowLists } from '../../../data-api/showLists.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { NOTHING_ASKED, pressShow } from '../model/asked.ts';
import { barOf, isListed, keepListed, showNow, studentsShown } from '../model/show.ts';
import { madeWork } from './made.ts';

const [a, b] = [toStudentId('a'), toStudentId('b')];
const [essay, lab] = [madeWork('Essay'), madeWork('Lab')];
const own = (more: Partial<ShowLists>): ShowLists => ({
  submitted: [],
  toGrade: [],
  toGradeCount: 0,
  toReturn: [],
  notIn: [],
  ...more,
});

it('keeps work graded while To Grade is on, with its student, until Show changes (C20)', () => {
  const before = { [essay.id]: own({ toGrade: [a, b], toGradeCount: 2 }), [lab.id]: own({}) };
  const asked = keepListed([essay, lab], before, pressShow(NOTHING_ASKED, 'toGrade'));
  const after = { [essay.id]: own({ toGrade: [], toReturn: [a, b] }), [lab.id]: own({}) };
  expect(isListed(essay.id, after, 'toGrade', asked)).toBe(true);
  expect(isListed(lab.id, after, 'toGrade', asked)).toBe(false);
  expect(studentsShown(essay.id, after, 'toGrade', asked)).toEqual([a, b]);
  expect(isListed(essay.id, after, 'toGrade', pressShow(pressShow(asked, 'toGrade'), 'toGrade'))).toBe(false);
});

it('lets To Return go once the last draft is returned, and offers nothing where there is nothing (C10 C16)', () => {
  const asked = pressShow(NOTHING_ASKED, 'toReturn');
  expect(showNow([essay], { [essay.id]: own({ toReturn: [a] }) }, asked, false)).toBe('toReturn');
  expect(showNow([essay], { [essay.id]: own({}) }, asked, false)).toBe('all');
  expect(barOf([essay], { [essay.id]: own({}) }, 'all', false)).toBeNull();
});
