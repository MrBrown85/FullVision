// Three times a mark could go wrong: a group whose rubric isn't here, work sent back for another try, and a mark given right
// after a delete. Each names its line of docs/plans/assignments-parity.md.
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { readBlocks } from '../../../data-api/blocks.ts';
import { fieldsOf, listOf } from '../../../data-api/check.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { setLevel, setPoints } from '../../../data-api/marks.ts';
import { deleteWork } from '../../../data-api/recentlyDeleted.ts';
import { askForRevision } from '../../../data-api/revisions.ts';
import { rowFilled } from '../model/fill.ts';
import { readBlock } from '../model/grading.ts';
import { madePieceOfWork, openMade } from './made.ts';

const points = (id: string) => madePieceOfWork(id, id, { scoreMode: 'points', maxPoints: 10 });
/** Nearly all of the class's marks are on these, so losing them looks like a lost class. */
const BIG = ['big', 'bigger', 'biggest'];
const pair = { rubricId: 'not here', collaboration: 'pair', pairs: [['s1', 's2']], eachStudent: ['c1'] };
const everyone = ['s1', 's2', 's3', 's4'];
let classId: ClassId;
beforeAll(async () => {
  classId = await openMade(undefined, {
    work: [madePieceOfWork('lost', 'Lost', pair), ...BIG.map(points), points('next')],
    stored: {
      'scores-made': Object.fromEntries(
        everyone.map(id => [id, BIG.map(on => ({ assessmentId: on, tagId: null, score: 7 }))]),
      ),
    },
    takesWork: true,
  });
});
afterEach(() => void vi.restoreAllMocks());

/** What this device stores of a student's marks on it. */
const stored = (student: string, id: string) => {
  // oxlint-disable-next-line no-restricted-globals -- what is stored is what is tested
  const scores: unknown = JSON.parse(localStorage.getItem('gb-scores-made') ?? '{}');
  return listOf(fieldsOf(scores)[student])
    .map(fieldsOf)
    .filter(each => each['assessmentId'] === id);
};

it('a pair’s rows take no mark until its rubric is here (G37)', () => {
  const lost = toAssessmentId('lost');
  const [block] = readBlocks(classId, lost);
  if (!block) throw new Error('No block.');
  expect(readBlock(classId, lost, block.studentId, '')?.rows).toBe('waiting');
  setLevel({ classId, assessmentId: lost, studentId: block.studentId }, toRowId('c1'), { level: 3, plusMinus: 0 });
  rowFilled(classId, lost, block, 3);
  expect(['s1', 's2'].flatMap(id => stored(id, 'lost'))).toEqual([]);
});

it('a mark on work sent back for another try brings no Return, so it isn’t given by mistake (H19)', async () => {
  const [quiz, casey] = [toAssessmentId('points'), toStudentId('s3')];
  const cell = { classId, assessmentId: quiz, studentId: casey };
  setPoints(cell, 5);
  expect(readBlock(classId, quiz, casey, '')?.returns).toBe('return');
  expect(await askForRevision(cell, { whatToFix: 'The labels.', reviseBy: '', rowId: null })).toBe('');
  setPoints(cell, 8);
  expect(stored('s3', 'points')).toMatchObject([{ score: 8 }]);
  expect(readBlock(classId, quiz, casey, '')?.returns).toBe('none');
});

it('a mark given right after a delete is stored, though the device was too full to store the delete (N31)', () => {
  // As today's e2e/guard-keeps-mark.spec.js has it: the shorter list of work is stored, and the marks are not.
  // oxlint-disable-next-line no-restricted-globals -- the device's storage is what is full
  const device = localStorage;
  const keep = device.setItem.bind(device);
  const full = vi.spyOn(device, 'setItem').mockImplementation((key, value) => {
    if (key.startsWith('gb-scores-')) throw new DOMException('full', 'QuotaExceededError');
    keep(key, value);
  });
  for (const id of BIG) deleteWork(classId, toAssessmentId(id));
  full.mockRestore();
  expect(stored('s2', 'big')).toHaveLength(1); // the stored copy still has the deleted work's marks
  setPoints({ classId, assessmentId: toAssessmentId('next'), studentId: toStudentId('s1') }, 9);
  expect(stored('s1', 'next')).toMatchObject([{ score: 9 }]);
});
