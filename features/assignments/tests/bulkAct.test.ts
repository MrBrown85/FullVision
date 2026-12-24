import { beforeAll, expect, it } from 'vitest';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { undoChange } from '../../../data-api/undo.ts';
import type { BulkChange } from '../model/bulkAct.ts';
import { askBulk, changeBulk } from '../model/bulkAct.ts';
import { openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});
const [quiz, lab] = [toAssessmentId('points'), toAssessmentId('lab')];
const change = (more: Partial<BulkChange>): BulkChange => ({
  ids: [quiz, lab],
  field: 'factor',
  value: '2',
  isMany: true,
  title: '',
  ...more,
});
const work = (id: string) => readAssignments(classId).find(each => each.id === id);

it('asks before a Factor, which moves grades, and never before a title or a due date (J1 J8 J10)', () => {
  expect(askBulk(classId, change({}))).toEqual({
    title: 'Change the Factor?',
    message:
      '2 assessments will count 2× as much as work at Factor 1×. This changes students’ grades. You can undo it.',
    yes: 'Set Factor',
  });
  expect(askBulk(classId, change({ field: 'title', value: 'New' }))).toBeNull();
  expect(askBulk(classId, change({ field: 'due', value: '2026-10-20' }))).toBeNull();
});

it('puts each back to its own old value, and leaves one changed since (I19)', () => {
  changeBulk(classId, change({ ids: [lab], value: '3', isMany: false }), true);
  const told = changeBulk(classId, change({}), true);
  expect(told?.words).toBe('Set Factor for 2 assessments.');
  changeBulk(classId, change({ ids: [quiz], value: '1.5', isMany: false }), true);
  if (told?.change) undoChange(told.change);
  expect([quiz, lab].map(id => work(id)?.factor)).toEqual(['1.5×', '3×']);
});

it('moves the date assigned and the due date together, and back (I31 I32)', () => {
  changeBulk(classId, change({ ids: [quiz], field: 'due', value: '2026-10-20' }), false);
  const told = changeBulk(classId, change({ ids: [quiz], field: 'move', value: '7' }), false);
  expect(work(quiz)).toMatchObject({ assigned: '2026-10-17', due: '2026-10-27' });
  if (told?.change) undoChange(told.change);
  expect(work(quiz)).toMatchObject({ assigned: '2026-10-10', due: '2026-10-20' });
});
