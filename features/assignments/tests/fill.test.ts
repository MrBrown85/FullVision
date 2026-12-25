import { beforeAll, expect, it } from 'vitest';
import { readBlocks } from '../../../data-api/blocks.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { giveRowLevel } from '../../../data-api/marking.ts';
import { readMark, setPoints, setStatus } from '../../../data-api/marks.ts';
import { undoChange } from '../../../data-api/undo.ts';
import type { Told } from '../model/told.ts';
import { askEveryone, askUnmarked, everyoneSet, rowFilled, setUnmarked } from '../model/fill.ts';
import { openMade } from './made.ts';

let classId: ClassId;
const markOf = (assessment: string, student: string) =>
  readMark({ classId, assessmentId: toAssessmentId(assessment), studentId: toStudentId(student) });
const undo = (told: Told | null) => told?.change && undoChange(told.change);
beforeAll(async () => {
  classId = await openMade();
});

it('Set Unmarked passes over a score and Late, and its Undo leaves what has changed since (G19 G20)', () => {
  const quiz = toAssessmentId('points');
  const cell = (student: string) => ({ classId, assessmentId: quiz, studentId: toStudentId(student) });
  setPoints(cell('s1'), 4);
  setStatus(cell('s2'), 'late');
  const told = setUnmarked(classId, quiz, 'points', 'full');
  expect(['s1', 's2', 's3', 's4'].map(id => markOf('points', id).points)).toEqual([4, null, 10, 10]);
  setPoints(cell('s4'), 7);
  undo(told);
  expect(['s1', 's2', 's3', 's4'].map(id => markOf('points', id).points)).toEqual([4, null, null, 7]);
});

it('Set Unmarked asks first, in the words of what it sets (G18)', () => {
  const [quiz, check] = [toAssessmentId('points'), toAssessmentId('done')];
  expect(askUnmarked(classId, quiz, 'points', 'missing')).toEqual({
    title: 'Set Unmarked to Missing',
    message: 'Set every unmarked student to Missing?',
    yes: 'Set to Missing',
  });
  expect(askUnmarked(classId, quiz, 'points', 'full').yes).toBe('Set to 10 / 10');
  expect(askUnmarked(classId, check, 'complete', 'full').yes).toBe('Set to Complete');
});

it('Set Unmarked to Missing leaves out a student the work was never given to (Colin, 2026-12-23)', () => {
  setUnmarked(classId, toAssessmentId('done'), 'complete', 'missing');
  expect(['s1', 's4'].map(id => markOf('done', id).status)).toEqual(['missing', null]);
});

it('Set Everyone To fills only cells with no score, and says how many and who is left out (E12)', () => {
  const lab = toAssessmentId('lab');
  setStatus({ classId, assessmentId: lab, studentId: toStudentId('s4') }, 'missing');
  expect(askEveryone(classId, lab, 3)).toEqual({
    title: 'Set Everyone To Proficient',
    message:
      'Set 6 criteria with no score yet, for 3 students, to Proficient? Criteria already scored stay as they are. 1 student is marked Missing or Excused and left out.',
    yes: 'Set 6 Criteria',
  });
  const told = everyoneSet(classId, lab, 3);
  expect(told?.words).toBe('6 criteria set to Proficient');
  expect(markOf('lab', 's1').levels[toRowId('c2')]).toEqual({ level: 3, plusMinus: 0 });
  undo(told);
  expect(markOf('lab', 's1').levels).toEqual({});
});

it('Set Everyone To writes over no score a teacher gave, not one criterion of it (E12)', () => {
  const lab = toAssessmentId('lab');
  const cell = { classId, assessmentId: lab, studentId: toStudentId('s2') };
  giveRowLevel(cell, toRowId('c1'), { level: 1, plusMinus: 1 });
  everyoneSet(classId, lab, 3);
  expect(markOf('lab', 's2').levels).toEqual({ c1: { level: 1, plusMinus: 1 }, c2: { level: 3, plusMinus: 0 } });
});

it('Fill Row says nothing for a student it passes over (G22)', () => {
  const lab = toAssessmentId('lab');
  const [first, last] = [readBlocks(classId, lab)[0], readBlocks(classId, lab).at(-1)];
  if (!first || !last) throw new Error('No blocks.');
  expect(rowFilled(classId, lab, first, 2)?.words).toBe('Row filled');
  expect(rowFilled(classId, lab, last, 2)).toBeNull(); // Missing
});
