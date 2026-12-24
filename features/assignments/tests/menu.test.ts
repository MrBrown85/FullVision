import { beforeAll, expect, it } from 'vitest';
import { assignDrafts, unassign } from '../../../data-api/drafts.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { setPoints } from '../../../data-api/marks.ts';
import { NOTHING_ASKED } from '../model/asked.ts';
import { menuOf } from '../model/menu.ts';
import { openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});
const linesOf = (assessment: string) => menuOf(classId, toAssessmentId(assessment), NOTHING_ASKED, false).flat();

it('offers a Draft no grading, and Unassign only while no student has anything on the work (E16 E17 E20)', () => {
  expect(linesOf('plan').map(({ does }) => does)).not.toContain('results');
  expect(linesOf('plan')[0]).toMatchObject({ does: 'assign' });
  expect(assignDrafts(classId, [toAssessmentId('plan')]).count).toBe(1);
  expect(linesOf('plan').find(({ does }) => does === 'unassign')?.off).toBeUndefined();
  setPoints({ classId, assessmentId: toAssessmentId('points'), studentId: toStudentId('s1') }, 5);
  expect(linesOf('points').find(({ does }) => does === 'unassign')?.off).toBe('Students have work or grades on this.');
  expect(unassign(classId, toAssessmentId('points'))).toBe(false);
});

it('offers Add Work only where a student can be given some: not when every one is graded with a group (A7)', () => {
  const offers = (id: string) => linesOf(id).some(({ does }) => does === 'addWork');
  expect(['lab', 'talk', 'together', 'read'].map(offers)).toEqual([true, true, false, false]);
});
