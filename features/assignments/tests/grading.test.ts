import { beforeAll, expect, it } from 'vitest';
import { gradeSeparately, readGivenTo } from '../../../data-api/blocks.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toClassId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { gradeRowSeparately } from '../../../data-api/groupRows.ts';
import { readMark, setLevel, setPoints, setStatus } from '../../../data-api/marks.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { readBlock, readCardGrading } from '../model/grading.ts';
import { readCardReturn, readOneReturn } from '../model/returning.ts';
import { madePieceOfWork, openMade } from './made.ts';

const beside = toClassId('beside');

let classId: ClassId;
const blocksOf = (assessment: string) => {
  const id = toAssessmentId(assessment);
  return readCardGrading(classId, id, readGivenTo(classId, id))?.blocks ?? [];
};
beforeAll(async () => {
  classId = await openMade({
    assessments: [madePieceOfWork('b1', 'Map', { scoreMode: 'points', maxPoints: 20 })],
    categories: [],
  });
  await lookInClass(beside);
});

it('has no row for a student the work was not given to (Colin, 2026-12-23)', () => {
  expect(blocksOf('done').map(({ studentId }) => studentId)).toEqual(['s1', 's2', 's3']);
});

it('a member apart on a row keeps their own level there, and Missing on one changes no one else (G33 G36)', () => {
  const [first, second] = ['s1', 's2'].map(id => ({
    classId,
    assessmentId: toAssessmentId('talk'),
    studentId: toStudentId(id),
  }));
  const [row, shared] = [toRowId('c1'), toRowId('c2')];
  if (!first || !second) throw new Error('No pair.');
  setLevel(first, row, { level: 3, plusMinus: 0 });
  gradeRowSeparately(second, row);
  setLevel(second, row, { level: 1, plusMinus: 0 });
  setLevel(first, row, { level: 4, plusMinus: 0 });
  setLevel(first, shared, { level: 2, plusMinus: 0 });
  expect(readMark(second).levels).toMatchObject({ c1: { level: 1 }, c2: { level: 2 } });
  setStatus(second, 'missing');
  expect([readMark(first).status, readMark(second).status]).toEqual([null, 'missing']);
  setStatus(second, null);
});

it('nothing of returning is there in a class that holds no grades, nor on a reading benchmark (H1)', () => {
  const [map, avery] = [toAssessmentId('b1'), toStudentId('s1')];
  setPoints({ classId: beside, assessmentId: map, studentId: avery }, 9);
  expect(readBlock(beside, map, avery, '')).toMatchObject({ score: { text: '9' }, returns: null, mark: '' });
  expect([readCardReturn(beside, map), readOneReturn(beside, map, avery)]).toEqual([null, null]);
  const reading = toAssessmentId('read');
  expect([readCardReturn(classId, reading), readOneReturn(classId, reading, avery)]).toEqual([null, null]);
});

it('Missing or Excused stands over the grade, which still shows (G7)', () => {
  const [quiz, casey] = [toAssessmentId('points'), toStudentId('s3')];
  const cell = { classId, assessmentId: quiz, studentId: casey };
  setPoints(cell, 7);
  expect(readBlock(classId, quiz, casey, '')?.under).toBe('');
  setStatus(cell, 'excused');
  expect(readBlock(classId, quiz, casey, '')).toMatchObject({ isLocked: true, under: 'Excused · 7 of 10' });
});

it('grades a pair as one block, and a member taken apart in one of their own (G31 G35)', () => {
  const talk = toAssessmentId('talk');
  expect(blocksOf('talk').map(({ group, graded }) => [group, graded])).toEqual([
    ['Pair 1', ['s1', 's2']],
    ['', ['s3']],
    ['', ['s4']],
  ]);
  setLevel({ classId, assessmentId: talk, studentId: toStudentId('s1') }, toRowId('c1'), { level: 2, plusMinus: 0 });
  gradeSeparately({ classId, assessmentId: talk, studentId: toStudentId('s2') });
  expect(blocksOf('talk').map(({ graded }) => graded)).toEqual([['s1'], ['s2'], ['s3'], ['s4']]);
  expect(readBlock(classId, talk, toStudentId('s2'), '')).toMatchObject({
    separateFrom: 'Graded Separately From Pair 1',
    mark: 'Draft',
    returns: 'return',
  });
});
