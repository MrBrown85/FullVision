import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toRubricId } from '../../../data-api/ids.ts';
import { copyRubricTo } from '../../../data-api/linkedRubrics.ts';
import { deleteRubric } from '../../../data-api/rubricDelete.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { readDeletion } from '../model/deleting.ts';
import { LAB, openMade, OTHER } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('names each assessment and how many are scored on it, and the copy that stays stays (O21 O22 O23)', async () => {
  const copy = (await copyRubricTo(classId, LAB, [OTHER]))[OTHER];
  const deletion = readDeletion(classId, LAB);
  expect(deletion).toMatchObject({
    title: 'Delete Lab Report?',
    message: '2 assessments use this rubric.',
    warning: 'It moves to Recently Deleted with its scores. You can restore it there for 30 days.',
    losesScores: false,
    linked: 'This rubric is linked with Other 8. That copy stays.',
  });
  expect(deletion?.uses.map(({ title, about }) => `${title}: ${about}`)).toEqual([
    'Lab 2: Nov 10 · 1 Student Scored',
    'Lab 1: Oct 10 · 2 Students Scored',
  ]);
  deleteRubric(classId, LAB);
  expect(readWholeRubric(classId, LAB)).toBeNull();
  expect(copy && readWholeRubric(OTHER, copy)?.rows).toHaveLength(2);
});

it('says where one nothing uses goes (O22)', () => {
  expect(readDeletion(classId, toRubricId('r2'))).toMatchObject({
    message:
      'No assessment uses this rubric. It moves to Recently Deleted with its scores. You can restore it there for 30 days.',
    warning: '',
    linked: '',
  });
});
