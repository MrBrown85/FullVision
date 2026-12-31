// A mark given on work sent back for another try.
import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { setPoints } from '../../../data-api/marks.ts';
import { askForRevision } from '../../../data-api/revisions.ts';
import { readBlock } from '../model/grading.ts';
import { heldOn } from '../../../tests/helpers/made-class.ts';
import { openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('a mark on work sent back for another try brings no Return, so it isn’t given by mistake (H19)', async () => {
  const [quiz, casey] = [toAssessmentId('points'), toStudentId('s3')];
  const cell = { classId, assessmentId: quiz, studentId: casey };
  setPoints(cell, 5);
  expect(readBlock(classId, quiz, casey, '')?.returns).toBe('return');
  expect(await askForRevision(cell, { whatToFix: 'The labels.', reviseBy: '', rowId: null })).toBe('');
  setPoints(cell, 8);
  expect(heldOn(classId, 's3', 'points', 'score/')).toMatchObject({ points: 8 });
  expect(readBlock(classId, quiz, casey, '')?.returns).toBe('none');
});
