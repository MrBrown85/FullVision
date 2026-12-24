import { beforeAll, expect, it } from 'vitest';
import { gradeSeparately, readGivenTo } from '../../../data-api/blocks.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { setLevel } from '../../../data-api/marks.ts';
import { readBlock, readCardGrading } from '../model/grading.ts';
import { openMade } from './made.ts';

let classId: ClassId;
const blocksOf = (assessment: string) => {
  const id = toAssessmentId(assessment);
  return readCardGrading(classId, id, readGivenTo(classId, id))?.blocks ?? [];
};
beforeAll(async () => {
  classId = await openMade();
});

it('has no row for a student the work was not given to (Colin, 2026-12-23)', () => {
  expect(blocksOf('done').map(({ studentId }) => studentId)).toEqual(['s1', 's2', 's3']);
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
