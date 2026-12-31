import { beforeAll, expect, it } from 'vitest';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readLateWork } from '../../../data-api/lateWork.ts';
import { setStatus } from '../../../data-api/marks.ts';
import { factorTyped, setOnWork } from '../../../data-api/workChanges.ts';
import { storedDates } from '../../../data-api/workDates.ts';
import { saveWorkOrder } from '../../../data-api/workOrder.ts';
import { undoChange } from '../../../data-api/undo.ts';
import { NOTHING_ASKED } from '../model/asked.ts';
import { NOTHING_BULK, readBulk } from '../model/bulk.ts';
import type { BulkChange } from '../model/bulkAct.ts';
import { askBulk, bulkAssigned, changeBulk, reopened } from '../model/bulkAct.ts';
import { TERMS } from '../../../tests/helpers/made-class.ts';
import { madePieceOfWork, openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade({
    work: [madePieceOfWork('undated', 'Undated', { assigned: '' })],
    fields: { terms: TERMS },
    beside: { work: [madePieceOfWork('points', 'Quiz')] },
  });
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

it('saves no empty title, date assigned or Factor (I6 J7)', () => {
  const was = work(quiz);
  for (const field of ['title', 'assigned'] as const)
    expect(changeBulk(classId, change({ ids: [quiz], field, value: '', isMany: false }), false)).toBeNull();
  expect([factorTyped(''), factorTyped('0')]).toEqual([null, null]);
  expect(work(quiz)).toEqual(was);
});

it('asks before a date assigned crosses the end of a term, and before a first one past it (J6 J7 J9)', () => {
  const to = (ids: BulkChange['ids'], value: string) => askBulk(classId, change({ ids, field: 'assigned', value }));
  expect(to([quiz], '2026-11-30')).toBeNull();
  expect(to([quiz], '2026-12-01')?.message).toBe(
    '“Quiz” moves out of Term 1’s grades. This changes students’ grades. You can undo it.',
  );
  const undated = toAssessmentId('undated');
  expect(to([undated], '2026-10-10')).toBeNull();
  expect(to([undated], '2026-12-01')?.title).toBe('Change the Date Assigned?');
  changeBulk(classId, change({ field: 'assigned', value: '2026-11-28' }), true);
  expect(askBulk(classId, change({ field: 'move', value: '7' }))).toEqual({
    title: 'Change the Date Assigned?',
    message: '“Quiz” and “Lab” move out of Term 1’s grades. This changes students’ grades. You can undo it.',
    yes: 'All Dates 1 Week Later',
  });
});

it('changes this class’s work and never its copy in another (I21)', () => {
  changeBulk(classId, change({ ids: [quiz], field: 'title', value: 'Quiz 2', isMany: false }), false);
  expect(work(quiz)?.title).toBe('Quiz 2');
  expect(readAssignments(toClassId('beside')).map(({ title }) => title)).toEqual(['Quiz']);
});

it('Late Work is set where it can apply, closes and reopens work, and Undo puts each back (I25 I28 I29 I30 I33)', () => {
  const [plan, done] = [toAssessmentId('plan'), toAssessmentId('done')];
  setOnWork(classId, [quiz, lab], 'sends', 'photos');
  changeBulk(classId, change({ field: 'due', value: '2026-11-20' }), false);
  changeBulk(classId, change({ field: 'late', value: 'term' }), false);
  expect(readLateWork(classId)[quiz]?.words).toBe('Until End of Term');
  changeBulk(classId, change({ field: 'late', value: 'keep' }), false);
  changeBulk(classId, change({ field: 'due', value: '2020-10-20' }), false);
  const late = (id: typeof quiz) => readLateWork(classId)[id];
  const set = (value: string, field: 'late' | 'until' = 'late') =>
    changeBulk(classId, change({ ids: [quiz, lab, plan, done], field, value }), false);
  expect([late(quiz)?.words, late(done)?.late]).toEqual(['Yes, Marked Late', null]);
  const told = set('stop');
  expect(told?.words).toBe('Set Late Work for 2 assessments; 2 left as they were.');
  expect([late(quiz)?.isClosed, late(lab)?.isClosed]).toEqual([true, true]);
  expect(readLateWork(classId)[quiz]?.words).toBe('No');
  const closed = readBulk(classId, NOTHING_ASKED, { ...NOTHING_BULK, isClosed: true }).rows;
  expect(closed.map(({ id }) => id).sort()).toEqual([lab, quiz]);
  const open = reopened(classId, [quiz, lab]);
  expect(open?.words).toBe('Reopened 2 assessments, Marked Late.');
  expect([late(quiz)?.late, late(lab)?.isClosed]).toEqual(['keep', false]);
  if (open?.change) undoChange(open.change);
  expect(late(quiz)?.late).toBe('stop');
  set('2020-10-27', 'until');
  expect(late(quiz)?.words).toMatch(/^Until Oct 27/);
  const past = changeBulk(classId, change({ field: 'due', value: '2020-11-03' }), false);
  expect(storedDates(classId, quiz)).toMatchObject({ late: 'keep', until: '' });
  if (past?.change) undoChange(past.change);
  expect(storedDates(classId, quiz)).toMatchObject({ due: '2020-10-20', late: 'until', until: '2020-10-27' });
});

it('Assign takes only the Drafts, and its Undo leaves assigned one with a grade by then (I20)', () => {
  const plan = toAssessmentId('plan');
  const [draft, dates] = [work(plan)?.isDraft, work(plan)?.assigned];
  const told = bulkAssigned(classId, [quiz, plan]);
  expect([draft, told?.words, work(plan)?.isDraft]).toEqual([true, 'Assigned 1 assessment.', false]);
  expect(work(plan)?.assigned).not.toBe(dates);
  if (told?.change) undoChange(told.change);
  expect(work(plan)).toMatchObject({ isDraft: true, assigned: dates });
  const again = bulkAssigned(classId, [plan]);
  setStatus({ classId, assessmentId: plan, studentId: toStudentId('s1') }, 'missing');
  if (again?.change) undoChange(again.change);
  expect(work(plan)?.isDraft).toBe(false);
});

it('the order saved is the one Assess shows (I15)', () => {
  const order = readAssignments(classId).map(({ id }) => id);
  const turned = [...order].reverse();
  saveWorkOrder(classId, turned);
  expect(readAssignments(classId).map(({ id }) => id)).toEqual(turned);
});
